/**
 * 周期仿真内核（一句话定位：**给定支路配置，算出一个完整周期里电量、功率与燃烧状态怎么走**）。
 *
 * 从 FactoryDesigner 拆出来的第一块：它不依赖求解器的任何状态，
 * 只吃"目标功率 / 电池容量 / 支路配置"，吐"周期内的日志与最低电量"，
 * 因此可以独立测试、也能被将来的其他求解策略复用。
 */

import { GAME_CONFIG } from "../../config/game";
import type { Fuel } from "../constants";
import { CONSTANTS, PARAM_LIMITS, POOL_INPUT_BUFFER } from "../constants";
import {
  branchArrivalTimes,
  branchGatePeriodSlots,
  GATE_CYCLE_SLOTS,
  splitPathOfDenominator,
} from "../inputRate";

/** Number of full oscillation periods to run before sampling steady-state behavior */
export const WARMUP_CYCLES = 2;

/**
 * Hard cap on LCM cycle period (seconds). Prevents OOM from huge timeline arrays
 * when sparse high-power fuels yield enormous multi-branch LCMs (EDGE-01).
 */
export const MAX_SIMULATION_DURATION = GAME_CONFIG.solver.maxSimulationDuration;
/**
 * 电量积分安全裕量（W）：每秒从供给中额外扣除，用来吸收脉冲起止取整造成的积分误差。
 * 过渡期曾为 10W；simulateCycle 已改为按真实重叠时长的精确分数积分，裕量设为 0。
 * 保留常量与接入点，便于以后需要时重新打开。
 */
export const POWER_INTEGRATION_MARGIN_W = 0;

/**
 * Theory-stage prune: single-branch feed interval above this (seconds) cannot
 * sustain battery under realistic minBatteryPercent; skip before simulateCycle.
 */
export const MAX_BRANCH_INTERVAL = GAME_CONFIG.solver.maxBranchInterval;

/** Absolute ceiling on timeline sample count (seconds of sim wall-clock). */
export const MAX_TIMELINE_SAMPLES = 4000;

/**
 * 带自定义震荡池时的周期上限（s）。
 * 池余量分支间隔 = 2×分母（如 1/64 → 128s），与系统分支（如 1/45 → 90s）
 * 常常近乎互质，LCM 轻易超过 1200s（lcm(90,128)=5760）。旧上限会把这些
 * 本来可行的格子全部判成 period_too_long，3×3 决策盘只剩个别格子。
 */
export const MAX_POOL_SIMULATION_DURATION = 7200;

/** 池长周期的时间线上限：1 个预热周期 + 1 个检查周期 + 相位偏移余量 */
export const MAX_POOL_TIMELINE_SAMPLES = MAX_POOL_SIMULATION_DURATION * 2 + 600;

export function normalizePhaseOffsetCells(value: unknown): number {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) {
    return 0;
  }
  const rounded = Math.round(numeric);
  return Math.min(
    PARAM_LIMITS.MAX_PHASE_OFFSET_CELLS,
    Math.max(PARAM_LIMITS.MIN_PHASE_OFFSET_CELLS, rounded),
  );
}

export interface SimulatorParams {
  targetPower: number;
  minBatteryPercent: number;
  batteryCapacity: number;
  inputInterval: number;
}

export interface SimulateCycleSuccess {
  phaseCells?: number[];
  autoPhaseReport?: import("../../types/calc").SolutionResult["autoPhaseReport"];
  success: true;
  period: number;
  avgPower: number;
  waste: number;
  variance: number;
  minBattery: number;
  minBatteryPercent: number;
  batteryLog: number[];
  powerLog: number[];
  burnStateLog: number[][];
  preciseBatteryLog: number[];
  precisePowerLog: number[];
  preciseBurnStateLog: number[][];
  /** 每个日志点代表的秒数 = sampleStep（period < 2000 时为 1，否则 ceil(period/500)） */
  logSecondsPerPoint: number;
}

export interface SimulateCycleFailure {
  success: false;
  reason:
    | "period_too_long"
    | "battery_depleted_preheat"
    | "battery_below_min"
    | "pool_buffer_overflow";
  minBattery?: number;
}

export type SimulateCycleResult = SimulateCycleSuccess | SimulateCycleFailure;

/** 诊断独立于求解准入。负值表示理论缺口，电池实际最低为零。 */
export interface PhaseReport {
  startupMinJ: number;
  startupFailure: "battery_depleted_preheat" | null;
  steadyMinJ: number | null;
  steadyFailure: "net_deficit" | "battery_below_min" | null;
}

export class PowerCycleSimulator {
  targetPower: number;
  minBatteryPercent: number;
  batteryCapacity: number;
  inputInterval: number;

  constructor({
    targetPower,
    minBatteryPercent,
    batteryCapacity,
    inputInterval,
  }: SimulatorParams) {
    this.targetPower = targetPower;
    this.minBatteryPercent = minBatteryPercent;
    this.batteryCapacity = batteryCapacity;
    this.inputInterval = inputInterval;
  }

  _gcd(a: number, b: number): number {
    return b === 0 ? a : this._gcd(b, a % b);
  }

  _lcm(a: number, b: number): number {
    if (a === 0 || b === 0) {
      return 0;
    }
    if (!Number.isFinite(a) || !Number.isFinite(b) || a < 0 || b < 0) {
      return Number.POSITIVE_INFINITY;
    }
    const g = this._gcd(a, b);
    // Avoid intermediate overflow: (a/g)*b may exceed Number.MAX_SAFE_INTEGER
    const ag = a / g;
    if (b !== 0 && ag > Number.MAX_SAFE_INTEGER / b) {
      return Number.POSITIVE_INFINITY;
    }
    const result = Math.abs(ag) * b;
    if (!Number.isFinite(result)) {
      return Number.POSITIVE_INFINITY;
    }
    return result;
  }

  _getCyclePeriodFromIntervals(
    intervals: number[],
    maxPeriodSec: number = MAX_SIMULATION_DURATION,
  ): number {
    if (intervals.length === 0) {
      return this.inputInterval;
    }
    // LCM in milliseconds to avoid float drift (e.g. 10/3 s)
    const maxPeriodMs = maxPeriodSec * 1000;
    const toMs = (sec: number) => {
      if (!Number.isFinite(sec) || sec <= 0) return Number.POSITIVE_INFINITY;
      return Math.max(1, Math.round(sec * 1000));
    };
    let periodMs = toMs(intervals[0]);
    if (!Number.isFinite(periodMs) || periodMs > maxPeriodMs) {
      return Number.POSITIVE_INFINITY;
    }
    for (let i = 1; i < intervals.length; i += 1) {
      const next = toMs(intervals[i]);
      if (!Number.isFinite(next) || next > maxPeriodMs) {
        return Number.POSITIVE_INFINITY;
      }
      periodMs = this._lcm(periodMs, next);
      if (!Number.isFinite(periodMs) || periodMs > maxPeriodMs) {
        return Number.POSITIVE_INFINITY;
      }
    }
    return periodMs / 1000;
  }

  _resolveBranchInterval(branch: {
    denominator: number;
    branchInterval?: number;
    localDenominator?: number;
    baseInterval?: number;
  }): number {
    if (
      branch.branchInterval != null &&
      Number.isFinite(branch.branchInterval) &&
      branch.branchInterval > 0
    ) {
      return branch.branchInterval;
    }
    if (
      branch.baseInterval != null &&
      branch.localDenominator != null &&
      Number.isFinite(branch.baseInterval) &&
      branch.baseInterval > 0
    ) {
      return branch.baseInterval * branch.localDenominator;
    }
    return this.inputInterval * branch.denominator;
  }

  /**
   * 限速分支的准入口档位 k（1..4）；不限速 / 满速 / 无法识别返回 null（走均匀到达）。
   * 依次取 limiterK、limiterSpeed/6，最后由 denominator = localD·5/k 反推。
   */
  _resolveLimiterK(branch: {
    denominator: number;
    localDenominator?: number;
    requiresLimiter?: boolean;
    limiterSpeed?: number | null;
    limiterK?: number;
  }): number | null {
    if (!branch.requiresLimiter) return null;
    let k = Number(branch.limiterK);
    if (!(k > 0) && branch.limiterSpeed != null) {
      k = Number(branch.limiterSpeed) / 6;
    }
    if (
      !(k > 0) &&
      branch.localDenominator != null &&
      branch.localDenominator > 0 &&
      branch.denominator > 0
    ) {
      k = (GATE_CYCLE_SLOTS * branch.localDenominator) / branch.denominator;
    }
    const n = Math.round(k);
    if (
      !Number.isFinite(k) ||
      Math.abs(k - n) > 1e-6 ||
      n < 1 ||
      n >= GATE_CYCLE_SLOTS
    ) {
      return null;
    }
    return n;
  }

  /** 限速分支的分流树（2^a·3^b）；拿不到合法本地分母返回 null */
  _resolveLimiterSplitPath(
    branch: { denominator: number; localDenominator?: number },
    k: number,
  ): number[] | null {
    const localD =
      branch.localDenominator != null && branch.localDenominator > 0
        ? branch.localDenominator
        : Math.round((branch.denominator * k) / GATE_CYCLE_SLOTS);
    return splitPathOfDenominator(localD);
  }

  simulateCycle(
    baseConfig: { totalPower: number },
    oscillatingBranches: Array<{
      denominator: number;
      phaseOffsetCells?: number;
      /** 平均间隔（s），仅均值用 */
      branchInterval?: number;
      /** 最大到达间隔（s），见 inputRate.branchMaxInterval；判据归 sim-builder */
      maxBranchInterval?: number;
      localDenominator?: number;
      baseInterval?: number;
      requiresLimiter?: boolean;
      limiterSpeed?: number | null;
      limiterK?: number;
      fuel?: Fuel;
    }>,
    fuel: Fuel,
    options: {
      maxPeriod?: number;
      inspect?: (report: PhaseReport) => void;
      prefillOne?: boolean;
    } = {},
  ): SimulateCycleResult {
    const maxPeriod = options.maxPeriod ?? MAX_SIMULATION_DURATION;
    const branchIntervals = oscillatingBranches.map((b) =>
      this._resolveBranchInterval(b),
    );
    // Early prune: any branch with absurd feed interval → battery physics fail
    for (const iv of branchIntervals) {
      if (!Number.isFinite(iv) || iv <= 0 || iv > MAX_BRANCH_INTERVAL) {
        return { success: false, reason: "period_too_long" };
      }
    }
    // 限速分支（准入口 n-of-5 成串放行）：到达序列的真实周期是
    // 5·lcm(D,n)/n 格 = 10s·lcm(D,n)/n，而不是均值间隔 10D/n；并把 10s 限流周期并入 LCM。
    const limiterKs = oscillatingBranches.map((b) => this._resolveLimiterK(b));
    const splitPaths = oscillatingBranches.map((b, i) => {
      const k = limiterKs[i];
      return k == null ? null : this._resolveLimiterSplitPath(b, k);
    });
    const periodIntervals = branchIntervals.map((iv, i) => {
      const k = limiterKs[i];
      const path = splitPaths[i];
      return k == null || path == null
        ? iv
        : branchGatePeriodSlots(k, path) * CONSTANTS.BELT_INTERVAL;
    });
    if (splitPaths.some((p) => p != null)) {
      periodIntervals.push(GATE_CYCLE_SLOTS * CONSTANTS.BELT_INTERVAL);
    }
    const period = this._getCyclePeriodFromIntervals(
      periodIntervals,
      maxPeriod,
    );
    if (!Number.isFinite(period) || period <= 0 || period > maxPeriod) {
      return { success: false, reason: "period_too_long" };
    }

    // 长周期（仅池 LCM 会走到这里）只预热 1 个周期：满电起步 + 容量钳位，
    // 1 个完整 LCM 周期后电池已进入稳态；再多预热只是成倍增加耗时。
    const isLongPoolPeriod = period > MAX_SIMULATION_DURATION;
    const warmupCycles = isLongPoolPeriod ? 1 : WARMUP_CYCLES;
    const maxPhaseOffset = oscillatingBranches.reduce((maxOffset, branch) => {
      const offsetSeconds =
        normalizePhaseOffsetCells(branch.phaseOffsetCells) *
        CONSTANTS.BELT_INTERVAL;
      return Math.max(maxOffset, offsetSeconds);
    }, 0);
    const warmupDuration = Math.max(
      period * warmupCycles,
      maxPhaseOffset + period,
    );
    const totalDuration = warmupDuration + period;
    const timelineSize = Math.ceil(totalDuration);
    // Hard memory fence: refuse allocation of runaway timelines
    const timelineCap = isLongPoolPeriod
      ? MAX_POOL_TIMELINE_SAMPLES
      : MAX_TIMELINE_SAMPLES;
    if (
      !Number.isFinite(timelineSize) ||
      timelineSize <= 0 ||
      timelineSize > timelineCap
    ) {
      return { success: false, reason: "period_too_long" };
    }

    const powerTimeline = new Array(timelineSize).fill(0);
    const branchBurnTimeline = oscillatingBranches.map(() =>
      new Array(timelineSize).fill(0),
    );

    for (const [branchIndex, branch] of oscillatingBranches.entries()) {
      const inputInterval = branchIntervals[branchIndex];
      if (!Number.isFinite(inputInterval) || inputInterval <= 0) {
        continue;
      }
      const phaseOffsetCells = normalizePhaseOffsetCells(
        branch.phaseOffsetCells,
      );
      const branchStartTime = phaseOffsetCells * CONSTANTS.BELT_INTERVAL;
      let lastBurnEnd = 0;

      const limiterK = limiterKs[branchIndex];
      const splitPath = splitPaths[branchIndex];
      let arrivals: number[];
      if (limiterK != null && splitPath != null) {
        // 限速分支：母带格位先按 n-of-5 放行，再经分流树轮转，逐格推出本支路到达时刻
        arrivals = branchArrivalTimes(
          limiterK,
          splitPath,
          0,
          totalDuration - branchStartTime,
        ).map((dt) => branchStartTime + dt);
      } else {
        // 非限速分支：均匀到达，保持原逻辑（同样的浮点累加）
        arrivals = [];
        for (let t = branchStartTime; t < totalDuration; t += inputInterval) {
          arrivals.push(t);
        }
      }

      // 池入口排队（仍按 burnStart = max(到达, 上一份结束)）：
      //   - 长期：一个周期内到达件数 × 燃烧时长 > 周期 → 排队无限增长，必然堵满；
      //   - 瞬时：queued = 已到达件数 − 已开始燃烧件数（不含正在烧的那份），
      //     只在到达时刻增长，逐到达检查即得峰值；> POOL_INPUT_BUFFER 即堵带。
      // 两者都判方案无效，不静默继续。
      const rateFuel = branch.fuel ?? fuel;
      const arrivalsInCycle = arrivals.filter(
        (a) => a >= warmupDuration - 1e-9 && a < totalDuration - 1e-9,
      ).length;
      if (arrivalsInCycle * rateFuel.burnTime > period + 1e-6) {
        return { success: false, reason: "pool_buffer_overflow" };
      }
      // 诊断假设：每路初始多一颗，进入同一排队器，不计入长期到达率。
      if (options.inspect && options.prefillOne) arrivals.unshift(0);
      const burnStarts: number[] = [];
      let startedCount = 0;
      for (const [arrivalIndex, t] of arrivals.entries()) {
        const branchFuel = branch.fuel ?? fuel;
        const burnStart = Math.max(t, lastBurnEnd);
        const burnEnd = burnStart + branchFuel.burnTime;
        lastBurnEnd = burnEnd;
        burnStarts.push(burnStart);
        while (
          startedCount < burnStarts.length &&
          burnStarts[startedCount] <= t + 1e-9
        ) {
          startedCount += 1;
        }
        if (arrivalIndex + 1 - startedCount > POOL_INPUT_BUFFER) {
          return { success: false, reason: "pool_buffer_overflow" };
        }

        // 精确分数积分：每个 1 秒格子只计入与燃烧区间 [burnStart, burnEnd) 的真实重叠时长，
        // 不再对起止时刻做 floor/ceil 整格计入（旧做法每个脉冲最多多算近 2 秒额定功率）。
        const start = Math.max(0, Math.floor(burnStart));
        const end = Math.min(Math.ceil(burnEnd), timelineSize);
        for (let i = start; i < end; i += 1) {
          const overlap = Math.min(burnEnd, i + 1) - Math.max(burnStart, i);
          if (overlap <= 0) continue;
          powerTimeline[i] += branchFuel.power * overlap;
          // 保存本秒内实际燃烧时长（0..1），分项曲线与总功率共用重叠积分。
          branchBurnTimeline[branchIndex][i] += overlap;
        }
      }
    }

    const checkStart = Math.floor(warmupDuration);
    const checkEnd = Math.floor(totalDuration);
    const cyclePower = powerTimeline.slice(checkStart, checkEnd);

    const minBatteryRequired =
      (this.batteryCapacity * this.minBatteryPercent) / 100;
    if (options.inspect) {
      const step = (charge: number, power: number) =>
        Math.min(
          this.batteryCapacity,
          charge +
            (baseConfig.totalPower +
              power -
              this.targetPower -
              POWER_INTEGRATION_MARGIN_W),
        );
      let charge = this.batteryCapacity;
      let startupMinJ = charge;
      for (let i = 0; i < checkStart; i++) {
        charge = step(charge, powerTimeline[i]);
        startupMinJ = Math.min(startupMinJ, charge);
      }
      // 正净能量周期从满电重放一次后到达周期边界的固定点。再重放一次捕捉跨边界低谷。
      const net = cyclePower.reduce(
        (sum, p) =>
          sum +
          (baseConfig.totalPower +
            p -
            this.targetPower -
            POWER_INTEGRATION_MARGIN_W),
        0,
      );
      charge = this.batteryCapacity;
      for (const power of cyclePower) charge = step(charge, power);
      let minimum = charge;
      for (const power of cyclePower) {
        charge = step(charge, power);
        minimum = Math.min(minimum, charge);
      }
      options.inspect({
        startupMinJ,
        startupFailure: startupMinJ < 0 ? "battery_depleted_preheat" : null,
        steadyMinJ: net < -1e-6 ? null : minimum,
        steadyFailure:
          net < -1e-6
            ? "net_deficit"
            : minimum < minBatteryRequired
              ? "battery_below_min"
              : null,
      });
    }
    let battery = this.batteryCapacity;
    let minBattery = battery;
    const batteryLog: number[] = [];
    const powerLog: number[] = [];
    const burnStateLog = oscillatingBranches.map(() => [] as number[]);
    const preciseBatteryLog: number[] = [];
    const precisePowerLog: number[] = [];
    const preciseBurnStateLog = oscillatingBranches.map(() => [] as number[]);

    for (let t = 0; t < checkStart; t += 1) {
      const supply = baseConfig.totalPower + powerTimeline[t];
      battery += supply - this.targetPower - POWER_INTEGRATION_MARGIN_W;
      if (battery > this.batteryCapacity) {
        battery = this.batteryCapacity;
      }
      if (battery < 0) {
        return { success: false, reason: "battery_depleted_preheat" };
      }
    }

    const sampleStep = period >= 2000 ? Math.ceil(period / 500) : 1;
    for (let t = checkStart; t < checkEnd; t += 1) {
      const supply = baseConfig.totalPower + powerTimeline[t];
      battery += supply - this.targetPower - POWER_INTEGRATION_MARGIN_W;

      if (battery > this.batteryCapacity) {
        battery = this.batteryCapacity;
      }
      if (battery < minBattery) {
        minBattery = battery;
      }

      if (period < 2000 || (t - checkStart) % sampleStep === 0) {
        batteryLog.push(battery);
        powerLog.push(supply);
        for (let i = 0; i < burnStateLog.length; i += 1) {
          burnStateLog[i].push(branchBurnTimeline[i][t]);
        }
      }

      // Cap precise logs: full 1Hz only for short cycles; long cycles reuse sampleStep
      if (period < 2000 || (t - checkStart) % sampleStep === 0) {
        preciseBatteryLog.push(battery);
        precisePowerLog.push(supply);
        for (let i = 0; i < preciseBurnStateLog.length; i += 1) {
          preciseBurnStateLog[i].push(branchBurnTimeline[i][t]);
        }
      }

      if (battery < minBatteryRequired) {
        return {
          success: false,
          reason: "battery_below_min",
          minBattery,
        };
      }
    }

    const avgPower =
      cyclePower.reduce((sum: number, p: number) => sum + p, 0) /
        cyclePower.length +
      baseConfig.totalPower;
    const variance =
      cyclePower.reduce(
        (sum: number, p: number) =>
          sum + (p - (avgPower - baseConfig.totalPower)) ** 2,
        0,
      ) / cyclePower.length;
    const waste = avgPower - this.targetPower;

    return {
      success: true,
      period,
      avgPower,
      waste,
      variance,
      minBattery,
      minBatteryPercent: (minBattery / this.batteryCapacity) * 100,
      batteryLog,
      powerLog,
      burnStateLog,
      preciseBatteryLog,
      precisePowerLog,
      preciseBurnStateLog,
      // 每个日志点代表的秒数（batteryLog/powerLog/precise* 共用同一采样步长）
      logSecondsPerPoint: sampleStep,
    };
  }
}

/**
 * 工厂设计器 - 计算最优发电方案
 */
