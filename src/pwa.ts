import { registerSW } from "virtual:pwa-register";
import { reportWarning } from "./utils/reportError";

const UPDATE_CHECK_INTERVAL = 60 * 60 * 1000; // check every 1 hour

let updateCallback: (() => void) | null = null;

export function onNeedRefresh(cb: () => void) {
  updateCallback = cb;
}

export let applyUpdate: (() => void) | null = null;

export function initPWA() {
  const updateSW = registerSW({
    immediate: true,
    onNeedRefresh() {
      applyUpdate = () => updateSW(true);
      updateCallback?.();
    },
    onOfflineReady() {
      // silently ready
    },
    onRegisteredSW(_url, registration) {
      if (!registration) return;
      setInterval(() => {
        if (!navigator.onLine) return;
        void registration.update().catch((error) => {
          reportWarning("pwa-update", "Service worker 更新检查失败", error);
        });
      }, UPDATE_CHECK_INTERVAL);
    },
  });
}
