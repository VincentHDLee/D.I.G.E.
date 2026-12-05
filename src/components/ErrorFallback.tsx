/**
 * 渲染兜底界面（一句话定位：**白屏之外的最后一层体面**）。
 *
 * 现在入口只有一个笼统的 `Something went wrong.`：
 * 既不告诉用户"存档还在、刷新即可恢复"，也没有把错误交给统一上报。
 *
 * 这里拆两级：
 * 1. `fatal`：整棵应用崩了 —— 给一句人话 + 刷新按钮，并提示本地存档不受影响；
 * 2. `recoverable`：局部区块崩了 —— 只占一块区域，给"重试"。
 *
 * 注意：兜底界面在 `I18nProvider` 之外，**不能依赖 i18n hook**，
 * 因此文案用中英双语并排，保证任何语言环境下都读得懂。
 */

import { reportError } from "../utils/reportError";

export type ErrorFallbackLevel = "fatal" | "recoverable";

export interface ErrorFallbackProps {
  level: ErrorFallbackLevel;
  error?: unknown;
  /** 重置这棵子树；缺省时整页刷新 */
  onRetry?: () => void;
}

/** 把任意错误压成一行可读文本，避免把堆栈整段糊在界面上 */
export function describeError(error: unknown): string {
  if (!error) return "";
  if (error instanceof Error) return error.message.slice(0, 200);
  return String(error).slice(0, 200);
}

export default function ErrorFallback({
  level,
  error,
  onRetry,
}: ErrorFallbackProps) {
  const detail = describeError(error);
  const fatal = level === "fatal";

  return (
    <div
      role="alert"
      className={
        fatal
          ? "min-h-screen flex items-center justify-center bg-endfield-black text-endfield-text p-6"
          : "flex flex-col gap-2 border border-red-400/40 bg-red-400/5 p-3 text-sm"
      }
    >
      <div className="max-w-md space-y-2">
        <p className="font-bold">
          {fatal
            ? "界面出错了 / Something went wrong"
            : "这块内容渲染失败 / This section failed to render"}
        </p>
        <p className="text-xs opacity-80">
          {fatal
            ? "刷新页面即可恢复；本地存档与分享码不受影响。 / Reload to recover. Your saved profiles are safe."
            : "其余内容仍可正常使用；可尝试重试。 / The rest of the page still works."}
        </p>
        {detail ? (
          <p className="text-xs opacity-60 break-all">{detail}</p>
        ) : null}
        <button
          type="button"
          onClick={() => {
            if (onRetry) {
              onRetry();
              return;
            }
            if (typeof window !== "undefined") window.location.reload();
          }}
          className="mt-2 px-3 py-1.5 text-xs border border-endfield-yellow text-endfield-yellow hover:bg-endfield-yellow/10"
        >
          {fatal ? "刷新页面 / Reload" : "重试 / Retry"}
        </button>
      </div>
    </div>
  );
}

/** 记录一次渲染崩溃；由错误边界调用，集中在这里便于测试 */
export function reportRenderCrash(error: unknown, componentStack?: string) {
  reportError("render", error, {
    componentStack: (componentStack ?? "").slice(0, 400),
  });
}
