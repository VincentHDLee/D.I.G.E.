/**
 * 方案输出的组装（一句话定位：**把内部候选变成界面、分享与蓝图都认的那份 SolutionResult**）。
 *
 * 从 FactoryDesigner 拆出来的第二块：它只做"数据整形"——
 * 汇总燃料消耗、物料 BOM、常驻拆分、池拆分，并算出展示用的平均值；
 * 不参与搜索、不持有状态，因此可以单独测，也不会把求解器绑在展示字段上。
 */

import type {
  BasePowerDetails,
  OscillatingBranch,
  SolutionResult,
  UnifiedFuelBOMItem,
} from "../../types/calc";
import { type Fuel, resolveFuel } from "../constants";
import { resolveMeanBranchInterval } from "../inputRate";

export interface OscillatingSolutionInput {
  autoPhaseReport?: SolutionResult["autoPhaseReport"];
  branches: Array<{
    denominator: number;
    phaseOffsetCells?: number;
    power?: number;
    blueprint?: (Record<string, unknown> | null)[][];
    limiterSpeed?: number | null;
    requiresLimiter?: boolean;
    localDenominator?: number;
    branchInterval?: number;
    splitterCount?: { split2: number; split3: number; total: number };
    description?: string;
    fuelId?: string;
    fuel?: Fuel;
  }>;
  fuel: Fuel;
  isPrimary: boolean;
  isMixed?: boolean;
  avgPower: number;
  waste: number;
  variance: number;
  period: number;
  minBattery: number;
  minBatteryPercent: number;
  branchCount: number;
  totalSplitters: number;
  batteryLog: number[];
  powerLog: number[];
  burnStateLog: number[][];
  preciseBatteryLog: number[];
  precisePowerLog: number[];
  preciseBurnStateLog: number[][];
  /** 每个日志点代表的秒数（来自仿真 sampleStep） */
  logSecondsPerPoint?: number;
}

export interface BuildSolutionOutputParams {
  baseConfig: { totalPower: number; generators: number; belts: number };
  primaryFuel: Fuel;
  targetPower: number;
  inputInterval: number;
  inputSourceId: string;
  rateLimitPerMin?: number | null;
  isRateLimited?: boolean;
  excludeBelt: boolean;
  batteryCapacity: number;
  baseFuelPerSec: number;
  solution: OscillatingSolutionInput | null;
  oscillatingFuelPerSec: number;
  baseDetails?: BasePowerDetails;
  fuelBOM?: UnifiedFuelBOMItem[];
}

export function buildUnifiedBOM(
  baseDetails: BasePowerDetails,
  oscFuel: Fuel | null,
  oscRatePerSec: number,
  primaryFuel: Fuel,
  secondaryFuel: Fuel | null | undefined,
  fuelOverrides?: Record<string, { power?: number; burnTime?: number }>,
  /** 震荡侧平均功率 (W)，用于估算「若满载供同样功率」所需台数 */
  oscAvgPower: number = 0,
  /** 可选：按分支拆分震荡消耗（混合燃料） */
  oscBranches?: Array<{
    fuelId?: string;
    power?: number;
    branchInterval?: number;
    localDenominator?: number;
    denominator?: number;
    limiterSpeed?: number | null;
    requiresLimiter?: boolean;
  }> | null,
  /** 母带间隔，用于 branchInterval fallback */
  inputIntervalForBom: number = 2,
  /** 自定义震荡热能池：按燃料汇总的满速带与余量震荡 */
  poolStats?: Map<
    string,
    {
      bandCount: number;
      bandWatt: number;
      oscRatePerMin: number;
      oscWatt: number;
    }
  >,
): UnifiedFuelBOMItem[] {
  const fuelIdSet = new Set<string>();
  fuelIdSet.add(primaryFuel.id);
  if (secondaryFuel && secondaryFuel.id !== "none") {
    fuelIdSet.add(secondaryFuel.id);
  }
  for (const line of baseDetails.manualLines) {
    fuelIdSet.add(line.fuel.id);
  }
  if (oscFuel) fuelIdSet.add(oscFuel.id);
  if (oscBranches) {
    for (const b of oscBranches) {
      if (b.fuelId) fuelIdSet.add(b.fuelId);
    }
  }
  if (poolStats) {
    for (const fuelId of poolStats.keys()) fuelIdSet.add(fuelId);
  }

  // 按燃料聚合震荡速率与功率
  const oscRateByFuel = new Map<string, number>();
  const oscPowerByFuel = new Map<string, number>();
  if (oscBranches && oscBranches.length > 0) {
    for (const branch of oscBranches) {
      const fid = branch.fuelId || oscFuel?.id;
      if (!fid) continue;
      // 缺 branchInterval 时按支路有效母带间隔 × localD 兜底（限流分支用 60/limiterSpeed），缺字段抛错
      const bi = resolveMeanBranchInterval(branch, inputIntervalForBom);
      if (bi === Infinity || bi <= 0 || !Number.isFinite(bi)) continue;
      const ratePerSec = 1 / bi;
      oscRateByFuel.set(fid, (oscRateByFuel.get(fid) || 0) + ratePerSec);
      oscPowerByFuel.set(
        fid,
        (oscPowerByFuel.get(fid) || 0) + (branch.power ?? 0),
      );
    }
  } else if (oscFuel && oscRatePerSec > 0) {
    oscRateByFuel.set(oscFuel.id, oscRatePerSec);
    oscPowerByFuel.set(oscFuel.id, oscAvgPower > 0 ? oscAvgPower : 0);
  }

  const bomList: UnifiedFuelBOMItem[] = [];

  for (const fuelId of fuelIdSet) {
    const fuel = resolveFuel(fuelId, fuelOverrides);
    if (!fuel || !fuel.burnTime || fuel.burnTime <= 0) continue;

    let baseCount = 0;
    for (const line of baseDetails.manualLines) {
      if (line.fuel.id === fuelId) baseCount += line.count;
    }
    if (baseDetails.autoBaseFuel?.id === fuelId) {
      baseCount += baseDetails.autoBaseCount;
    }

    const fullLoadRatePerMin = 60 / fuel.burnTime;
    const baseRatePerMin = baseCount * fullLoadRatePerMin;

    let oscRatePerMin = 0;
    let oscGenCount = 0;
    const fuelOscRateSec = oscRateByFuel.get(fuelId) || 0;
    const fuelOscPower = oscPowerByFuel.get(fuelId) || 0;
    if (fuelOscRateSec > 0) {
      oscRatePerMin = fuelOscRateSec * 60;
      // 与旧 FuelConsumptionTable 一致：按震荡功率估算满载台数（ceil），
      // 不可用 round(rate*burnTime)——低速震荡会变成 0，导致「每天节省」恒为 0。
      const powerForGens =
        fuelOscPower > 0 && Number.isFinite(fuelOscPower)
          ? fuelOscPower
          : fuelOscRateSec * fuel.burnTime * fuel.power;
      if (powerForGens > 0 && fuel.power > 0) {
        oscGenCount = Math.max(1, Math.ceil(powerForGens / fuel.power));
      }
    }

    // 自定义震荡热能池：满速带按满载计入产能（不省料），余量震荡按震荡计入
    const pool = poolStats?.get(fuelId);
    const poolBandCount = pool?.bandCount ?? 0;
    const poolOscRatePerMin = pool?.oscRatePerMin ?? 0;
    let poolOscGenCount = 0;
    if (poolOscRatePerMin > 0 && fuel.power > 0) {
      const poolOscPower = pool?.oscWatt ?? 0;
      poolOscGenCount = Math.max(
        1,
        Math.ceil(
          (poolOscPower > 0 ? poolOscPower : poolOscRatePerMin * fuel.power) /
            fuel.power,
        ),
      );
    }

    const totalRatePerMin =
      baseRatePerMin +
      oscRatePerMin +
      poolBandCount * fullLoadRatePerMin +
      poolOscRatePerMin;
    const totalRatePerHour = totalRatePerMin * 60;
    const totalRatePerDay = totalRatePerMin * 1440;

    // 对照：常驻满载 + 震荡若改为同台数满载供料
    const maxCapacityRatePerMin =
      (baseCount + oscGenCount + poolBandCount + poolOscGenCount) *
      fullLoadRatePerMin;
    const savedRatePerMin = Math.max(
      0,
      maxCapacityRatePerMin - totalRatePerMin,
    );
    const savedRatePerDay = savedRatePerMin * 1440;
    const savedPercent =
      maxCapacityRatePerMin > 0
        ? (savedRatePerMin / maxCapacityRatePerMin) * 100
        : 0;

    if (
      baseCount === 0 &&
      oscRatePerMin <= 0 &&
      poolBandCount === 0 &&
      poolOscRatePerMin <= 0
    ) {
      continue;
    }

    bomList.push({
      fuelId: fuel.id,
      fuelName: fuel.name,
      basePoolCount: baseCount,
      baseRatePerMin,
      poolBandCount,
      poolOscRatePerMin,
      oscGeneratorCount: oscGenCount,
      oscRatePerMin,
      totalRatePerMin,
      totalRatePerHour,
      totalRatePerDay,
      savedRatePerDay,
      savedPercent,
    });
  }

  return bomList;
}

export function buildSolutionOutput({
  baseConfig,
  primaryFuel,
  targetPower,
  inputInterval,
  inputSourceId,
  rateLimitPerMin = null,
  isRateLimited = false,
  excludeBelt,
  batteryCapacity,
  baseFuelPerSec,
  solution,
  oscillatingFuelPerSec,
  baseDetails,
  fuelBOM,
}: BuildSolutionOutputParams): SolutionResult {
  if (!solution) {
    return {
      baseConfig,
      baseFuel: primaryFuel,
      oscillating: null,
      oscillatingFuel: null,
      fuel: primaryFuel,
      isPrimary: true,
      inputInterval,
      inputSourceId,
      rateLimitPerMin,
      isRateLimited,
      excludeBelt: excludeBelt,
      avgPower: baseConfig.totalPower,
      waste: baseConfig.totalPower - targetPower,
      variance: 0,
      period: 0,
      minBattery: batteryCapacity,
      minBatteryPercent: 100,
      branchCount: 0,
      totalSplitters: 0,
      batteryLog: [batteryCapacity, batteryCapacity],
      powerLog: [baseConfig.totalPower, baseConfig.totalPower],
      burnStateLog: [],
      preciseBatteryLog: [batteryCapacity, batteryCapacity],
      precisePowerLog: [baseConfig.totalPower, baseConfig.totalPower],
      preciseBurnStateLog: [],
      fuelConsumption: {
        base: {
          fuel: primaryFuel,
          perSecond: baseFuelPerSec,
          perMinute: baseFuelPerSec * 60,
          perHour: baseFuelPerSec * 3600,
          perDay: baseFuelPerSec * 86400,
        },
        oscillating: {
          fuel: null,
          perSecond: 0,
          perMinute: 0,
          perHour: 0,
          perDay: 0,
        },
      },
      baseDetails,
      fuelBOM,
    };
  }

  const oscillating: OscillatingBranch[] = solution.branches.map((b) => ({
    denominator: b.denominator,
    phaseOffsetCells: b.phaseOffsetCells ?? 0,
    power: b.power ?? 0,
    blueprint: b.blueprint,
    limiterSpeed: b.limiterSpeed ?? null,
    requiresLimiter: Boolean(b.requiresLimiter),
    localDenominator: b.localDenominator,
    branchInterval: b.branchInterval,
    splitterCount: b.splitterCount,
    fuelId: b.fuelId ?? b.fuel?.id ?? solution.fuel.id,
  }));
  return {
    baseConfig,
    baseFuel: primaryFuel,
    oscillating,
    oscillatingFuel: solution.fuel,
    fuel: solution.fuel,
    isPrimary: solution.isPrimary,
    isMixed: Boolean(solution.isMixed),
    inputInterval,
    inputSourceId,
    rateLimitPerMin,
    isRateLimited,
    excludeBelt: excludeBelt,
    avgPower: solution.avgPower,
    waste: solution.waste,
    variance: solution.variance,
    ...(solution.autoPhaseReport && {
      autoPhaseReport: solution.autoPhaseReport,
    }),
    period: solution.period,
    minBattery: solution.minBattery,
    minBatteryPercent: solution.minBatteryPercent,
    branchCount: solution.branchCount,
    totalSplitters: solution.totalSplitters,
    batteryLog: solution.batteryLog,
    powerLog: solution.powerLog,
    burnStateLog: solution.burnStateLog,
    preciseBatteryLog: solution.preciseBatteryLog,
    precisePowerLog: solution.precisePowerLog,
    preciseBurnStateLog: solution.preciseBurnStateLog,
    logSecondsPerPoint: solution.logSecondsPerPoint,
    fuelConsumption: {
      base: {
        fuel: primaryFuel,
        perSecond: baseFuelPerSec,
        perMinute: baseFuelPerSec * 60,
        perHour: baseFuelPerSec * 3600,
        perDay: baseFuelPerSec * 86400,
      },
      oscillating: {
        fuel: solution.fuel,
        perSecond: oscillatingFuelPerSec,
        perMinute: oscillatingFuelPerSec * 60,
        perHour: oscillatingFuelPerSec * 3600,
        perDay: oscillatingFuelPerSec * 86400,
      },
    },
    baseDetails,
    fuelBOM,
  };
}
