/**
 * 发电方式与「参数已修改」（一句话定位：**管住"当前看的是哪个模式的结果、这份结果是不是按当前输入算的"**）。
 *
 * 为什么单独拆：这是全项目最容易出"看起来对、其实对错"的地方——
 * 缓存命中要还原旧结果、缓存失效要提示而不是闷声重算、从没算过的模式要补算一次。
 * 这套判定和求解器状态是两件事，混在一起时任何一方改动都会误伤另一方。
 *
 * 三条规则（与拆分前逐条一致）：
 * 1. 目标模式有缓存且输入未变 → 直接还原，不重算；
 * 2. 有缓存但输入变了 → 清空视图并提示「参数已修改」，旧快照保留给「还原参数」用；
 * 3. 从没算过的模式 → 标记待补算，由调用方触发一次计算。
 *
 * 「脏」的判据是派生的：当前模式的输入快照 vs 当前输入，没有手工布尔开关。
 */

import { useCallback, useMemo, useRef, useState } from "react";
import type { CalcParams, SolutionResult } from "../types/calc";
import type { FeedMode } from "../types/feedMode";
import type { DecisionMatrixGrid, MatrixSelection } from "../types/matrix";
import {
  type CalcInputSnapshot,
  sameCalcInput,
  takeCalcInput,
} from "../utils/calcInputSnapshot";
import type { PoolAdjustSummary } from "../utils/factoryDesigner.worker";
import type { DiagnosisResult } from "../utils/failureDiagnose";
import {
  decideModeSwitch,
  resolveInitialFeedMode,
  shareNeedsCustomMode,
} from "../utils/feedModeDecision";
import type { SolverState } from "./useSolverState";

const FEED_MODE_STORAGE_KEY = "dige_feed_mode_v1";

/** 新分享优先使用明确的发电方式，旧码仍按高级配置推断。 */
function resolveSharedMode(params: CalcParams, explicit?: FeedMode) {
  return explicit ?? (shareNeedsCustomMode(params) ? "custom" : undefined);
}

/** 一个发电方式结果快照：结果 + 生成它时的输入 */
export interface ModeSnapshot {
  solutions: SolutionResult[];
  matrix: DecisionMatrixGrid | null;
  defaultSelection: MatrixSelection | null;
  selectedIndex: number;
  lastDiagnosis: DiagnosisResult | null;
  lastPoolAdjust: PoolAdjustSummary | null;
  input: CalcInputSnapshot<CalcParams> | null;
}

export interface UseFeedModeStateOptions {
  params: CalcParams;
  solver: SolverState;
  initialIsUrlSession?: boolean;
  initialSharedFeedMode?: FeedMode;
  /** 缓存失效时是否弹出「参数已修改」遮罩 */
  onDirtyOverlay?: (show: boolean) => void;
}

export interface FeedModeState {
  feedMode: FeedMode;
  setFeedMode: (mode: FeedMode) => void;
  /** 导入时如需切换发电方式，切换后再计算。返回 true 表示已处理。 */
  activateSharedMode: (input: CalcParams, mode?: FeedMode) => boolean;
  /** 当前模式这份结果对应的输入；从没算过为 null */
  modeInput: CalcInputSnapshot<CalcParams> | null;
  /** 当前输入快照（供「忽略警告」等判定复用） */
  currentCalcInput: CalcInputSnapshot<CalcParams>;
  /** 当前模式的结果是否已与输入不符 */
  paramsDirty: boolean;
  /** 只在首解可见或确认无解时提交本轮输入，取消和超时不改旧解的归属。 */
  recordCalcInput: (nextParams: CalcParams) => void;
  /** 目标模式没有缓存时由切模式置位，调用方算完后清掉 */
  autoCalculatePendingRef: React.MutableRefObject<boolean>;
  /** 当前发电方式（同步值，供事件回调读取） */
  feedModeRef: React.MutableRefObject<FeedMode>;
  /** 各模式的结果快照，供「还原参数」取回旧结果 */
  modeSnapshotRef: React.MutableRefObject<Map<FeedMode, ModeSnapshot>>;
}

export function useFeedModeState({
  params,
  solver,
  initialIsUrlSession,
  initialSharedFeedMode,
  onDirtyOverlay,
}: UseFeedModeStateOptions): FeedModeState {
  const feedModeRef = useRef<FeedMode>("oscillate");
  const [feedMode, setFeedModeState] = useState<FeedMode>(() => {
    if (initialIsUrlSession) {
      const sharedMode = resolveSharedMode(params, initialSharedFeedMode);
      if (sharedMode) return sharedMode;
    }
    if (typeof window === "undefined") return "oscillate";
    // 旧版本可能存在 "ratio"：由 resolveInitialFeedMode 统一回落
    try {
      return resolveInitialFeedMode(
        window.localStorage.getItem(FEED_MODE_STORAGE_KEY),
      );
    } catch {
      return "oscillate";
    }
  });
  feedModeRef.current = feedMode;

  /** 各发电方式「这份结果是按哪组输入算的」 */
  const [computedInputs, setComputedInputs] = useState<
    Partial<Record<FeedMode, CalcInputSnapshot<CalcParams>>>
  >({});
  const currentCalcInput = useMemo(() => takeCalcInput(params), [params]);

  /** 模式结果快照：切走时保存，切回时还原；只存内存，不落盘 */
  const modeSnapshotRef = useRef<Map<FeedMode, ModeSnapshot>>(new Map());
  /** 目标模式没有快照时才自动计算 */
  const autoCalculatePendingRef = useRef(false);

  const modeInput = computedInputs[feedMode] ?? null;
  const paramsDirty =
    modeInput !== null && !sameCalcInput(currentCalcInput, modeInput);

  const recordCalcInput = useCallback((nextParams: CalcParams) => {
    const snapshot = takeCalcInput(nextParams);
    const mode = feedModeRef.current;
    // 当前结果已更新，之后还原参数不能再拿上一轮切走时的旧结果。
    modeSnapshotRef.current.delete(mode);
    setComputedInputs((prev) => ({
      ...prev,
      [mode]: snapshot,
    }));
  }, []);

  const setFeedMode = useCallback(
    (mode: FeedMode, fromShare = false) => {
      if (feedModeRef.current === mode) return;
      const previous = feedModeRef.current;

      // 先把当前模式的结果存起来，切回来时直接还原。
      // 同时存「这组结果当初是用哪组输入算的」，不是切走那一刻的参数。
      // 切到过期缓存后面板暂时为空，再切走时保留原快照供「还原参数」使用。
      if (solver.solutions.length || !modeSnapshotRef.current.has(previous)) {
        modeSnapshotRef.current.set(previous, {
          solutions: solver.solutions,
          matrix: solver.matrix,
          defaultSelection: solver.defaultSelection,
          selectedIndex: solver.selectedIndex,
          lastDiagnosis: solver.lastDiagnosis,
          lastPoolAdjust: solver.lastPoolAdjust,
          input: computedInputs[previous] ?? null,
        });
      }

      // 导入发生在 setParams 同一批更新中，此处 currentCalcInput 还是旧存档参数。
      // 等下一次渲染拿到新参数和新模式后再补算，不复用旧结果。
      const cached = fromShare ? undefined : modeSnapshotRef.current.get(mode);
      // 目标模式的结果必须与**当前输入**一致才能还原，否则显示的是按旧输入算的方案
      const outcome = decideModeSwitch(cached, currentCalcInput);
      if (cached && outcome === "restore") {
        solver.setSolutions(cached.solutions);
        solver.setMatrix(cached.matrix);
        solver.setDefaultSelection(cached.defaultSelection);
        solver.setSelectedIndex(cached.selectedIndex);
        solver.setLastDiagnosis(cached.lastDiagnosis);
        solver.setLastPoolAdjust(cached.lastPoolAdjust);
        solver.setShowError(false);
        autoCalculatePendingRef.current = false;
      } else {
        // 有旧结果但输入变了：这是「参数已修改」的场合，交给提示决定重算还是还原，
        // 不能闷声拿新参数重算——用户会以为看到的是原来那份结果。
        // 旧快照保留在 map 里：「还原参数」要能把它连同结果一起还原。
        const staleCache = outcome === "stale";
        solver.setSolutions([]);
        solver.setMatrix(null);
        solver.setDefaultSelection(null);
        solver.setSelectedIndex(0);
        solver.setLastDiagnosis(null);
        solver.setLastPoolAdjust(null);
        solver.setShowError(false);
        // 面板这时是空的，不主动提示的话看起来像坏了
        onDirtyOverlay?.(staleCache);
        // 从没算过的模式才自动补算一次
        autoCalculatePendingRef.current = !staleCache;
      }

      feedModeRef.current = mode;
      setFeedModeState(mode);
      if (fromShare) return;
      try {
        window.localStorage.setItem(FEED_MODE_STORAGE_KEY, mode);
      } catch {
        // 隐私模式下写入失败不影响使用
      }
    },
    [
      solver.solutions,
      solver.matrix,
      solver.defaultSelection,
      solver.selectedIndex,
      solver.lastDiagnosis,
      solver.lastPoolAdjust,
      solver.setSolutions,
      solver.setMatrix,
      solver.setDefaultSelection,
      solver.setSelectedIndex,
      solver.setLastDiagnosis,
      solver.setLastPoolAdjust,
      solver.setShowError,
      computedInputs,
      currentCalcInput,
      onDirtyOverlay,
    ],
  );

  const activateSharedMode = useCallback(
    (input: CalcParams, sharedFeedMode?: FeedMode) => {
      const mode = resolveSharedMode(input, sharedFeedMode);
      if (!mode || feedModeRef.current === mode) return false;
      setFeedMode(mode, true);
      return true;
    },
    [setFeedMode],
  );

  return {
    feedMode,
    setFeedMode,
    activateSharedMode,
    modeInput,
    currentCalcInput,
    paramsDirty,
    recordCalcInput,
    autoCalculatePendingRef,
    feedModeRef,
    modeSnapshotRef,
  };
}
