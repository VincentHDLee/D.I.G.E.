import { useState } from "react";
import { SITE_CONFIG } from "../../config/site";
import { APP_VERSION } from "../../config/version";
import { useI18n } from "../../i18n";
import type { FeedMode } from "../../types/feedMode";
import { useTheme } from "../../utils/useTheme";
import { hasUnreadAnnouncementOrChangelog } from "../modals/Announcement";
import Button from "../ui/Button";
import Icon from "../ui/Icon";
import UnreadDot from "../ui/UnreadDot";
import FeedModeSwitch from "./FeedModeSwitch";
import { BTN_ICON } from "./headerStyles";
import LanguageMenu from "./LanguageMenu";
import MoreMenu from "./MoreMenu";
import QqGroupEntry from "./QqGroupEntry";
import { useHeaderMenus } from "./useHeaderMenus";

export interface HeaderProps {
  onCalculate: () => void;
  onShare: () => void;
  onShowStatus?: (msg: string) => void;
  sidebarCollapsed: boolean;
  onToggleSidebar: () => void;
  onOpenAnnouncement: (tab: string) => void;
  onOpenPrivacyPolicy: () => void;
  onOpenQA: () => void;
  feedMode: FeedMode;
  onFeedModeChange: (mode: FeedMode) => void;
}

/**
 * 顶栏。
 *
 * 这一层只剩布局与入口按钮；四块交互各自成模块：
 *  ① 语言下拉 `LanguageMenu`、「更多」菜单 `MoreMenu`——开关与键盘在 `useHeaderMenus`
 *  ② 键盘焦点规则与「点外部关闭」的 DOM 助手在 `headerA11y.ts`
 *  ③ QQ 群气泡 `QqGroupEntry`——悬停计时在 `useQqPopover`
 *  ④ 主题切换只剩一颗按钮，直接绑 `useTheme`
 *
 * 响应式纪律：移动端折叠按钮与桌面端竖条共用 `sidebarCollapsed`，
 * 语言菜单 `lg` 以上显示、「更多」菜单 `md`–`lg` 显示，拆文件时不要改动这些断点。
 */
export default function Header({
  feedMode,
  onFeedModeChange,
  onCalculate,
  onShare,
  onShowStatus,
  sidebarCollapsed,
  onToggleSidebar,
  onOpenAnnouncement,
  onOpenPrivacyPolicy,
  onOpenQA,
}: HeaderProps) {
  const { t } = useI18n();
  const { isLight, toggleTheme } = useTheme();
  const [isHovered, setIsHovered] = useState(false);
  const menus = useHeaderMenus();

  return (
    <header className="bg-endfield-dark border-b border-endfield-gray-light p-2 sm:p-4 flex flex-nowrap items-center justify-between shrink-0 shadow-sm min-w-0">
      <div className="flex items-center gap-2 sm:gap-3">
        <button
          type="button"
          onClick={onToggleSidebar}
          className="relative md:hidden w-8 h-8 flex items-center justify-center text-endfield-yellow"
          title={sidebarCollapsed ? t("expandSidebar") : t("collapseSidebar")}
          aria-label={
            sidebarCollapsed ? t("expandSidebar") : t("collapseSidebar")
          }
          aria-expanded={!sidebarCollapsed}
        >
          <Icon name={sidebarCollapsed ? "menu" : "close"} />
          {hasUnreadAnnouncementOrChangelog() && <UnreadDot />}
        </button>

        <button
          type="button"
          onMouseEnter={() => setIsHovered(true)}
          onMouseLeave={() => setIsHovered(false)}
          className="hidden md:flex w-4 items-center justify-center cursor-pointer self-stretch bg-transparent border-none p-0"
          onClick={onToggleSidebar}
          title={sidebarCollapsed ? t("expandSidebar") : t("collapseSidebar")}
          aria-label={
            sidebarCollapsed ? t("expandSidebar") : t("collapseSidebar")
          }
          aria-expanded={!sidebarCollapsed}
        >
          <div
            className="h-full transition-all duration-200 bg-endfield-yellow-bg animate-pulse-glow"
            style={{
              width: isHovered ? "12px" : "4px",
              clipPath: isHovered
                ? sidebarCollapsed
                  ? "polygon(0 0, 100% 50%, 0 100%)"
                  : "polygon(0 50%, 100% 0, 100% 100%)"
                : "none",
            }}
            aria-hidden="true"
          />
        </button>
        <div className="flex flex-col justify-center">
          <div className="flex items-center gap-2">
            <a
              href={SITE_CONFIG.repoUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="group"
              title={t("github")}
              aria-label={t("openGithubProjectPage")}
            >
              <h1 className="text-base sm:text-lg font-bold text-endfield-text-light tracking-widest uppercase group-hover:text-endfield-yellow transition-colors">
                {t("appTitle")}
              </h1>
            </a>
            <button
              type="button"
              onClick={() => onOpenAnnouncement("changelog")}
              className="inline text-xs text-endfield-yellow border border-endfield-yellow/30 bg-endfield-yellow/5 px-1.5 py-px hover:bg-endfield-yellow/15 hover:border-endfield-yellow/50 cursor-pointer transition-colors"
              title={t("changelog")}
              aria-label={t("changelog")}
            >
              v{APP_VERSION}
            </button>
          </div>
          <p className="hidden md:block text-sm text-endfield-text tracking-wider mt-0.5">
            {t("appSubtitle")}
          </p>
        </div>
      </div>

      {/* 发电方式：项目早期功能留在第一位，高阶功能做次级页面 */}
      <div className="flex items-center mr-auto ml-2 sm:ml-3">
        <FeedModeSwitch mode={feedMode} onChange={onFeedModeChange} />
      </div>

      <div className="flex flex-nowrap items-center gap-2 sm:gap-3 shrink-0">
        {/* header-calculate：计算捷径，放在隐私入口左侧 */}
        <button
          type="button"
          onClick={onCalculate}
          className="hidden md:flex h-9 sm:h-10 px-3 items-center gap-1.5 bg-endfield-yellow text-endfield-black font-bold text-sm hover:brightness-110 transition-[filter] whitespace-nowrap"
          title={t("calculate")}
          aria-label={t("calculate")}
        >
          <Icon name="calculate" />
          <span className="hidden sm:inline">{t("calculate")}</span>
        </button>

        <button
          type="button"
          onClick={onOpenPrivacyPolicy}
          className={`hidden lg:flex ${BTN_ICON}`}
          title={t("privacyPolicyDetails")}
          aria-label={t("privacyPolicyDetails")}
        >
          <Icon name="policy" />
        </button>

        <button
          type="button"
          onClick={onOpenQA}
          className={`hidden lg:flex ${BTN_ICON}`}
          title={t("qa")}
          aria-label={t("qa")}
        >
          <Icon name="help_center" />
        </button>

        <button
          type="button"
          onClick={onShare}
          className={BTN_ICON}
          title={t("share")}
          aria-label={t("share")}
        >
          <Icon name="share" />
        </button>

        <button
          type="button"
          onClick={() => onOpenAnnouncement("announcement")}
          className={`relative hidden md:flex ${BTN_ICON}`}
          title={t("announcement")}
          aria-label={t("announcement")}
        >
          <Icon name="campaign" />
          {hasUnreadAnnouncementOrChangelog() && <UnreadDot />}
        </button>

        <QqGroupEntry onShowStatus={onShowStatus} />

        <a
          href={SITE_CONFIG.repoUrl}
          target="_blank"
          rel="noopener noreferrer"
          className={`hidden lg:flex ${BTN_ICON}`}
          title={t("github")}
          aria-label={t("openGithubProjectPage")}
        >
          <Icon icon="mdi:github" />
        </a>

        <button
          type="button"
          onClick={toggleTheme}
          className={`hidden lg:flex ${BTN_ICON}`}
          title={isLight ? t("themeSwitchDark") : t("themeSwitchLight")}
          aria-label={isLight ? t("themeSwitchDark") : t("themeSwitchLight")}
        >
          <Icon name={isLight ? "dark_mode" : "light_mode"} />
        </button>

        <MoreMenu
          menus={menus}
          onOpenPrivacyPolicy={onOpenPrivacyPolicy}
          onOpenQA={onOpenQA}
        />

        <LanguageMenu menus={menus} />

        <Button
          onClick={() => onCalculate()}
          variant="primary"
          className="md:hidden h-9 min-h-9 px-3 hover:-translate-y-0.5 uppercase glow-yellow"
          aria-label={t("calculate")}
        >
          <Icon name="calculate" />
          <span>{t("calculate")}</span>
        </Button>
      </div>
    </header>
  );
}
