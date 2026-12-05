/**
 * 常驻（无震荡）基础配置枚举（一句话定位：**"纯常驻能摆出哪几种功率组合"独立成函数**）。
 *
 * 按显式宿主接口改写：以前靠 `this.xxx` 隐式读四个字段，现在在接口里写明，
 * 调用方一眼能看到它只依赖目标功率、冗余上限、主燃料与输入间隔。
 */

import type { Fuel } from "../constants";
import { CONSTANTS } from "../constants";
import { getBeltThroughput } from "../inputRate";

export interface BaseConfigResult {
  generators: number;
  totalPower: number;
  belts: number;
}

export interface BaseConfigHost {
  targetPower: number;
  /** 冗余上限（W） */
  maxWaste: number;
  primaryFuel: Fuel;
  /** 母带间隔（秒）；0/Infinity 表示输入速率为 0 */
  inputInterval: number;
  isZeroInputRate: () => boolean;
}

/**
 * 枚举"纯常驻"方案：只由基地核心与主燃料常驻台数组成，不含震荡支路。
 *
 * 口径（与拆分前一致）：
 * 1. 输入速率为 0 时只可能给出基地核心 200W 方案，且要落在冗余窗口内；
 * 2. 覆盖目标所需台数始终保留一格（硬顶），即使它的冗余超过上限——
 *    决策盘需要这一格来表示"再少一台就不够"；
 * 3. 其余台数必须落在目标 + 冗余上限之内。
 */
export function getDirectBaseConfigs(host: BaseConfigHost): BaseConfigResult[] {
  if (host.isZeroInputRate()) {
    const waste = CONSTANTS.BASE_POWER - host.targetPower;
    if (waste >= 0 && waste <= host.maxWaste) {
      return [{ generators: 0, totalPower: CONSTANTS.BASE_POWER, belts: 0 }];
    }
    return [];
  }

  const inputSpeed = getBeltThroughput(host.inputInterval);
  const gensPerBelt = inputSpeed * host.primaryFuel.burnTime;
  const coveringGenerators = Math.max(
    0,
    Math.ceil(
      (host.targetPower - CONSTANTS.BASE_POWER) / host.primaryFuel.power,
    ),
  );
  const windowMaxGenerators = Math.max(
    0,
    Math.floor(
      (host.targetPower + host.maxWaste - CONSTANTS.BASE_POWER) /
        host.primaryFuel.power,
    ),
  );
  const maxGenerators = Math.max(coveringGenerators, windowMaxGenerators);
  const minGenerators = coveringGenerators;

  const configs: BaseConfigResult[] = [];
  for (
    let generators = minGenerators;
    generators <= maxGenerators;
    generators += 1
  ) {
    const totalPower =
      CONSTANTS.BASE_POWER + generators * host.primaryFuel.power;
    const waste = totalPower - host.targetPower;
    if (waste < 0) {
      continue;
    }
    const isCoveringHardTop = generators === coveringGenerators;
    if (waste > host.maxWaste && !isCoveringHardTop) {
      continue;
    }
    configs.push({
      generators,
      totalPower,
      belts: gensPerBelt > 0 ? Math.ceil(generators / gensPerBelt) : 0,
    });
  }

  return configs;
}
