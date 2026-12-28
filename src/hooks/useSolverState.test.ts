import assert from "node:assert/strict";
import { it } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { I18nProvider } from "../i18n";
import { buildCandidateSignature } from "../utils/candidateSignature";
import { buildSudokuDecisionMatrix } from "../utils/decisionMatrix";
import { DEFAULT_PARAMS } from "../utils/defaultParams";
import { FactoryDesigner } from "../utils/FactoryDesigner";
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
