/**
 * 把比例方案投影成实际求解参数。
 *
 * 为什么可以这样做：`FeedPlan` 里每种燃料的**总投料速率**，恰好可以用一个震荡池表达——
 * `splitPoolFeedForFuel` 对任意速率都会拆成「满速台数 + 至多一条余量」。
 * 于是比例方案可以直接交给现有求解器，复用图表 / 燃料消耗 / 方案流程图 / 蓝图导出，
 * 不需要新建渲染层。
 *
 * 纯函数，不依赖 React 与 Worker。
 */
import { GAME_CONFIG } from "../../config/game";
import type { CalcParams, OscPoolConfig } from "../../types/calc";
import { physicsOf } from "./ripple";
import type { FeedPlan } from "./types";

/** 每个池默认给的设备预算（与内置默认一致） */
const DEFAULT_DEVICE_BUDGET = GAME_CONFIG.device.budget;

export interface ProjectOptions {
  /** 设备预算，默认取内置值 */
  deviceBudget?: number;
  /** 池 id 前缀，便于区分来源 */
  idPrefix?: string;
  /** 用户指定的主燃料；缺省时按速率、单件能量确定 */
  primaryFuelId?: string;
}

/**
 * 把一份比例方案转成可直接求解的 `CalcParams`。
 *
 * 规则：
 * - 每种燃料合并成一个池（同燃料的多条支路求和）；
 * - 关闭自动补齐常驻，避免求解器另行插入基础行；
 * - 清空手动常驻行与副燃料，保证结果只反映比例方案本身；
 * - 主燃料取速率最高的一种，用于图表与燃料表的默认展示。
 */
export function paramsFromFeedPlan(
  base: CalcParams,
  plan: FeedPlan,
  options: ProjectOptions = {},
): CalcParams {
  const deviceBudget = options.deviceBudget ?? DEFAULT_DEVICE_BUDGET;
  const prefix = options.idPrefix ?? "ratio";

  // 合并同燃料的支路
  const totals = new Map<string, number>();
  for (const lane of plan.lanes) {
    totals.set(lane.fuelId, (totals.get(lane.fuelId) ?? 0) + lane.ratePerMin);
  }

  // 速率高的排前；速率相同（如 1:1:1）时按单件能量降序，
  // 保证主燃料稳定落在"能量密度最高"的那一种，不受填写顺序影响。
  const energyOf = (fuelId: string) => physicsOf(fuelId)?.energyJ ?? 0;
  const pools: OscPoolConfig[] = [...totals.entries()]
    .sort((a, b) => {
      if (Math.abs(a[1] - b[1]) > 1e-9) return b[1] - a[1];
      return energyOf(b[0]) - energyOf(a[0]);
    })
    .map(([fuelId, ratePerMin], index) => ({
      id: `${prefix}-${index}`,
      fuelId,
      enabled: true,
      deviceLimit: deviceBudget,
      lockFeedRate: true,
      // 不四舍五入：精确速率要靠 limiter/D 命中，截断到 4 位会落在档位之下
      maxPerMin: ratePerMin,
    }));

  const preferred =
    options.primaryFuelId && totals.has(options.primaryFuelId)
      ? options.primaryFuelId
      : undefined;
  const primaryFuelId = preferred ?? pools[0]?.fuelId ?? base.primaryFuelId;

  return {
    ...base,
    primaryFuelId,
    secondaryFuelId: "none",
    oscPools: pools,
    autoPlanBasePools: false,
    manualBaseLines: [],
  };
}

/**
 * 反向判断：这组参数是否"就是"某个比例方案（用于界面高亮与回归校验）。
 * 只比较燃料与速率，不比较池 id 与设备预算。
 */
export function feedPlanMatchesParams(
  plan: FeedPlan,
  params: CalcParams,
  epsilon = 1e-3,
): boolean {
  const pools = (params.oscPools ?? []).filter(
    (pool) => pool.enabled !== false && (pool.maxPerMin ?? 0) > 0,
  );
  const totals = new Map<string, number>();
  for (const lane of plan.lanes) {
    totals.set(lane.fuelId, (totals.get(lane.fuelId) ?? 0) + lane.ratePerMin);
  }
  if (pools.length !== totals.size) return false;
  for (const pool of pools) {
    const expected = totals.get(pool.fuelId);
    if (expected === undefined) return false;
    if (Math.abs((pool.maxPerMin ?? 0) - expected) > epsilon) return false;
  }
  return true;
}
