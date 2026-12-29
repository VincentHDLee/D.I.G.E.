/**
 * 存档（一句话定位：**管住"当前用户在哪个存档、参数怎么落盘、怎么导入导出"**）。
 *
 * 为什么单独拆：存档是唯一会写 localStorage、又要和求解链路联动的模块——
 * 切存档、导入分享码、删存档之后都要按新参数重算一次。
 * 自动保存与显式切换需要使用同一份当前编辑状态。
 *
 * 口径（与拆分前逐条一致）：
 * 1. 参数变化 300ms 后自动写入当前激活存档，URL 会话不写；
 * 2. 只跳过刚载入或已写入的那份参数，切换前保留防抖期间的编辑；
 * 3. 至少保留一个存档，删除最后一个直接忽略。
 */

import { useCallback, useEffect, useRef, useState } from "react";
import type { CalcParams } from "../types/calc";
import type { ProfileModalMode, ProfilesStorageState } from "../types/profile";
import { decideAutosave } from "../utils/feedModeDecision";
import { normalizeProfileParams } from "../utils/profileParams";
import {
  createProfileId,
  getActiveProfile,
  saveProfilesStorage,
} from "../utils/profileStorage";
import type { ShareParams } from "../utils/shareParams";
import { markTargetPowerTouched } from "../utils/targetPowerTouch";

const PROFILE_AUTOSAVE_MS = 300;

export interface UseProfilesOptions {
  params: CalcParams;
  /** 初始存档状态（来自 bootstrap） */
  initialProfileState: ProfilesStorageState;
  /** 是否为 URL 会话（分享链接打开）：为真时不写自动保存 */
  initialIsUrlSession: boolean;
  setParams: (next: CalcParams) => void;
  /**
   * 激活一份参数：记录输入快照、收起脏遮罩并按新参数重算。
   * 由 App 提供，避免本 hook 直接依赖求解器。
   */
  onActivateParams: (nextParams: CalcParams) => void;
  /** 新导入的设置若需切换模式，由模式切换安排计算。 */
  onActivateSharedMode?: (
    nextParams: CalcParams,
    mode?: ShareParams["sharedFeedMode"],
  ) => boolean;
  /** 提示条（导入成功 / 前缀不一致等） */
  onStatus: (message: string) => void;
  /** 导入成功/失败文案需要翻译 */
  t: (key: string, vars?: Record<string, string | number>) => string;
}

export interface ProfilesState {
  profileState: ProfilesStorageState;
  isUrlSession: boolean;
  profileModalOpen: boolean;
  profileModalMode: ProfileModalMode;
  profileModalInitialName: string;
  renameTargetId: string | null;
  importModalOpen: boolean;

  openSaveAsModal: () => void;
  openRenameModal: (id: string) => void;
  closeProfileModal: () => void;
  confirmProfileModal: (name: string) => void;
  selectProfile: (id: string) => void;
  deleteProfile: (id: string) => void;
  saveUrlSessionToLocal: () => void;
  openImportModal: () => void;
  closeImportModal: () => void;
  confirmImport: (payload: {
    name: string;
    params: ShareParams;
    prefixMismatch: boolean;
    actualPower?: number;
  }) => void;
  clearUrlSessionFlag: () => void;
}

export function useProfiles({
  params,
  initialProfileState,
  initialIsUrlSession,
  setParams,
  onActivateParams,
  onActivateSharedMode,
  onStatus,
  t,
}: UseProfilesOptions): ProfilesState {
  const [profileState, setProfileState] =
    useState<ProfilesStorageState>(initialProfileState);
  const [isUrlSession, setIsUrlSession] = useState(initialIsUrlSession);

  // 另存时 params 可能完全不变，不能靠“下次 effect 跳过一次”来识别已保存的参数。
  const savedParamsRef = useRef(params);

  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [profileModalMode, setProfileModalMode] =
    useState<ProfileModalMode>("saveAs");
  const [profileModalInitialName, setProfileModalInitialName] = useState("");
  const [renameTargetId, setRenameTargetId] = useState<string | null>(null);
  const [importModalOpen, setImportModalOpen] = useState(false);

  const commitProfileState = useCallback(
    (next: ProfilesStorageState, loadedParams: CalcParams) => {
      savedParamsRef.current = loadedParams;
      setProfileState(next);
      saveProfilesStorage(next);
    },
    [],
  );

  // 立即切换、导入或重命名时，先在旧的激活存档上合入尚未落盘的编辑。
  const withPendingEdits = useCallback((): ProfilesStorageState => {
    const action = decideAutosave({
      isUrlSession,
      pendingSkip: savedParamsRef.current === params,
    });
    if (action !== "write") return profileState;
    return {
      ...profileState,
      profiles: profileState.profiles.map((p) =>
        p.id === profileState.activeProfileId
          ? { ...p, params: { ...params }, updatedAt: Date.now() }
          : p,
      ),
    };
  }, [params, isUrlSession, profileState]);

  /** 300ms 防抖写入，离开页面前立即保存。 */
  useEffect(() => {
    const previous = savedParamsRef.current;
    if (isUrlSession || previous === params) return;
    const flush = () => {
      // 在 effect 清理前若已显式换档，不允许旧计时器或 pagehide 覆盖新存档。
      if (savedParamsRef.current !== previous) return;
      const next = withPendingEdits();
      if (next !== profileState) commitProfileState(next, params);
    };
    const timer = setTimeout(flush, PROFILE_AUTOSAVE_MS);
    window.addEventListener("pagehide", flush);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("pagehide", flush);
    };
  }, [
    params,
    isUrlSession,
    profileState,
    withPendingEdits,
    commitProfileState,
  ]);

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
        // 地址栏处理失败不影响存档功能
      }
    }
  }, []);

  const selectProfile = useCallback(
    (id: string) => {
      const current = withPendingEdits();
      const target = current.profiles.find((p) => p.id === id);
      if (!target) return;
      const nextParams = { ...target.params };
      const nextState: ProfilesStorageState = {
        ...current,
        activeProfileId: id,
      };
      markTargetPowerTouched();
      commitProfileState(nextState, nextParams);
      clearUrlSessionFlag();
      setParams(nextParams);
      onActivateParams(nextParams);
    },
    [
      withPendingEdits,
      commitProfileState,
      clearUrlSessionFlag,
      setParams,
      onActivateParams,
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

  const closeProfileModal = useCallback(() => {
    setProfileModalOpen(false);
  }, []);

  const confirmProfileModal = useCallback(
    (name: string) => {
      const now = Date.now();
      const current = withPendingEdits();
      if (profileModalMode === "rename" && renameTargetId) {
        const next: ProfilesStorageState = {
          ...current,
          profiles: current.profiles.map((p) =>
            p.id === renameTargetId ? { ...p, name, updatedAt: now } : p,
          ),
        };
        commitProfileState(next, params);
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
        ...current,
        activeProfileId: newId,
        profiles: [...current.profiles, newProfile],
      };
      markTargetPowerTouched();
      commitProfileState(next, params);
      clearUrlSessionFlag();
    },
    [
      profileModalMode,
      renameTargetId,
      withPendingEdits,
      params,
      commitProfileState,
      clearUrlSessionFlag,
    ],
  );

  const deleteProfile = useCallback(
    (id: string) => {
      const current = withPendingEdits();
      if (current.profiles.length <= 1) return;
      const remaining = current.profiles.filter((p) => p.id !== id);
      if (remaining.length === 0) return;

      const deletedActive = current.activeProfileId === id;
      const nextActiveId = deletedActive
        ? remaining[0].id
        : current.activeProfileId;
      const next: ProfilesStorageState = {
        ...current,
        activeProfileId: nextActiveId,
        profiles: remaining,
      };

      // URL 会话浏览的是分享参数，删除后台激活存档时保留这份分享。
      if (!deletedActive || isUrlSession) {
        commitProfileState(next, params);
        return;
      }
      const nextParams = { ...remaining[0].params };
      markTargetPowerTouched();
      commitProfileState(next, nextParams);
      clearUrlSessionFlag();
      setParams(nextParams);
      onActivateParams(nextParams);
    },
    [
      withPendingEdits,
      isUrlSession,
      params,
      commitProfileState,
      clearUrlSessionFlag,
      setParams,
      onActivateParams,
    ],
  );

  const saveUrlSessionToLocal = useCallback(() => {
    openSaveAsModal();
  }, [openSaveAsModal]);

  const openImportModal = useCallback(() => {
    setImportModalOpen(true);
  }, []);

  const closeImportModal = useCallback(() => {
    setImportModalOpen(false);
  }, []);

  const confirmImport = useCallback(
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
      const current = withPendingEdits();
      const newProfile = {
        id: newId,
        name: name.slice(0, 32),
        createdAt: now,
        updatedAt: now,
        params: { ...nextParams },
      };
      const next: ProfilesStorageState = {
        ...current,
        activeProfileId: newId,
        profiles: [...current.profiles, newProfile],
      };
      // 导入分享码 = 用户提供了明确参数，之后不再按地区随机
      markTargetPowerTouched();
      commitProfileState(next, nextParams);
      clearUrlSessionFlag();
      setParams(nextParams);
      if (!onActivateSharedMode?.(nextParams, importedShare.sharedFeedMode)) {
        onActivateParams(nextParams);
      }

      if (prefixMismatch) {
        const powerLabel =
          actualPower != null && Number.isFinite(actualPower)
            ? String(Math.round(actualPower))
            : String(nextParams.targetPower ?? "");
        onStatus(t("importCodePrefixMismatch").replace("{power}", powerLabel));
      } else {
        onStatus(t("importCodeSuccess"));
      }
    },
    [
      withPendingEdits,
      commitProfileState,
      clearUrlSessionFlag,
      setParams,
      onActivateParams,
      onActivateSharedMode,
      onStatus,
      t,
    ],
  );

  return {
    profileState,
    isUrlSession,
    profileModalOpen,
    profileModalMode,
    profileModalInitialName,
    renameTargetId,
    importModalOpen,
    openSaveAsModal,
    openRenameModal,
    closeProfileModal,
    confirmProfileModal,
    selectProfile,
    deleteProfile,
    saveUrlSessionToLocal,
    openImportModal,
    closeImportModal,
    confirmImport,
    clearUrlSessionFlag,
  };
}
