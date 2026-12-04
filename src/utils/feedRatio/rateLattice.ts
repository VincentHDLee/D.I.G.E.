/**
 * 比例投料的速率格。
 *
 * 把「燃料 + 地区规则」映射为**可达投料速率**的离散集合，供比例求解做 k 空间求交。
 *
 * 三条口径（与 `oscBudget` / `poolFeedSplit` 保持一致）：
 * 1. 单支路速率 = min(30 / D, 60 / 燃烧时长)，D 为分流分母；
 * 2. 分母取 `2^a·3^b`；允许准入口时额外取 `5·2^a·3^b / k`（k = 1..5）；
 * 3. 全部用**约分后的整数对**作键，禁止浮点比较，否则会产生伪交集。
 *
 * 复杂度：单路约 33 个值，两路约 2.8e2，三路约 8.2e2（见单测锁定值）。
 */

/** 一条支路的参数 */
export interface RatePart {
  /** 该支路投料速率（个/分） */
  ratePerMin: number;
  /** 速率精确分子（与 rateDenominator 成对，供精确求和） */
  rateNumerator: number;
  /** 速率精确分母 */
  rateDenominator: number;
  /** 分流分母；null 表示满速常驻带（不经分流树） */
  splitDenominator: number | null;
  /** 物品准入口档位（个/分）；null 表示未限速 */
  limiterPerMin: number | null;
}

/** 一个可达速率选项 */
export interface RateOption {
  /** 约分后的分子 */
  numerator: number;
  /** 约分后的分母 */
  denominator: number;
  ratePerMin: number;
  /** 构成该速率的支路拆分 */
  parts: RatePart[];
}

/** 分母枚举上限，避免无意义的长尾 */
const MAX_DENOMINATOR = 200_000;
/** 低于可运行下限的速率不参与（与既有池构造的可运行下限口径一致） */
const MIN_RATE_PER_MIN = 0.15;
/** 分母的 2、3 次幂上限 */
const MAX_TWO_POWER = 12;
const MAX_THREE_POWER = 8;
/** 准入口档位：1..5（对应 6..30 个/分） */
const GATE_STEPS = [1, 2, 3, 4, 5] as const;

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

/** 把分子分母约分并保证分母为正 */
export function reduceFraction(
  numerator: number,
  denominator: number,
): { numerator: number; denominator: number } {
  if (!Number.isFinite(numerator) || !Number.isFinite(denominator)) {
    throw new Error("reduceFraction: non-finite input");
  }
  if (denominator === 0) {
    throw new Error("reduceFraction: zero denominator");
  }
  const sign = denominator < 0 ? -1 : 1;
  const n = numerator * sign;
  const d = denominator * sign;
  const g = gcd(Math.round(n), Math.round(d));
  return { numerator: Math.round(n) / g, denominator: Math.round(d) / g };
}

function fractionKey(numerator: number, denominator: number): string {
  return `${numerator}/${denominator}`;
}

function addFractions(
  a: { numerator: number; denominator: number },
  b: { numerator: number; denominator: number },
): { numerator: number; denominator: number } {
  return reduceFraction(
    a.numerator * b.denominator + b.numerator * a.denominator,
    a.denominator * b.denominator,
  );
}

interface Fraction {
  numerator: number;
  denominator: number;
}

function compareFraction(a: Fraction, b: Fraction): number {
  const left = a.numerator * b.denominator;
  const right = b.numerator * a.denominator;
  return left - right;
}

interface SingleLattice {
  rate: Fraction;
  part: RatePart;
}

/**
 * 单支路可达速率（未排序、未去重）。
 * @param burnTimeSec 燃烧时长（秒）
 * @param gatedAllowed 该燃料在当前地区是否允许使用物品准入口
 */
function singleLattice(
  burnTimeSec: number,
  gatedAllowed: boolean,
): SingleLattice[] {
  if (!(burnTimeSec > 0)) return [];
  // 满速 = 60 / 燃烧时长
  const full = reduceFraction(60, burnTimeSec);
  const fullRate = full.numerator / full.denominator;

  const out: SingleLattice[] = [];
  const push = (rate: Fraction, part: RatePart) => {
    const value = rate.numerator / rate.denominator;
    if (!(value > 0) || value < MIN_RATE_PER_MIN) return;
    out.push({ rate, part });
  };

  for (let a = 0; a <= MAX_TWO_POWER; a += 1) {
    for (let b = 0; b <= MAX_THREE_POWER; b += 1) {
      const p = 2 ** a * 3 ** b;
      if (p > MAX_DENOMINATOR) continue;

      // 纯分母：速率 = 30 / p（超过满速则截断为满速带）
      const plain = reduceFraction(30, p);
      const plainValue = plain.numerator / plain.denominator;
      if (plainValue >= fullRate) {
        push(full, {
          ratePerMin: fullRate,
          rateNumerator: full.numerator,
          rateDenominator: full.denominator,
          splitDenominator: null,
          limiterPerMin: null,
        });
      } else {
        push(plain, {
          ratePerMin: plainValue,
          rateNumerator: plain.numerator,
          rateDenominator: plain.denominator,
          splitDenominator: p,
          limiterPerMin: null,
        });
      }

      if (!gatedAllowed) continue;

      // 带准入口：有效速率 = 30 / (5p/k) = 6k / p
      for (const k of GATE_STEPS) {
        const gated = reduceFraction(6 * k, p);
        const gatedValue = gated.numerator / gated.denominator;
        if (gatedValue >= fullRate) {
          push(full, {
            ratePerMin: fullRate,
            rateNumerator: full.numerator,
            rateDenominator: full.denominator,
            splitDenominator: null,
            limiterPerMin: null,
          });
        } else {
          push(gated, {
            ratePerMin: gatedValue,
            rateNumerator: gated.numerator,
            rateDenominator: gated.denominator,
            splitDenominator: (30 * p) / (6 * k),
            limiterPerMin: 6 * k,
          });
        }
      }
    }
  }

  return out;
}

const cache = new Map<string, RateOption[]>();

/**
 * 某燃料在「最多 lanes 条支路」下的可达速率集合（升序、按精确分数去重）。
 *
 * @param burnTimeSec 燃烧时长（秒）
 * @param lanes 支路上限（>= 1）
 * @param gatedAllowed 当前地区是否允许该燃料使用物品准入口
 */
export function buildRateOptions(
  burnTimeSec: number,
  lanes: number,
  gatedAllowed: boolean,
): RateOption[] {
  const laneCount = Math.max(1, Math.min(4, Math.round(lanes)));
  const key = `${burnTimeSec}|${laneCount}|${gatedAllowed ? 1 : 0}`;
  const hit = cache.get(key);
  if (hit) return hit;

  const single = singleLattice(burnTimeSec, gatedAllowed);

  // 按精确分数去重，保留首个拆分
  const byKey = new Map<string, { rate: Fraction; parts: RatePart[] }>();
  const remember = (rate: Fraction, parts: RatePart[]) => {
    const k = fractionKey(rate.numerator, rate.denominator);
    const existing = byKey.get(k);
    if (!existing) {
      byKey.set(k, { rate, parts });
      return;
    }
    // 同等速率下保留支路更少的拆分，便于阅读与设备核算
    if (parts.length < existing.parts.length) {
      byKey.set(k, { rate, parts });
    }
  };

  for (const item of single) {
    remember(item.rate, [item.part]);
  }

  // 逐层求和：第 n 层 = 第 n-1 层 + 一条单支路
  let frontier = [...byKey.values()].map((v) => ({
    rate: v.rate,
    parts: v.parts,
  }));
  for (let lane = 2; lane <= laneCount; lane += 1) {
    const next = new Map<string, { rate: Fraction; parts: RatePart[] }>();
    for (const baseLayer of frontier) {
      for (const item of single) {
        const rate = addFractions(baseLayer.rate, item.rate);
        const k = fractionKey(rate.numerator, rate.denominator);
        const candidate = {
          rate,
          parts: [...baseLayer.parts, item.part],
        };
        const existing = next.get(k);
        if (!existing || candidate.parts.length < existing.parts.length) {
          next.set(k, candidate);
        }
      }
    }
    for (const [k, v] of next) {
      const existing = byKey.get(k);
      if (!existing || v.parts.length < existing.parts.length) {
        byKey.set(k, v);
      }
    }
    frontier = [...next.values()];
  }

  const options: RateOption[] = [...byKey.values()]
    .sort((x, y) => compareFraction(x.rate, y.rate))
    .map((v) => ({
      numerator: v.rate.numerator,
      denominator: v.rate.denominator,
      ratePerMin: v.rate.numerator / v.rate.denominator,
      parts: v.parts,
    }));

  cache.set(key, options);
  return options;
}

/**
 * 该速率能否只用**池格**（不含物品准入口）表达。
 *
 * 用途：比例方案要落到实际池配置才能出图表；含准入口的速率（如 4/3）
 * 目前无法用震荡池表达，必须先标记出来，否则投影后求解器会给 0 候选。
 */
export function isPoolExpressible(
  burnTimeSec: number,
  ratePerMin: number,
  lanes: number,
): boolean {
  const options = buildRateOptions(burnTimeSec, lanes, false);
  return options.some(
    (option) => Math.abs(option.ratePerMin - ratePerMin) < 1e-6,
  );
}

/** 测试用：清空缓存，避免用例间互相影响 */
export function clearRateLatticeCache(): void {
  cache.clear();
}
