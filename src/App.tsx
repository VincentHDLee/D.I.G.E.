import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Footer from "./components/Footer";
import Header from "./components/layout/Header";
import Sidebar from "./components/layout/Sidebar";
import {
  DEFAULT_RATIO_CONFIG,
  type RatioConfig,
} from "./components/layout/Sidebar/FeedRatioField";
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
import SolutionList from "./components/solution/SolutionList";
import { I18nProvider, useI18n } from "./i18n";
import type { CalcParams, SolutionResult } from "./types/calc";

const FEED_MODE_STORAGE_KEY = "dige_feed_mode_v1";

import type { FeedMode } from "./components/layout/FeedModeSwitch";
import type { DecisionMatrixGrid, MatrixSelection } from "./types/matrix";
import type { ProfileModalMode, ProfilesStorageState } from "./types/profile";
import type {
  PoolAdjustSummary,
  WorkerResponse,
} from "./utils/factoryDesigner.worker";
import {
  type DiagnosisResult,
  diagnoseNoSolution,
} from "./utils/failureDiagnose";
import {
  projectParamsForMode as projectParamsByMode,
  shouldUseRatioCalculation,
} from "./utils/feedRatio/modePolicy";
import { solveSeparateFeed } from "./utils/feedRatio/ratioSearch";
import { paramsFromFeedPlan } from "./utils/feedRatio/toCalcParams";
import type { FeedPlan } from "./utils/feedRatio/types";
import { buildGridCode } from "./utils/gridCode";
import { findAdjustTargetPool } from "./utils/poolAdjustChain";
import {
  choosePreferredSolution,
  hasPreferredPoolIntent,
} from "./utils/poolPreference";
import { normalizeProfileParams } from "./utils/profileParams";
import {
  createProfileId,
  getActiveProfile,
  loadProfilesStorage,
  saveProfilesStorage,
} from "./utils/profileStorage";
import {
  createProgressiveRunClient,
  ProgressiveClientError,
  type ProgressiveRunSnapshot,
} from "./utils/progressiveRunClient";
import {
  buildShareUrl,
  getShareParamsFromUrl,
  type ShareParams,
} from "./utils/shareParams";
import {
  isSolveCancelledError,
  isSolveTimeoutError,
  runWithSolveTimeout,
  SOLVE_TIMEOUT_MS,
  type SolveRun,
} from "./utils/solveTimeout";

const getRandomTargetPower = () => Math.floor(Math.random() * 4500) + 500;
const PRIVACY_FOOTER_DISMISSED_KEY = "dige-privacy-footer-dismissed";
const SHARE_STATUS_VISIBLE_MS = 1800;
const SHARE_STATUS_FADE_MS = 220;
const PROFILE_AUTOSAVE_MS = 300;

interface BootstrapState {
  params: CalcParams;
  profileState: ProfilesStorageState;
  isUrlSession: boolean;
}

const getBootstrapState = (): BootstrapState => {
  const profileState = loadProfilesStorage();
  if (typeof window !== "undefined") {
    const sharedParams = getShareParamsFromUrl();
    if (sharedParams) {
      return {
        params: normalizeProfileParams(sharedParams),
        profileState,
        isUrlSession: true,
      };
    }
  }
  const active = getActiveProfile(profileState);
  return {
    params: normalizeProfileParams(active?.params),
    profileState,
    isUrlSession: false,
  };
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
  const [profileState, setProfileState] = useState<ProfilesStorageState>(
    () => bootstrap.profileState,
  );
  const [isUrlSession, setIsUrlSession] = useState(
    () => bootstrap.isUrlSession,
  );
  const [shareStatusMessage, setShareStatusMessage] = useState("");
  const [shareStatusVisible, setShareStatusVisible] = useState(false);
  const shareStatusTimer = useRef<{
    hide: ReturnType<typeof setTimeout> | null;
    clear: ReturnType<typeof setTimeout> | null;
    frame: number | null;
  }>({ hide: null, clear: null, frame: null });
  const [shareModalOpen, setShareModalOpen] = useState(false);
  const [shareUrl, setShareUrl] = useState("");
  const [shareGridCode, setShareGridCode] = useState("");
  const [importModalOpen, setImportModalOpen] = useState(false);

  const [solutions, setSolutions] = useState<SolutionResult[]>([]);
  const [matrix, setMatrix] = useState<DecisionMatrixGrid | null>(null);
  const [defaultSelection, setDefaultSelection] =
    useState<MatrixSelection | null>(null);
  const [selectedIndex, setSelectedIndex] = useState(0);
  /**
   * 各发电模式的结果快照：切回时直接还原，避免重跑 worker 并保留用户选中项。
   * 只存内存，不落盘。
   */
  const modeSnapshotRef = useRef<
    Map<
      FeedMode,
      {
        solutions: SolutionResult[];
        matrix: DecisionMatrixGrid | null;
        defaultSelection: MatrixSelection | null;
        selectedIndex: number;
        lastDiagnosis: DiagnosisResult | null;
        lastPoolAdjust: PoolAdjustSummary | null;
        /** 生成该快照时的参数指纹；参数变了不应还原旧结果 */
        fingerprint: string;
      }
    >
  >(new Map());
  /** 目标模式没有快照时才自动计算 */
  const autoCalculatePendingRef = useRef(false);
  const selectedIndexRef = useRef(0);
  const autoPreferredRef = useRef(false);
  const paramsVersionRef = useRef(0);
  const currentParamsRef = useRef(params);
  if (currentParamsRef.current !== params) {
    currentParamsRef.current = params;
    paramsVersionRef.current += 1;
  }
  const [isLoading, setIsLoading] = useState(false);
  const [showError, setShowError] = useState(false);
  const [lastDiagnosis, setLastDiagnosis] = useState<DiagnosisResult | null>(
    null,
  );
  /** 无解时 worker 回传的调整链摘要，诊断弹窗列「已尝试」用 */
  const [lastPoolAdjust, setLastPoolAdjust] =
    useState<PoolAdjustSummary | null>(null);
  const [showPrivacyFooter, setShowPrivacyFooter] = useState(() => {
    if (typeof window === "undefined") return true;
    return localStorage.getItem(PRIVACY_FOOTER_DISMISSED_KEY) !== "1";
  });
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  // 比例投料：状态提升到 App，主「计算」按钮才能拿到同一份选择生成图表
  const [ratioConfig, setRatioConfig] =
    useState<RatioConfig>(DEFAULT_RATIO_CONFIG);
  const [ratioPlanIndex, setRatioPlanIndex] = useState(0);
  /**
   * 参数指纹：模式缓存的失效依据。
   * 参数一变，旧模式的结果就不再对应当前输入，切回时不能直接还原。
   */
  const paramsFingerprintRef = useRef("");
  // 发电方式：记住上次使用的方式；不写入存档与分享
  const feedModeRef = useRef<FeedMode>("oscillate");
  const [feedMode, setFeedModeState] = useState<FeedMode>(() => {
    if (typeof window === "undefined") return "oscillate";
    const saved = window.localStorage.getItem(FEED_MODE_STORAGE_KEY);
    return saved === "custom" || saved === "ratio" ? saved : "oscillate";
  });
  feedModeRef.current = feedMode;
  const setFeedMode = useCallback(
    (mode: FeedMode) => {
      if (feedModeRef.current === mode) return;
      const previous = feedModeRef.current;

      // 先把当前模式的结果存起来，切回来时直接还原
      modeSnapshotRef.current.set(previous, {
        solutions,
        matrix,
        defaultSelection,
        selectedIndex,
        lastDiagnosis,
        lastPoolAdjust,
        fingerprint: paramsFingerprintRef.current,
      });

      const cached = modeSnapshotRef.current.get(mode);
      // 参数变了就不能还原旧结果，否则会显示与当前输入不符的方案
      const sameParams = cached?.fingerprint === paramsFingerprintRef.current;
      if (cached && sameParams) {
        setSolutions(cached.solutions);
        setMatrix(cached.matrix);
        setDefaultSelection(cached.defaultSelection);
        setSelectedIndex(cached.selectedIndex);
        setLastDiagnosis(cached.lastDiagnosis);
        setLastPoolAdjust(cached.lastPoolAdjust);
        setShowError(false);
        autoCalculatePendingRef.current = false;
      } else {
        if (cached) modeSnapshotRef.current.delete(mode);
        setSolutions([]);
        setMatrix(null);
        setDefaultSelection(null);
        setSelectedIndex(0);
        setLastDiagnosis(null);
        setLastPoolAdjust(null);
        setShowError(false);
        // 没有快照：切过去后自动算一次
        autoCalculatePendingRef.current = true;
      }

      feedModeRef.current = mode;
      setFeedModeState(mode);
      try {
        window.localStorage.setItem(FEED_MODE_STORAGE_KEY, mode);
      } catch {
        // 隐私模式下写入失败不影响使用
      }
    },
    [
      solutions,
      matrix,
      defaultSelection,
      selectedIndex,
      lastDiagnosis,
      lastPoolAdjust,
    ],
  );
  paramsFingerprintRef.current = JSON.stringify(params);

  const ratioRegion = params.factoryRegion === "valley" ? "valley" : "wuling";
  const ratioSolution = useMemo(() => {
    if (feedMode !== "ratio") return null;
    if (!(Number(params.targetPower) > 0)) return null;
    return solveSeparateFeed({
      region: ratioRegion,
      parts: ratioConfig.parts,
      targetPowerW: Number(params.targetPower),
      crossRegion: ratioConfig.crossRegion,
      ratioTolerancePct: ratioConfig.tolerancePct,
      excludeItemGateLimiter: Boolean(params.excludeItemGateLimiter),
    });
  }, [
    feedMode,
    ratioConfig.parts,
    ratioConfig.crossRegion,
    ratioConfig.tolerancePct,
    ratioRegion,
    params.targetPower,
    params.excludeItemGateLimiter,
  ]);
  const [paramsDirty, setParamsDirty] = useState(false);
  const [showDirtyOverlay, setShowDirtyOverlay] = useState(false);
  const [dirtyDismissed, setDirtyDismissed] = useState(false);
  const lastCalcParamsRef = useRef<CalcParams | null>(null);
  const hasAutoCalculatedRef = useRef(false);
  const workerRef = useRef<Worker | null>(null);
  /** 第 8 步：当前这一轮求解；新一轮开始时 cancel 掉，保证被 terminate 的旧 promise 一定 settle */
  const solveRunRef = useRef<SolveRun<unknown> | null>(null);
  const skipNextAutosaveRef = useRef(true);

  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [profileModalMode, setProfileModalMode] =
    useState<ProfileModalMode>("saveAs");
  const [profileModalInitialName, setProfileModalInitialName] = useState("");
  const [renameTargetId, setRenameTargetId] = useState<string | null>(null);

  const commitProfileState = useCallback((next: ProfilesStorageState) => {
    setProfileState(next);
    saveProfilesStorage(next);
  }, []);

  const setParamsWithDirty = useCallback(
    (updater: React.SetStateAction<CalcParams>) => {
      setParams(updater);
      setParamsDirty(true);
      setDirtyDismissed(false);
    },
    [],
  );

  const handleSelectSolution = useCallback((index: number) => {
    autoPreferredRef.current = false;
    selectedIndexRef.current = index;
    setSelectedIndex(index);
  }, []);

  /** 调整提示条「套用到参数」：放宽后的冗余上限 */
  const handleApplyMaxWaste = useCallback(
    (used: number) => {
      setParamsWithDirty((prev) => ({ ...prev, maxWaste: used }));
    },
    [setParamsWithDirty],
  );

  /** 调整提示条「套用到参数」：降低后的投料速率（降到 0 = 停用该池，与调整链一致） */
  const handleApplyPoolRate = useCallback(
    (toPerMin: number) => {
      setParamsWithDirty((prev) => {
        const index = findAdjustTargetPool(prev);
        if (index < 0 || !prev.oscPools) return prev;
        const oscPools = prev.oscPools.map((cfg, i) => {
          if (i !== index || !cfg) return cfg;
          return toPerMin > 0
            ? { ...cfg, maxPerMin: toPerMin }
            : { ...cfg, maxPerMin: 0, enabled: false };
        });
        return { ...prev, oscPools };
      });
    },
    [setParamsWithDirty],
  );

  const runCalculation = useCallback(
    async (overrideParams: CalcParams | null = null) => {
      setIsLoading(true);
      setShowError(false);

      const calcParams = overrideParams || params;
      autoPreferredRef.current = hasPreferredPoolIntent(calcParams);
      if (overrideParams) {
        // 锁定开关携带完整最新配置；不能等着 React 下一轮 state 才开始计算。
        currentParamsRef.current = calcParams;
        paramsVersionRef.current += 1;
      }

      // 第 8 步：先结束旧 promise（SolveCancelledError），再 terminate 旧 worker
      solveRunRef.current?.cancel();
      workerRef.current?.terminate();

      const worker = new Worker(
        new URL("./utils/factoryDesigner.worker.ts", import.meta.url),
        {
          type: "module",
        },
      );
      workerRef.current = worker;

      try {
        const client = createProgressiveRunClient();
        const requestedParamsVersion = paramsVersionRef.current;
        let hasShownFirst = false;
        const present = (view: ProgressiveRunSnapshot, isFirst: boolean) => {
          const preferred = autoPreferredRef.current
            ? choosePreferredSolution(calcParams, view.solutions)
            : undefined;
          const preferredIndex = preferred
            ? view.solutions.indexOf(preferred)
            : -1;
          selectedIndexRef.current =
            preferredIndex >= 0 ? preferredIndex : view.selectedIndex;
          setSelectedIndex(selectedIndexRef.current);
          setSolutions(view.solutions);
          setMatrix(view.matrix);
          setDefaultSelection(view.defaultSelection);
          if (isFirst) {
            setLastDiagnosis(null);
            setLastPoolAdjust(view.poolAdjust ?? null);
            setShowError(false);
            if (paramsVersionRef.current === requestedParamsVersion) {
              setParamsDirty(false);
              setShowDirtyOverlay(false);
              setDirtyDismissed(false);
            }
            // 即使后来扩展改了参数，也保留用户请求这次搜索的实际输入。
            lastCalcParamsRef.current = { ...calcParams };
          }
          // 首批数据先可见，不能让加载遮罩挡住它；总 promise 和计时器尚未结束。
          setIsLoading(false);
        };
        const run = runWithSolveTimeout<ProgressiveRunSnapshot | null>(
          (resolve, reject) => {
            worker.onmessage = (event: MessageEvent<WorkerResponse>) => {
              // 每次事件都验证 worker 所有权。新 worker 本身就是本轮请求代次。
              if (workerRef.current !== worker) return;
              try {
                const receipt = client.receive(
                  event.data,
                  selectedIndexRef.current,
                );
                if (receipt.kind === "unchanged") return;
                const view = receipt.snapshot;
                if (view && view.solutions.length > 0) {
                  const isFirst = !hasShownFirst;
                  hasShownFirst = true;
                  present(view, isFirst);
                }
                // 只有完成/可恢复错误可以结清；first_result 不在这里 resolve。
                if (receipt.kind === "complete") resolve(view);
              } catch (error) {
                reject(error);
              }
            };
            worker.onerror = (error) => {
              if (workerRef.current !== worker) return;
              reject(new Error(error.message || "Worker error"));
            };
            worker.postMessage({
              type: "solve",
              params: calcParams,
              progressive: true,
            });
          },
          {
            timeoutMs: SOLVE_TIMEOUT_MS,
            // 超时：立刻停掉 worker，promise 随后以 SolveTimeoutError 结束，finally 照常执行
            onTimeout: () => worker.terminate(),
          },
        );
        solveRunRef.current = run as SolveRun<unknown>;
        const payload = await run.promise;
        if (workerRef.current !== worker) return;
        setIsLoading(false);

        if (payload?.reason === "cancelled") {
          // 已取消不是“没有找到解”；保留用户已有的有效数据。
          return;
        }
        if (payload?.reason === "deadline" && payload.solutions.length === 0) {
          setLastDiagnosis({
            title: t("solveTimeoutTitle"),
            primaryHint: t("diagSolveTimeout", {
              seconds: Math.round(SOLVE_TIMEOUT_MS / 1000),
            }),
            secondaryHints: [],
          });
          setShowError(true);
          return;
        }
        if (!payload || payload.solutions.length === 0) {
          const diagnosis = diagnoseNoSolution(
            calcParams,
            t,
            payload?.poolPrecheck ?? null,
            payload?.poolAdjust?.error,
          );
          setLastDiagnosis(diagnosis);
          setLastPoolAdjust(payload?.poolAdjust ?? null);
          setShowError(true);
          setSolutions([]);
          setMatrix(payload?.matrix ?? null);
          setDefaultSelection(payload?.defaultSelection ?? null);
          selectedIndexRef.current = 0;
          setSelectedIndex(0);
          return;
        }

        if (payload.error) {
          // 扩展失败时留下已到首解，不能再进入会清空它的初始错误兜底。
          console.warn("Progressive expansion stopped:", payload.error);
        }
        // 每批已接受数据已在 onmessage 中展示；不要为了 summary 再覆盖用户选择。
      } catch (error) {
        if (isSolveCancelledError(error)) {
          // 被新一轮取代：状态由新一轮负责，这里什么都不动
          return;
        }
        if (isSolveTimeoutError(error)) {
          // 第 8 步：超时只提示，不清空上一次的有效结果
          console.warn("Calculation timed out:", error);
          setIsLoading(false);
          setLastPoolAdjust(null);
          setLastDiagnosis({
            title: t("solveTimeoutTitle"),
            primaryHint: t("diagSolveTimeout", {
              seconds: Math.round(error.timeoutMs / 1000),
            }),
            secondaryHints: [],
          });
          setShowError(true);
          return;
        }
        if (error instanceof ProgressiveClientError && error.recoverable) {
          // 首解或后续增量已通过校验，扩展错误不再返回清空解的通用路径。
          console.warn("Progressive expansion rejected:", error.message);
          setIsLoading(false);
          return;
        }
        console.error("Calculation failed:", error);
        setIsLoading(false);
        setLastDiagnosis(null);
        setLastPoolAdjust(null);
        setShowError(true);
        setSolutions([]);
        setMatrix(null);
        setDefaultSelection(null);
      } finally {
        worker.terminate();
        if (workerRef.current === worker) {
          workerRef.current = null;
        }
        if (workerRef.current === null && solveRunRef.current?.isSettled()) {
          solveRunRef.current = null;
        }
      }
    },
    [params, t],
  );

  useEffect(() => {
    return () => {
      solveRunRef.current?.cancel();
      workerRef.current?.terminate();
    };
  }, []);

  useEffect(() => {
    return () => {
      if (shareStatusTimer.current.hide)
        clearTimeout(shareStatusTimer.current.hide);
      if (shareStatusTimer.current.clear)
        clearTimeout(shareStatusTimer.current.clear);
      if (
        shareStatusTimer.current.frame &&
        typeof cancelAnimationFrame === "function"
      ) {
        cancelAnimationFrame(shareStatusTimer.current.frame);
      }
    };
  }, []);

  const showShareStatus = useCallback((message: string) => {
    if (!message) return;
    if (shareStatusTimer.current.hide)
      clearTimeout(shareStatusTimer.current.hide);
    if (shareStatusTimer.current.clear)
      clearTimeout(shareStatusTimer.current.clear);
    if (
      shareStatusTimer.current.frame &&
      typeof cancelAnimationFrame === "function"
    ) {
      cancelAnimationFrame(shareStatusTimer.current.frame);
    }

    setShareStatusMessage(message);
    setShareStatusVisible(false);
    if (
      typeof window !== "undefined" &&
      typeof window.requestAnimationFrame === "function"
    ) {
      shareStatusTimer.current.frame = window.requestAnimationFrame(() =>
        setShareStatusVisible(true),
      );
    } else {
      setShareStatusVisible(true);
    }

    shareStatusTimer.current.hide = setTimeout(
      () => setShareStatusVisible(false),
      SHARE_STATUS_VISIBLE_MS,
    );
    shareStatusTimer.current.clear = setTimeout(
      () => setShareStatusMessage(""),
      SHARE_STATUS_VISIBLE_MS + SHARE_STATUS_FADE_MS,
    );
  }, []);

  const getCopyErrorReason = useCallback(
    (error: Error) => {
      const name = error?.name || "";
      if (name === "NotAllowedError") return t("copyFailedReasonPermission");
      if (name === "SecurityError") return t("copyFailedReasonInsecure");
      if (name === "NotFoundError") return t("copyFailedReasonUnavailable");
      return t("copyFailedReasonUnknown");
    },
    [t],
  );

  const handleOpenShareModal = useCallback(() => {
    const shareParams = !paramsDirty
      ? (solutions[selectedIndex]?.effectiveParams ?? params)
      : params;
    const nextUrl = buildShareUrl(shareParams as ShareParams);
    const nextCode = buildGridCode(shareParams as ShareParams);
    if (!nextUrl && !nextCode) {
      showShareStatus(t("shareFailed"));
      return;
    }

    if (nextUrl) {
      window.history.replaceState({}, "", nextUrl);
      setShareUrl(nextUrl);
    } else {
      setShareUrl("");
    }
    setShareGridCode(nextCode || "");
    setShareModalOpen(true);
  }, [params, paramsDirty, solutions, selectedIndex, showShareStatus, t]);

  const handleCloseShareModal = useCallback(() => {
    setShareModalOpen(false);
  }, []);

  const copyTextToClipboard = useCallback(
    async (text: string, successKey: string) => {
      if (!text) {
        showShareStatus(t("shareFailed"));
        return;
      }
      try {
        if (navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(text);
          showShareStatus(t(successKey));
        } else {
          window.prompt(t("shareCopyPrompt"), text);
          showShareStatus(t(successKey));
        }
      } catch (error) {
        console.error("Copy error:", error);
        const reason = getCopyErrorReason(error as Error);
        showShareStatus(`${t("copyFailed")}: ${reason}`);
      }
    },
    [showShareStatus, t, getCopyErrorReason],
  );

  const handleCopyShareUrl = useCallback(async () => {
    await copyTextToClipboard(shareUrl, "shareCopied");
  }, [shareUrl, copyTextToClipboard]);

  const handleCopyGridCode = useCallback(async () => {
    await copyTextToClipboard(shareGridCode, "gridCodeCopied");
  }, [shareGridCode, copyTextToClipboard]);

  const handleNativeShare = useCallback(async () => {
    if (!shareUrl || !navigator.share) return;
    try {
      await navigator.share({ title: document.title, url: shareUrl });
    } catch (error) {
      if ((error as Error)?.name === "AbortError") return;
      console.error("Share error:", error);
      showShareStatus(t("shareFailed"));
    }
  }, [shareUrl, showShareStatus, t]);

  const handleRandomCalculate = useCallback(() => {
    const newPower = getRandomTargetPower();
    const newParams = { ...params, targetPower: newPower };
    setParams(newParams);
    runCalculation(newParams);
  }, [params, runCalculation]);

  /** 300ms 防抖自动写入当前激活存档（URL 会话跳过） */
  useEffect(() => {
    if (isUrlSession) return;
    if (skipNextAutosaveRef.current) {
      skipNextAutosaveRef.current = false;
      return;
    }
    const timer = setTimeout(() => {
      setProfileState((prev) => {
        const next: ProfilesStorageState = {
          ...prev,
          profiles: prev.profiles.map((p) =>
            p.id === prev.activeProfileId
              ? { ...p, params: { ...params }, updatedAt: Date.now() }
              : p,
          ),
        };
        saveProfilesStorage(next);
        return next;
      });
    }, PROFILE_AUTOSAVE_MS);
    return () => clearTimeout(timer);
  }, [params, isUrlSession]);

  const clearUrlSessionFlag = useCallback(() => {
    setIsUrlSession(false);
    if (typeof window !== "undefined") {
      try {
        const url = new URL(window.location.href);
        if (url.searchParams.has("p")) {
          url.searchParams.delete("p");
          window.history.replaceState(
            {},
            "",
            url.pathname + url.search + url.hash,
          );
        }
      } catch {
        /* ignore */
      }
    }
  }, []);

  const handleSelectProfile = useCallback(
    (id: string) => {
      const target = profileState.profiles.find((p) => p.id === id);
      if (!target) return;
      skipNextAutosaveRef.current = true;
      const nextParams = { ...target.params };
      const nextState: ProfilesStorageState = {
        ...profileState,
        activeProfileId: id,
      };
      commitProfileState(nextState);
      setParams(nextParams);
      setParamsDirty(false);
      setShowDirtyOverlay(false);
      setDirtyDismissed(false);
      clearUrlSessionFlag();
      runCalculation(nextParams);
    },
    [profileState, commitProfileState, clearUrlSessionFlag, runCalculation],
  );

  const openSaveAsModal = useCallback(() => {
    const active = getActiveProfile(profileState);
    setProfileModalMode("saveAs");
    setRenameTargetId(null);
    setProfileModalInitialName(active?.name ? `${active.name}` : "");
    setProfileModalOpen(true);
  }, [profileState]);

  const openRenameModal = useCallback(
    (id: string) => {
      const target = profileState.profiles.find((p) => p.id === id);
      if (!target) return;
      setProfileModalMode("rename");
      setRenameTargetId(id);
      setProfileModalInitialName(target.name);
      setProfileModalOpen(true);
    },
    [profileState],
  );

  const handleProfileModalConfirm = useCallback(
    (name: string) => {
      const now = Date.now();
      if (profileModalMode === "rename" && renameTargetId) {
        const next: ProfilesStorageState = {
          ...profileState,
          profiles: profileState.profiles.map((p) =>
            p.id === renameTargetId ? { ...p, name, updatedAt: now } : p,
          ),
        };
        commitProfileState(next);
        return;
      }

      const newId = createProfileId();
      const newProfile = {
        id: newId,
        name,
        createdAt: now,
        updatedAt: now,
        params: { ...params },
      };
      const next: ProfilesStorageState = {
        ...profileState,
        activeProfileId: newId,
        profiles: [...profileState.profiles, newProfile],
      };
      skipNextAutosaveRef.current = true;
      commitProfileState(next);
      clearUrlSessionFlag();
      setParamsDirty(false);
    },
    [
      profileModalMode,
      renameTargetId,
      profileState,
      params,
      commitProfileState,
      clearUrlSessionFlag,
    ],
  );

  const handleDeleteProfile = useCallback(
    (id: string) => {
      if (profileState.profiles.length <= 1) return;
      const remaining = profileState.profiles.filter((p) => p.id !== id);
      if (remaining.length === 0) return;

      const deletedActive = profileState.activeProfileId === id;
      const nextActiveId = deletedActive
        ? remaining[0].id
        : profileState.activeProfileId;
      const next: ProfilesStorageState = {
        version: profileState.version,
        activeProfileId: nextActiveId,
        profiles: remaining,
      };
      commitProfileState(next);

      if (deletedActive) {
        const target =
          remaining.find((p) => p.id === nextActiveId) ?? remaining[0];
        skipNextAutosaveRef.current = true;
        const nextParams = { ...target.params };
        setParams(nextParams);
        setParamsDirty(false);
        setShowDirtyOverlay(false);
        setDirtyDismissed(false);
        clearUrlSessionFlag();
        runCalculation(nextParams);
      }
    },
    [profileState, commitProfileState, clearUrlSessionFlag, runCalculation],
  );

  const handleSaveUrlSessionToLocal = useCallback(() => {
    openSaveAsModal();
  }, [openSaveAsModal]);

  const openImportModal = useCallback(() => {
    setImportModalOpen(true);
  }, []);

  const handleImportConfirm = useCallback(
    ({
      name,
      params: importedShare,
      prefixMismatch,
      actualPower,
    }: {
      name: string;
      params: ShareParams;
      prefixMismatch: boolean;
      actualPower?: number;
    }) => {
      const now = Date.now();
      const newId = createProfileId();
      const nextParams = normalizeProfileParams(importedShare);
      const newProfile = {
        id: newId,
        name: name.slice(0, 32),
        createdAt: now,
        updatedAt: now,
        params: { ...nextParams },
      };
      const next: ProfilesStorageState = {
        ...profileState,
        activeProfileId: newId,
        profiles: [...profileState.profiles, newProfile],
      };
      skipNextAutosaveRef.current = true;
      commitProfileState(next);
      clearUrlSessionFlag();
      setParams(nextParams);
      setParamsDirty(false);
      setShowDirtyOverlay(false);
      setDirtyDismissed(false);
      runCalculation(nextParams);

      if (prefixMismatch) {
        const powerLabel =
          actualPower != null && Number.isFinite(actualPower)
            ? String(Math.round(actualPower))
            : String(nextParams.targetPower ?? "");
        showShareStatus(
          t("importCodePrefixMismatch").replace("{power}", powerLabel),
        );
      } else {
        showShareStatus(t("importCodeSuccess"));
      }
    },
    [
      profileState,
      commitProfileState,
      clearUrlSessionFlag,
      runCalculation,
      showShareStatus,
      t,
    ],
  );

  useEffect(() => {
    if (hasAutoCalculatedRef.current) return;
    hasAutoCalculatedRef.current = true;
    const timer = setTimeout(() => {
      runCalculation();
    }, 300);
    return () => clearTimeout(timer);
  }, [runCalculation]);

  const handleDismissPrivacyFooter = () => {
    setShowPrivacyFooter(false);
    localStorage.setItem(PRIVACY_FOOTER_DISMISSED_KEY, "1");
  };

  /**
   * 按发电方式投影参数：比例与震荡模式都必须剥离「自定义常驻」与「自定义震荡池」，
   * 否则旧模式的输入会串进本次计算。
   */

  /**
   * 主计算入口：比例模式启用时，先把选中的比例方案投影成求解参数，
   * 再走同一条 worker 管线，从而得到图表 / 燃料消耗 / 方案流程图。
   */
  const projectParamsForMode = useCallback(
    (source: CalcParams): CalcParams => projectParamsByMode(source, feedMode),
    [feedMode],
  );

  /** 按指定比例方案计算；不可复现时退回普通求解 */
  const calculateWithPlan = useCallback(
    (chosen: FeedPlan | undefined) => {
      if (!chosen) {
        void runCalculation(projectParamsForMode(params));
        return;
      }
      if (chosen.poolExpressible) {
        void runCalculation(
          paramsFromFeedPlan(params, chosen, {
            primaryFuelId: ratioConfig.primaryFuelId,
          }),
        );
        return;
      }
      const byRate = [...chosen.actualRates].sort(
        (left, right) => right.ratePerMin - left.ratePerMin,
      );
      const primary = ratioConfig.primaryFuelId || byRate[0]?.fuelId;
      const secondary =
        byRate.find((rate) => rate.fuelId !== primary)?.fuelId || "none";
      void runCalculation({
        ...projectParamsForMode(params),
        primaryFuelId: primary ?? params.primaryFuelId,
        secondaryFuelId: secondary,
        multiFuelMode: secondary === "none" ? "primaryOnly" : "mixed",
      });
    },
    [params, projectParamsForMode, ratioConfig.primaryFuelId, runCalculation],
  );

  /** 切换方案即重算：选谁就出谁的图 */
  const handleSelectRatioPlan = useCallback(
    (index: number) => {
      setRatioPlanIndex(index);
      if (feedMode !== "ratio") return;
      const plan = ratioSolution?.plans[index];
      if (plan) calculateWithPlan(plan);
    },
    [feedMode, ratioSolution, calculateWithPlan],
  );

  const handleCalculate = useCallback(() => {
    const allPlans = ratioSolution?.plans ?? [];
    const chosen = allPlans[ratioPlanIndex] ?? allPlans[0];
    if (shouldUseRatioCalculation(feedMode, Boolean(chosen))) {
      calculateWithPlan(chosen);
      return;
    }
    void runCalculation(projectParamsForMode(params));
  }, [
    feedMode,
    ratioSolution,
    ratioPlanIndex,
    calculateWithPlan,
    params,
    projectParamsForMode,
    runCalculation,
  ]);

  // 切到没有缓存的模式后自动算一次，用户不必再点计算
  useEffect(() => {
    if (!autoCalculatePendingRef.current) return;
    autoCalculatePendingRef.current = false;
    handleCalculate();
  }, [handleCalculate]);

  return (
    <div className="bg-endfield-black text-endfield-text-light font-sans h-screen flex flex-col overflow-hidden">
      <Header
        onCalculate={handleCalculate}
        onShare={handleOpenShareModal}
        onShowStatus={showShareStatus}
        sidebarCollapsed={sidebarCollapsed}
        onToggleSidebar={() => setSidebarCollapsed(!sidebarCollapsed)}
        onOpenAnnouncement={onOpenAnnouncement}
        onOpenPrivacyPolicy={onOpenPrivacyPolicy}
        onOpenQA={onOpenQA}
        feedMode={feedMode}
        onFeedModeChange={setFeedMode}
      />

      <ShareStatusToast
        message={shareStatusMessage}
        visible={shareStatusVisible}
      />

      <div className="flex-1 flex overflow-hidden">
        <Sidebar
          params={params}
          solution={solutions[selectedIndex]}
          calculating={isLoading}
          onLockFeedChange={(nextParams) => {
            void runCalculation(nextParams);
          }}
          setParams={setParamsWithDirty}
          collapsed={sidebarCollapsed}
          onClose={() => setSidebarCollapsed(true)}
          onCalculate={handleCalculate}
          onRandomCalculate={handleRandomCalculate}
          ratioConfig={ratioConfig}
          ratioSolution={ratioSolution}
          ratioPlanIndex={ratioPlanIndex}
          onRatioConfigChange={setRatioConfig}
          onSelectRatioPlan={handleSelectRatioPlan}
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
            <SolutionList
              solutions={solutions}
              selectedIndex={selectedIndex}
              onSelectSolution={handleSelectSolution}
              params={params}
              diagnosis={lastDiagnosis}
              onApplyMaxWaste={handleApplyMaxWaste}
              onApplyPoolRate={handleApplyPoolRate}
              matrix={matrix}
              feedMode={feedMode}
              ratioPlans={ratioSolution?.plans ?? []}
              selectedRatioPlanIndex={ratioPlanIndex}
              onSelectRatioPlan={handleSelectRatioPlan}
              defaultSelection={defaultSelection}
              profile={{
                profiles: profileState.profiles,
                activeProfileId: profileState.activeProfileId,
                isUrlSession,
                onSelectProfile: handleSelectProfile,
                onSaveAs: openSaveAsModal,
                onRename: openRenameModal,
                onDelete: handleDeleteProfile,
                onSaveUrlSessionToLocal: handleSaveUrlSessionToLocal,
                onImportCode: openImportModal,
              }}
            />

            <LoadingOverlay isLoading={isLoading} />
          </main>

          <DirtyOverlay
            show={showDirtyOverlay && paramsDirty}
            canRestore={!!lastCalcParamsRef.current}
            onCalculate={() => {
              runCalculation();
              setShowDirtyOverlay(false);
            }}
            onRestore={() => {
              if (lastCalcParamsRef.current) {
                setParams({ ...lastCalcParamsRef.current });
              }
              setParamsDirty(false);
              setShowDirtyOverlay(false);
            }}
            onDismiss={() => {
              setShowDirtyOverlay(false);
              setDirtyDismissed(true);
            }}
          />
        </section>
      </div>

      <Footer
        show={showPrivacyFooter}
        onDismiss={handleDismissPrivacyFooter}
        onOpenPrivacyPolicy={onOpenPrivacyPolicy}
      />

      <ShareModal
        show={shareModalOpen}
        shareUrl={shareUrl}
        gridCode={shareGridCode}
        onClose={handleCloseShareModal}
        onCopyUrl={handleCopyShareUrl}
        onCopyGridCode={handleCopyGridCode}
        onShare={handleNativeShare}
        closeOnBackdrop={true}
      />
      <ErrorState
        show={showError}
        onDismiss={() => setShowError(false)}
        closeOnBackdrop={false}
        diagnosis={lastDiagnosis}
        poolAdjust={lastPoolAdjust}
      />
      <SaveProfileModal
        show={profileModalOpen}
        mode={profileModalMode}
        initialName={profileModalInitialName}
        onClose={() => setProfileModalOpen(false)}
        onConfirm={handleProfileModalConfirm}
      />
      <ImportProfileModal
        show={importModalOpen}
        onClose={() => setImportModalOpen(false)}
        onConfirm={handleImportConfirm}
      />
    </div>
  );
}

function App() {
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
    <I18nProvider>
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
