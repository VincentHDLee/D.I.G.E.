/**
 * 分享码的位宽与取值辅助（一句话定位：位宽常量、Base52 编解码、非负整数与选项下标校验）。
 *
 * 为什么单独拆：这些是所有字段共用的底层口径——字段工厂与布局表都建立在它之上，
 * 而它们自己不需要知道任何具体字段。
 */

import { GAME_CONFIG } from "../../config/game";

export const SHARE_PARAM_KEY = "p";
export const BASE52_ALPHABET =
  "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";
export const BASE52_LOOKUP = new Map(
  BASE52_ALPHABET.split("").map((char, idx) => [char, idx]),
);

export const PRIMARY_FUEL_BITS = 5;
export const SECONDARY_FUEL_BITS = 5;
export const MAX_WASTE_BITS = 12;
export const MIN_BATTERY_BITS = 7;
export const TARGET_POWER_BITS = 15;
/** 历史 targetPower 槽位的上限；更大的值走尾部 targetPowerWide 扩展字段 */
export const LEGACY_TARGET_POWER_MAX = 32767;
/** 尾部扩展：目标功率超过 32767 时写入（16 bit，最大 65535） */
export const TARGET_POWER_WIDE_BITS = 16;
/** 自定义震荡热能池：最多分享 4 条；投料量按 0.1 个/分精度编码 */
/** 比例供能：最多 4 种电池，份额 1–15，容差取预设索引 */
export const RATIO_SLOTS = 4;
export const RATIO_SHARE_BITS = 4;
export const RATIO_SUPPLY_BITS = 2;
export const RATIO_TOLERANCE_STEPS = [0, 5, 10, 20];
export const POOL_SLOTS = GAME_CONFIG.share.poolSlots;
export const BASE_SLOTS = GAME_CONFIG.share.baseSlots;

export const INPUT_SOURCE_BITS = 2;
export const MAX_BRANCHES_BITS = 3;
export const EXCLUDE_BELT_BITS = 2;
/** 排除物品准入口限速器：可选布尔；缺失/false=限速求解，true=忽略限速 */
export const EXCLUDE_ITEM_GATE_LIMITER_BITS = 2;
export const PHASE_OFFSET_BITS = 5;
export const HAS_OVERRIDES_BITS = 2;
export const OVERRIDE_POWER_BITS = 15;
export const OVERRIDE_BURN_TIME_BITS = 9;
/** 准入口限速：0=不限速(缺失)；合法档 0/6/12/18/24/30 编码为 value+1 */
export const INPUT_RATE_LIMIT_BITS = 6;
export const INPUT_RATE_LIMIT_MISSING = 0;
export const INPUT_RATE_LIMIT_STEPS = new Set([0, 6, 12, 18, 24, 30]);
/** Legacy SHARE_FIELDS middle slots: only branches 1–3. Branch 4 is appended at the tail. */
export const LEGACY_PHASE_OFFSET_BRANCH_COUNT = 3;
export const PHASE_OFFSET_FIELD_KEYS = Array.from(
  { length: LEGACY_PHASE_OFFSET_BRANCH_COUNT },
  (_, index) => `phaseOffsetBranch${index + 1}`,
);
export const PHASE_OFFSET_BRANCH4_KEY = "phaseOffsetBranch4";

export const toBase52 = (value: bigint | number): string | null => {
  let num = BigInt(value);
  if (num < 0n) return null;
  if (num === 0n) return BASE52_ALPHABET[0];
  let out = "";
  while (num > 0n) {
    const idx = Number(num % 52n);
    out = BASE52_ALPHABET[idx] + out;
    num /= 52n;
  }
  return out;
};

export const fromBase52 = (value: unknown): bigint | null => {
  if (!value || typeof value !== "string") return null;
  let num = 0n;
  for (let i = 0; i < value.length; i++) {
    const idx = BASE52_LOOKUP.get(value[i]);
    if (idx === undefined) return null;
    num = num * 52n + BigInt(idx);
  }
  return num;
};

export const isValidNonNegativeInt = (value: unknown): value is number =>
  Number.isInteger(value) && (value as number) >= 0;

export const maxValueFromBits = (bits: number): number => 2 ** bits - 1;
export const bitMaskFromBits = (bits: number): bigint =>
  (1n << BigInt(bits)) - 1n;

export const encodeOptionIndex = (
  options: { id: string }[],
  id: unknown,
  fallbackIndex: number = -1,
): number => {
  const resolvedId = typeof id === "string" && id ? id : null;
  const index = options.findIndex((item) => item.id === resolvedId);
  if (index >= 0) return index;
  return fallbackIndex;
};

export const decodeOptionId = (
  options: { id: string }[],
  index: number,
): string | null => {
  if (!isValidNonNegativeInt(index)) return null;
  if (index >= options.length) return null;
  const id = options[index]?.id;
  return typeof id === "string" && id ? id : null;
};

export const assertOptionsFitBits = (
  name: string,
  options: unknown[],
  bits: number,
): void => {
  if (options.length - 1 > maxValueFromBits(bits)) {
    throw new Error(`Share field "${name}" exceeds bit capacity`);
  }
};
