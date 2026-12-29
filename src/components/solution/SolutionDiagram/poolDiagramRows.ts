/**
 * 自定义震荡池的每条池 → 一支图的展示行（一句话定位：把「池配置折算成满速带 + 零头支路」
 * 从组件里拆成只吃参数的纯函数）。
 *
 * 为什么单独拆：这段是 120 行的折算，输入只有 `oscPools` / `fuelOverrides` /
 * `excludeBelt` 与 `t`，输出是一张可预算的表；混在组件里既不能单测，
 * 也看不出它其实复用了 `poolPowerForRate` 与 `buildBranchBlueprint`。
 */

import type { CalcParams, OscPoolConfig } from "../../../types/calc";
import { resolveFuel } from "../../../utils/constants";
import { buildBranchBlueprint } from "../../../utils/FactoryDesigner";
import {
  deviceCostOfDenominator,
  rateConfiguredPool,
} from "../../../utils/oscBudget";
import type { PoolGateContext } from "../../../utils/poolGatePolicy";
import type { DiagramTranslate } from "./diagramTypes";

/** 单条支路的画图数据（与 `OscillatingBranch` 同形，但只保留图表要用的字段） */
export interface PoolDiagramBranch {
  denominator: number;
  power: number;
  fuelId: string;
  phaseOffsetCells: number;
  splitterCount: { split2: number; split3: number; total: number };
  blueprint: (Record<string, unknown> | null)[][];
  description: string;
  /** 与 `OscillatingBranch` 的开放索引对齐，便于直接交给蓝图导出 */
  [key: string]: unknown;
}

/** 一条池对应的展示行：满速带 + 零头支路 + 合计设备占用 */
export interface PoolDiagramRow {
  id: string;
  watt: number;
  perMinute: number;
  fullBands: number;
  bandsSummary: string;
  bandWatt: number;
  bandPorts: number;
  bandSplitters: number;
  bandPerMinute: number;
  bandDeviceCost: number;
  remainderPerMin: number;
  /** 零头实际投料（带速/D，向下取档后 ≤ remainderPerMin） */
  remainderActualPerMin: number;
  remainderWatt: number;
  remainderDeviceCost: number;
  remainderDenominator: number | null;
  bands: number;
  bandBranch: PoolDiagramBranch | null;
  deviceCost: number;
  fuelId: string;
  branch: PoolDiagramBranch | null;
}

export interface BuildPoolDiagramRowsOptions extends PoolGateContext {
  /** 用户配置的池（关闭或空槽会被跳过） */
  oscPools?: OscPoolConfig[];
  /** 自定义燃料覆盖，与求解器同源 */
  fuelOverrides?: CalcParams["fuelOverrides"];
  /** 是否排除传送带（影响蓝图格阵画法） */
  excludeBelt: boolean;
  /** i18n 文案函数 */
  t: DiagramTranslate;
}

/**
 * 把每条启用且燃料有效的池折算成一行展示数据。
 * 满速带不产生节省，零头按 `2^a·3^b` 吸附成一条震荡支路；分子项为 0 时对应字段留空。
 */
export function buildPoolDiagramRows({
  oscPools,
  fuelOverrides,
  factoryRegion,
  excludeItemGateLimiter,
  excludeBelt,
  t,
}: BuildPoolDiagramRowsOptions): PoolDiagramRow[] {
  const rows: PoolDiagramRow[] = [];
  for (const pool of oscPools ?? []) {
    if (!pool || pool.enabled === false) continue;
    if (!pool.fuelId || pool.fuelId === "none") continue;
    const fuel = resolveFuel(pool.fuelId, fuelOverrides);
    const perMin = Number(pool.maxPerMin) || 0;
    if (!fuel || !(perMin > 0)) continue;
    const rated = rateConfiguredPool(fuel, pool, {
      factoryRegion,
      excludeItemGateLimiter,
    });
    if (!rated.feasible) continue;
    const requiresLimiter = rated.remainderLimiterPerMin !== 30;
    const localD = rated.remainderLocalDenominator;
    const cost =
      localD != null ? deviceCostOfDenominator(localD, requiresLimiter) : null;
    const split2 = cost?.two ?? 0;
    const split3 = cost?.three ?? 0;
    const bandPerMinute = 60 / Math.max(fuel.burnTime, 1e-9);
    rows.push({
      id: pool.id,
      watt: rated.watt,
      perMinute:
        (rated.bands.generators * 60) / fuel.burnTime +
        rated.remainderActualPerMin,
      fullBands: rated.bands.generators,
      bandsSummary:
        rated.bands.generators > 0
          ? t("oscPoolBandBreakdown", {
              ports: rated.bands.ports,
              splitters: rated.bands.splitters,
              generators: rated.bands.generators,
            })
          : "",
      bandWatt: rated.bands.watt,
      bandPorts: rated.bands.ports,
      bandSplitters: rated.bands.splitters,
      bandPerMinute,
      bandDeviceCost: rated.bands.deviceCost,
      remainderPerMin: rated.remainderPerMin,
      remainderActualPerMin: rated.remainderActualPerMin,
      remainderWatt: rated.remainderWatt,
      remainderDeviceCost: rated.remainderDeviceCost,
      remainderDenominator: localD,
      bands: rated.bands.generators,
      bandBranch:
        rated.bands.generators === 1
          ? {
              denominator: 1,
              power: rated.bands.watt,
              fuelId: fuel.id,
              phaseOffsetCells: 0,
              splitterCount: { split2: 0, split3: 0, total: 0 },
              blueprint: buildBranchBlueprint(0, 0, excludeBelt),
              description: `${bandPerMinute.toFixed(2)}${t("itemPerMin")} · ${t("diagramDevices")} ${rated.bands.deviceCost}`,
            }
          : null,
      deviceCost: rated.deviceCost,
      fuelId: fuel.id,
      branch:
        rated.remainderDenominator != null && localD != null
          ? {
              denominator: rated.remainderDenominator,
              localDenominator: localD,
              requiresLimiter,
              limiterSpeed: requiresLimiter
                ? rated.remainderLimiterPerMin
                : null,
              branchInterval: 60 / rated.remainderActualPerMin,
              power: rated.remainderWatt,
              fuelId: fuel.id,
              phaseOffsetCells: 0,
              splitterCount: { split2, split3, total: split2 + split3 },
              blueprint: buildBranchBlueprint(split3, split2, excludeBelt),
              description: `${rated.remainderActualPerMin.toFixed(2)}${t("itemPerMin")} · ${t("diagramDevices")} ${rated.remainderDeviceCost}`,
            }
          : null,
    });
  }
  return rows;
}
