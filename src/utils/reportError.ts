/**
 * 统一错误上报（一句话定位：开发时看得见的控制台日志 + 线上能查到的监控事件）。
 *
 * 为什么要有：错误处理散落在十几个 catch 分支里，各自 `console.error`，
 * 结果线上出问题时监控收不到、开发时又要靠翻控制台。
 * 这里统一两条出口，并带上 `scope` 便于按模块过滤。
 *
 * 关键设计：本模块**不依赖 Sentry**。宿主（`main.tsx`）在初始化 Sentry 之后
 * 通过 `setErrorReporter()` 把上报函数接进来；没配监控的构建里，
 * 这里就只是「带作用域的控制台日志」，不会把监控 SDK 拉进产物。
 */

type Reporter = (error: unknown, scope: string) => void;

let customReporter: Reporter | null = null;

/** 由宿主注入上报实现；传 `null` 可撤销（测试用） */
export function setErrorReporter(reporter: Reporter | null): void {
  customReporter = reporter;
}

function send(error: unknown, scope: string): void {
  if (!customReporter) return;
  try {
    customReporter(error, scope);
  } catch {
    // 上报本身失败不能再抛
  }
}

/** 记录并上报一个错误；`scope` 用稳定的英文短标识，例如 "share" / "blueprint" */
export function reportError(scope: string, error: unknown): void {
  console.error(`[${scope}]`, error);
  send(error, scope);
}

/** 记录并上报一条非异常告警（例如某个可选能力不可用） */
export function reportWarning(
  scope: string,
  message: string,
  detail?: unknown,
): void {
  console.warn(`[${scope}] ${message}`, detail ?? "");
  send(new Error(`[${scope}] ${message}`), scope);
}
