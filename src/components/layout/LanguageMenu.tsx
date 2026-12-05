/**
 * 顶栏语言下拉（一句话定位：桌面端 `lg` 以上那颗语言按钮与它的 listbox）。
 *
 * 为什么单独拆：菜单的开关、键盘、焦点都已在 `useHeaderMenus`，这里只剩渲染。
 * 文案与语言表直接从 i18n 取，与 `HeaderMoreMenu` 的写法保持一致。
 */

import { useI18n } from "../../i18n";
import Icon from "../ui/Icon";
import type { HeaderMenus } from "./useHeaderMenus";

export interface LanguageMenuProps {
  /** `useHeaderMenus` 的整套菜单控制 */
  menus: HeaderMenus;
}

export default function LanguageMenu({ menus }: LanguageMenuProps) {
  const { t, locale, changeLocale, languageOptions } = useI18n();
  const currentLang = languageOptions.find((l) => l.code === locale);
  const {
    showLangMenu,
    langMenuId,
    langMenuButtonId,
    langMenuRef,
    langMenuButtonRef,
    langMenuListRef,
    toggleLangMenu,
    closeLangMenu,
    handleLangMenuKeyDown,
    handleLangMenuButtonKeyDown,
  } = menus;

  return (
    <nav
      className="relative hidden lg:block"
      ref={langMenuRef}
      aria-label={t("languageSwitcher")}
    >
      <button
        type="button"
        id={langMenuButtonId}
        ref={langMenuButtonRef}
        onClick={toggleLangMenu}
        onKeyDown={handleLangMenuButtonKeyDown}
        className="h-10 px-3 bg-endfield-gray border border-endfield-gray-light hover:border-endfield-yellow transition-colors flex items-center gap-2 text-sm text-endfield-text-light"
        aria-expanded={showLangMenu}
        aria-haspopup="listbox"
        aria-controls={showLangMenu ? langMenuId : undefined}
        aria-label={t("currentLanguageAriaLabel").replace(
          "{language}",
          currentLang ? currentLang.nativeName : "",
        )}
      >
        <Icon name="language" />
        <span>{currentLang ? currentLang.nativeName : ""}</span>
      </button>

      {showLangMenu && (
        <div
          id={langMenuId}
          ref={langMenuListRef}
          role="listbox"
          tabIndex={-1}
          onKeyDown={handleLangMenuKeyDown}
          aria-label={t("selectLanguage")}
          aria-labelledby={langMenuButtonId}
          className="absolute right-0 top-full mt-1 bg-endfield-gray border border-endfield-gray-light z-50 min-w-[140px] list-none p-0 m-0"
        >
          {languageOptions.map((lang) => (
            <button
              key={lang.code}
              type="button"
              role="option"
              aria-selected={locale === lang.code}
              tabIndex={locale === lang.code ? 0 : -1}
              onClick={() => {
                changeLocale(lang.code);
                closeLangMenu(true);
              }}
              className={`w-full px-3 py-2 text-left text-sm hover:bg-endfield-gray-light transition-colors ${
                locale === lang.code
                  ? "text-endfield-yellow"
                  : "text-endfield-text-light"
              }`}
              lang={lang.code}
            >
              {lang.nativeName}
            </button>
          ))}
        </div>
      )}
    </nav>
  );
}
