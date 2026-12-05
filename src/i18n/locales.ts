/**
 * 语言包加载器（一句话定位：**中文和英文常驻，其余六种按需下载**）。
 *
 * 为什么不是全量静态：8 种语言 × 350 条文案 ≈ 187 KB 原始 JSON，
 * 打包后是首屏最大的一个 chunk，但用户只用得上一种。
 * 选 `zh` / `en` 常驻的理由：中文是主受众（首屏不必再多一次请求），
 * 英文是 `t()` 的兜底语言（任何情况下都要能取到）。
 *
 * 其余语言通过 `ensureLocale()` 拉取，结果进模块级缓存，
 * 因此在同一会话内切换语言只付一次下载成本。
 */

import en from "./locales.en.json";
import zh from "./locales.zh.json";

export type LocaleMessages = Record<string, string>;

/** 常驻语言：不参与动态加载 */
const EAGER: Record<string, LocaleMessages> = { en, zh };

/** 按需语言：键即语言码 */
const LAZY: Record<string, () => Promise<{ default: LocaleMessages }>> = {
  ja: () => import("./locales.ja.json"),
  ko: () => import("./locales.ko.json"),
  ru: () => import("./locales.ru.json"),
  fr: () => import("./locales.fr.json"),
  de: () => import("./locales.de.json"),
  id: () => import("./locales.id.json"),
};

/** 已加载的语言表；初值是常驻语言，动态语言加载后并入 */
const loaded: Record<string, LocaleMessages> = { ...EAGER };

/** 正在加载中的语言，避免同一语言并发触发多次 import */
const pending = new Map<string, Promise<void>>();

export const languageOptions = [
  { code: "en", nativeName: "English", i18nKey: "langEnglish", flag: "🇺🇸" },
  { code: "zh", nativeName: "中文", i18nKey: "langChinese", flag: "🇨🇳" },
  { code: "ja", nativeName: "日本語", i18nKey: "langJapanese", flag: "🇯🇵" },
  { code: "ko", nativeName: "한국어", i18nKey: "langKorean", flag: "🇰🇷" },
  { code: "ru", nativeName: "Русский", i18nKey: "langRussian", flag: "🇷🇺" },
  { code: "fr", nativeName: "Français", i18nKey: "langFrench", flag: "🇫🇷" },
  { code: "de", nativeName: "Deutsch", i18nKey: "langGerman", flag: "🇩🇪" },
  {
    code: "id",
    nativeName: "Bahasa Indonesia",
    i18nKey: "langIndonesian",
    flag: "🇮🇩",
  },
];

const SUPPORTED = new Set(Object.keys(EAGER).concat(Object.keys(LAZY)));

export function isSupportedLocale(code: string | null | undefined): boolean {
  return typeof code === "string" && SUPPORTED.has(code);
}

/** 已加载的语言表快照（浅拷贝，供 React state 使用） */
export function getLoadedMessages(): Record<string, LocaleMessages> {
  return { ...loaded };
}

/** 取某个语言的消息表；未加载返回 undefined */
export function getMessages(code: string): LocaleMessages | undefined {
  return loaded[code];
}

/**
 * 解析首屏语言：URL `?lang=` > localStorage > 浏览器语言 > 英文。
 * 纯读，不做副作用，便于在挂载前调用。
 */
export function resolveInitialLocale(): string {
  if (typeof window === "undefined") return "en";
  const fromUrl = new URLSearchParams(window.location.search).get("lang");
  if (isSupportedLocale(fromUrl)) return fromUrl as string;

  const saved = window.localStorage.getItem("language");
  if (isSupportedLocale(saved)) return saved as string;

  const browser = navigator.language?.split("-")[0];
  if (isSupportedLocale(browser)) return browser as string;

  return "en";
}

/** 确保某语言已加载；常驻语言与已缓存语言直接返回 */
export function ensureLocale(code: string): Promise<void> {
  if (loaded[code]) return Promise.resolve();
  const loader = LAZY[code];
  if (!loader) return Promise.resolve();

  const existing = pending.get(code);
  if (existing) return existing;

  const task = loader()
    .then((mod) => {
      loaded[code] = mod.default;
    })
    .catch(() => {
      // 加载失败时保留兜底：`t()` 会退到英文
    })
    .finally(() => {
      pending.delete(code);
    });

  pending.set(code, task);
  return task;
}
