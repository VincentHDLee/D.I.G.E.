/**
 * 分投（A 路径）求解。
 *
 * 思路：比例要求各燃料共用同一个「单位份额投料速率」k。
 * 于是把问题降成一维：在 k 上取候选，每个 k 为各燃料挑最近的若干可达速率，
 * 组成候选后用「供给 → 功率窗 → 支路数 → 纹波」四道门槛过滤。
 *
 * 两个关键设计：
 * 1. **按支路预算分轮**：先用「每燃料 1 条支路」搜（33 个候选），再放宽到 2 条、3 条。
 *    否则多支路集合极其密集，最近邻会全部挤在目标值附近，
 *    反而漏掉「刻意取远一点」的解（如 16:15）。
 * 2. **允许容差内的比例偏差**：严格等式会把 16:15 这类优质微调解排除，
 *    与用户实际取舍不符。容差由调用方给，默认 10%。
 */
import { FUEL_SUPPLY, isGateRestricted } from "../../config/batterySupply";
import { GAME_CONFIG } from "../../config/game";
import {
  isRatePoolReproducible,
  poolReproducibleRatePerMin,
} from "./poolGateOptions";
import { buildRateOptions, type RateOption } from "./rateLattice";
import {
  aggregateRippleJ,
  type FuelPhysics,
  lanesAboveFloor,
  physicsOf,
  usableJoules,
} from "./ripple";
import { evaluateSupply } from "./supply";
import { classifyLight } from "./trafficLight";
import type {
  FeedFailureReason,
  FeedPlan,
  LanePlan,
  RatioRequest,
  RatioSolution,
  RatioWarning,
} from "./types";

const BASE_POWER = GAME_CONFIG.grid.basePower;
const DEFAULT_WINDOW = 1200;
const DEFAULT_MAX_LANES = 4;
const DEFAULT_TOLERANCE_PCT = 10;
const MAX_PLANS = 30;
/** 每个燃料每轮取目标速率附近多少个候选参与组合 */
const NEIGHBOURS = 4;

function gcd(a: number, b: number): number {
  let x = Math.abs(a);
  let y = Math.abs(b);
  while (y > 0) {
    const t = x % y;
    x = y;
    y = t;
  }
  return x === 0 ? 1 : x;
}

interface FuelDef {
  fuelId: string;
  share: number;
  physics: FuelPhysics;
  oreCost: number;
  gatedAllowed: boolean;
}

interface FuelWithOptions extends FuelDef {
  options: RateOption[];
}

/**
 * 取目标速率附近至多 `count` 个可达项。
 *
 * 只取最近一个会漏掉「刻意取远一点」的解：例如 1:1 下高武取 1.25、
 * 中武取 4/3 的组合（16:15，浪费更小），因为对 k=4/3 而言
 * 高武的最近值恰好也是 4/3。
 */
function nearestOptions(
  options: RateOption[],
  target: number,
  count: number,
): RateOption[] {
  if (options.length === 0) return [];
  let lo = 0;
  let hi = options.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (options[mid].ratePerMin < target) lo = mid + 1;
    else hi = mid;
  }
  const nearby: RateOption[] = [];
  for (let i = lo - count; i <= lo + count; i += 1) {
    if (i >= 0 && i < options.length) nearby.push(options[i]);
  }
  nearby.sort(
    (a, b) => Math.abs(a.ratePerMin - target) - Math.abs(b.ratePerMin - target),
  );
  return nearby.slice(0, count);
}

/** 对每燃料的候选做笛卡尔积 */
function combine<T>(groups: T[][]): T[][] {
  let acc: T[][] = [[]];
  for (const group of groups) {
    const next: T[][] = [];
    for (const prefix of acc) {
      for (const item of group) next.push([...prefix, item]);
    }
    acc = next;
  }
  return acc;
}

/** 比值偏差：两两比较 k_i/k_j，取最大百分比 */
export function ratioDeviationPct(kValues: number[]): number {
  let max = 0;
  for (let i = 0; i < kValues.length; i += 1) {
    for (let j = i + 1; j < kValues.length; j += 1) {
      const a = kValues[i];
      const b = kValues[j];
      if (!(a > 0) || !(b > 0)) continue;
      // 必须对称：|a/b−1| 与 |b/a−1| 不相等，按顺序取会低估偏差
      const d = Math.abs(Math.max(a, b) / Math.min(a, b) - 1) * 100;
      if (d > max) max = d;
    }
  }
  return max;
}

function planSignature(lanes: LanePlan[]): string {
  return lanes
    .map((l) => `${l.fuelId}:${l.ratePerMin.toFixed(4)}`)
    .sort()
    .join("|");
}

/**
 * 估算跨区功率占比：把进口矿按方案里最省的燃料折算成功率份额。
 * 上界估计，仅用于灯色判定，不参与功率计算。
 */
function estimateImportPowerShare(
  importOrePerMin: number,
  fuels: FuelDef[],
  targetPowerW: number,
): number {
  if (!(importOrePerMin > 0) || !(targetPowerW > 0)) return 0;
  let best = 0;
  for (const fuel of fuels) {
    if (fuel.oreCost <= 0) continue;
    const items = importOrePerMin / fuel.oreCost;
    const watt = (items * fuel.physics.energyJ) / 60;
    if (watt > best) best = watt;
  }
  return (best / targetPowerW) * 100;
}

/**
 * 准入口的双重校验：
 * 1. **前端开关**：`excludeItemGateLimiter` 为真时一律不允许；
 * 2. **地区规则**：谷地不允许给武陵电池上准入口。
 * 两者都放行才可用——任一否决即视为不可用，并把冲突回传给调用方。
 */
function gateAllowedForFuel(
  region: RatioRequest["region"],
  fuelId: string,
  gateExcluded: boolean,
): boolean {
  if (gateExcluded) return false;
  return region === "wuling" ? true : !isGateRestricted(fuelId);
}

/** 收集准入口相关告警，供界面提示"你要的能力没被用上" */
function collectGateWarnings(
  region: RatioRequest["region"],
  fuelIds: string[],
  gateExcluded: boolean,
): RatioWarning[] {
  const warnings: RatioWarning[] = [];
  if (gateExcluded && fuelIds.length > 0) {
    warnings.push({ code: "gate-disabled-by-switch", fuelIds: [...fuelIds] });
  }
  if (region !== "wuling") {
    const blocked = fuelIds.filter((id) => isGateRestricted(id));
    if (blocked.length > 0) {
      warnings.push({ code: "gate-region-blocked", fuelIds: blocked });
    }
  }
  return warnings;
}

export function solveSeparateFeed(req: RatioRequest): RatioSolution {
  const window = req.windowW ?? DEFAULT_WINDOW;
  const maxLanes = Math.max(1, Math.min(4, req.maxLanes ?? DEFAULT_MAX_LANES));
  const tolerance = Math.max(0, req.ratioTolerancePct ?? DEFAULT_TOLERANCE_PCT);
  const crossRegion = req.crossRegion ?? false;
  const gateExcluded = req.excludeItemGateLimiter ?? false;

  // ---- 1. 校验与归一化
  if (!Array.isArray(req.parts) || req.parts.length < 2) {
    return { plans: [], failure: "ratio-invalid" };
  }
  const seen = new Set<string>();
  for (const part of req.parts) {
    if (!part || typeof part.fuelId !== "string") {
      return { plans: [], failure: "ratio-invalid" };
    }
    if (seen.has(part.fuelId)) return { plans: [], failure: "ratio-invalid" };
    seen.add(part.fuelId);
    if (!Number.isInteger(part.share) || part.share <= 0) {
      return { plans: [], failure: "ratio-invalid" };
    }
    if (!FUEL_SUPPLY[part.fuelId]) {
      return { plans: [], failure: "ratio-invalid" };
    }
  }

  const reducer = req.parts
    .map((p) => p.share)
    .reduce((acc, s) => gcd(acc, s), 0);
  const shares = req.parts.map((p) => p.share / reducer);

  // ---- 2. 物理量
  const fuels: FuelDef[] = [];
  for (let i = 0; i < req.parts.length; i += 1) {
    const fuelId = req.parts[i].fuelId;
    const physics = physicsOf(fuelId);
    if (!physics) return { plans: [], failure: "ratio-invalid" };
    fuels.push({
      fuelId,
      share: shares[i],
      physics,
      oreCost: FUEL_SUPPLY[fuelId].oreCost,
      gatedAllowed: gateAllowedForFuel(req.region, fuelId, gateExcluded),
    });
  }

  const sumEnergy = fuels.reduce((s, f) => s + f.share * f.physics.energyJ, 0);
  if (!(sumEnergy > 0)) return { plans: [], failure: "ratio-invalid" };

  const needGeneratorW = req.targetPowerW - BASE_POWER;
  const kLo = (needGeneratorW * 60) / sumEnergy;
  const kHi = ((needGeneratorW + window) * 60) / sumEnergy;

  const usable = usableJoules();
  const resolve = (fuelId: string) =>
    fuels.find((f) => f.fuelId === fuelId)?.physics ?? null;

  const plans: FeedPlan[] = [];
  const bySignature = new Set<string>();
  let sawPowerWindow = false;
  let supplyFailure: FeedFailureReason | undefined;
  let floorFailure = false;
  let rippleFailure = false;
  let slotFailure = false;

  const lanesPerFuel = Math.max(1, maxLanes - (fuels.length - 1));

  // ---- 3. 按支路预算分轮
  for (let laneBudget = 1; laneBudget <= lanesPerFuel; laneBudget += 1) {
    const budgetedFuels: FuelWithOptions[] = fuels.map((fuel) => ({
      ...fuel,
      options: buildRateOptions(
        fuel.physics.burnTimeSec,
        laneBudget,
        fuel.gatedAllowed,
      ),
    }));

    // 候选 k：各燃料「可达速率 / 份额」的并集，限制在可行区间
    const kSet = new Set<number>();
    for (const fuel of budgetedFuels) {
      for (const option of fuel.options) {
        const k = option.ratePerMin / fuel.share;
        if (k >= kLo - 1e-9 && k <= kHi + 1e-9) {
          kSet.add(Math.round(k * 1e6) / 1e6);
        }
      }
    }

    for (const k of kSet) {
      const perFuel = budgetedFuels.map((fuel) => ({
        fuel,
        options: nearestOptions(fuel.options, k * fuel.share, NEIGHBOURS),
      }));
      if (perFuel.some((entry) => entry.options.length === 0)) continue;

      for (const combo of combine(perFuel.map((e) => e.options))) {
        const lanes: LanePlan[] = [];
        const kValues: number[] = [];
        let generatorPowerW = 0;
        let oreCostPerMin = 0;

        for (let i = 0; i < budgetedFuels.length; i += 1) {
          const fuel = budgetedFuels[i];
          const option = combo[i];
          kValues.push(option.ratePerMin / fuel.share);
          generatorPowerW += (option.ratePerMin * fuel.physics.energyJ) / 60;
          oreCostPerMin += option.ratePerMin * fuel.oreCost;
          for (const part of option.parts) {
            lanes.push({
              fuelId: fuel.fuelId,
              ratePerMin: part.ratePerMin,
              splitDenominator: part.splitDenominator,
              limiterPerMin: part.limiterPerMin,
            });
          }
        }

        // 功率窗（选值后必须复算）
        const powerW = generatorPowerW + BASE_POWER;
        if (powerW < req.targetPowerW - 1e-9) continue;
        if (powerW > req.targetPowerW + window + 1e-9) continue;
        sawPowerWindow = true;

        // 比例容差
        const deviation = ratioDeviationPct(kValues);
        if (deviation > tolerance + 1e-9) continue;

        // 支路数
        if (lanes.length > maxLanes) {
          slotFailure = true;
          continue;
        }

        // 供给
        const supply = evaluateSupply(oreCostPerMin, req.region, crossRegion);
        if (!supply.ok) {
          supplyFailure = supply.reason;
          continue;
        }

        // 纹波
        if (!lanesAboveFloor(lanes, resolve)) {
          floorFailure = true;
          continue;
        }
        const rippleJ = aggregateRippleJ(lanes, resolve);
        const rippleOk = rippleJ <= usable;
        if (!rippleOk) rippleFailure = true;

        const signature = planSignature(lanes);
        if (bySignature.has(signature)) continue;
        bySignature.add(signature);

        const powerSharePct = estimateImportPowerShare(
          supply.usage.importOrePerMin,
          fuels,
          req.targetPowerW,
        );
        const light = classifyLight({
          importOrePerMin: supply.usage.importOrePerMin,
          importTransferValue: supply.usage.importTransferValue,
          powerSharePct,
          overBudget: false,
        });

        plans.push({
          feasible: true,
          construction: "separate-feed",
          generatorPowerW,
          powerW,
          wasteW: powerW - req.targetPowerW,
          kItemsPerMin: k,
          lanes,
          actualRates: fuels.map((f) => ({
            fuelId: f.fuelId,
            ratePerMin: lanes
              .filter((l) => l.fuelId === f.fuelId)
              .reduce((s, l) => s + l.ratePerMin, 0),
          })),
          oreCostPerMin,
          localOreUsedPerMin: supply.usage.localOreUsedPerMin,
          importOrePerMin: supply.usage.importOrePerMin,
          importTransferValue: supply.usage.importTransferValue,
          ratioDeviationPct: deviation,
          wasteRatePct:
            req.targetPowerW > 0
              ? ((powerW - req.targetPowerW) / req.targetPowerW) * 100
              : 0,
          light,
          powerSharePct,
          oreSharePct:
            oreCostPerMin > 0
              ? (supply.usage.importOrePerMin / oreCostPerMin) * 100
              : 0,
          rippleJ,
          // 必须按"池实际能给出的速率"判断，不能用理论上是否可达；
          // 否则方案标着"可精确复现"，投影后却对不上。
          poolExpressible: fuels.every((fuel) => {
            const total = lanes
              .filter((lane) => lane.fuelId === fuel.fuelId)
              .reduce((sum, lane) => sum + lane.ratePerMin, 0);
            return isRatePoolReproducible(
              fuel.physics.burnTimeSec,
              total,
              gateAllowedForFuel(req.region, fuel.fuelId, gateExcluded),
            );
          }),
          poolActualRates: fuels.map((fuel) => ({
            fuelId: fuel.fuelId,
            ratePerMin: poolReproducibleRatePerMin(
              fuel.physics.burnTimeSec,
              lanes
                .filter((lane) => lane.fuelId === fuel.fuelId)
                .reduce((sum, lane) => sum + lane.ratePerMin, 0),
              gateAllowedForFuel(req.region, fuel.fuelId, gateExcluded),
            ),
          })),
          poolActualPowerW: poolPowerForPlan(
            lanes,
            fuels,
            req.region,
            gateExcluded,
          ),
          evidence: rippleOk ? "derived" : "needs-phase-check",
        });
      }
    }
  }

  // ---- 4. 排序：纹波可接受优先 → 浪费升序 → 矿耗 → 支路数
  plans.sort((a, b) => {
    const aOk = a.evidence === "derived" ? 0 : 1;
    const bOk = b.evidence === "derived" ? 0 : 1;
    if (aOk !== bOk) return aOk - bOk;
    if (Math.abs(a.wasteW - b.wasteW) > 1e-9) return a.wasteW - b.wasteW;
    if (Math.abs(a.oreCostPerMin - b.oreCostPerMin) > 1e-9) {
      return a.oreCostPerMin - b.oreCostPerMin;
    }
    return a.lanes.length - b.lanes.length;
  });

  const fuelIds = fuels.map((f) => f.fuelId);
  const warnings = collectGateWarnings(req.region, fuelIds, gateExcluded);

  // 可复现方案按"池实际功率"去重：多个推荐速率会落到同一档池设置，
  // 否则列表里会出现多个相同的功率，用户无法区分。
  const seenPoolPower = new Set<number>();
  const deduped = plans.filter((plan) => {
    if (!plan.poolExpressible) return true;
    const key = Math.round(plan.poolActualPowerW);
    if (seenPoolPower.has(key)) return false;
    seenPoolPower.add(key);
    return true;
  });

  const limited = deduped.slice(0, MAX_PLANS);
  if (limited.length > 0) {
    return warnings.length > 0
      ? { plans: limited, warnings }
      : { plans: limited };
  }

  const failure: FeedFailureReason = !sawPowerWindow
    ? "ratio-window-empty"
    : supplyFailure
      ? supplyFailure
      : floorFailure
        ? "lane-below-floor"
        : slotFailure
          ? "pool-slot-exceeded"
          : rippleFailure
            ? "aggregate-ripple"
            : "ratio-window-empty";
  return warnings.length > 0
    ? { plans: [], failure, warnings }
    : { plans: [], failure };
}

/** 若按池落地，该方案实际能给出的总功率（含基地） */
function poolPowerForPlan(
  lanes: LanePlan[],
  fuels: FuelDef[],
  region: RatioRequest["region"],
  gateExcluded: boolean,
): number {
  let generatorPower = 0;
  for (const fuel of fuels) {
    const requested = lanes
      .filter((lane) => lane.fuelId === fuel.fuelId)
      .reduce((sum, lane) => sum + lane.ratePerMin, 0);
    const actual = poolReproducibleRatePerMin(
      fuel.physics.burnTimeSec,
      requested,
      gateAllowedForFuel(region, fuel.fuelId, gateExcluded),
    );
    generatorPower += (actual * fuel.physics.energyJ) / 60;
  }
  return generatorPower + BASE_POWER;
}
