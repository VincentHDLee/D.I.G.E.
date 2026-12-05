import { useCallback, useEffect, useMemo, useRef, useState } from "react";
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
import SolutionList from "./components/solution/SolutionList";
import { I18nProvider, useI18n } from "./i18n";
import type { CalcParams, SolutionResult } from "./types/calc";
import { reportError } from "./utils/reportError";

const FEED_MODE_STORAGE_KEY = "dige_feed_mode_v1";

import type { FeedMode } from "./components/layout/FeedModeSwitch";
import type { DecisionMatrixGrid, MatrixSelection } from "./types/matrix";
import type { ProfileModalMode, ProfilesStorageState } from "./types/profile";
import {
  type CalcInputSnapshot,
  sameCalcInput,
  takeCalcInput,
} from "./utils/calcInputSnapshot";
import type {
  PoolAdjustSummary,
  WorkerResponse,
} from "./utils/factoryDesigner.worker";
import {
  type DiagnosisResult,
  diagnoseNoSolution,
} from "./utils/failureDiagnose";
import { buildGridCode } from "./utils/gridCode";
import { projectParamsForMode as projectParamsByMode } from "./utils/modePolicy";
import { findAdjustTargetPool } from "./utils/poolAdjustChain";
import {
  computePoolBatteryNeed,
  POOL_SURPLUS_MARGIN_W,
} from "./utils/poolBatteryPrecheck";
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
import { POOL_GUARD_USABLE_J } from "./utils/ripple";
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
      // 分享码是不可信输入：先归一化，坏数据一律丢弃，绝不进求解链路。
      // 旧码里的 ratioConfig 已不再识别，按未知字段忽略。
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
        /** 生成这组结果时用的输入；与当前输入不符就不能直接还原 */
        input: CalcInputSnapshot<CalcParams> | null;
      }
    >
  >(new Map());

  /** 目标模式没有快照时才自动计算 */
  const autoCalculatePendingRef = useRef(false);
  const selectedIndexRef = useRef(0);
  const autoPreferredRef = useRef(false);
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
  /**
   * 参数指纹：模式缓存的失效依据。
   * 参数一变，旧模式的结果就不再对应当前输入，切回时不能直接还原。
   */
  // 发电方式：记住上次使用的方式；不写入存档与分享
  const feedModeRef = useRef<FeedMode>("oscillate");
  const [feedMode, setFeedModeState] = useState<FeedMode>(() => {
    if (typeof window === "undefined") return "oscillate";
    const saved = window.localStorage.getItem(FEED_MODE_STORAGE_KEY);
    // 旧版本可能存在 "ratio"：该模式已移除，回落到震荡发电
    return saved === "custom" ? "custom" : "oscillate";
  });
  feedModeRef.current = feedMode;
  /**
   * 各发电方式「这份结果是按哪组输入算的」。既是脏判断的依据，
   * 也是切模式时「能不能直接复用这份结果」的依据。
   */
  const [computedInputs, setComputedInputs] = useState<
    Partial<Record<FeedMode, CalcInputSnapshot<CalcParams>>>
  >({});
  const currentCalcInput = useMemo(() => takeCalcInput(params), [params]);
  const setFeedMode = useCallback(
    (mode: FeedMode) => {
      if (feedModeRef.current === mode) return;
      const previous = feedModeRef.current;

      // 先把当前模式的结果存起来，切回来时直接还原。
      // 同时存「这组结果当初是用哪组输入算的」，不是切走那一刻的参数。
      modeSnapshotRef.current.set(previous, {
        solutions,
        matrix,
        defaultSelection,
        selectedIndex,
        lastDiagnosis,
        lastPoolAdjust,
        input: computedInputs[previous] ?? null,
      });

      const cached = modeSnapshotRef.current.get(mode);
      // 目标模式的结果必须与**当前输入**一致才能还原，否则显示的是按旧输入算的方案
      const sameInput =
        cached?.input != null && sameCalcInput(cached.input, currentCalcInput);
      if (cached && sameInput) {
        setSolutions(cached.solutions);
        setMatrix(cached.matrix);
        setDefaultSelection(cached.defaultSelection);
        setSelectedIndex(cached.selectedIndex);
        setLastDiagnosis(cached.lastDiagnosis);
        setLastPoolAdjust(cached.lastPoolAdjust);
        setShowError(false);
        autoCalculatePendingRef.current = false;
      } else {
        // 有旧结果但输入变了：这是「参数已修改」的场合，交给提示决定重算还是还原，
        // 不能闷声拿新参数重算——用户会以为看到的是原来那份结果。
        // 旧快照保留在 map 里：「还原参数」要能把它连同结果一起还原。
        const staleCache = cached != null && cached.input != null;
        setSolutions([]);
        setMatrix(null);
        setDefaultSelection(null);
        setSelectedIndex(0);
        setLastDiagnosis(null);
        setLastPoolAdjust(null);
        setShowError(false);
        // 面板这时是空的，不主动提示的话看起来像坏了
        setShowDirtyOverlay(staleCache);
        // 从没算过的模式才自动补算一次
        autoCalculatePendingRef.current = !staleCache;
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
      computedInputs,
      currentCalcInput,
    ],
  );

  /**
   * 池的黄档告警阈值：低于它说明电池最低电量 <15%，增加用电器可能停电。
   * 红档（≈5% 以下）的方案已在预检阶段剔除，这里只提示剩余余量。
   */
  const poolBatteryWarn = useMemo(() => {
    const need = computePoolBatteryNeed(params);
    if (!need) return null;
    return {
      need,
      warnWaste:
        need.remW - POOL_GUARD_USABLE_J / need.tOff + POOL_SURPLUS_MARGIN_W,
    };
  }, [params]);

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
   * 「参数已修改」的判据：**当前模式的结果**是不是按当前输入算出来的。
   *
   * 为什么按模式记：三个发电方式各有一份结果，只有「正在看的这份」与提示相关。
   * 之前用一个全局快照，切到别的模式后判断对象就错了——会出现
   * 「结果其实是按旧参数算的，却因为另一次计算而显示不脏」。
   *
   * 为什么改成派生：旧实现靠 2 处置位、6 处手工清除，只要有一条路径忘了清，
   * 或者那一次没算到方案（0 解 / 超时 / 取消），界面就会一直挂着提示。
   *
   * 口径：组合参数 + 比例配置；发电方式本身不参与（它就是这份结果的归属）。
   */

  /** 当前模式这份结果对应的输入；从没算过就是 null */
  const modeInput = computedInputs[feedMode] ?? null;
  const paramsDirty =
    modeInput !== null && !sameCalcInput(currentCalcInput, modeInput);

  /**
   * 记录「这次计算用的是这组输入」；在**发起**时调用，不等结果。
   * 记到当前发电方式名下：它既是脏判断的依据，也是切模式时「能不能直接用这份结果」的依据。
   */
  const recordCalcInput = useCallback((nextParams: CalcParams) => {
    const snapshot = takeCalcInput(nextParams);
    setComputedInputs((prev) => ({
      ...prev,
      [feedModeRef.current]: snapshot,
    }));
  }, []);

  const [showDirtyOverlay, setShowDirtyOverlay] = useState(false);
  /**
   * 用户点过「忽略警告」的那一份输入。
   * 存成输入快照而不是布尔：输入一变，忽略状态自动失效，不用再去各条路径里手工复位。
   */
  const [dismissedInput, setDismissedInput] =
    useState<CalcInputSnapshot<CalcParams> | null>(null);
  const dirtyDismissed =
    dismissedInput !== null && sameCalcInput(dismissedInput, currentCalcInput);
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

  const handleSelectSolution = useCallback((index: number) => {
    autoPreferredRef.current = false;
    selectedIndexRef.current = index;
    setSelectedIndex(index);
  }, []);

  /** 调整提示条「套用到参数」：放宽后的冗余上限 */
  const handleApplyMaxWaste = useCallback((used: number) => {
    setParams((prev) => ({ ...prev, maxWaste: used }));
  }, []);

  /** 调整提示条「套用到参数」：降低后的投料速率（降到 0 = 停用该池，与调整链一致） */
  const handleApplyPoolRate = useCallback((toPerMin: number) => {
    setParams((prev) => {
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
  }, []);

  const runCalculation = useCallback(
    async (overrideParams: CalcParams | null = null) => {
      setIsLoading(true);
      setShowError(false);

      const calcParams = overrideParams || params;
      autoPreferredRef.current = hasPreferredPoolIntent(calcParams);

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
            // 脏状态不在这里清：它在**发起**计算时由输入快照决定，
            // 这样 0 解 / 超时 / 取消也不会留下假脏提示。
            setShowDirtyOverlay(false);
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
          reportError("progressive", payload.error);
        }
        // 每批已接受数据已在 onmessage 中展示；不要为了 summary 再覆盖用户选择。
      } catch (error) {
        if (isSolveCancelledError(error)) {
          // 被新一轮取代：状态由新一轮负责，这里什么都不动
          return;
        }
        if (isSolveTimeoutError(error)) {
          // 第 8 步：超时只提示，不清空上一次的有效结果
          reportError("solve-timeout", error);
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
          reportError("progressive-rejected", error);
          setIsLoading(false);
          return;
        }
        reportError("solve", error);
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
    const sharePayload = shareParams as ShareParams;
    const nextUrl = buildShareUrl(sharePayload);
    const nextCode = buildGridCode(sharePayload);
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
        reportError("copy-link", error);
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
      reportError("share", error);
      showShareStatus(t("shareFailed"));
    }
  }, [shareUrl, showShareStatus, t]);

  const handleRandomCalculate = useCallback(() => {
    const newPower = getRandomTargetPower();
    const newParams = { ...params, targetPower: newPower };
    setParams(newParams);
    recordCalcInput(newParams);
    runCalculation(newParams);
  }, [params, recordCalcInput, runCalculation]);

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
      recordCalcInput(nextParams);
      setShowDirtyOverlay(false);
      clearUrlSessionFlag();
      runCalculation(nextParams);
    },
    [
      profileState,
      commitProfileState,
      clearUrlSessionFlag,
      recordCalcInput,
      runCalculation,
    ],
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
        recordCalcInput(nextParams);
        setShowDirtyOverlay(false);
        clearUrlSessionFlag();
        runCalculation(nextParams);
      }
    },
    [
      profileState,
      commitProfileState,
      clearUrlSessionFlag,
      recordCalcInput,
      runCalculation,
    ],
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
      recordCalcInput(nextParams);
      setShowDirtyOverlay(false);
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
      recordCalcInput,
      runCalculation,
      showShareStatus,
      t,
    ],
  );

  const handleDismissPrivacyFooter = () => {
    setShowPrivacyFooter(false);
    localStorage.setItem(PRIVACY_FOOTER_DISMISSED_KEY, "1");
  };

  /**
   * 按发电方式投影参数：比例与震荡模式都必须剥离「自定义常驻」与「自定义震荡池」，
   * 否则旧模式的输入会串进本次计算。
   */

  const projectParamsForMode = useCallback(
    (source: CalcParams): CalcParams => projectParamsByMode(source, feedMode),
    [feedMode],
  );

  const handleCalculate = useCallback(() => {
    // 唯一计算入口：顶栏、侧栏底部、脏状态遮罩都走这里，保证同一份输入只有一条管线。
    // 快照在**发起**时记录，即使后面没算到方案 / 超时 / 取消，也算「已按这组输入算过」。
    recordCalcInput(params);
    void runCalculation(projectParamsForMode(params));
  }, [params, projectParamsForMode, recordCalcInput, runCalculation]);

  /**
   * 首屏自动计算。
   *
   * 必须走 `handleCalculate` 而不是直接 `runCalculation`：后者不认发电方式，
   * 比例模式下会算出一份普通求解结果，界面显示的是空决策盘 + 那份结果，
   * 用户得再点一次「计算」才看到方案列表——这就是「默认进看到图 1、点了才到图 2」。
   */
  useEffect(() => {
    if (hasAutoCalculatedRef.current) return;
    hasAutoCalculatedRef.current = true;
    const timer = setTimeout(() => {
      handleCalculate();
    }, 300);
    return () => clearTimeout(timer);
  }, [handleCalculate]);

  /**
   * 切换模式后补算。
   *
   * 规则：目标模式有匹配当前参数的缓存就直接还原（`setFeedMode` 里做），没有才补算一次，
   * 用户不必为了看结果再点一次「计算」。
   *
   * 这条曾经被禁用（`5a0e094`），原因是当时比例搜索同步跑在主线程，切一次模式卡一次。
   * 现在搜索已经在 Worker 里、单次几十毫秒，恢复它是安全的。
   */
  useEffect(() => {
    if (!autoCalculatePendingRef.current) return;
    autoCalculatePendingRef.current = false;
    handleCalculate();
  }, [handleCalculate]);

  // 切模式不再自动计算；只有首屏那一次、以及「计算」按钮与点选方案会触发求解。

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
            recordCalcInput(nextParams);
            void runCalculation(nextParams);
          }}
          setParams={setParams}
          collapsed={sidebarCollapsed}
          onClose={() => setSidebarCollapsed(true)}
          onCalculate={handleCalculate}
          onRandomCalculate={handleRandomCalculate}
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
              poolBatteryWarn={poolBatteryWarn}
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

            {/* 搜索已搬到 Worker，主线程只负责收发 */}
            <LoadingOverlay isLoading={isLoading} />
          </main>

          <DirtyOverlay
            // 计算进行中不叠脏遮罩：那一刻的 loading 才是用户要看的信息
            show={showDirtyOverlay && paramsDirty && !isLoading}
            canRestore={modeInput !== null}
            onCalculate={() => {
              // 与顶栏 / 侧栏同一个入口：比例模式必须走方案投影，不能直连底层求解
              handleCalculate();
              setShowDirtyOverlay(false);
            }}
            onRestore={() => {
              if (!modeInput) return;
              // 回滚到「当前模式这份结果是按哪组输入算的」，不是内部投影出来的池参数
              setParams({ ...modeInput.params });
              // 输入回到旧值后，旧结果也一并拿回来（切模式时只是不显示，没有丢掉）
              const cached = modeSnapshotRef.current.get(feedModeRef.current);
              if (cached) {
                setSolutions(cached.solutions);
                setMatrix(cached.matrix);
                setDefaultSelection(cached.defaultSelection);
                setSelectedIndex(cached.selectedIndex);
                setLastDiagnosis(cached.lastDiagnosis);
                setLastPoolAdjust(cached.lastPoolAdjust);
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
