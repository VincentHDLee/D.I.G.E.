/**
 * 顶栏「更多」菜单（一句话定位：`md`–`lg` 之间把隐私、帮助、GitHub、主题与语言
 * 收进一颗按钮里）。
 *
 * 为什么单独拆：与 `LanguageMenu` 同源同构，仍由 `useHeaderMenus` 管开关与键盘，
 * 这里只做渲染与一次关闭回调的编排。
 */

import { useI18n } from "../../i18n";
import { useTheme } from "../../utils/useTheme";
import Icon from "../ui/Icon";
import HeaderMoreMenu from "./HeaderMoreMenu";
import { BTN_ICON } from "./headerStyles";
import type { HeaderMenus } from "./useHeaderMenus";

export interface MoreMenuProps {
  /** `useHeaderMenus` 的整套菜单控制 */
  menus: HeaderMenus;
  onOpenPrivacyPolicy: () => void;
  onOpenQA: () => void;
}

export default function MoreMenu({
  menus,
  onOpenPrivacyPolicy,
  onOpenQA,
}: MoreMenuProps) {
  const { t } = useI18n();
  const { isLight, toggleTheme } = useTheme();
  const {
    showMoreMenu,
    moreMenuId,
    moreMenuButtonId,
    moreMenuRef,
    moreMenuButtonRef,
    moreMenuListRef,
    toggleMoreMenu,
    closeMoreMenu,
    handleMoreMenuKeyDown,
    handleMoreMenuButtonKeyDown,
  } = menus;

  return (
    <nav
      className="relative hidden md:block lg:hidden order-last"
      ref={moreMenuRef}
      aria-label={t("moreMenu")}
    >
      <button
        type="button"
        id={moreMenuButtonId}
        ref={moreMenuButtonRef}
        onClick={toggleMoreMenu}
        onKeyDown={handleMoreMenuButtonKeyDown}
        className={BTN_ICON}
        title={t("moreMenu")}
        aria-label={t("moreMenu")}
        aria-expanded={showMoreMenu}
        aria-haspopup="menu"
        aria-controls={showMoreMenu ? moreMenuId : undefined}
      >
        <Icon name="more_vert" />
      </button>
      {showMoreMenu && (
        <HeaderMoreMenu
          menuId={moreMenuId}
          menuButtonId={moreMenuButtonId}
          menuRef={moreMenuListRef}
          onMenuKeyDown={handleMoreMenuKeyDown}
          onClose={() => closeMoreMenu(false)}
          onOpenPrivacyPolicy={onOpenPrivacyPolicy}
          onOpenQA={onOpenQA}
          isLight={isLight}
          onToggleTheme={toggleTheme}
        />
      )}
    </nav>
  );
}
