/**
 * 求解器状态（一句话定位：**把"算一次方案"用到的全部状态与副作用收进一个 hook**）。
 *
 * 为什么单独拆：这六份结果状态（方案、决策盘、默认选择、选中项、诊断、池调整摘要）
 * 加上 worker 生命周期、8 秒超时、渐进式首解，是 App 里最重的一块；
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
import type {
  PoolAdjustSummary,
  WorkerResponse,
} from "../utils/factoryDesigner.worker";
import {
  type DiagnosisResult,
  diagnoseNoSolution,
} from "../utils/failureDiagnose";
import {
  choosePreferredSolution,
  hasPreferredPoolIntent,
} from "../utils/poolPreference";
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
  /** 跑一次求解；`overrideParams` 用于"改参数后立刻按新参数算" */
  runCalculation: (overrideParams?: CalcParams | null) => Promise<void>;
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
  const autoPreferredRef = useRef(false);
  const workerRef = useRef<Worker | null>(null);
  const solveRunRef = useRef<SolveRun<unknown> | null>(null);

  /** 首批结果到达时的外部回调放到 ref 里，避免它进入 runCalculation 的依赖 */
  const onFirstResultRef = useRef(onFirstResult);
  onFirstResultRef.current = onFirstResult;

  const selectSolution = useCallback((index: number) => {
    autoPreferredRef.current = false;
    selectedIndexRef.current = index;
    setSelectedIndex(index);
  }, []);

  const runCalculation = useCallback(
    async (overrideParams: CalcParams | null = null) => {
      setIsLoading(true);
      setShowError(false);

      const calcParams = overrideParams || params;
      autoPreferredRef.current = hasPreferredPoolIntent(calcParams);

      // 先结束旧 promise（SolveCancelledError），再 terminate 旧 worker
      solveRunRef.current?.cancel();
      workerRef.current?.terminate();

      const worker = new Worker(
        new URL("../utils/factoryDesigner.worker.ts", import.meta.url),
        {
          type: "module",
        },
      );
      workerRef.current = worker;

      try {
        const client = createProgressiveRunClient();
        let hasShownFirst = false;
        const present = (view: ProgressiveRunSnapshot, isFirst: boolean) => {
          const preferred = autoPreferredRef.current
            ? choosePreferredSolution(calcParams, view.solutions)
            : undefined;
          const preferredIndex = preferred
            ? view.solutions.indexOf(preferred)
            : -1;
          selectedIndexRef.current =
            preferredIndex >= 0 ? preferredIndex : view.selectedIndex;
          setSelectedIndex(selectedIndexRef.current);
          setSolutions(view.solutions);
          setMatrix(view.matrix);
          setDefaultSelection(view.defaultSelection);
          if (isFirst) {
            setLastDiagnosis(null);
            setLastPoolAdjust(view.poolAdjust ?? null);
            setShowError(false);
            // 脏状态不在这里清：它在**发起**计算时由输入快照决定，
            // 这样 0 解 / 超时 / 取消也不会留下假脏提示。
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
        if (payload?.reason === "deadline" && payload.solutions.length === 0) {
          setLastDiagnosis({
            title: t("solveTimeoutTitle"),
            primaryHint: t("diagSolveTimeout", {
              seconds: Math.round(SOLVE_TIMEOUT_MS / 1000),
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
        if (isSolveCancelledError(error)) {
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
        setMatrix(null);
        setDefaultSelection(null);
      } finally {
        worker.terminate();
        if (workerRef.current === worker) {
          workerRef.current = null;
        }
        if (workerRef.current === null && solveRunRef.current?.isSettled()) {
          solveRunRef.current = null;
        }
      }
    },
    [params, t],
  );

  // 卸载：取消进行中的查询并停掉 worker，避免离开页面后还在写状态
  useEffect(() => {
    return () => {
      solveRunRef.current?.cancel();
      workerRef.current?.terminate();
    };
  }, []);

  return {
    solutions,
    matrix,
    defaultSelection,
    selectedIndex,
    lastDiagnosis,
    lastPoolAdjust,
    isLoading,
    showError,
    setSolutions,
    setMatrix,
    setDefaultSelection,
    setSelectedIndex,
    setLastDiagnosis,
    setLastPoolAdjust,
    setShowError,
    selectSolution,
    runCalculation,
  };
}
