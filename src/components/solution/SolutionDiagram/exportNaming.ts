/**
 * 导出文件名里的定长片段（一句话定位：把「文件名里的分母与功率怎么写」收敛成纯函数）。
 *
 * 为什么单独拆：PNG / zip / 完整图三条导出路径原本各自拼过一次文件名，规则却是同一条
 * 「分母非法写 unknown、功率取整加 w」。重复三遍就没法保证下次改动一处不漏。
 */

/** 非法数值统一写法，避免文件名里出现 NaN / Infinity */
const UNKNOWN_TOKEN = "unknown";

/** 单条支路的文件名片段：分母 + 功率（含单位） */
export interface BranchExportTokens {
  /** 分母；非正数或非有限值写 unknown */
  denominatorToken: string;
  /** 功率取整并带单位，例如 `1200w`；非有限值写 `unknownw` */
  powerToken: string;
}

/** 单条支路的分母与功率片段 */
export function branchExportTokens(branch: {
  denominator?: unknown;
  power?: unknown;
}): BranchExportTokens {
  const denominator = Number(branch.denominator);
  const power = Number(branch.power);
  return {
    denominatorToken:
      Number.isFinite(denominator) && denominator > 0
        ? String(denominator)
        : UNKNOWN_TOKEN,
    powerToken: `${Number.isFinite(power) ? Math.round(power) : UNKNOWN_TOKEN}w`,
  };
}

/** 一组支路的功率合计（空值与非有限值按 0 计） */
export function sumBranchPower(
  branches: ReadonlyArray<{ power?: unknown }> | null | undefined,
): number {
  if (!Array.isArray(branches)) return 0;
  return branches.reduce((sum, branch) => {
    const branchPower = Number(branch?.power);
    return sum + (Number.isFinite(branchPower) ? branchPower : 0);
  }, 0);
}

/** 一组支路的合计功率片段，用于整包 zip / 完整图的文件名 */
export function branchesPowerToken(
  branches: ReadonlyArray<{ power?: unknown }> | null | undefined,
): string {
  return `${Math.round(sumBranchPower(branches))}w`;
}
