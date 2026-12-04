/**
 * 电池供给数据（单一来源）。
 *
 * 这里只放"做电池要花多少矿、运一次能带多少"这类**外部事实**，
 * 不放求解规则（求解在 src/utils/ 各模块里）。
 *
 * 数据来源与状态见 `docs/dev-history/2026-12-02_分地区电池产能上限_模型与数据.md`。
 * 修改数值前请先更新那份文档，保持代码与文档同源。
 */

/** 单个电池的供给属性 */
export interface FuelSupplyMeta {
  fuelId: string;
  /** 合成 1 个电池消耗的源矿量（致密源石粉末按 2 矿折） */
  oreCost: number;
  /** 超库存传输的单件价值；致密源石粉末按 1 计 */
  transferValue: number;
}

function meta(
  fuelId: string,
  oreCost: number,
  transferValue: number,
): FuelSupplyMeta {
  return { fuelId, oreCost, transferValue };
}

/**
 * 六种电池的矿耗与传输值。
 * 矿耗口径：1 源石粉末 = 1 源矿，1 致密源石粉末 = 2 源矿。
 */
export const FUEL_SUPPLY: Readonly<Record<string, FuelSupplyMeta>> = {
  wulingLow: meta("wulingLow", 30, 50),
  wulingMid: meta("wulingMid", 40, 100),
  wulingHigh: meta("wulingHigh", 40, 500),
  valleyLow: meta("valleyLow", 10, 20),
  valleyMid: meta("valleyMid", 15, 20),
  valleyHigh: meta("valleyHigh", 30, 50),
};

/** 各地区每分钟可用的源矿量。两者均不枯竭。 */
export const REGION_ORE_BUDGET = {
  wuling: 1160,
  valley: 1160,
} as const;

/**
 * 1160 = 武陵 600 + 谷地 560。
 *
 * 不假设玩家只在本地区炼本地区电池：把两地区的源矿都拿去做同一种电池
 * 是完全可行的玩法，预算按此上限给，才不会误判"矿不够"。
 */

export type SupplyRegion = keyof typeof REGION_ORE_BUDGET;

/**
 * 超库存传输：每批固定 1500 值，60 分钟一批，不可升级。
 * 折算速率 = 25 值/分。
 */
export const TRANSFER = {
  batchValue: 1500,
  cycleMin: 60,
  valuePerMin: 25,
  upgradable: false,
} as const;

/**
 * 正常基建会生产的燃料。
 * 自动兜底只在这几个之间换，其余燃料需用户在选电池页面显式启用。
 */
export const REGION_STAPLE_FUELS = {
  wuling: ["wulingHigh", "wulingMid"],
  valley: ["valleyHigh"],
} as const;

/** 各地区禁止给哪些燃料加物品准入口限速（地区规则，非供给规则）。 */
export function isGateRestricted(fuelId: string): boolean {
  return (
    fuelId === "wulingLow" || fuelId === "wulingMid" || fuelId === "wulingHigh"
  );
}

export function supplyOf(fuelId: string): FuelSupplyMeta | undefined {
  return FUEL_SUPPLY[fuelId];
}
