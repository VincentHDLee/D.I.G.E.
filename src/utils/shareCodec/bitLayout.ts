/**
 * 分享码的位布局 —— 公共入口（一句话定位：**对外仍是这一份协议面**，实现按职责拆成六块）。
 *
 * 位打包最容易出事的是「往中间插字段导致后面全部偏移」，所以表的顺序与这里的导出名
 * 都必须稳定；守卫是 `shareParams.layout.test.ts` 的极值往返与
 * `share-state-preservation.test.ts` 的金样本 token。
 *
 * 拆分后的六块（2026-12-05）：
 *  ① `shareBits`：位宽常量、Base52 编解码、非负整数与选项下标校验
 *  ② `shareFieldFactories`：三个字段构造器 + 统一编号
 *  ③ `shareFieldTables`：`SHARE_FIELDS` / `WIDE_CONFIG_FIELDS` / 草稿附录 / `LAYOUT_FIELDS`
 *  ④ `shareParamsType`：`ShareParams` 扁平形状
 *  ⑤ `sharePreservation`：编码前保真准入
 *  ⑥ `shareDraftState` / `shareOverrides`：草稿附录与主副燃料覆盖值展开
 *
 * 依赖单向：`bits` ← `factories` ← `tables`；`bits` ← `preservation` ← `draftState`；
 * `overrides` 与 `type` 只依赖叶子，未引入环。
 *
 * 本文件只留两个小助手与再导出。**新增协议字段请改 `shareFieldTables`，并且只往末尾追加。**
 */

import { PARAM_LIMITS } from "../constants";

export {
  BASE_SLOTS,
  encodeOptionIndex,
  fromBase52,
  isValidNonNegativeInt,
  LEGACY_TARGET_POWER_MAX,
  PHASE_OFFSET_FIELD_KEYS,
  POOL_SLOTS,
  RATIO_SLOTS,
  RATIO_TOLERANCE_STEPS,
  SHARE_PARAM_KEY,
  toBase52,
} from "./shareBits";
export { appendDraftState } from "./shareDraftState";
export { LAYOUT_FIELDS, WIDE_CONFIG_FIELDS } from "./shareFieldTables";
export { flattenOverrides, unflattenOverrides } from "./shareOverrides";
export type { ShareParams } from "./shareParamsType";
export { findSharePreservationIssue } from "./sharePreservation";

/** 分支数收敛到求解器允许的区间 */
export const clampMaxBranches = (value: unknown): number => {
  const numeric = Math.round(Number(value));
  if (!Number.isFinite(numeric)) return PARAM_LIMITS.MAX_BRANCHES;
  return Math.min(
    PARAM_LIMITS.MAX_BRANCHES,
    Math.max(PARAM_LIMITS.MIN_BRANCHES, numeric),
  );
};

/** `phaseOffsetBranchN` → N；不是这种键名就返回 null */
export const getPhaseOffsetBranchIndex = (key: string): number | null => {
  const match = /^phaseOffsetBranch(\d+)$/.exec(key);
  if (!match) return null;
  const index = Number(match[1]);
  return Number.isInteger(index) && index > 0 ? index : null;
};
