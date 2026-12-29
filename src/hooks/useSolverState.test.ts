import assert from "node:assert/strict";
import { it, type TestContext } from "node:test";
import { act, createElement, StrictMode, useState } from "react";
import { createRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { I18nProvider } from "../i18n";
import type { CalcParams } from "../types/calc";
import type { FeedMode } from "../types/feedMode";
import { buildCandidateSignature } from "../utils/candidateSignature";
import { buildSudokuDecisionMatrix } from "../utils/decisionMatrix";
import { DEFAULT_PARAMS } from "../utils/defaultParams";
import { FactoryDesigner } from "../utils/FactoryDesigner";
import { buildGridCode, parseImportInput } from "../utils/gridCode";
import { POOL_ADJUST_BUDGET_MS } from "../utils/poolAdjustLimits";
import { normalizeProfileParams } from "../utils/profileParams";
import { getActiveProfile, loadProfilesStorage } from "../utils/profileStorage";
import {
  buildShareUrl,
  CANONICAL_WEB_ORIGIN,
  getShareParamsFromUrl,
} from "../utils/shareParams";
import { SOLVE_TIMEOUT_MS } from "../utils/solveTimeout";
import { isTargetPowerTouched } from "../utils/targetPowerTouch";
import { useCalculation } from "./useCalculation";
import { useFeedModeState } from "./useFeedModeState";
import { useProfiles } from "./useProfiles";
import { useShareFlow } from "./useShareFlow";
import {
  resolveProgressiveSelection,
  type SolverState,
  useSolverState,
} from "./useSolverState";

const params = {
  ...DEFAULT_PARAMS,
  targetPower: 7665,
  primaryFuelId: "wulingHigh",
  secondaryFuelId: "wulingMid",
  oscPools: [],
};
const built = buildSudokuDecisionMatrix(
  new FactoryDesigner(params).solveCandidates(),
  params.secondaryFuelId,
);
const view = { ...built, selectedIndex: 0 };
const picked = view.solutions.at(-1);
assert.ok(picked && view.solutions.length > 1);
const manual = buildCandidateSignature(picked);

it("无增量完成不能覆盖手选，重排后仍按候选身份定位", () => {
  const selected = resolveProgressiveSelection(params, view, manual);
  assert.deepEqual(selected, {
    index: view.solutions.length - 1,
    expired: false,
  });
  const clone = structuredClone(view);
  clone.solutions.reverse();
  clone.selectedIndex = selected.index;
  assert.deepEqual(resolveProgressiveSelection(params, clone, manual), {
    index: 0,
    expired: false,
  });
});

it("手选消失按默认格回退，非手选不触发失效", () => {
  const pos = view.defaultSelection;
  assert.ok(pos);
  const target = view.matrix[pos.row][pos.col];
  assert.ok(target);
  const index = view.solutions.indexOf(target);
  const other = (index + 1) % view.solutions.length;
  const next = { ...view, selectedIndex: other };
  assert.deepEqual(resolveProgressiveSelection(params, next, "removed"), {
    index,
    expired: true,
  });
  assert.deepEqual(resolveProgressiveSelection(params, next, null), {
    index: other,
    expired: false,
  });
});

it("重算或恢复模式缓存后，旧 worker 的迟到首解不能触发回调", async () => {
  const workers: TestWorker[] = [];
  class TestWorker {
    terminated = false;
    constructor() {
      workers.push(this);
    }
    postMessage() {}
    terminate() {
      this.terminated = true;
    }
    onmessage?: (event: { data: unknown }) => void;
    finish() {
      this.onmessage?.({ data: { type: "result", ...built } });
    }
  }
  let solver: SolverState | undefined;
  let delivered = 0;
  function Probe() {
    solver = useSolverState({ params, onFirstResult: () => delivered++ });
    return null;
  }
  const providerProps = { initialLocale: "zh", children: createElement(Probe) };
  renderToStaticMarkup(createElement(I18nProvider, providerProps));
  assert.ok(solver);
  const original = Object.getOwnPropertyDescriptor(globalThis, "Worker");
  Object.defineProperty(globalThis, "Worker", {
    configurable: true,
    value: TestWorker,
  });
  try {
    const old = solver.runCalculation();
    const active = solver.runCalculation();
    assert.ok(workers[0].terminated);
    workers[0].finish();
    assert.equal(delivered, 0);
    workers[1].finish();
    await Promise.all([old, active]);
    assert.equal(delivered, 1);
    const stale = solver.runCalculation();
    solver.setSolutions([]);
    assert.ok(workers[2].terminated);
    workers[2].finish();
    await stale;
    assert.equal(delivered, 1);
  } finally {
    if (original) Object.defineProperty(globalThis, "Worker", original);
    else Reflect.deleteProperty(globalThis, "Worker");
  }
});

// 挂载真实 React Hooks，保留 StrictMode 的 effect 清理/重放；只替代浏览器边界。
async function mountClient(
  t: TestContext,
  shared?: CalcParams & { sharedFeedMode?: FeedMode },
  savedMode?: string,
) {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const href = shared ? buildShareUrl(shared) : "https://test.invalid/";
  assert.ok(href);
  const location = new URL(href);
  const store = new Map<string, string>();
  if (savedMode) store.set("dige_feed_mode_v1", savedMode);
  const doc = Object.assign(new EventTarget(), {
    nodeType: 9,
    documentElement: {},
    querySelector: () => null,
  });
  const win = Object.assign(new EventTarget(), {
    document: doc,
    HTMLIFrameElement: class {},
    location,
    history: {
      replaceState(_: unknown, _title: string, url: string) {
        location.href = new URL(url, location).href;
      },
    },
    localStorage: {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => store.set(key, value),
    },
  });
  Object.assign(doc, { defaultView: win });
  const container = Object.assign(new EventTarget(), {
    nodeType: 1,
    tagName: "DIV",
    ownerDocument: doc,
    namespaceURI: "http://www.w3.org/1999/xhtml",
  });
  const workers: WorkerStub[] = [];
  class WorkerStub {
    terminated = false;
    sent!: CalcParams;
    postMessage(message: { params: CalcParams }) {
      this.sent = message.params;
      workers.push(this);
    }
    terminate() {
      this.terminated = true;
    }
    onmessage?: (event: { data: unknown }) => void;
    finish(data: unknown = { type: "result", ...built }) {
      this.onmessage?.({ data });
    }
  }
  const globals = {
    window: win,
    document: doc,
    Worker: WorkerStub,
    IS_REACT_ACT_ENVIRONMENT: true,
  };
  const restore = Object.entries(globals).map(([key, value]) => {
    const original = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { configurable: true, value });
    return () => {
      if (original) Object.defineProperty(globalThis, key, original);
      else Reflect.deleteProperty(globalThis, key);
    };
  });
  const root = createRoot(container as unknown as HTMLElement);
  t.after(async () => {
    try {
      await act(() => root.unmount());
    } finally {
      for (const reset of restore) reset();
    }
  });
  const initial = loadProfilesStorage();
  const decoded = getShareParamsFromUrl();
  const initialInput = decoded ? normalizeProfileParams(decoded) : params;
  const urlSession = !!decoded;
  function useAppHooks() {
    const [input, edit] = useState<CalcParams>(initialInput);
    const solver = useSolverState({ params: input });
    const mode = useFeedModeState({
      params: input,
      solver,
      initialIsUrlSession: urlSession,
      initialSharedFeedMode: decoded?.sharedFeedMode,
    });
    const share = useShareFlow({
      params: input,
      feedMode: mode.feedMode,
      paramsDirty: mode.paramsDirty,
      solutions: solver.solutions,
      selectedIndex: solver.selectedIndex,
    });
    const calculation = useCalculation({
      params: input,
      setParams: edit,
      solver,
      feedMode: mode.feedMode,
      recordCalcInput: mode.recordCalcInput,
      autoCalculatePendingRef: mode.autoCalculatePendingRef,
    });
    const profiles = useProfiles({
      params: input,
      setParams: edit,
      initialProfileState: initial,
      initialIsUrlSession: urlSession,
      onActivateSharedMode: mode.activateSharedMode,
      onActivateParams: calculation.calculate,
      onStatus: () => {},
      t: (k) => k,
    });
    return { input, edit, solver, mode, calculation, profiles, share };
  }
  let state!: ReturnType<typeof useAppHooks>;
  function Probe() {
    state = useAppHooks();
    return null;
  }
  const provider = { initialLocale: "zh", children: createElement(Probe) };
  await act(() =>
    root.render(
      createElement(StrictMode, null, createElement(I18nProvider, provider)),
    ),
  );
  return {
    get state() {
      return state;
    },
    workers,
    location,
    win,
    tick: (ms: number) => act(async () => t.mock.timers.tick(ms)),
  };
}

it("本地另存后首次编辑会保存，防抖期间换档或离开不丢最后一笔", async (t) => {
  const app = await mountClient(t);
  const current = () => getActiveProfile(loadProfilesStorage());
  await act(() => app.state.profiles.confirmProfileModal("副本"));
  assert.equal(isTargetPowerTouched(), true);
  await act(() => app.state.edit({ ...app.state.input, autoPhase: true }));
  await app.tick(300);
  assert.equal(current()?.params.autoPhase, true);
  await act(() => app.state.edit({ ...app.state.input, targetPower: 7525 }));
  await act(() => {
    app.state.profiles.selectProfile("preset_wuling");
    app.win.dispatchEvent(new Event("pagehide"));
  });
  const copy = loadProfilesStorage().profiles.find((p) => p.name === "副本");
  assert.equal(copy?.params.targetPower, 7525);
  assert.equal(current()?.params.targetPower, 9800);
  await act(() => app.state.edit({ ...app.state.input, targetPower: 8880 }));
  await act(() => {
    app.win.dispatchEvent(new Event("pagehide"));
  });
  assert.equal(current()?.params.targetPower, 8880);
});

it("分享会话不改本地存档，选择本地存档后退出分享并恢复自动保存", async (t) => {
  const app = await mountClient(t, params);
  await act(() => app.state.edit({ ...app.state.input, targetPower: 7525 }));
  await app.tick(350);
  assert.equal(
    getActiveProfile(loadProfilesStorage())?.params.targetPower,
    5800,
  );
  await act(() => app.state.profiles.selectProfile("preset_wuling"));
  assert.equal(app.state.profiles.isUrlSession, false);
  assert.equal(app.location.searchParams.has("p"), false);
  assert.equal(app.location.searchParams.get("lang"), "zh");
  await act(() => app.state.edit({ ...app.state.input, targetPower: 7750 }));
  await app.tick(300);
  assert.equal(
    getActiveProfile(loadProfilesStorage())?.params.targetPower,
    7750,
  );
});

it("首次打开自动相位链接直接按高级模式求解且不覆盖本地模式", async (t) => {
  const app = await mountClient(t, { ...params, autoPhase: true }, "binary");
  await app.tick(350);
  assert.equal(app.state.mode.feedMode, "custom");
  assert.equal(app.workers.length, 1);
  assert.equal(app.workers[0].sent.autoPhase, true);
  assert.equal(app.win.localStorage.getItem("dige_feed_mode_v1"), "binary");
});

it("普通旧分享继续按原有模式打开", async (t) => {
  const app = await mountClient(t, params, "binary");
  await app.tick(350);
  assert.equal(app.state.mode.feedMode, "binary");
  assert.equal(app.workers.length, 0);
});

it("二进制的小数瓦数分享失败时给出提示，不打开弹窗", async (t) => {
  const app = await mountClient(t, { ...params, targetPower: 5600 }, "binary");
  await act(() => app.state.edit({ ...params, targetPower: 5600.9 }));
  await act(() => app.state.share.openShareModal());
  assert.equal(app.state.share.modalOpen, false);
  assert.ok(app.state.share.statusMessage);
  assert.equal(app.state.share.shareUrl, "");
  assert.equal(app.state.share.gridCode, "");
});

it("二进制链接与电网码使用当前输入，切换模式重新分享时不夹带隐藏设置", async (t) => {
  const app = await mountClient(
    t,
    { ...params, sharedFeedMode: "binary" },
    "custom",
  );
  await app.tick(350);
  assert.equal(app.state.mode.feedMode, "binary");
  assert.equal(app.workers.length, 0);
  assert.equal(app.win.localStorage.getItem("dige_feed_mode_v1"), "custom");
  assert.ok(!("sharedFeedMode" in app.state.input));
  await act(() => {
    app.state.solver.setSolutions([
      { ...view.solutions[0], effectiveParams: params },
    ]);
    app.state.edit({
      ...params,
      targetPower: 8800,
      autoPhase: true,
      phaseOffsetBranch4: 12,
      autoPlanBasePools: false,
      manualBaseLines: [{ id: "mbl_1", fuelId: "wulingMid", count: 2 }],
      oscPools: [
        { id: "pool_1", fuelId: "ore", maxPerMin: 1, deviceLimit: 48 },
      ],
    });
  });
  for (const mode of ["binary", "oscillate"] as const) {
    await act(() => app.state.mode.setFeedMode(mode));
    await act(() => app.state.share.openShareModal());
    assert.equal(app.location.href, app.state.share.shareUrl);
    for (const text of [app.state.share.shareUrl, app.state.share.gridCode]) {
      const decoded = parseImportInput(text)?.params;
      assert.equal(decoded?.sharedFeedMode, mode);
      assert.equal(decoded.targetPower, 8800);
      assert.equal(decoded.autoPhase, false);
      assert.equal(decoded.phaseOffsetBranch4, 0);
      assert.equal(decoded.autoPlanBasePools, true);
      assert.equal(decoded.manualBaseLines, undefined);
      assert.deepEqual(decoded.oscPools, []);
    }
  }
  assert.equal(app.state.input.autoPhase, true);
  assert.equal(app.win.localStorage.getItem("dige_feed_mode_v1"), "oscillate");
});

it("仅关闭自动常驻的高级分享在打开链接和导入时都生效，不改本地模式", async (t) => {
  const app = await mountClient(
    t,
    { ...params, autoPlanBasePools: false, sharedFeedMode: "custom" },
    "binary",
  );
  await app.tick(350);
  assert.equal(app.state.mode.feedMode, "custom");
  assert.equal(app.workers[0].sent.autoPlanBasePools, false);
  assert.ok(!("sharedFeedMode" in app.workers[0].sent));
  await act(() => app.state.share.openShareModal());
  const customCode = app.state.share.gridCode;
  const binaryCode = buildGridCode({ ...params, sharedFeedMode: "binary" });
  assert.ok(binaryCode);
  for (const [code, mode] of [
    [binaryCode, "binary"],
    [customCode, "custom"],
  ] as const) {
    const parsed = parseImportInput(code);
    assert.ok(parsed);
    await act(() =>
      app.state.profiles.confirmImport({
        name: "导入",
        params: parsed.params,
        prefixMismatch: false,
      }),
    );
    await app.tick(350);
    assert.equal(app.state.mode.feedMode, mode);
    assert.equal(app.win.localStorage.getItem("dige_feed_mode_v1"), "binary");
    assert.ok(!("sharedFeedMode" in app.state.input));
    const active = getActiveProfile(loadProfilesStorage());
    assert.ok(active && !("sharedFeedMode" in active.params));
  }
  assert.equal(app.workers.length, 2);
  assert.equal(app.workers[1].sent.autoPlanBasePools, false);
});

it("分享使用公开地址，跨域跳过地址栏更新，同源更新失败仍打开弹窗", async (t) => {
  const app = await mountClient(t);
  let attempts = 0;
  app.win.history.replaceState = () => {
    attempts++;
    throw new DOMException("Denied", "SecurityError");
  };
  for (const origin of ["http://localhost:5173", "https://test.invalid"]) {
    app.location.href = origin;
    await act(() => app.state.share.openShareModal());
    const local = origin.includes("localhost");
    assert.equal(attempts, local ? 0 : 1);
    assert.ok(app.state.share.modalOpen && app.state.share.gridCode);
    assert.equal(
      new URL(app.state.share.shareUrl).origin,
      local ? CANONICAL_WEB_ORIGIN : origin,
    );
    await act(() => app.state.share.closeShareModal());
  }
});

it("导入电网码后第一次求解保留高级参数，不会先跑普通模式或复用旧缓存", async (t) => {
  const app = await mountClient(t);
  for (const patch of [
    { autoPhase: true },
    { phaseOffsetBranch4: 9 },
    { manualBaseLines: [{ id: "mbl_1", fuelId: "wulingMid", count: 1 }] },
    {
      oscPools: [
        {
          id: "pool_1",
          fuelId: "wulingMid",
          enabled: true,
          deviceLimit: 48,
          maxPerMin: 1.5,
        },
      ],
    },
  ]) {
    await act(() => app.state.mode.setFeedMode("oscillate"));
    const code = buildGridCode({ ...params, ...patch });
    assert.ok(code);
    const parsed = parseImportInput(code);
    assert.ok(parsed);
    const before = app.workers.length;
    await act(() =>
      app.state.profiles.confirmImport({
        name: "导入",
        params: parsed.params,
        prefixMismatch: false,
      }),
    );
    await app.tick(350);
    assert.equal(app.state.mode.feedMode, "custom");
    assert.equal(app.workers.length, before + 1);
    assert.deepEqual(
      app.workers[before].sent,
      normalizeProfileParams(parsed.params),
    );
    await act(async () => app.workers[before].finish());
  }
  assert.equal(app.win.localStorage.getItem("dige_feed_mode_v1"), "oscillate");
});

it("首屏只算一次，超时、取消与反复切换不会把旧结果标成新输入或丢掉缓存", async (t) => {
  const app = await mountClient(t);
  const { workers } = app;
  await app.tick(300);
  assert.equal(workers.length, 1);
  await act(async () => workers[0].finish());
  const original = app.state.solver.solutions;
  assert.ok(original.length);
  await act(() => app.state.edit({ ...app.state.input, targetPower: 7750 }));
  await act(() => app.state.calculation.runNow());
  await act(async () =>
    workers[1].finish({
      type: "search_complete",
      ...buildSudokuDecisionMatrix([]),
      reason: "deadline",
      elapsedMs: SOLVE_TIMEOUT_MS,
      attemptsUsed: 1,
      budget: {
        remainingMs: 0,
        remainingAttempts: 0,
        canContinue: false,
        reason: "deadline",
      },
      hasFirstResult: false,
    }),
  );
  assert.equal(app.state.mode.paramsDirty, true);
  assert.equal(app.state.mode.modeInput?.params.targetPower, 7665);
  assert.ok(app.state.solver.solutions === original);

  await act(() => app.state.calculation.runNow());
  for (let i = 0; i < 2; i++) {
    await act(() => app.state.mode.setFeedMode("binary"));
    await act(() => app.state.mode.setFeedMode("oscillate"));
    assert.equal(app.state.solver.solutions.length, 0);
    assert.ok(
      app.state.mode.modeSnapshotRef.current.get("oscillate")?.solutions ===
        original,
    );
  }
  assert.equal(workers[2].terminated, true);
  await act(() => workers[2].finish());
  assert.equal(app.state.mode.paramsDirty, true);
  await act(() => app.state.calculation.runNow());
  await act(async () => workers[3].finish());
  assert.equal(app.state.mode.paramsDirty, false);
  assert.equal(app.state.mode.modeInput?.params.targetPower, 7750);
  assert.equal(app.state.mode.modeSnapshotRef.current.has("oscillate"), false);
});

it("新旧 worker 的池调整超时都保留旧解、原输入和超时步骤", async (t) => {
  const app = await mountClient(t);
  await app.tick(300);
  await act(async () => app.workers[0].finish());
  const original = app.state.solver.solutions;
  assert.ok(original.length);
  await act(() => app.state.edit({ ...app.state.input, targetPower: 7750 }));
  const poolAdjust = {
    triggered: true,
    outcome: "timeout",
    stoppedAtStep: 1,
    trace: [],
  };
  for (const reason of ["no_solution", "deadline"]) {
    await act(() => app.state.calculation.runNow());
    await act(async () =>
      app.workers.at(-1)?.finish({
        type: "search_complete",
        ...buildSudokuDecisionMatrix([]),
        reason,
        poolAdjust,
        elapsedMs: POOL_ADJUST_BUDGET_MS + 1,
        attemptsUsed: 1,
        budget: {
          remainingMs: 0,
          remainingAttempts: 17,
          canContinue: false,
          reason: "deadline",
        },
        hasFirstResult: false,
      }),
    );
    assert.ok(app.state.solver.solutions === original);
    assert.equal(app.state.mode.modeInput?.params.targetPower, 7665);
    assert.equal(app.state.mode.paramsDirty, true);
    assert.equal(app.state.solver.showError, true);
    assert.deepEqual(app.state.solver.lastPoolAdjust, poolAdjust);
    assert.ok(
      app.state.solver.lastDiagnosis?.primaryHint.includes(
        String(POOL_ADJUST_BUDGET_MS / 1000),
      ),
    );
  }
});

it("手动首算不会被首屏定时器取消，硬超时保留上一组有效输入", async (t) => {
  const app = await mountClient(t);
  await act(() => app.state.calculation.runNow());
  await app.tick(350);
  assert.equal(app.workers.length, 1);
  await act(async () => app.workers[0].finish());
  await act(() => app.state.edit({ ...app.state.input, targetPower: 9850 }));
  await act(() => app.state.calculation.runNow());
  t.mock.method(console, "error", () => {});
  await app.tick(SOLVE_TIMEOUT_MS);
  assert.equal(app.workers[1].terminated, true);
  assert.equal(app.state.solver.isLoading, false);
  assert.equal(app.state.solver.showError, true);
  assert.equal(app.state.mode.modeInput?.params.targetPower, 7665);
  assert.equal(app.state.mode.paramsDirty, true);
});

it("首解前取消再切回会补算，确认无解后不会重复补算", async (t) => {
  const app = await mountClient(t);
  await app.tick(300);
  await act(() => app.state.mode.setFeedMode("binary"));
  assert.equal(app.workers[0].terminated, true);
  await act(() => app.state.mode.setFeedMode("oscillate"));
  assert.equal(app.workers.length, 2);
  await act(async () =>
    app.workers[1].finish({ type: "result", ...buildSudokuDecisionMatrix([]) }),
  );
  assert.equal(app.state.solver.showError, true);
  assert.equal(app.state.mode.modeInput?.params.targetPower, 7665);
  assert.equal(app.state.mode.paramsDirty, false);
  await act(() => app.state.mode.setFeedMode("binary"));
  await act(() => app.state.mode.setFeedMode("oscillate"));
  assert.equal(app.workers.length, 2);
});
