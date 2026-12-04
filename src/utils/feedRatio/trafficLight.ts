/**
 * 跨区依赖的红黄绿灯。
 *
 * 判据不区分原因，只区分档位；文案统一为
 * 「所选电池非地区主产电池，请注意库存」。
 *
 * 红线的两条依据：
 * 1. 需求运值超过传输上限 —— 运不到，物理上无法兑现；
 * 2. 功率占比过高 —— 运得到，但补给一断就掉电。
 * 另外，总矿耗超出可用预算也归入红灯（即便完全本地供给）。
 */
import { TRANSFER } from "../../config/batterySupply";
import type { TrafficLight } from "./types";

export interface LightPolicy {
  /** 需求运值上限（值/分） */
  redMaxImportValuePerMin: number;
  /** 跨区功率占比上限（百分数） */
  redMaxPowerSharePct: number;
}

export const DEFAULT_LIGHT_POLICY: LightPolicy = {
  redMaxImportValuePerMin: TRANSFER.valuePerMin,
  redMaxPowerSharePct: 20,
};

export interface LightInput {
  /** 跨区矿耗（矿/分） */
  importOrePerMin: number;
  /** 跨区占用的运值 */
  importTransferValue: number;
  /** 跨区功率占比（百分数） */
  powerSharePct: number;
  /** 矿耗是否已超出可用预算 */
  overBudget: boolean;
}

export function classifyLight(
  input: LightInput,
  policy: LightPolicy = DEFAULT_LIGHT_POLICY,
): TrafficLight {
  const noImport =
    input.importOrePerMin <= 1e-9 && input.importTransferValue <= 1e-9;
  if (noImport) return input.overBudget ? "red" : "green";

  if (input.overBudget) return "red";
  if (input.importTransferValue > policy.redMaxImportValuePerMin + 1e-9) {
    return "red";
  }
  if (input.powerSharePct > policy.redMaxPowerSharePct + 1e-9) return "red";
  return "yellow";
}
