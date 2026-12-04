/**
 * 池是否允许使用物品准入口：单一判定入口。
 *
 * 三处调用方（`FactoryDesigner` 构造、`poolBatteryPrecheck` 预检与周期、
 * 侧栏池预览）必须共用这一份逻辑，否则会出现"求解用了准入口、预检按无限速算"的
 * 口径分裂——那会让方案被误判为未仿真而整批移除。
 *
 * 优先级：池级显式设置 > 全局开关 > 地区规则。
 */
export interface PoolGateContext {
  /** 全局「排除物品准入口限速器」开关 */
  excludeItemGateLimiter?: boolean;
  /** 建设地区；undefined / free / wuling 均视为不限 */
  factoryRegion?: string | null;
}

function isWulingBattery(fuelId: string | undefined): boolean {
  return (
    fuelId === "wulingLow" || fuelId === "wulingMid" || fuelId === "wulingHigh"
  );
}

export function resolvePoolGateAllowed(
  cfg: { fuelId?: string; allowGate?: boolean } | null | undefined,
  context: PoolGateContext,
): boolean {
  if (!cfg) return false;
  // 池级显式关闭优先：这是搜索回退变体的落点
  if (cfg.allowGate === false) return false;
  if (context.excludeItemGateLimiter) return false;
  const region = context.factoryRegion;
  if (region == null || region === "free" || region === "wuling") return true;
  // 谷地：武陵电池不允许上准入口
  return !isWulingBattery(cfg.fuelId);
}
