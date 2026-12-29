import { useEffect, useRef, useState } from "react";
import Footer from "./components/Footer";
import Header from "./components/layout/Header";
import Sidebar from "./components/layout/Sidebar";
import Announcement, {
  shouldShowAnnouncement,
} from "./components/modals/Announcement";
import ErrorState from "./components/modals/ErrorState";
import ImportProfileModal from "./components/modals/ImportProfileModal";
import PrivacyPolicyModal from "./components/modals/PrivacyPolicyModal";
import QAModal from "./components/modals/QAModal";
import SaveProfileModal from "./components/modals/SaveProfileModal";
import ShareModal from "./components/modals/ShareModal";
import DirtyOverlay from "./components/overlays/DirtyOverlay";
import LoadingOverlay from "./components/overlays/LoadingOverlay";
import ShareStatusToast from "./components/overlays/ShareStatusToast";
import UpdateToast from "./components/overlays/UpdateToast";
import BinaryStabilizer from "./components/solution/BinaryStabilizer";
import SolutionList from "./components/solution/SolutionList";
import { useCalculation } from "./hooks/useCalculation";
import { useFeedModeState } from "./hooks/useFeedModeState";
import { useProfiles } from "./hooks/useProfiles";
import { useShareFlow } from "./hooks/useShareFlow";
import { useSolverState } from "./hooks/useSolverState";
import { I18nProvider, useI18n } from "./i18n";
import type { CalcParams } from "./types/calc";
import type { FeedMode } from "./types/feedMode";
import type { ProfilesStorageState } from "./types/profile";
import {
  type CalcInputSnapshot,
  sameCalcInput,
} from "./utils/calcInputSnapshot";
import { normalizeProfileParams } from "./utils/profileParams";
import { getActiveProfile, loadProfilesStorage } from "./utils/profileStorage";
import { normalizeFactoryRegion } from "./utils/regionLimiter";
import { getShareParamsFromUrl } from "./utils/shareParams";
import { resolveStartupTargetPower } from "./utils/targetPowerDefaults";
import { isTargetPowerTouched } from "./utils/targetPowerTouch";

const PRIVACY_FOOTER_DISMISSED_KEY = "dige-privacy-footer-dismissed";

interface BootstrapState {
  params: CalcParams;
  profileState: ProfilesStorageState;
  isUrlSession: boolean;
  sharedFeedMode?: FeedMode;
}

const getBootstrapState = (): BootstrapState => {
  const profileState = loadProfilesStorage();
  if (typeof window !== "undefined") {
    const sharedParams = getShareParamsFromUrl();
    if (sharedParams) {
      // 分享码是不可信输入：先归一化，坏数据一律丢弃，绝不进求解链路。
      // 旧码里的 ratioConfig 已不再识别，按未知字段忽略。
      return {
        params: normalizeProfileParams(sharedParams),
        profileState,
        isUrlSession: true,
        sharedFeedMode: sharedParams.sharedFeedMode,
      };
    }
  }
  const active = getActiveProfile(profileState);
  const normalized = normalizeProfileParams(active?.params);
  /**
   * 目标发电量：用户从没亲手设过就按地区随机，且**每次打开都重新随机**。
   * 一旦用户输入过 / 导入过分享码 / 选过存档，就永远优先用保存的值。
   */
  const params = {
    ...normalized,
    targetPower: resolveStartupTargetPower({
      region: normalizeFactoryRegion(normalized.factoryRegion),
      storedTargetPower: normalized.targetPower,
      touched: isTargetPowerTouched(),
    }),
  };
  return { params, profileState, isUrlSession: false };
};

interface AppContentProps {
  onOpenAnnouncement: (tab: string) => void;
  onOpenPrivacyPolicy: () => void;
  onOpenQA: () => void;
}

function AppContent({
  onOpenAnnouncement,
  onOpenPrivacyPolicy,
  onOpenQA,
}: AppContentProps) {
  const { t } = useI18n();
  const bootstrapRef = useRef<BootstrapState | null>(null);
  if (!bootstrapRef.current) {
    bootstrapRef.current = getBootstrapState();
  }
  const bootstrap = bootstrapRef.current;

  const [params, setParams] = useState<CalcParams>(() => bootstrap.params);

  /**
   * 「参数已修改」遮罩。放在求解器之前声明：首批结果到达时由求解器回调收起它。
   */
  const [showDirtyOverlay, setShowDirtyOverlay] = useState(false);

  /**
   * 求解结果相关状态与服务（方案、决策盘、选中项、诊断、worker 生命周期）全部收在这里。
   */
  const solver = useSolverState({
    params,
    onFirstResult: () => setShowDirtyOverlay(false),
  });
  const {
    solutions,
    matrix,
    defaultSelection,
    selectedIndex,
    isLoading,
    showError,
    lastDiagnosis,
    lastPoolAdjust,
  } = solver;

  /**
   * 发电方式、每模式结果缓存与「参数已修改」判定。
   */
  const mode = useFeedModeState({
    params,
    solver,
    initialIsUrlSession: bootstrap.isUrlSession,
    initialSharedFeedMode: bootstrap.sharedFeedMode,
    onDirtyOverlay: setShowDirtyOverlay,
  });
  const {
    feedMode,
    setFeedMode,
    modeInput,
    currentCalcInput,
    paramsDirty,
    recordCalcInput,
    autoCalculatePendingRef,
    feedModeRef,
    modeSnapshotRef,
  } = mode;

  /** 常规、随机、存档激活和锁定投料共用计算入口。 */
  const calculation = useCalculation({
    params,
    setParams,
    feedMode,
    solver,
    recordCalcInput,
    autoCalculatePendingRef,
  });
  const share = useShareFlow({
    params,
    feedMode,
    paramsDirty,
    solutions,
    selectedIndex,
  });

  /**
   * 存档：本地持久化、自动保存、切换与导入导出。
   */
  const profiles = useProfiles({
    params,
    initialProfileState: bootstrap.profileState,
    initialIsUrlSession: bootstrap.isUrlSession,
    setParams,
    onActivateSharedMode: mode.activateSharedMode,
    onActivateParams: (nextParams) => {
      setShowDirtyOverlay(false);
      calculation.calculate(nextParams);
    },
    onStatus: share.showStatus,
    t,
  });
  const {
    profileState,
    isUrlSession,
    profileModalOpen,
    profileModalMode,
    profileModalInitialName,
    importModalOpen,
    openSaveAsModal,
    openRenameModal,
    confirmProfileModal,
    selectProfile,
    deleteProfile,
    saveUrlSessionToLocal,
    openImportModal,
    closeImportModal,
    confirmImport,
  } = profiles;

  const [showPrivacyFooter, setShowPrivacyFooter] = useState(() => {
    if (typeof window === "undefined") return true;
    return localStorage.getItem(PRIVACY_FOOTER_DISMISSED_KEY) !== "1";
  });
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

  /**
   * 目标功率去抖。
   *
   * 直接绑输入框会让每敲一个字符就跑一次完整比例搜索（枚举上万组合），
   * 输入 "9565" 会在 "9"、"95"、"956" 各触发一次，浏览器直接卡死。
   */
  const [debouncedTargetPower, setDebouncedTargetPower] = useState(
    () => Number(params.targetPower) || 0,
  );
  useEffect(() => {
    const next = Number(params.targetPower) || 0;
    if (next === debouncedTargetPower) return;
    const timer = setTimeout(() => setDebouncedTargetPower(next), 350);
    return () => clearTimeout(timer);
  }, [params.targetPower, debouncedTargetPower]);

  /**
   * 用户点过「忽略警告」的那一份输入。
   * 存成输入快照而不是布尔：输入一变，忽略状态自动失效，不用再去各条路径里手工复位。
   */
  const [dismissedInput, setDismissedInput] =
    useState<CalcInputSnapshot<CalcParams> | null>(null);
  const dirtyDismissed =
    dismissedInput !== null && sameCalcInput(dismissedInput, currentCalcInput);
  /**
   * 计算入口与自动触发：唯一管线在这里，顶栏 / 侧栏 / 遮罩 / 首屏 / 切模式补算都走 runNow。
   */
  const { runNow, randomise, applyMaxWaste, applyPoolRate } = calculation;

  return (
    <div className="bg-endfield-black text-endfield-text-light font-sans h-screen flex flex-col overflow-hidden">
      <Header
        onCalculate={runNow}
        onShare={share.openShareModal}
        onShowStatus={share.showStatus}
        sidebarCollapsed={sidebarCollapsed}
        onToggleSidebar={() => setSidebarCollapsed(!sidebarCollapsed)}
        onOpenAnnouncement={onOpenAnnouncement}
        onOpenPrivacyPolicy={onOpenPrivacyPolicy}
        onOpenQA={onOpenQA}
        feedMode={feedMode}
        onFeedModeChange={setFeedMode}
      />

      <ShareStatusToast
        message={share.statusMessage}
        visible={share.statusVisible}
      />

      <div className="flex-1 flex overflow-hidden">
        <Sidebar
          params={params}
          solution={solutions[selectedIndex]}
          calculating={isLoading}
          onLockFeedChange={calculation.calculate}
          setParams={setParams}
          collapsed={sidebarCollapsed}
          onClose={() => setSidebarCollapsed(true)}
          onCalculate={runNow}
          onRandomCalculate={randomise}
          feedMode={feedMode}
          onOpenAnnouncement={onOpenAnnouncement}
          onOpenPrivacyPolicy={onOpenPrivacyPolicy}
          onOpenQA={onOpenQA}
        />

        <section
          aria-label={t("mainContentArea")}
          className="flex-1 overflow-hidden border-0 p-0 m-0 min-w-0 dige-main-field relative"
          onMouseEnter={() =>
            paramsDirty && !dirtyDismissed && setShowDirtyOverlay(true)
          }
          onMouseLeave={() => setShowDirtyOverlay(false)}
        >
          <main className="mx-auto w-full max-w-[1800px] h-full flex flex-col min-w-0 bg-endfield-black/92 backdrop-blur-[1px] relative overflow-hidden">
            {feedMode === "binary" ? (
              <BinaryStabilizer params={params} />
            ) : (
              <SolutionList
                feedMode={feedMode}
                solutions={solutions}
                selectedIndex={selectedIndex}
                isRefining={solver.isRefining}
                selectionExpired={solver.selectionExpired}
                onSelectSolution={solver.selectSolution}
                params={params}
                diagnosis={lastDiagnosis}
                onApplyMaxWaste={applyMaxWaste}
                showPhaseSettings={feedMode === "custom" && !paramsDirty}
                onApplyPoolRate={applyPoolRate}
                matrix={matrix}
                defaultSelection={defaultSelection}
                profile={{
                  profiles: profileState.profiles,
                  activeProfileId: profileState.activeProfileId,
                  isUrlSession,
                  onSelectProfile: selectProfile,
                  onSaveAs: openSaveAsModal,
                  onRename: openRenameModal,
                  onDelete: deleteProfile,
                  onSaveUrlSessionToLocal: saveUrlSessionToLocal,
                  onImportCode: openImportModal,
                }}
              />
            )}

            {/* 搜索已搬到 Worker，主线程只负责收发 */}
            <LoadingOverlay isLoading={isLoading && feedMode !== "binary"} />
          </main>

          <DirtyOverlay
            // 计算进行中不叠脏遮罩：那一刻的 loading 才是用户要看的信息
            show={showDirtyOverlay && paramsDirty && !isLoading}
            canRestore={modeInput !== null}
            onCalculate={() => {
              // 与顶栏 / 侧栏同一个入口：必须走模式投影，不能直连底层求解
              runNow();
              setShowDirtyOverlay(false);
            }}
            onRestore={() => {
              if (!modeInput) return;
              // 回滚到「当前模式这份结果是按哪组输入算的」，不是内部投影出来的池参数
              setParams({ ...modeInput.params });
              // 输入回到旧值后，旧结果也一并拿回来（切模式时只是不显示，没有丢掉）
              const cached = modeSnapshotRef.current.get(feedModeRef.current);
              if (cached) {
                solver.setSolutions(cached.solutions);
                solver.setMatrix(cached.matrix);
                solver.setDefaultSelection(cached.defaultSelection);
                solver.setSelectedIndex(cached.selectedIndex);
                solver.setLastDiagnosis(cached.lastDiagnosis);
                solver.setLastPoolAdjust(cached.lastPoolAdjust);
              }
              setShowDirtyOverlay(false);
            }}
            onDismiss={() => {
              setShowDirtyOverlay(false);
              setDismissedInput(currentCalcInput);
            }}
          />
        </section>
      </div>

      <Footer
        show={showPrivacyFooter}
        onDismiss={() => {
          setShowPrivacyFooter(false);
          localStorage.setItem(PRIVACY_FOOTER_DISMISSED_KEY, "1");
        }}
        onOpenPrivacyPolicy={onOpenPrivacyPolicy}
      />

      <ShareModal
        show={share.modalOpen}
        shareUrl={share.shareUrl}
        gridCode={share.gridCode}
        onClose={share.closeShareModal}
        onCopyUrl={share.copyShareUrl}
        onCopyGridCode={share.copyGridCode}
        onShare={share.nativeShare}
        closeOnBackdrop={true}
      />
      <ErrorState
        show={showError}
        onDismiss={() => solver.setShowError(false)}
        closeOnBackdrop={false}
        diagnosis={lastDiagnosis}
        poolAdjust={lastPoolAdjust}
      />
      <SaveProfileModal
        show={profileModalOpen}
        mode={profileModalMode}
        initialName={profileModalInitialName}
        onClose={profiles.closeProfileModal}
        onConfirm={confirmProfileModal}
      />
      <ImportProfileModal
        show={importModalOpen}
        onClose={closeImportModal}
        onConfirm={confirmImport}
      />
    </div>
  );
}

function App({ initialLocale }: { initialLocale?: string }) {
  const [showAnnouncement, setShowAnnouncement] = useState(() =>
    shouldShowAnnouncement(),
  );
  const [announcementInitialTab, setAnnouncementInitialTab] =
    useState("announcement");
  const [showPrivacyPolicy, setShowPrivacyPolicy] = useState(false);
  const [showQA, setShowQA] = useState(false);

  const openAnnouncement = (initialTab = "announcement") => {
    setAnnouncementInitialTab(initialTab);
    setShowAnnouncement(true);
  };

  return (
    <I18nProvider initialLocale={initialLocale}>
      <AppContent
        onOpenAnnouncement={openAnnouncement}
        onOpenPrivacyPolicy={() => setShowPrivacyPolicy(true)}
        onOpenQA={() => setShowQA(true)}
      />
      <Announcement
        show={showAnnouncement}
        initialTab={announcementInitialTab}
        onClose={() => setShowAnnouncement(false)}
        closeOnBackdrop={false}
      />
      <PrivacyPolicyModal
        show={showPrivacyPolicy}
        onClose={() => setShowPrivacyPolicy(false)}
        closeOnBackdrop={true}
      />
      <QAModal
        show={showQA}
        onClose={() => setShowQA(false)}
        closeOnBackdrop={true}
      />
      <UpdateToast />
    </I18nProvider>
  );
}

export default App;
