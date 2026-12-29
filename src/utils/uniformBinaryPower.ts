/**
 * 均匀二进制稳流发电参数计算（一句话定位：**按目标功率与主燃料，算出
 * 24/25 阻塞限流 + 均匀二进制 + 1/3 分流的 x、位串与下限**）。
 *
 * 口径来源：Endfield Skydoc《均匀二进制发电的应用实例》（@c，CC BY-SA 4.0）。
 * 计算配比并复核理想投料周期，不模拟阻塞/回流，不生成游戏蓝图。
 */

import type { CalcParams } from "../types/calc";
import { MIN_BATTERY_CUTOFF } from "../types/matrix";
import { CONSTANTS, FUELS, INPUT_SOURCES, resolveFuel } from "./constants";
import {
  measureUniformBinaryCycle,
  type UniformBinaryCycle,
} from "./uniformBinaryCycle";

const SUPPORTED_FUELS: Readonly<
  Record<string, { bits: number; sourceMinPower: number }>
> = {
  wulingMid: { bits: 12, sourceMinPower: 770 },
  wulingHigh: { bits: 13, sourceMinPower: 4540 },
};

/** 24/25 和二进制串联的时间偏差极差小于两个满带格位。 */
const M_DEV_BOUND_SECONDS = 2 * CONSTANTS.BELT_INTERVAL;

/** 原文构造的功率步长：24/25 × 1/3 × 1/2^k 作用于满带功率后恒为 5 W */
const POWER_STEP_W = 5;

export type UniformBinaryUnavailableReason =
  | "invalid-target"
  | "below-core-power"
  | "no-residual"
  | "not-five-step"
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
  /** 单套结构可覆盖的最大目标功率（仅 out-of-range 时给出） */
  maxTargetPower?: number;
  /** 最接近的可构造目标功率（仅 not-five-step 时给出） */
  nearestTargets?: number[];
}

export interface UniformBinaryPlan {
  status: "ok";
  targetPower: number;
  fuelId: string;
  basePower: number;
  fullBeltPower: number;
  /** 二进制分母位数 k：中容 12、高容 13 */
  bits: number;
  x: number;
  maxX: number;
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
  /** 原文标称最低功率 */
  sourceMinPower: number;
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
    basePower < 0 ||
    !Number.isSafeInteger(basePower + POWER_STEP_W * (2 ** 13 - 1))
  ) {
    return unavailable("invalid-target");
  }

  if (!Object.hasOwn(SUPPORTED_FUELS, fuelId))
    return unavailable("unsupported-fuel");
  const profile = SUPPORTED_FUELS[fuelId];
  const baseFuel = FUELS[fuelId];
  const effectiveFuel = resolveFuel(fuelId, input.fuelOverrides);
  if (!profile || !baseFuel || !effectiveFuel) {
    return unavailable("unsupported-fuel");
  }
  // 只接受标准数值；被自定义燃料覆盖改过的数值不再适用这套构造
  if (
    effectiveFuel.power !== baseFuel.power ||
    effectiveFuel.burnTime !== baseFuel.burnTime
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

  const { bits, sourceMinPower } = profile;
  const maxX = 2 ** bits - 1;
  const maxTargetPower = basePower + POWER_STEP_W * maxX;
  const fullBeltPower =
    effectiveFuel.power * effectiveFuel.burnTime * CONSTANTS.BELT_SPEED;

  // 防御性核对：这套构造只在 24/25 × 1/3 × 1/2^k 恰好等于 5 W 步长时成立
  const step = (fullBeltPower * 24) / 25 / 3 / 2 ** bits;
  if (Math.abs(step - POWER_STEP_W) > 1e-9) {
    return unavailable("unsupported-fuel", { bits });
  }

  if (targetPower < basePower) {
    return unavailable("below-core-power", { bits });
  }
  if (targetPower === basePower) {
    return unavailable("no-residual", { bits });
  }
  if (targetPower > maxTargetPower) {
    return unavailable("out-of-range", { bits, maxTargetPower });
  }

  const residual = targetPower - basePower;
  const rawX = residual / POWER_STEP_W;
  if (!Number.isSafeInteger(rawX) || rawX < 1) {
    const floorX = Math.floor(rawX);
    const ceilX = Math.ceil(rawX);
    const nearestTargets: number[] = [];
    if (floorX >= 1 && floorX <= maxX) {
      nearestTargets.push(basePower + POWER_STEP_W * floorX);
    }
    if (ceilX !== floorX && ceilX >= 1 && ceilX <= maxX) {
      nearestTargets.push(basePower + POWER_STEP_W * ceilX);
    }
    return unavailable("not-five-step", { bits, nearestTargets });
  }

  const x = rawX;
  const cycle = measureUniformBinaryCycle(x, bits, effectiveFuel);
  const cellEnergy = effectiveFuel.power * effectiveFuel.burnTime;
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
  const projectMinPower =
    basePower +
    Math.max(
      0,
      Math.ceil(
        (cellEnergy - usableEnergy) /
          ((effectiveFuel.burnTime - M_DEV_BOUND_SECONDS) * POWER_STEP_W),
      ) * POWER_STEP_W,
    );
  // 外部仿真以电池承担的负载为输入。旧标称仅保留作参考，不能替代周期校验。
  const minSafePower = Math.max(projectMinPower, basePower + sourceMinPower);

  return {
    status: "ok",
    targetPower,
    fuelId,
    basePower,
    fullBeltPower,
    bits,
    x,
    maxX,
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
