/**
 * 计算入口与自动触发（一句话定位：**"算一次"只在这一个地方发生**）。
 *
 * 为什么单独拆：同一份输入必须只有一条管线——顶栏、侧栏底部、脏状态遮罩、
 * 首屏自动计算、切模式补算，全部走 `runNow`。
 * 历史上这里分叉过一次（遮罩直连底层求解），结果是同一张卡片算出两个数。
 *
 * 顺带收走两条与"什么时候该自动算"有关的规则：
 * 1. 首屏延迟 300ms 后算一次（等 i18n 与首帧布局就位，避免和挂载抢主线程）；
 * 2. 切到没有缓存的模式时补算一次，由 `autoCalculatePendingRef` 置位。
 */

import { useCallback, useEffect, useRef } from "react";
import type { CalcParams } from "../types/calc";
import type { FeedMode } from "../types/feedMode";
import { projectParamsForMode as projectParamsByMode } from "../utils/modePolicy";
import { findAdjustTargetPool } from "../utils/poolAdjustChain";
import { normalizeFactoryRegion } from "../utils/regionLimiter";
import { randomTargetPowerForRegion } from "../utils/targetPowerDefaults";
import type { SolverState } from "./useSolverState";

export interface UseCalculationOptions {
  params: CalcParams;
  setParams: React.Dispatch<React.SetStateAction<CalcParams>>;
  feedMode: FeedMode;
  solver: Pick<SolverState, "runCalculation">;
  /** 记录「这次计算用的是这组输入」；由模式 hook 提供 */
  recordCalcInput: (nextParams: CalcParams) => void;
  /** 切到没有缓存的模式时由模式 hook 置位 */
  autoCalculatePendingRef: React.MutableRefObject<boolean>;
}

export interface CalculationState {
  /** 计算入口：按当前模式投影参数并求解，收到结果时保留投影前的输入。 */
  runNow: () => void;
  calculate: (input: CalcParams) => void;
  /** 随机目标发电量并按新参数重算（按地区取值） */
  randomise: () => void;
  /** 调整提示条「套用到参数」：放宽后的冗余上限 */
  applyMaxWaste: (used: number) => void;
  /** 调整提示条「套用到参数」：降低后的投料速率（降到 0 = 停用该池） */
  applyPoolRate: (toPerMin: number) => void;
  /** 按发电方式投影参数 */
  projectParamsForMode: (source: CalcParams) => CalcParams;
}

export function useCalculation({
  params,
  setParams,
  feedMode,
  solver,
  recordCalcInput,
  autoCalculatePendingRef,
}: UseCalculationOptions): CalculationState {
  const projectParamsForMode = useCallback(
    (source: CalcParams): CalcParams => projectParamsByMode(source, feedMode),
    [feedMode],
  );

  const hasStartedRef = useRef(false);
  const calculate = useCallback(
    (input: CalcParams) => {
      // 二进制稳流是纯函数页面：不进入 worker、不记录求解输入快照
      if (feedMode === "binary") return;
      hasStartedRef.current = true;
      void solver.runCalculation(projectParamsForMode(input), () =>
        recordCalcInput(input),
      );
    },
    [feedMode, projectParamsForMode, recordCalcInput, solver.runCalculation],
  );
  const runNow = useCallback(() => calculate(params), [calculate, params]);
  const randomise = useCallback(() => {
    // 按当前建设地区取随机功率（谷地 4–6kW、武陵 7–13kW，尾数对齐到 5）
    const nextParams = {
      ...params,
      targetPower: randomTargetPowerForRegion(
        normalizeFactoryRegion(params.factoryRegion),
      ),
    };
    setParams(nextParams);
    calculate(nextParams);
  }, [params, setParams, calculate]);

  const applyMaxWaste = useCallback(
    (used: number) => {
      setParams((prev) => ({ ...prev, maxWaste: used }));
    },
    [setParams],
  );

  const applyPoolRate = useCallback(
    (toPerMin: number) => {
      setParams((prev) => {
        const index = findAdjustTargetPool(prev);
        if (index < 0 || !prev.oscPools) return prev;
        const oscPools = prev.oscPools.map((cfg, i) => {
          if (i !== index || !cfg) return cfg;
          return toPerMin > 0
            ? { ...cfg, maxPerMin: toPerMin }
            : { ...cfg, maxPerMin: 0, enabled: false };
        });
        return { ...prev, oscPools };
      });
    },
    [setParams],
  );

  /** 首屏自动计算：只跑一次，延迟 300ms 等首帧与语言包就位 */
  useEffect(() => {
    if (hasStartedRef.current || feedMode === "binary") return;
    // StrictMode 或首帧参数更新会先清理计时器，实际启动计算时才标记已执行。
    const timer = setTimeout(() => {
      if (!hasStartedRef.current) runNow();
    }, 300);
    return () => clearTimeout(timer);
  }, [runNow, feedMode]);

  /** 切到没有缓存的模式时补算一次（由模式 hook 置位，这里消费） */
  useEffect(() => {
    if (!autoCalculatePendingRef.current) return;
    autoCalculatePendingRef.current = false;
    if (feedMode === "binary") return;
    runNow();
  }, [runNow, feedMode, autoCalculatePendingRef]);

  return {
    runNow,
    calculate,
    randomise,
    applyMaxWaste,
    applyPoolRate,
    projectParamsForMode,
  };
}
