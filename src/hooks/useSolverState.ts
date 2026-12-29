/**
 * 求解器状态（一句话定位：**把"算一次方案"用到的全部状态与副作用收进一个 hook**）。
 *
 * 为什么单独拆：这六份结果状态（方案、决策盘、默认选择、选中项、诊断、池调整摘要）
 * 加上 worker 生命周期、超时与渐进式首解，是 App 里最重的一块；
 * 模式缓存与存档都要读它，所以它必须先于这两者独立出来。
 *
 * 行为口径（与拆分前逐字一致）：
 * 1. 每轮计算先结束旧 run（取消）再 terminate 旧 worker，回调里用 worker 引用做代次校验；
 * 2. 首批数据先展示再收加载遮罩，不能让遮罩挡住已经算出来的方案；
 * 3. 取消不算"没有解"，超时只提示不清空上一次的有效结果；
 * 4. 只有完成或不可恢复的错误才进入清空兜底。
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { useI18n } from "../i18n";
import type { CalcParams, SolutionResult } from "../types/calc";
import type { DecisionMatrixGrid, MatrixSelection } from "../types/matrix";
import { buildCandidateSignature } from "../utils/candidateSignature";
import type {
  PoolAdjustSummary,
  WorkerResponse,
} from "../utils/factoryDesigner.worker";
import {
  type DiagnosisResult,
  diagnoseNoSolution,
} from "../utils/failureDiagnose";
import { POOL_ADJUST_BUDGET_MS } from "../utils/poolAdjustLimits";
import { choosePreferredSolution } from "../utils/poolPreference";
import {
  createProgressiveRunClient,
  ProgressiveClientError,
  type ProgressiveRunSnapshot,
} from "../utils/progressiveRunClient";
import { reportError } from "../utils/reportError";
import {
  isSolveCancelledError,
  isSolveTimeoutError,
  runWithSolveTimeout,
  SOLVE_TIMEOUT_MS,
  type SolveRun,
} from "../utils/solveTimeout";

/** 只在收到的候选中定位手选，避免沿用旧下标或已被替换的格子。 */
export function resolveProgressiveSelection(
  params: CalcParams,
  view: Pick<
    ProgressiveRunSnapshot,
    "solutions" | "defaultSelection" | "matrix" | "selectedIndex"
  >,
  manual: string | null,
) {
  const { solutions, defaultSelection, matrix } = view;
  if (manual !== null) {
    const index = solutions.findIndex(
      (solution) => buildCandidateSignature(solution) === manual,
    );
    if (index >= 0) return { index, expired: false };
  }
  const preferred = choosePreferredSolution(params, solutions);
  const initial = defaultSelection
    ? matrix[defaultSelection.row]?.[defaultSelection.col]
    : null;
  const fallback = preferred ?? (manual !== null ? initial : null);
  const index = fallback ? solutions.indexOf(fallback) : view.selectedIndex;
  return {
    index: solutions[index] ? index : 0,
    expired: manual !== null && solutions.length > 0,
  };
}

export interface UseSolverStateOptions {
  params: CalcParams;
  /** 首批结果到达时触发；App 用它收起「参数已修改」遮罩 */
  onFirstResult?: () => void;
}

export interface SolverState {
  solutions: SolutionResult[];
  matrix: DecisionMatrixGrid | null;
  defaultSelection: MatrixSelection | null;
  selectedIndex: number;
  lastDiagnosis: DiagnosisResult | null;
  lastPoolAdjust: PoolAdjustSummary | null;
  isLoading: boolean;
  isRefining: boolean;
  selectionExpired: boolean;
  showError: boolean;

  setSolutions: (next: SolutionResult[]) => void;
  setMatrix: (next: DecisionMatrixGrid | null) => void;
  setDefaultSelection: (next: MatrixSelection | null) => void;
  setSelectedIndex: (next: number) => void;
  setLastDiagnosis: (next: DiagnosisResult | null) => void;
  setLastPoolAdjust: (next: PoolAdjustSummary | null) => void;
  setShowError: (next: boolean) => void;

  /** 用户点选某个方案：同时把"自动优先"关掉，避免后续结果又跳回推荐项 */
  selectSolution: (index: number) => void;
  /** 首解或确定无解时才提交输入，保留旧解的超时和取消不触发。 */
  runCalculation: (
    overrideParams?: CalcParams | null,
    onAccepted?: () => void,
  ) => Promise<void>;
}

export function useSolverState({
  params,
  onFirstResult,
}: UseSolverStateOptions): SolverState {
  const { t } = useI18n();

  const [solutions, setSolutions] = useState<SolutionResult[]>([]);
  const [matrix, setMatrix] = useState<DecisionMatrixGrid | null>(null);
  const [defaultSelection, setDefaultSelection] =
    useState<MatrixSelection | null>(null);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [lastDiagnosis, setLastDiagnosis] = useState<DiagnosisResult | null>(
    null,
  );
  const [lastPoolAdjust, setLastPoolAdjust] =
    useState<PoolAdjustSummary | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [showError, setShowError] = useState(false);

  const selectedIndexRef = useRef(0);
  const manualRef = useRef<string | null>(null);
  const [selectionExpired, setSelectionExpired] = useState(false);
  const [isRefining, setIsRefining] = useState(false);
  const workerRef = useRef<Worker | null>(null);
  const solveRunRef = useRef<SolveRun<unknown> | null>(null);

  /** 首批结果到达时的外部回调放到 ref 里，避免它进入 runCalculation 的依赖 */
  const onFirstResultRef = useRef(onFirstResult);
  onFirstResultRef.current = onFirstResult;

  const selectSolution = useCallback(
    (index: number) => {
      const solution = solutions[index];
      if (!solution) return;
      manualRef.current = buildCandidateSignature(solution);
      setSelectionExpired(false);
      selectedIndexRef.current = index;
      setSelectedIndex(index);
    },
    [solutions],
  );

  const cancelCurrent = useCallback(() => {
    const worker = workerRef.current;
    workerRef.current = null;
    solveRunRef.current?.cancel();
    solveRunRef.current = null;
    worker?.terminate();
  }, []);

  // 模式切换即使只还原缓存、不启动下一轮，也要撤销原模式的计算。
  const restoreSolutions = useCallback(
    (next: SolutionResult[]) => {
      cancelCurrent();
      manualRef.current = null;
      setSelectionExpired(false);
      setIsLoading(false);
      setIsRefining(false);
      setSolutions(next);
    },
    [cancelCurrent],
  );

  const restoreIndex = useCallback((index: number) => {
    selectedIndexRef.current = index;
    setSelectedIndex(index);
  }, []);

  const runCalculation = useCallback(
    async (
      overrideParams: CalcParams | null = null,
      onAccepted?: () => void,
    ) => {
      setIsLoading(true);
      setShowError(false);

      const calcParams = overrideParams || params;
      setSelectionExpired(false);
      setIsRefining(false);

      // 先结束旧 promise（SolveCancelledError），再 terminate 旧 worker
      cancelCurrent();

      let worker: Worker;
      try {
        worker = new Worker(
          new URL("../utils/factoryDesigner.worker.ts", import.meta.url),
          { type: "module" },
        );
      } catch (error) {
        reportError("worker-start", error);
        setIsLoading(false);
        setLastDiagnosis(null);
        setLastPoolAdjust(null);
        setShowError(true);
        return;
      }
      workerRef.current = worker;

      try {
        const client = createProgressiveRunClient();
        let hasShownFirst = false;
        const present = (view: ProgressiveRunSnapshot, isFirst: boolean) => {
          const choice = resolveProgressiveSelection(
            calcParams,
            view,
            manualRef.current,
          );
          if (choice.expired) {
            setSelectionExpired(true);
            manualRef.current = null;
          }
          selectedIndexRef.current = choice.index;
          setSelectedIndex(choice.index);
          setSolutions(view.solutions);
          setMatrix(view.matrix);
          setDefaultSelection(view.defaultSelection);
          if (isFirst) {
            setLastDiagnosis(null);
            setLastPoolAdjust(view.poolAdjust ?? null);
            setShowError(false);
            onAccepted?.();
            onFirstResultRef.current?.();
          }
          // 首批数据先可见，不能让加载遮罩挡住它；总 promise 和计时器尚未结束。
          setIsLoading(false);
        };
        const run = runWithSolveTimeout<ProgressiveRunSnapshot | null>(
          (resolve, reject) => {
            worker.onmessage = (event: MessageEvent<WorkerResponse>) => {
              // 每次事件都验证 worker 所有权。新 worker 本身就是本轮请求代次。
              if (workerRef.current !== worker) return;
              try {
                const receipt = client.receive(
                  event.data,
                  selectedIndexRef.current,
                );
                if (receipt.kind === "unchanged") return;
                const view = receipt.snapshot;
                if (view && view.solutions.length > 0) {
                  const isFirst = !hasShownFirst;
                  hasShownFirst = true;
                  setIsRefining(receipt.kind !== "complete");
                  present(view, isFirst);
                }
                // 只有完成/可恢复错误可以结清；first_result 不在这里 resolve。
                if (receipt.kind === "complete") resolve(view);
              } catch (error) {
                reject(error);
              }
            };
            worker.onerror = (error) => {
              if (workerRef.current !== worker) return;
              reject(new Error(error.message || "Worker error"));
            };
            worker.postMessage({
              type: "solve",
              params: calcParams,
              progressive: true,
            });
          },
          {
            timeoutMs: SOLVE_TIMEOUT_MS,
            // 超时：立刻停掉 worker，promise 随后以 SolveTimeoutError 结束，finally 照常执行
            onTimeout: () => worker.terminate(),
          },
        );
        solveRunRef.current = run as SolveRun<unknown>;
        const payload = await run.promise;
        if (workerRef.current !== worker) return;
        setIsLoading(false);

        if (payload?.reason === "cancelled") {
          // 已取消不是"没有找到解"；保留用户已有的有效数据。
          return;
        }
        // 旧 worker 的首轮超时只在 poolAdjust.outcome 中标记。
        if (
          payload?.solutions.length === 0 &&
          (payload.reason === "deadline" ||
            payload.poolAdjust?.outcome === "timeout")
        ) {
          setLastPoolAdjust(payload.poolAdjust ?? null);
          setLastDiagnosis({
            title: t("solveTimeoutTitle"),
            primaryHint: t("diagSolveTimeout", {
              seconds: Math.round(POOL_ADJUST_BUDGET_MS / 1000),
            }),
            secondaryHints: [],
          });
          setShowError(true);
          return;
        }
        if (!payload || payload.solutions.length === 0) {
          const diagnosis = diagnoseNoSolution(
            calcParams,
            t,
            payload?.poolPrecheck ?? null,
            payload?.poolAdjust?.error,
          );
          setLastDiagnosis(diagnosis);
          setLastPoolAdjust(payload?.poolAdjust ?? null);
          setShowError(true);
          onAccepted?.();
          manualRef.current = null;
          setSolutions([]);
          setMatrix(payload?.matrix ?? null);
          setDefaultSelection(payload?.defaultSelection ?? null);
          selectedIndexRef.current = 0;
          setSelectedIndex(0);
          return;
        }

        if (payload.error) {
          // 扩展失败时留下已到首解，不能再进入会清空它的初始错误兜底。
          reportError("progressive", payload.error);
        }
        // 每批已接受数据已在 onmessage 中展示；不要为了 summary 再覆盖用户选择。
      } catch (error) {
        if (workerRef.current !== worker || isSolveCancelledError(error)) {
          // 被新一轮取代：状态由新一轮负责，这里什么都不动
          return;
        }
        if (isSolveTimeoutError(error)) {
          // 超时只提示，不清空上一次的有效结果
          reportError("solve-timeout", error);
          setIsLoading(false);
          setLastPoolAdjust(null);
          setLastDiagnosis({
            title: t("solveTimeoutTitle"),
            primaryHint: t("diagSolveTimeout", {
              seconds: Math.round(error.timeoutMs / 1000),
            }),
            secondaryHints: [],
          });
          setShowError(true);
          return;
        }
        if (error instanceof ProgressiveClientError && error.recoverable) {
          // 首解或后续增量已通过校验，扩展错误不再返回清空解的通用路径。
          reportError("progressive-rejected", error);
          setIsLoading(false);
          return;
        }
        reportError("solve", error);
        setIsLoading(false);
        setLastDiagnosis(null);
        setLastPoolAdjust(null);
        setShowError(true);
        setSolutions([]);
        manualRef.current = null;
        setMatrix(null);
        setDefaultSelection(null);
      } finally {
        worker.terminate();
        if (workerRef.current === worker) {
          setIsRefining(false);
          workerRef.current = null;
        }
        if (workerRef.current === null && solveRunRef.current?.isSettled()) {
          solveRunRef.current = null;
        }
      }
    },
    [cancelCurrent, params, t],
  );

  // 卸载：取消进行中的查询并停掉 worker，避免离开页面后还在写状态
  useEffect(() => cancelCurrent, [cancelCurrent]);

  return {
    solutions,
    matrix,
    defaultSelection,
    selectedIndex,
    lastDiagnosis,
    lastPoolAdjust,
    isLoading,
    isRefining,
    selectionExpired,
    showError,
    setSolutions: restoreSolutions,
    setMatrix,
    setDefaultSelection,
    setSelectedIndex: restoreIndex,
    setLastDiagnosis,
    setLastPoolAdjust,
    setShowError,
    selectSolution,
    runCalculation,
  };
}
