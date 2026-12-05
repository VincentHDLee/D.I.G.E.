/**
 * 流程图视图的共用类型（一句话定位：`blueprint | simple` 两种画法与 i18n `t` 签名的唯一出处）。
 *
 * 为什么不放进 `types/`：这两个都是**纯视图概念**，求解、分享、存档都不会读它；
 * 放进领域层会让下层反向依赖 UI。集中在这里只是为了让拆分后的几个模块不互相 import。
 */

/** 流程图两种画法：蓝图格阵 / 简化线图 */
export type DiagramViewMode = "blueprint" | "simple";

/** i18n 的 `t`：带可选插值参数的完整签名 */
export type DiagramTranslate = (
  key: string,
  vars?: Record<string, string | number>,
) => string;

/** 方案里的燃料引用：图表只读 id 与多语言名，不读功率与燃烧时长 */
export interface DiagramFuelRef {
  id?: string;
  name?: Record<string, string>;
}
