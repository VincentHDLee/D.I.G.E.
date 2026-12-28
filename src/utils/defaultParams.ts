import type { CalcParams } from "../types/calc";

/** 应用默认计算参数（App 初始化 / 存档归一化共用） */
export const DEFAULT_PARAMS: CalcParams = {
  /**
   * 目标发电量的兜底值：正常启动时由 esolveStartupTargetPower 按地区随机，
   * 这里只在"用户设过但没有可用值"的极端情况兜底。
   */
  targetPower: 9800,
  minBatteryPercent: 5,
  maxWaste: 1000,
  maxBranches: 4,
  autoPhase: false,
  phaseOffsetBranch1: 0,
  phaseOffsetBranch2: 0,
  phaseOffsetBranch3: 0,
  phaseOffsetBranch4: 0,
  excludeBelt: true,
  /** 排除物品准入口限速器：false=默认关=启用限速求解；true=开=忽略限速/满速 */
  excludeItemGateLimiter: false,
  /** 默认场景：高容武陵 + 中容武陵，智能混编 + 系统规划常驻热能池 */
  primaryFuelId: "wulingHigh",
  secondaryFuelId: "wulingMid",
  inputSourceId: "warehouse",
  /** 默认建设地区：武陵（随机功率区间据此取值） */
  factoryRegion: "wuling",
  multiFuelMode: "auto",
  autoPlanBasePools: true,
  /** 默认不启用自定义震荡池：由系统规划常驻热能池 */
  oscPools: [],
};
