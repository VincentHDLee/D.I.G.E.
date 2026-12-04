/**
 * 兜底编排。
 *
 * 设计原则：**兜底不负责"让解出现"，而是"把不可行说清楚，并给出最接近的可行方向"。**
 * 因此每个建议都带 `changesIntent`，让界面能明确告知用户"这一步会改掉你的需求"。
 *
 * 完整目录与不推荐做法见
 * `docs/reviews/2026-12-02_three-architectures-research.md` 第二十六节。
 */
import type { FeedFailureReason, RatioWarning } from "./types";

export type FallbackId =
  | "F-01"
  | "F-02"
  | "F-03"
  | "F-04"
  | "F-05"
  | "F-06"
  | "F-07"
  | "F-08"
  | "F-09"
  | "F-10"
  | "F-11"
  | "F-12"
  | "F-13";

export interface FallbackSuggestion {
  id: FallbackId;
  /** i18n key，界面据此取文案 */
  messageKey: string;
  /** 是否会改变用户需求 */
  changesIntent: boolean;
  /** 展示顺序，越小越靠前 */
  order: number;
}

interface Meta {
  messageKey: string;
  changesIntent: boolean;
  order: number;
}

const META: Record<FallbackId, Meta> = {
  "F-01": { messageKey: "feedFallbackGridUp", changesIntent: false, order: 10 },
  "F-02": {
    messageKey: "feedFallbackPhase",
    changesIntent: false,
    order: 20,
  },
  "F-03": {
    messageKey: "feedFallbackSplitPools",
    changesIntent: false,
    order: 30,
  },
  "F-04": {
    messageKey: "feedFallbackWasteWindow",
    changesIntent: true,
    order: 40,
  },
  "F-05": {
    messageKey: "feedFallbackRatioDrift",
    changesIntent: true,
    order: 70,
  },
  "F-06": {
    messageKey: "feedFallbackFreeTail",
    changesIntent: true,
    order: 75,
  },
  "F-07": {
    messageKey: "feedFallbackDropFuel",
    changesIntent: true,
    order: 80,
  },
  "F-08": {
    messageKey: "feedFallbackEnergyShare",
    changesIntent: true,
    order: 85,
  },
  "F-09": {
    messageKey: "feedFallbackStapleMix",
    changesIntent: true,
    order: 50,
  },
  "F-10": {
    messageKey: "feedFallbackHigherTier",
    changesIntent: true,
    order: 60,
  },
  "F-11": {
    messageKey: "feedFallbackNonStapleFuel",
    changesIntent: true,
    order: 90,
  },
  "F-12": {
    messageKey: "feedFallbackImport",
    changesIntent: true,
    order: 100,
  },
  "F-13": {
    messageKey: "feedFallbackLowerTarget",
    changesIntent: true,
    order: 95,
  },
};

/** 各失败原因对应的建议集合（按需排列，最终再按 order 排序） */
const BY_FAILURE: Record<FeedFailureReason, FallbackId[]> = {
  "ratio-invalid": [],
  "ratio-window-empty": ["F-01", "F-05", "F-09", "F-10", "F-13", "F-12"],
  "lane-below-floor": ["F-09", "F-10", "F-05", "F-13"],
  "aggregate-ripple": ["F-02", "F-03", "F-05"],
  "pool-slot-exceeded": ["F-03", "F-07"],
  "supply-exhausted": ["F-12", "F-13", "F-09"],
  "transfer-cap-exceeded": ["F-13", "F-12"],
  "phase-unverified": ["F-02", "F-03"],
};

/** 有方案但证据等级不足时，追加的建议 */
const BY_EVIDENCE: FallbackId[] = ["F-02"];

export interface FallbackInput {
  failure?: FeedFailureReason;
  warnings?: RatioWarning[];
  /** 是否存在"已出解但依赖相位"的方案 */
  hasPhaseDependentPlan?: boolean;
}

/**
 * 生成兜底建议。
 * F-11（启用非主产电池）只在用户手动开启，不进入自动建议。
 */
export function suggestFallbacks(input: FallbackInput): FallbackSuggestion[] {
  const ids = new Set<FallbackId>();

  if (input.failure) {
    for (const id of BY_FAILURE[input.failure] ?? []) ids.add(id);
  }
  if (input.hasPhaseDependentPlan) {
    for (const id of BY_EVIDENCE) ids.add(id);
  }
  if (input.warnings?.some((w) => w.code === "gate-region-blocked")) {
    // 地区规则否决了准入口：先换本地常规组合，再考虑降功率
    ids.add("F-09");
    ids.add("F-10");
  }

  return [...ids]
    .map((id) => ({ id, ...META[id] }))
    .sort((a, b) => a.order - b.order);
}
