/**
 * 存档（一句话定位：**管住"当前用户在哪个存档、参数怎么落盘、怎么导入导出"**）。
 *
 * 为什么单独拆：存档是唯一会写 localStorage、又要和求解链路联动的模块——
 * 切存档、导入分享码、删存档之后都要按新参数重算一次。
 * 把这套规则铺在入口组件里，任何一处漏掉「跳过一次自动保存」就会把刚切过去的参数写坏。
 *
 * 口径（与拆分前逐条一致）：
 * 1. 参数变化 300ms 后自动写入当前激活存档，URL 会话不写；
 * 2. 切存档 / 新建 / 导入 / 删激活存档时，**跳过一次**自动保存，
 *    否则会把"刚设置好的参数"当成用户改动再写一遍；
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
  onStatus,
  t,
}: UseProfilesOptions): ProfilesState {
  const [profileState, setProfileState] =
    useState<ProfilesStorageState>(initialProfileState);
  const [isUrlSession, setIsUrlSession] = useState(initialIsUrlSession);

  /** 切存档 / 新建 / 导入后跳过一次自动保存，避免把"刚载入的参数"又写回去 */
  const skipNextAutosaveRef = useRef(true);

  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [profileModalMode, setProfileModalMode] =
    useState<ProfileModalMode>("saveAs");
  const [profileModalInitialName, setProfileModalInitialName] = useState("");
  const [renameTargetId, setRenameTargetId] = useState<string | null>(null);
  const [importModalOpen, setImportModalOpen] = useState(false);

  const commitProfileState = useCallback((next: ProfilesStorageState) => {
    setProfileState(next);
    saveProfilesStorage(next);
  }, []);

  /** 300ms 防抖自动写入当前激活存档（URL 会话跳过） */
  useEffect(() => {
    const action = decideAutosave({
      isUrlSession,
      pendingSkip: skipNextAutosaveRef.current,
    });
    if (action === "disabled") return;
    if (action === "skip-once") {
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
        // 地址栏处理失败不影响存档功能
      }
    }
  }, []);

  const selectProfile = useCallback(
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
      onActivateParams(nextParams);
    },
    [profileState, commitProfileState, setParams, onActivateParams],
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

  const deleteProfile = useCallback(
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
        onActivateParams(nextParams);
      }
    },
    [profileState, commitProfileState, setParams, onActivateParams],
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
      // 导入分享码 = 用户提供了明确参数，之后不再按地区随机
      markTargetPowerTouched();
      skipNextAutosaveRef.current = true;
      commitProfileState(next);
      clearUrlSessionFlag();
      setParams(nextParams);
      onActivateParams(nextParams);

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
      profileState,
      commitProfileState,
      clearUrlSessionFlag,
      setParams,
      onActivateParams,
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
