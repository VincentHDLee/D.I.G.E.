/**
 * 分支描述（一句话定位：把「这条支路怎么限速、用了几种分流器」拼成一句给人看的话）。
 *
 * 为什么单独拆：这句文案原来由求解侧 `inputRate.buildDescription()` 硬编码中文产出，
 * 存进 `branch.description` 一路透传到界面——德语界面下它照样是中文。
 * 现在只保留结构化字段（`requiresLimiter` / `limiterSpeed` / `splitterCount`），
 * 文案在这里按当前语言现算，页面与导出的 PNG 共用同一份结果。
 */

/** i18n 的 `t`：带插值的完整签名 */
export type BranchTranslate = (
  key: string,
  vars?: Record<string, string | number>,
) => string;

/** 描述只读这三项，避免把整个分支对象绑进来 */
export interface BranchDescriptionSlice {
  requiresLimiter?: boolean;
  limiterSpeed?: number | null;
  splitterCount?: { split2: number; split3: number; total: number } | null;
}

/**
 * 限速档位换算成「相对满速 30 的 k/5」标签。
 * 与 `inputRate` 里 `k = perMin / 6` 同口径：6/分 → `1/5`，12/分 → `2/5`。
 * 非整数档保留小数原值；非法值返回 null。
 */
export function limiterRatioLabel(limiterSpeed: number): string | null {
  const k = Number(limiterSpeed) / 6;
  if (!Number.isFinite(k) || k <= 0) return null;
  return Math.abs(k - Math.round(k)) < 1e-9 ? `${Math.round(k)}/5` : `${k}/5`;
}

/**
 * 生成分支描述：`准入口限速：12/分钟 [2/5] + 2 个二分分流器 + 1 个三分分流器`。
 * 没有限速也没有分流器时返回「直通」——这与拆分前的兜底一致。
 */
export function describeBranch(
  branch: BranchDescriptionSlice,
  t: BranchTranslate,
): string {
  const parts: string[] = [];

  const limiterSpeed = Number(branch.limiterSpeed);
  if (
    branch.requiresLimiter &&
    branch.limiterSpeed != null &&
    Number.isFinite(limiterSpeed)
  ) {
    const ratio = limiterRatioLabel(limiterSpeed);
    if (ratio) {
      parts.push(
        t("branchDescLimiter", { speed: String(limiterSpeed), ratio }),
      );
    }
  }

  const split2 = Math.max(
    0,
    Math.round(Number(branch.splitterCount?.split2) || 0),
  );
  const split3 = Math.max(
    0,
    Math.round(Number(branch.splitterCount?.split3) || 0),
  );
  if (split2 > 0) parts.push(t("branchDescSplit2", { count: split2 }));
  if (split3 > 0) parts.push(t("branchDescSplit3", { count: split3 }));

  if (parts.length === 0) return t("branchDescDirect");
  return parts.join(" + ");
}
