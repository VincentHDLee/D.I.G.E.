import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import { APP_VERSION } from "./config/version";
import "./index.css";
import * as Sentry from "@sentry/react";
import { clarity } from "react-microsoft-clarity";
import AppErrorBoundary from "./components/AppErrorBoundary";
import { ensureLocale, resolveInitialLocale } from "./i18n/locales";
import { initPWA } from "./pwa";
import { setErrorReporter } from "./utils/reportError";

const clarityId = import.meta.env.VITE_CLARITY_ID;
if (clarityId) {
  clarity.init(clarityId);
}

const sentryDsn = import.meta.env.VITE_SENTRY_DSN;
const replaysSessionSampleRate = 0.1;
const replaysOnErrorSampleRate = 1.0;
if (sentryDsn) {
  Sentry.init({
    dsn: sentryDsn,
    environment: import.meta.env.MODE,
    release: APP_VERSION,
    integrations: [
      Sentry.replayIntegration({
        maskAllText: false,
        blockAllMedia: false,
        maskAllInputs: true,
      }),
    ],
    replaysSessionSampleRate,
    replaysOnErrorSampleRate,
  });
  // 监控就绪后接管统一上报；没配 DSN 的构建里 reportError 只打控制台
  setErrorReporter((error, scope, context) => {
    Sentry.captureException(error, {
      tags: { scope },
      extra: context,
    });
  });
}

initPWA();

const rootElement = document.getElementById("root");
if (!rootElement) {
  throw new Error("Root element #root was not found.");
}

/**
 * 挂载前先把首屏语言包准备好。
 *
 * 中英文是常驻包，这一步几乎立即返回；其余语言会在渲染前完成一次
 * 小体积 JSON 的动态加载，从而避免「先按英文渲染、再切成用户语言」的闪烁。
 */
async function bootstrap(): Promise<void> {
  const initialLocale = resolveInitialLocale();
  await ensureLocale(initialLocale);

  ReactDOM.createRoot(rootElement as HTMLElement).render(
    <AppErrorBoundary level="fatal">
      <React.StrictMode>
        <App initialLocale={initialLocale} />
      </React.StrictMode>
    </AppErrorBoundary>,
  );
}

void bootstrap();
