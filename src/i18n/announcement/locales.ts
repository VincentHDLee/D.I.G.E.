/**
 * 公告与更新日志的语言包（**中英常驻，其余按需**）。
 *
 * 这组 JSON 单语言约 14 KB，8 语言合计 111 KB——而公告弹窗是点击才开的。
 * 常驻中英的理由同主文案：中文是主受众，英文是兜底语言。
 */

import en from "./locales.en.json";
import zh from "./locales.zh.json";
import type { AnnouncementLocaleContent } from "./types";

export type { AnnouncementLocaleContent };

const EAGER: Record<string, AnnouncementLocaleContent> = {
  en: en as AnnouncementLocaleContent,
  zh: zh as AnnouncementLocaleContent,
};

const LAZY: Record<string, () => Promise<{ default: unknown }>> = {
  ja: () => import("./locales.ja.json"),
  ko: () => import("./locales.ko.json"),
  ru: () => import("./locales.ru.json"),
  fr: () => import("./locales.fr.json"),
  de: () => import("./locales.de.json"),
  id: () => import("./locales.id.json"),
};

const loaded: Record<string, AnnouncementLocaleContent> = { ...EAGER };
const pending = new Map<string, Promise<void>>();

/** 取已加载的语言内容；未加载时返回 undefined（调用方负责先 ensure） */
export function getAnnouncementLocale(
  code: string,
): AnnouncementLocaleContent | undefined {
  return loaded[code];
}

/** 已加载的语言表（内容 ID 之类的用途只需要中英，见 utils/announcement） */
export function getLoadedAnnouncementLocales(): Record<
  string,
  AnnouncementLocaleContent
> {
  return loaded;
}

/** 确保某语言的公告/更新日志已加载 */
export function ensureAnnouncementLocale(code: string): Promise<void> {
  if (loaded[code]) return Promise.resolve();
  const loader = LAZY[code];
  if (!loader) return Promise.resolve();

  const existing = pending.get(code);
  if (existing) return existing;

  const task = loader()
    .then((mod) => {
      loaded[code] = mod.default as AnnouncementLocaleContent;
    })
    .catch(() => {
      // 失败时保持兜底：组件会退回英文
    })
    .finally(() => {
      pending.delete(code);
    });

  pending.set(code, task);
  return task;
}
