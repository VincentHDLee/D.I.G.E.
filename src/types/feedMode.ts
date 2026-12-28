/**
 * 发电方式（一句话定位：**"震荡发电 / 高级震荡 / 二进制稳流"这个枚举，属于领域词汇而不是某个组件的私有类型**）。
 *
 * 为什么单独放：这个类型原本定义在 `components/layout/FeedModeSwitch.tsx` 里，
 * 结果 hooks 与 utils 为了用它不得不反向依赖组件层——
 * 一个枚举不该让底层模块依赖 UI。放到 types 后依赖方向恢复单向。
 */

export type FeedMode = "oscillate" | "custom" | "binary";

/** 所有发电方式，顺序即界面展示顺序 */
export const FEED_MODES: readonly FeedMode[] = [
  "oscillate",
  "custom",
  "binary",
];

/** 归一化外部输入（本地存储、旧分享码）：未知值一律回落到震荡发电 */
export function normalizeFeedMode(value: unknown): FeedMode {
  return value === "custom" || value === "binary" ? value : "oscillate";
}
