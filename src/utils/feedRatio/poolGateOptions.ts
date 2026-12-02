/**
 * 震荡池的限流器（物品准入口）选档：纯决策函数。
 *
 * 现状：池的余量支路只支持「无准入口」的 `rate = 30 / D`，
 * 因此 4/3 这类速率无法落进池，`poolExpressible` 大量为 false。
 *
 * 本模块先把"给定目标速率，该选哪个准入口档位与分母"算清楚，
 * 供后续接入 `oscBudget.matchDenominator`、`FactoryDesigner` 池支路与分享编码。
 *
 * 口径：`rate = limiterPerMin / D`，其中
 * - `limiterPerMin = 30` 表示不使用准入口；
 * - 其余为 6 / 12 / 18 / 24（对应 1..4 档）；
 * - `D` 取 `2^a·3^b`。
 *
 * **自定义发电的自定义震荡池与比例投料共用这一套选档逻辑**，
 * 两边都要按用户配置决定是否允许准入口。
 */

/** 可用准入口档位（个/分）；30 代表"不设准入口" */
export const GATE_LIMITER_STEPS = [30, 6, 12, 18, 24] as const;

/**
 * 池可复现判定的容差（个/分）。
 *
 * 池的投料量先按十分位取整，因此任何落在 ±0.05 内的方案都会落到同一个池设置。
 * 用 1e-6 会把 1.4931（池给 1.5000）误判成"不可复现"，进而丢掉比例。
 */
export const POOL_RATE_TOLERANCE_PER_MIN = 0.05;

/** 分母枚举上限，与 rateLattice 保持一致 */
const MAX_DENOMINATOR = 200_000;

export interface PoolRateChoice {
  /** 准入口档位；30 表示未使用准入口 */
  limiterPerMin: number;
  /** 分流分母 */
  denominator: number;
  /** 实际速率（个/分） */
  ratePerMin: number;
  /** 是否用到了准入口 */
  usesGate: boolean;
}

/** D 是否为合法的 `2^a·3^b` 且不超过上限 */
export function isLatticeDenominator(value: number): boolean {
  if (!(value > 0) || !Number.isFinite(value)) return false;
  if (value > MAX_DENOMINATOR) return false;
  let rest = value;
  while (rest % 2 === 0) rest /= 2;
  while (rest % 3 === 0) rest /= 3;
  return Math.abs(rest - 1) < 1e-9 || Math.abs(rest - 1 / 3) < 1e-9;
}

function nearlyEqual(a: number, b: number, eps = 1e-9): boolean {
  return Math.abs(a - b) <= eps * Math.max(1, Math.abs(a), Math.abs(b));
}

/**
 * 找出能把目标速率**精确**表达出来的档位与分母。
 *
 * @param targetRatePerMin 目标速率（个/分）
 * @param gateAllowed 是否允许使用准入口（地区规则 + 前端开关的共同结果）
 * @returns 命中返回选档结果，无法精确表达返回 null
 */
export function choosePoolRate(
  targetRatePerMin: number,
  gateAllowed: boolean,
): PoolRateChoice | null {
  if (!(targetRatePerMin > 0) || !Number.isFinite(targetRatePerMin)) {
    return null;
  }
  const steps = gateAllowed
    ? GATE_LIMITER_STEPS
    : ([30] as unknown as readonly number[]);

  for (const limiterPerMin of steps) {
    const denominator = limiterPerMin / targetRatePerMin;
    if (!isLatticeDenominator(denominator)) continue;
    const ratePerMin = limiterPerMin / denominator;
    if (!nearlyEqual(ratePerMin, targetRatePerMin)) continue;
    return {
      limiterPerMin,
      denominator,
      ratePerMin,
      usesGate: limiterPerMin !== 30,
    };
  }
  return null;
}

/**
 * 向下取档：返回 ≤ 目标速率的最大可表达速率。
 * 与现有池行为一致（保证实际投料不超过申请量）。
 */
export function choosePoolRateDown(
  targetRatePerMin: number,
  gateAllowed: boolean,
): PoolRateChoice | null {
  if (!(targetRatePerMin > 0) || !Number.isFinite(targetRatePerMin)) {
    return null;
  }
  const steps = gateAllowed
    ? GATE_LIMITER_STEPS
    : ([30] as unknown as readonly number[]);

  let best: PoolRateChoice | null = null;
  for (const limiterPerMin of steps) {
    // rate = limiter / D ≤ target ⇒ D ≥ limiter / target
    for (let a = 0; a <= 12; a += 1) {
      for (let b = 0; b <= 8; b += 1) {
        const denominator = 2 ** a * 3 ** b;
        if (denominator > MAX_DENOMINATOR) continue;
        const ratePerMin = limiterPerMin / denominator;
        if (!(ratePerMin > 0)) continue;
        if (ratePerMin > targetRatePerMin + 1e-12) continue;
        if (!best || ratePerMin > best.ratePerMin + 1e-12) {
          best = {
            limiterPerMin,
            denominator,
            ratePerMin,
            usesGate: limiterPerMin !== 30,
          };
        }
      }
    }
  }
  return best;
}

/**
 * 当前池构造（尚未支持准入口）实际能给出的速率。
 *
 * 与 `splitPoolFeedForFuel` + `matchDenominator(down)` 的行为保持一致：
 * 1. 先按十分位取整；
 * 2. 拆成「常驻满速台数 + 余量」；
 * 3. 余量向下取格到 30 / D。
 *
 * 用途：判断比例方案能否被池**逐位复现**，而不是只看理论上是否可达。
 */
export function poolReproducibleRatePerMin(
  burnTimeSec: number,
  requestedPerMin: number,
  gateAllowed = false,
): number {
  if (!(burnTimeSec > 0) || !(requestedPerMin > 0)) return 0;
  const fullSpeed = 60 / burnTimeSec;
  // 允许准入口时先按精确速率尝试：整台满速 + 可用档位精确表达的余量
  if (gateAllowed) {
    const resident = Math.floor(requestedPerMin / fullSpeed + 1e-9);
    const rest = requestedPerMin - resident * fullSpeed;
    if (rest <= 1e-9) return resident * fullSpeed;
    const exact = choosePoolRate(rest, true);
    if (exact) return resident * fullSpeed + exact.ratePerMin;
  }
  const tenths = Math.round(Number((requestedPerMin * 10).toFixed(6)));
  if (!(tenths > 0)) return 0;
  const _rate = tenths / 10;
  const feedTenthSeconds = tenths * burnTimeSec;
  const residentCount = Math.floor((feedTenthSeconds + 1e-9) / 600);
  const remainder =
    (feedTenthSeconds - residentCount * 600) / (10 * burnTimeSec);
  let actualRemainder = 0;
  if (remainder > 1e-9) {
    const down = choosePoolRateDown(remainder, false);
    actualRemainder = down?.ratePerMin ?? 0;
  }
  return residentCount * fullSpeed + actualRemainder;
}

/** 池能否逐位复现该速率（误差 < 1e-6） */
export function isRatePoolReproducible(
  burnTimeSec: number,
  requestedPerMin: number,
  gateAllowed = false,
): boolean {
  const actual = poolReproducibleRatePerMin(
    burnTimeSec,
    requestedPerMin,
    gateAllowed,
  );
  return Math.abs(actual - requestedPerMin) <= POOL_RATE_TOLERANCE_PER_MIN;
}
