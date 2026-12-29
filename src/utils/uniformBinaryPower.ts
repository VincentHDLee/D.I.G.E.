/**
 * 均匀二进制稳流发电参数计算（一句话定位：**按目标功率与主燃料，算出
 * 24/25 阻塞限流 + 均匀二进制 + 1/3 分流的 x、位串与下限**）。
 *
 * 口径来源：Endfield Skydoc《均匀二进制发电的应用实例》（@c，CC BY-SA 4.0）。
 * 计算配比并复核理想投料周期，不模拟阻塞/回流，不生成游戏蓝图。
 * 设备功率均为 5 W 的整数倍；不同燃料的满带功率不同，可命中的 5 W 档位与步进也不同。
 */

import type { CalcParams } from "../types/calc";
import { MIN_BATTERY_CUTOFF } from "../types/matrix";
import {
  CONSTANTS,
  FUELS,
  INPUT_SOURCES,
  isCustomFuel,
  resolveFuel,
} from "./constants";
import {
  measureUniformBinaryCycle,
  type UniformBinaryCycle,
} from "./uniformBinaryCycle";

/** 原文只给出武陵中容/高容的社区参考下限；其它燃料不伪造这个参考值。 */
const SOURCE_MIN_POWER: Readonly<Record<string, number>> = {
  wulingMid: 770,
  wulingHigh: 4540,
};

/** 24/25 和二进制串联的时间偏差极差小于两个满带格位。 */
const M_DEV_BOUND_SECONDS = 2 * CONSTANTS.BELT_INTERVAL;

/** 用户端设备功率量子：所有设备功率都是 5 W 的整数倍。 */
const TARGET_QUANTUM_W = 5;

/** 位宽上限；防止自定义燃料的 2 的因子把周期仿真推到不可接受的规模。 */
const MAX_BINARY_BITS = 16;

function gcd(a: number, b: number) {
  while (b) [a, b] = [b, a % b];
  return a;
}

function v2(value: number) {
  let count = 0;
  let rest = value;
  while (Number.isSafeInteger(rest) && rest % 2 === 0 && rest > 0) {
    rest /= 2;
    count += 1;
  }
  return count;
}

export type UniformBinaryUnavailableReason =
  | "invalid-target"
  | "below-core-power"
  | "no-residual"
  | "not-five-step"
  | "not-constructible"
  | "out-of-range"
  | "unsupported-fuel"
  | "unsupported-input-source";

export interface UniformBinaryInput {
  targetPower: number;
  fuelId: string;
  /** 缺省按仓库（0.5 个/秒满带）；封装机等其它速率不适用 */
  inputSourceId?: string;
  fuelOverrides?: CalcParams["fuelOverrides"];
  /** 缺省为基地自带 200 W */
  basePower?: number;
}

export interface UniformBinaryUnavailable {
  status: "unavailable";
  reason: UniformBinaryUnavailableReason;
  targetPower: number;
  fuelId: string;
  basePower: number;
  /** 当前燃料对应的位数（仅能识别燃料时给出） */
  bits?: number;
  /** 当前燃料在 5 W 目标网格上的实际步进（W） */
  targetStep?: number;
  /** 单套结构可覆盖的最大目标功率（仅消耗侧边界时给出） */
  maxTargetPower?: number;
  /** 最接近的可构造目标功率（仅档位不匹配时给出） */
  nearestTargets?: number[];
}

export interface UniformBinaryPlan {
  status: "ok";
  targetPower: number;
  fuelId: string;
  basePower: number;
  fullBeltPower: number;
  /** 二进制分母位数 k */
  bits: number;
  x: number;
  maxX: number;
  /** 目标功率（扣除基地后）可命中的最小步进，例如武陵电池为 5 W、谷地中容为 105 W */
  targetStep: number;
  /** targetPower = basePower + targetStep × targetStepIndex */
  targetStepIndex: number;
  averagePower: number;
  /** k 位、高位在左（例如 010000111000） */
  msbBits: string;
  /** k 位、低位在左（原文摆放方向，例如 000111000010） */
  lsbBits: string;
  /** 去掉低位连续 0 后的可省略布线串（低位在左） */
  effectiveLsbBits: string;
  omittedLowZeros: number;
  /** 不含基地发电的热能池平均功率 */
  netPower: number;
  cycle: UniformBinaryCycle;
  /** 至少一种初相在稳态下无法留足项目的储电余量。 */
  belowBatteryReserve: boolean;
  /** 无排队点火所需的峰值并发台数 */
  poolCount: number;
  /** 原文标称最低功率；仅武陵中容/高容有该参考值，其它燃料为 null */
  sourceMinPower: number | null;
  /** 单池无重叠时，按 5% 余量与极差上界反推的保守总功率 */
  projectMinPower: number;
  /** 低功率参考线，仅作提示；实际储电按完整周期单独判断。 */
  minSafePower: number;
  belowMinSafePower: boolean;
  limiterNumerator: 24;
  limiterDenominator: 25;
  splitDenominator: 3;
}

export type UniformBinaryResult = UniformBinaryPlan | UniformBinaryUnavailable;

/**
 * 计算均匀二进制稳流参数；不可构造时返回原因而不是抛错。
 * 不读取其它侧栏参数（常驻行、震荡池、相位、准入口等）。
 *
 * 一般燃料（功率 P、燃烧 T 秒）的净满带功率是
 *   G = P×T×0.5×24/25×1/3 = 4PT/25 W。
 * 写成既约分数 A/B 后，5 W 整档目标只有在
 *   n = 5×m×(A_odd/gcd(A_odd,5)) 且 x = m×5B/gcd(A_odd,5)
 * 时可构造，其中 A_odd 是 A 的奇数部分；k = v2(A) 是固定位宽。
 * 因此武陵低/中/高容每 5 W 一档，谷地三种每 55/105/55 W 一档，源矿每 5 W 一档但上限仅 260 W。
 */
export function evaluateUniformBinary(
  input: UniformBinaryInput,
): UniformBinaryResult {
  const basePower = input.basePower ?? CONSTANTS.BASE_POWER;
  const { fuelId } = input;
  const targetPower = input.targetPower;

  const unavailable = (
    reason: UniformBinaryUnavailableReason,
    extra: Partial<UniformBinaryUnavailable> = {},
  ): UniformBinaryUnavailable => ({
    status: "unavailable",
    reason,
    targetPower,
    fuelId,
    basePower,
    ...extra,
  });

  if (
    !Number.isFinite(targetPower) ||
    !Number.isSafeInteger(basePower) ||
    basePower < 0
  ) {
    return unavailable("invalid-target");
  }

  if (!Object.hasOwn(FUELS, fuelId)) {
    return unavailable("unsupported-fuel");
  }
  const baseFuel = FUELS[fuelId];
  const effectiveFuel = resolveFuel(fuelId, input.fuelOverrides);
  if (!baseFuel || !effectiveFuel) {
    return unavailable("unsupported-fuel");
  }
  // 标准燃料不接受外部覆盖改数值；自定义燃料按实际编辑值计算。
  if (
    !isCustomFuel(fuelId) &&
    (effectiveFuel.power !== baseFuel.power ||
      effectiveFuel.burnTime !== baseFuel.burnTime)
  ) {
    return unavailable("unsupported-fuel");
  }
  if (
    !Number.isSafeInteger(effectiveFuel.power) ||
    effectiveFuel.power <= 0 ||
    !Number.isSafeInteger(effectiveFuel.burnTime) ||
    effectiveFuel.burnTime <= 0
  ) {
    return unavailable("unsupported-fuel");
  }

  const inputSourceId = input.inputSourceId ?? "warehouse";
  if (
    inputSourceId !== "warehouse" ||
    INPUT_SOURCES.warehouse.speed !== CONSTANTS.BELT_SPEED
  ) {
    return unavailable("unsupported-input-source");
  }

  const fullBeltPower =
    effectiveFuel.power * effectiveFuel.burnTime * CONSTANTS.BELT_SPEED;
  const cellEnergy = effectiveFuel.power * effectiveFuel.burnTime;

  // G = 4 × P × T / 25 的既约分数 A / B。
  const rawNumerator = 4 * cellEnergy;
  const common25 = gcd(rawNumerator, 25);
  const A = rawNumerator / common25;
  const B = 25 / common25;
  const bits = v2(A);
  if (bits < 1 || bits > MAX_BINARY_BITS) {
    return unavailable("unsupported-fuel", { bits });
  }
  const aOdd = A / 2 ** bits;
  const common5 = gcd(aOdd, TARGET_QUANTUM_W);
  const stepN = aOdd / common5;
  const targetStep = TARGET_QUANTUM_W * stepN;
  const xStep = (TARGET_QUANTUM_W * B) / common5;
  // 5 × n × B < A，n = m × stepN。
  const maxStepIndex = Math.floor((A - 1) / (TARGET_QUANTUM_W * B * stepN));
  if (maxStepIndex < 1 || !Number.isSafeInteger(xStep)) {
    return unavailable("unsupported-fuel", { bits, targetStep });
  }
  const maxNetPower = targetStep * maxStepIndex;
  const maxTargetPower = basePower + maxNetPower;
  if (!Number.isSafeInteger(maxTargetPower)) {
    return unavailable("invalid-target", { bits, targetStep });
  }
  const maxX = 2 ** bits - 1;

  const nearestTargets = (rawUnits: number): number[] => {
    const rawIndex = rawUnits / stepN;
    const floor = Math.floor(rawIndex);
    const result: number[] = [];
    for (const m of [floor, floor + 1]) {
      if (m < 1 || m > maxStepIndex) continue;
      const target = basePower + targetStep * m;
      if (!result.includes(target)) result.push(target);
    }
    return result;
  };

  if (targetPower < basePower) {
    return unavailable("below-core-power", { bits, targetStep });
  }
  if (targetPower === basePower) {
    return unavailable("no-residual", { bits, targetStep });
  }
  if (targetPower > maxTargetPower) {
    return unavailable("out-of-range", {
      bits,
      targetStep,
      maxTargetPower,
    });
  }

  const residual = targetPower - basePower;
  const rawN = residual / TARGET_QUANTUM_W;
  if (!Number.isSafeInteger(rawN) || rawN < 1) {
    return unavailable("not-five-step", {
      bits,
      targetStep,
      nearestTargets: nearestTargets(rawN),
    });
  }
  const n = rawN;
  if (n % stepN !== 0) {
    return unavailable("not-constructible", {
      bits,
      targetStep,
      nearestTargets: nearestTargets(n),
    });
  }
  const targetStepIndex = n / stepN;
  const x = targetStepIndex * xStep;
  if (!Number.isSafeInteger(x) || x < 1 || x > maxX) {
    return unavailable("not-constructible", {
      bits,
      targetStep,
      maxTargetPower,
      nearestTargets: nearestTargets(n),
    });
  }

  const cycle = measureUniformBinaryCycle(x, bits, effectiveFuel);
  const netPower = (cycle.cellsPerPeriod * cellEnergy) / cycle.periodSeconds;
  const averagePower = basePower + netPower;
  const msbBits = x.toString(2).padStart(bits, "0");
  const lsbBits = [...msbBits].reverse().join("");
  let omittedLowZeros = 0;
  while (
    omittedLowZeros < lsbBits.length - 1 &&
    lsbBits[omittedLowZeros] === "0"
  ) {
    omittedLowZeros += 1;
  }
  const effectiveLsbBits = lsbBits.slice(omittedLowZeros);

  const poolCount = cycle.peakBurning;
  const usableEnergy =
    CONSTANTS.BATTERY_CAPACITY * (1 - MIN_BATTERY_CUTOFF / 100);
  const projectDenominator = effectiveFuel.burnTime - M_DEV_BOUND_SECONDS;
  const projectMinPower =
    projectDenominator > 0
      ? basePower +
        Math.max(
          0,
          Math.ceil(
            (cellEnergy - usableEnergy) / (projectDenominator * targetStep),
          ),
        ) *
          targetStep
      : basePower;
  const sourceMinPower = SOURCE_MIN_POWER[fuelId] ?? null;
  // 外部仿真以电池承担的负载为输入。旧标称仅保留作参考，不能替代周期校验。
  const minSafePower = Math.max(
    projectMinPower,
    sourceMinPower == null ? 0 : basePower + sourceMinPower,
  );

  return {
    status: "ok",
    targetPower,
    fuelId,
    basePower,
    fullBeltPower,
    bits,
    x,
    maxX,
    targetStep,
    targetStepIndex,
    averagePower,
    netPower,
    cycle,
    belowBatteryReserve: cycle.worstSwingJ > usableEnergy,
    msbBits,
    lsbBits,
    effectiveLsbBits,
    omittedLowZeros,
    poolCount,
    sourceMinPower,
    projectMinPower,
    minSafePower,
    belowMinSafePower: targetPower < minSafePower,
    limiterNumerator: 24,
    limiterDenominator: 25,
    splitDenominator: 3,
  };
}
