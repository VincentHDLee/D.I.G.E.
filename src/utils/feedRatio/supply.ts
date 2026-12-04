/**
 * 供给校验：矿预算 + 跨区运力。
 *
 * 顺序很重要：**先查运力，再查矿量**。
 * 因为可运量（25 值/分 ≈ 50 矿/分）远小于远区矿量（560），
 * 顺序反了会给出"矿够但运不到"的乐观解。
 *
 * 为什么不需要逐物品分配：致密源石粉末的矿/值比是 2.00，
 * 任何成品电池都不高于 0.75（见数据文档），且配方解锁后目标地区可本地合成，
 * 所以最优进口永远是致密粉末。逐物品分配在此前提下退化为单一上限。
 */
import {
  REGION_ORE_BUDGET,
  type SupplyRegion,
  TRANSFER,
} from "../../config/batterySupply";

export interface SupplyUsage {
  /** 每分钟矿耗 */
  oreCostPerMin: number;
  /** 本地承担的矿耗 */
  localOreUsedPerMin: number;
  /** 跨区承担的矿耗 */
  importOrePerMin: number;
  /** 跨区占用的传输值 */
  importTransferValue: number;
}

export type SupplyResult =
  | { ok: true; usage: SupplyUsage }
  | { ok: false; reason: "supply-exhausted" | "transfer-cap-exceeded" };

/** 致密源石粉末每值对应的矿量 */
const ORE_PER_TRANSFER_VALUE = 2;

/** 跨区矿补给上限（矿/分） */
export function importOreCapacityPerMin(): number {
  return TRANSFER.valuePerMin * ORE_PER_TRANSFER_VALUE;
}

export function localOreBudget(region: SupplyRegion): number {
  return REGION_ORE_BUDGET[region];
}

/**
 * 判断给定矿耗是否可满足。
 * @param oreCostPerMin 该方案每分钟矿耗
 * @param crossRegion 是否允许跨区补给
 */
export function evaluateSupply(
  oreCostPerMin: number,
  region: SupplyRegion,
  crossRegion: boolean,
): SupplyResult {
  const local = localOreBudget(region);
  if (!(oreCostPerMin > 0)) {
    return {
      ok: true,
      usage: {
        oreCostPerMin: 0,
        localOreUsedPerMin: 0,
        importOrePerMin: 0,
        importTransferValue: 0,
      },
    };
  }

  if (oreCostPerMin <= local + 1e-9) {
    return {
      ok: true,
      usage: {
        oreCostPerMin,
        localOreUsedPerMin: oreCostPerMin,
        importOrePerMin: 0,
        importTransferValue: 0,
      },
    };
  }

  if (!crossRegion) {
    return { ok: false, reason: "supply-exhausted" };
  }

  const need = oreCostPerMin - local;
  const capacity = importOreCapacityPerMin();
  if (need > capacity + 1e-9) {
    // 矿量理论上够（远区 560），但运力不足
    return { ok: false, reason: "transfer-cap-exceeded" };
  }

  return {
    ok: true,
    usage: {
      oreCostPerMin,
      localOreUsedPerMin: local,
      importOrePerMin: need,
      importTransferValue: need / ORE_PER_TRANSFER_VALUE,
    },
  };
}
