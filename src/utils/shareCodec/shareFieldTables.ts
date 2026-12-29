/**
 * 分享码的字段表（一句话定位：**字段顺序、位宽与取值映射——改这里等于改协议**）。
 *
 * 只允许在末尾追加字段：中间插入会让后面所有字段整体偏移，老分享码静默解错。
 * 守卫是 `shareParams.layout.test.ts` 的极值往返 + `share-state-preservation.test.ts` 的金样本。
 */

import type { FeedMode } from "../../types/feedMode";
import {
  DEFAULT_INPUT_SOURCE_ID,
  FUEL_OPTIONS,
  INPUT_SOURCE_OPTIONS,
  PARAM_LIMITS,
  SECONDARY_FUEL_OPTIONS,
} from "../constants";
import {
  BASE_SLOTS,
  bitMaskFromBits,
  EXCLUDE_BELT_BITS,
  EXCLUDE_ITEM_GATE_LIMITER_BITS,
  HAS_OVERRIDES_BITS,
  INPUT_RATE_LIMIT_BITS,
  INPUT_RATE_LIMIT_MISSING,
  INPUT_RATE_LIMIT_STEPS,
  INPUT_SOURCE_BITS,
  isValidNonNegativeInt,
  LEGACY_TARGET_POWER_MAX,
  MAX_BRANCHES_BITS,
  MAX_WASTE_BITS,
  MIN_BATTERY_BITS,
  maxValueFromBits,
  OVERRIDE_BURN_TIME_BITS,
  OVERRIDE_POWER_BITS,
  PHASE_OFFSET_BITS,
  PHASE_OFFSET_BRANCH4_KEY,
  PHASE_OFFSET_FIELD_KEYS,
  POOL_SLOTS,
  PRIMARY_FUEL_BITS,
  RATIO_SHARE_BITS,
  RATIO_SLOTS,
  RATIO_SUPPLY_BITS,
  RATIO_TOLERANCE_STEPS,
  SECONDARY_FUEL_BITS,
  TARGET_POWER_BITS,
  TARGET_POWER_WIDE_BITS,
} from "./shareBits";
import {
  assignFieldIndices,
  createBooleanField,
  createNumberField,
  createOptionField,
  type ShareField,
} from "./shareFieldFactories";

/** 输入源默认项的下标：作为 `inputSourceId` 的兜底编码值 */
const defaultInputIndex = INPUT_SOURCE_OPTIONS.findIndex(
  (source) => source.id === DEFAULT_INPUT_SOURCE_ID,
);

// Keep field order stable for backward compatibility; add new fields only at the end.
const SHARE_FIELDS = assignFieldIndices([
  createOptionField({
    key: "primaryFuelId",
    bits: PRIMARY_FUEL_BITS,
    options: FUEL_OPTIONS,
  }),
  createOptionField({
    key: "secondaryFuelId",
    bits: SECONDARY_FUEL_BITS,
    options: SECONDARY_FUEL_OPTIONS,
  }),
  createNumberField({
    key: "maxWaste",
    bits: MAX_WASTE_BITS,
    max: PARAM_LIMITS.MAX_MAX_WASTE,
  }),
  createNumberField({
    key: "minBatteryPercent",
    bits: MIN_BATTERY_BITS,
    max: PARAM_LIMITS.MAX_BATTERY_PERCENT,
  }),
  createNumberField({
    key: "targetPower",
    bits: TARGET_POWER_BITS,
    // 历史 15 bit 槽位：超过 32767 的目标功率写进尾部 targetPowerWide
    max: LEGACY_TARGET_POWER_MAX,
  }),
  /** 比例供能特征位：0=非比例；2/3/4=参与电池种类数 */
  createNumberField({
    key: "ratioSupply",
    bits: RATIO_SUPPLY_BITS,
    max: RATIO_SLOTS,
  }),
  ...Array.from({ length: RATIO_SLOTS }, (_, i) =>
    createOptionField({
      key: `ratioPart${i + 1}Fuel`,
      bits: PRIMARY_FUEL_BITS,
      options: FUEL_OPTIONS,
      // 选项字段不支持 optional，空槽靠 fallbackIndex 落 0；解码按 ratioSupply 跳过
      fallbackIndex: 0,
      optional: true,
      missingRawValue: 0,
    }),
  ),
  ...Array.from({ length: RATIO_SLOTS }, (_, i) =>
    createNumberField({
      key: `ratioPart${i + 1}Share`,
      bits: RATIO_SHARE_BITS,
      min: 1,
      max: 15,
      optional: true,
      missingRawValue: 0,
    }),
  ),
  createNumberField({
    key: "ratioTolerance",
    bits: 2,
    max: RATIO_TOLERANCE_STEPS.length - 1,
    optional: true,
  }),
  createBooleanField({ key: "ratioCrossRegion", optional: true }),
  createOptionField({
    key: "inputSourceId",
    bits: INPUT_SOURCE_BITS,
    options: INPUT_SOURCE_OPTIONS,
    fallbackIndex: defaultInputIndex,
  }),
  createNumberField({
    key: "maxBranches",
    bits: MAX_BRANCHES_BITS,
    min: PARAM_LIMITS.MIN_BRANCHES,
    max: PARAM_LIMITS.MAX_BRANCHES,
    optional: true,
    missingRawValue: 0,
  }),
  createBooleanField({
    key: "excludeBelt",
    bits: EXCLUDE_BELT_BITS,
    optional: true,
    missingRawValue: 0,
  }),
  ...PHASE_OFFSET_FIELD_KEYS.map((key) =>
    createNumberField({
      key,
      bits: PHASE_OFFSET_BITS,
      min: PARAM_LIMITS.MIN_PHASE_OFFSET_CELLS,
      max: PARAM_LIMITS.MAX_PHASE_OFFSET_CELLS,
      optional: true,
      missingRawValue: 0,
    }),
  ),
  createNumberField({
    key: "_hasOverrides",
    bits: HAS_OVERRIDES_BITS,
    max: 3,
    optional: true,
    missingRawValue: 0,
  }),
  createNumberField({
    key: "_primaryPowerOverride",
    bits: OVERRIDE_POWER_BITS,
    max: LEGACY_TARGET_POWER_MAX,
    optional: true,
    missingRawValue: 0,
  }),
  createNumberField({
    key: "_primaryBurnTimeOverride",
    bits: OVERRIDE_BURN_TIME_BITS,
    max: PARAM_LIMITS.MAX_BURN_TIME,
    optional: true,
    missingRawValue: 0,
  }),
  createNumberField({
    key: "_secondaryPowerOverride",
    bits: OVERRIDE_POWER_BITS,
    max: LEGACY_TARGET_POWER_MAX,
    optional: true,
    missingRawValue: 0,
  }),
  createNumberField({
    key: "_secondaryBurnTimeOverride",
    bits: OVERRIDE_BURN_TIME_BITS,
    max: PARAM_LIMITS.MAX_BURN_TIME,
    optional: true,
    missingRawValue: 0,
  }),
  // 末尾追加：物品准入口限速档位（遗留可选字段，求解不再读取）
  {
    index: 0,
    key: "inputRateLimitPerMin",
    bits: INPUT_RATE_LIMIT_BITS,
    mask: bitMaskFromBits(INPUT_RATE_LIMIT_BITS),
    maxEncodedValue: maxValueFromBits(INPUT_RATE_LIMIT_BITS),
    optional: true,
    missingRawValue: INPUT_RATE_LIMIT_MISSING,
    encode: (value: unknown): number | null => {
      if (value === undefined || value === null || value === "") {
        return INPUT_RATE_LIMIT_MISSING;
      }
      const rounded = Math.round(Number(value));
      if (!isValidNonNegativeInt(rounded)) return null;
      if (!INPUT_RATE_LIMIT_STEPS.has(rounded)) return null;
      const encoded = rounded + 1;
      if (encoded > maxValueFromBits(INPUT_RATE_LIMIT_BITS)) return null;
      return encoded;
    },
    decode: (value: number): number | null => {
      if (!isValidNonNegativeInt(value)) return null;
      if (value === INPUT_RATE_LIMIT_MISSING) return null;
      const perMin = value - 1;
      if (!INPUT_RATE_LIMIT_STEPS.has(perMin)) return null;
      return perMin;
    },
  } as ShareField,
  // 排除物品准入口限速器（缺失→合并默认 false=限速求解；true=忽略限速）
  createBooleanField({
    key: "excludeItemGateLimiter",
    bits: EXCLUDE_ITEM_GATE_LIMITER_BITS,
    optional: true,
    missingRawValue: 0,
  }),
  // 自动规划常驻供电（缺失→undefined→旧默认 floor；true/false 显式）
  createBooleanField({
    key: "autoPlanBasePools",
    bits: 2,
    optional: true,
    missingRawValue: 0,
  }),
  // 多燃料震荡模式：0=missing→省略（App 默认 auto）；1=auto 2=legacy 3=mixed 4=primaryOnly 5=secondaryOnly
  {
    index: 0,
    key: "multiFuelMode",
    bits: 3,
    mask: bitMaskFromBits(3),
    maxEncodedValue: maxValueFromBits(3),
    optional: true,
    missingRawValue: 0,
    encode: (value: unknown): number | null => {
      if (value === undefined || value === null || value === "") return 0;
      if (typeof value !== "string") return null;
      const map: Record<string, number> = {
        auto: 1,
        legacy: 2,
        mixed: 3,
        primaryOnly: 4,
        secondaryOnly: 5,
      };
      const raw = map[value];
      return raw == null ? null : raw;
    },
    decode: (value: number): string | null => {
      if (!isValidNonNegativeInt(value)) return null;
      if (value === 0) return null; // missing → omit → DEFAULT auto
      const rev: Record<number, string> = {
        1: "auto",
        2: "legacy",
        3: "mixed",
        4: "primaryOnly",
        5: "secondaryOnly",
      };
      return rev[value] ?? null;
    },
  } as ShareField,
  // 建设地区：0=missing→omit→App 默认 free；1=valley 2=wuling 3=free(显式)
  {
    index: 0,
    key: "factoryRegion",
    bits: 2,
    mask: bitMaskFromBits(2),
    maxEncodedValue: maxValueFromBits(2),
    optional: true,
    missingRawValue: 0,
    encode: (value: unknown): number | null => {
      if (value === undefined || value === null || value === "") return 0;
      if (typeof value !== "string") return null;
      const map: Record<string, number> = {
        valley: 1,
        wuling: 2,
        free: 3,
      };
      const raw = map[value];
      return raw == null ? null : raw;
    },
    decode: (value: number): string | null => {
      if (!isValidNonNegativeInt(value)) return null;
      if (value === 0) return null; // missing → omit → DEFAULT free
      const rev: Record<number, string> = {
        1: "valley",
        2: "wuling",
        3: "free",
      };
      return rev[value] ?? null;
    },
  } as ShareField,
  // v1.11.1: branch-4 phase is OPTIONAL and appended at the tail only.
  createNumberField({
    key: PHASE_OFFSET_BRANCH4_KEY,
    bits: PHASE_OFFSET_BITS,
    min: PARAM_LIMITS.MIN_PHASE_OFFSET_CELLS,
    max: PARAM_LIMITS.MAX_PHASE_OFFSET_CELLS,
    optional: true,
    missingRawValue: 0,
  }),
  // 目标功率扩展槽（>32767 时写入；0=缺失→用历史 15 bit 槽）
  createNumberField({
    key: "targetPowerWide",
    bits: TARGET_POWER_WIDE_BITS,
    max: PARAM_LIMITS.MAX_TARGET_POWER,
    optional: true,
    missingRawValue: 0,
  }),
  // 自定义震荡热能池（可选组）：1 + 4×(燃料5 + 投料量0.1×10bit + 设备7 + 启用1)
  createBooleanField({
    key: "_hasPools",
    bits: 2,
    optional: true,
    missingRawValue: 0,
  }),
  ...Array.from({ length: POOL_SLOTS }, (_, i) => [
    createOptionField({
      key: `pool${i + 1}Fuel`,
      bits: PRIMARY_FUEL_BITS,
      options: FUEL_OPTIONS,
      fallbackIndex: 0,
      optional: true,
      missingRawValue: 0,
    }),
    createNumberField({
      key: `pool${i + 1}Rate`,
      bits: 10,
      max: 1023,
      optional: true,
      missingRawValue: 0,
    }),
    createNumberField({
      key: `pool${i + 1}Limit`,
      bits: 7,
      max: 127,
      optional: true,
      missingRawValue: 0,
    }),
    createBooleanField({
      key: `pool${i + 1}Enabled`,
      bits: 2,
      optional: true,
      missingRawValue: 0,
    }),
  ]).flat(),
  // 手动常驻行（可选组）：1 + 4×(燃料5 + 台数4)
  createBooleanField({
    key: "_hasBase",
    bits: 2,
    optional: true,
    missingRawValue: 0,
  }),
  ...Array.from({ length: BASE_SLOTS }, (_, i) => [
    createOptionField({
      key: `base${i + 1}Fuel`,
      bits: PRIMARY_FUEL_BITS,
      options: FUEL_OPTIONS,
      fallbackIndex: 0,
      optional: true,
      missingRawValue: 0,
    }),
    createNumberField({
      key: `base${i + 1}Count`,
      bits: 4,
      max: 15,
      optional: true,
      missingRawValue: 0,
    }),
  ]).flat(),
]);

// Append-only extension. IEEE-754 words preserve pool rates without rounding.
export const WIDE_CONFIG_FIELDS = [
  createBooleanField({
    key: "_wideConfig",
    optional: true,
    missingRawValue: 0,
  }),
  ...Array.from({ length: POOL_SLOTS }, (_, i) => [
    createNumberField({
      key: `widePool${i + 1}RateHigh`,
      bits: 32,
      max: 2 ** 32 - 1,
      optional: true,
    }),
    createNumberField({
      key: `widePool${i + 1}RateLow`,
      bits: 32,
      max: 2 ** 32 - 1,
      optional: true,
    }),
    createNumberField({
      key: `widePool${i + 1}Limit`,
      bits: 53,
      max: Number.MAX_SAFE_INTEGER,
      optional: true,
    }),
  ]).flat(),
  ...Array.from({ length: BASE_SLOTS }, (_, i) =>
    createNumberField({
      key: `wideBase${i + 1}Count`,
      bits: 53,
      max: Number.MAX_SAFE_INTEGER,
      optional: true,
    }),
  ),
];
/** 只在零投料、零台数或显式空数组有用户意图时追加的可选草稿附录。 */
const DRAFT_STATE_FIELDS = [
  createBooleanField({
    key: "_hasDraftPools",
    optional: true,
    missingRawValue: 0,
  }),
  createBooleanField({
    key: "_hasDraftBase",
    optional: true,
    missingRawValue: 0,
  }),
  ...Array.from({ length: POOL_SLOTS }, (_, index) =>
    createBooleanField({
      key: `pool${index + 1}HasDraft`,
      optional: true,
      missingRawValue: 0,
    }),
  ),
  ...Array.from({ length: BASE_SLOTS }, (_, index) =>
    createBooleanField({
      key: `base${index + 1}HasDraft`,
      optional: true,
      missingRawValue: 0,
    }),
  ),
];

// 固定协议值，与界面展示顺序无关。0 表示旧码未指定发电方式。
const SHARED_FEED_MODES: readonly (FeedMode | null)[] = [
  null,
  "oscillate",
  "custom",
  "binary",
];

export const LAYOUT_FIELDS = [
  ...[...SHARE_FIELDS].sort((a, b) => a.index - b.index),
  ...WIDE_CONFIG_FIELDS,
  createNumberField({
    key: "maxWasteWide",
    bits: 16,
    max: 65535,
    optional: true,
  }),
  // 旧试验偏好的兼容槽位，仍只追加在既有布局之后，不解释为锁定。
  ...Array.from({ length: POOL_SLOTS }, (_, i) =>
    createBooleanField({
      key: `pool${i + 1}PreferUse`,
      optional: true,
      missingRawValue: 0,
    }),
  ),
  // 锁定是独立可选约束，不能把旧偏好位升级成硬锁定。
  ...Array.from({ length: POOL_SLOTS }, (_, i) =>
    createBooleanField({
      key: `pool${i + 1}LockFeedRate`,
      optional: true,
      missingRawValue: 0,
    }),
  ),
  ...DRAFT_STATE_FIELDS,
  // 高级模式自动相位。旧码的高位补零，关闭或缺省时编码串保持不变。
  createBooleanField({ key: "autoPhase", bits: 1, optional: true }),
  // 只记录池级强制关闭。旧码仍按地区与全局策略决定能否使用准入口。
  ...Array.from({ length: POOL_SLOTS }, (_, i) =>
    createBooleanField({
      key: `pool${i + 1}DisableGate`,
      bits: 1,
      optional: true,
    }),
  ),
  {
    index: 0,
    key: "sharedFeedMode",
    bits: 2,
    mask: bitMaskFromBits(2),
    maxEncodedValue: maxValueFromBits(2),
    optional: true,
    missingRawValue: 0,
    encode: (value) => {
      if (value == null) return 0;
      const index = SHARED_FEED_MODES.indexOf(value as FeedMode);
      return index < 0 ? null : index;
    },
    decode: (value) => SHARED_FEED_MODES[value] ?? null,
  } satisfies ShareField,
];
