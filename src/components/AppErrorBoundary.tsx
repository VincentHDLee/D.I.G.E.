/**
 * 应用级错误边界（一句话定位：**任何渲染崩溃都不再是白屏，而是一句人话 + 恢复入口**）。
 *
 * 原来入口用的是 `<Sentry.ErrorBoundary fallback={<div>Something went wrong.</div>}>`：
 * 用户看到一句英文、没有恢复路径，错误也没进统一上报。
 *
 * 分级：
 * - `fatal`（默认，包住整棵应用）：整页兜底 + 刷新；
 * - `recoverable`（包局部区块）：只占一块，给"重试"并重置子树。
 */

import { Component, type ErrorInfo, type ReactNode } from "react";
import ErrorFallback, { reportRenderCrash } from "./ErrorFallback";

export interface AppErrorBoundaryProps {
  children: ReactNode;
  level?: "fatal" | "recoverable";
}

interface AppErrorBoundaryState {
  error: unknown;
}

export default class AppErrorBoundary extends Component<
  AppErrorBoundaryProps,
  AppErrorBoundaryState
> {
  state: AppErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: unknown): AppErrorBoundaryState {
    return { error };
  }

  componentDidCatch(error: unknown, info: ErrorInfo): void {
    reportRenderCrash(error, info.componentStack ?? undefined);
  }

  private handleRetry = (): void => {
    this.setState({ error: null });
  };

  render(): ReactNode {
    const level = this.props.level ?? "fatal";
    if (this.state.error) {
      return (
        <ErrorFallback
          level={level}
          error={this.state.error}
          onRetry={level === "recoverable" ? this.handleRetry : undefined}
        />
      );
    }
    return this.props.children;
  }
}
