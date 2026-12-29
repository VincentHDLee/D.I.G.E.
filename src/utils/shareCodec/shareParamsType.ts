/**
 * 分享码的扁平参数形状（一句话定位：`ShareParams` 这一份「编码用」的类型定义）。
 *
 * 单独成篇是为了让布局表、保真校验、草稿附录与覆盖值展开都能只依赖类型、
 * 不必为了一个 interface 互相 import 出环。
 */

import type { FeedMode } from "../../types/feedMode";

export interface ShareParams {
  /** 仅在打开链接或导入时选择模式，不进入求解或本地存档。 */
  sharedFeedMode?: FeedMode;
  primaryFuelId?: string;
  secondaryFuelId?: string;
  maxWaste?: number;
  minBatteryPercent?: number;
  targetPower?: number;
  /** 内部：目标功率扩展槽（>32767），编解码时与 targetPower 互换 */
  targetPowerWide?: number;
  inputSourceId?: string;
  /** 物品准入口限速（个/分钟）；null/undefined = 不限速（遗留） */
  inputRateLimitPerMin?: 0 | 6 | 12 | 18 | 24 | 30 | null;
  /** 排除物品准入口限速器：缺失/false=限速求解，true=忽略限速 */
  excludeItemGateLimiter?: boolean;
  /** 自动规划常驻供电；缺失=旧默认 floor 兼容 */
  autoPlanBasePools?: boolean;
  /** 高级模式自动相位，历史分享默认关闭。 */
  autoPhase?: boolean;
  /** 多燃料震荡模式；缺失=App 默认 auto */
  multiFuelMode?: "auto" | "legacy" | "mixed" | "primaryOnly" | "secondaryOnly";
  /** 建设地区；缺失=App 默认 free */
  factoryRegion?: "free" | "valley" | "wuling";
  /** 比例供能配置：不带求解结果，只带可复算的输入 */
  ratioConfig?: {
    parts: Array<{ fuelId: string; share: number }>;
    tolerancePct: number;
    crossRegion: boolean;
  };
  maxBranches?: number;
  excludeBelt?: boolean;
  fuelOverrides?: Record<string, { power?: number; burnTime?: number }>;
  [key: string]: unknown;
}
