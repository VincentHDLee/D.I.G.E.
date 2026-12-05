/** 常见问题（QA）弹窗的语言包：**中英常驻，其余按需** */

import en from "./locales.en.json";
import zh from "./locales.zh.json";

export type QaLocaleContent = Record<string, unknown>;

const EAGER: Record<string, QaLocaleContent> = { en, zh };

const LAZY: Record<string, () => Promise<{ default: unknown }>> = {
  ja: () => import("./locales.ja.json"),
  ko: () => import("./locales.ko.json"),
  ru: () => import("./locales.ru.json"),
  fr: () => import("./locales.fr.json"),
  de: () => import("./locales.de.json"),
  id: () => import("./locales.id.json"),
};

const loaded: Record<string, QaLocaleContent> = { ...EAGER };
const pending = new Map<string, Promise<void>>();

/** 取已加载的 QA 内容；未加载返回 undefined */
export function getQaLocale(code: string): QaLocaleContent | undefined {
  return loaded[code];
}

/** 确保某语言的 QA 内容已加载 */
export function ensureQaLocale(code: string): Promise<void> {
  if (loaded[code]) return Promise.resolve();
  const loader = LAZY[code];
  if (!loader) return Promise.resolve();

  const existing = pending.get(code);
  if (existing) return existing;

  const task = loader()
    .then((mod) => {
      loaded[code] = mod.default as QaLocaleContent;
    })
    .catch(() => {
      // 失败时组件退回英文
    })
    .finally(() => {
      pending.delete(code);
    });

  pending.set(code, task);
  return task;
}
