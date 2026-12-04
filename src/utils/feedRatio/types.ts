/**
 * 比例投料的对外类型。
 *
 * 只放"契约"，不放算法。算法在 ratioSearch / ripple / supply 各自模块。
 */
import type { SupplyRegion } from "../../config/batterySupply";

/** 用户请求 */
export interface RatioRequest {
  region: SupplyRegion;
  /** 原始份额（如 1:1:1），顺序即用户填写顺序 */
  parts: Array<{ fuelId: string; share: number }>;
  /** 目标总缺口（含基地 200 W） */
  targetPowerW: number;
  /** 允许的功率浪费窗口，默认 1200 */
  windowW?: number;
  /** 是否允许走跨区补给，默认 false */
  crossRegion?: boolean;
  /** 全方案支路上限，默认 4 */
  maxLanes?: number;
  /** 比例容差（百分数），默认 10；0 表示严格 */
  ratioTolerancePct?: number;
  /**
   * 是否排除物品准入口，与前端「排除物品准入口」开关同名同义。
   * 注意方向：true 表示**不允许**使用准入口。默认 false。
   */
  excludeItemGateLimiter?: boolean;
}

/** 单条支路 */
export interface LanePlan {
  fuelId: string;
  ratePerMin: number;
  /** 分流分母；null 表示满速常驻带 */
  splitDenominator: number | null;
  /** 物品准入口档位；null 表示未限速 */
  limiterPerMin: number | null;
}

export type FeedFailureReason =
  | "ratio-invalid"
  | "ratio-window-empty"
  | "supply-exhausted"
  | "transfer-cap-exceeded"
  | "lane-below-floor"
  | "aggregate-ripple"
  | "pool-slot-exceeded"
  | "phase-unverified";

export type TrafficLight = "green" | "yellow" | "red";

export type PlanEvidence = "derived" | "needs-phase-check" | "simulated";

/** 一个可行方案 */
export interface FeedPlan {
  feasible: true;
  construction: "separate-feed";
  /** 发电机侧功率（不含基地） */
  generatorPowerW: number;
  /** 总供给（含基地 200 W） */
  powerW: number;
  /** 相对目标的浪费 */
  wasteW: number;
  /** 共同缩放系数（每单位份额的投料速率） */
  kItemsPerMin: number;
  lanes: LanePlan[];
  /** 实际各燃料速率 */
  actualRates: Array<{ fuelId: string; ratePerMin: number }>;
  oreCostPerMin: number;
  localOreUsedPerMin: number;
  importOrePerMin: number;
  importTransferValue: number;
  /** 比值偏差，单位百分数 */
  ratioDeviationPct: number;
  /** 浪费率，单位百分数 */
  wasteRatePct: number;
  light: TrafficLight;
  powerSharePct: number;
  oreSharePct: number;
  rippleJ: number;
  /**
   * 该方案能否只用震荡池落地（不依赖物品准入口）。
   * false 表示当前池构造无法复现，投影后会得到 0 候选。
   */
  poolExpressible: boolean;
  /** 若落成震荡池，各燃料实际能达到的速率 */
  poolActualRates: Array<{ fuelId: string; ratePerMin: number }>;
  /** 若落成震荡池，实际总功率（含基地） */
  poolActualPowerW: number;
  evidence: PlanEvidence;
}

/**
 * 告警：不阻止求解，但需要让用户知道"他要的能力没被用上"。
 * 准入口的双重校验冲突走这里，而不是静默降级。
 */
export type RatioWarningCode =
  | "gate-disabled-by-switch"
  | "gate-region-blocked";

export interface RatioWarning {
  code: RatioWarningCode;
  /** 受影响的燃料 */
  fuelIds: string[];
}

/** 求解结果：要么有方案，要么给出失败原因 */
export interface RatioSolution {
  plans: FeedPlan[];
  failure?: FeedFailureReason;
  warnings?: RatioWarning[];
}
