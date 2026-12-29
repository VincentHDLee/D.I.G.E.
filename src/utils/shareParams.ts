import { GAME_CONFIG } from "../config/game";
import { SITE_CONFIG } from "../config/site";
import type { CalcParams } from "../types/calc";
import type { FeedMode } from "../types/feedMode";
import { FUEL_OPTIONS } from "./constants";
import { projectParamsForMode } from "./modePolicy";
import { toFeedTenths } from "./poolFeedSplit";
import {
  appendDraftState,
  BASE_SLOTS,
  clampMaxBranches,
  encodeOptionIndex,
  findSharePreservationIssue,
  flattenOverrides,
  fromBase52,
  getPhaseOffsetBranchIndex,
  isValidNonNegativeInt,
  LAYOUT_FIELDS,
  LEGACY_TARGET_POWER_MAX,
  PHASE_OFFSET_FIELD_KEYS,
  POOL_SLOTS,
  RATIO_SLOTS,
  RATIO_TOLERANCE_STEPS,
  SHARE_PARAM_KEY,
  type ShareParams,
  toBase52,
  unflattenOverrides,
  WIDE_CONFIG_FIELDS,
} from "./shareCodec/bitLayout";

export type { ShareParams } from "./shareCodec/bitLayout";

/** 界面分享和完整图二维码只带当前模式生效的设置。 */
export function shareParamsForMode(
  params: CalcParams,
  mode: FeedMode,
): ShareParams {
  return { ...projectParamsForMode(params, mode), sharedFeedMode: mode };
}

export function encodeShareParams(params: ShareParams | null): string | null {
  if (!params) return null;
  // 功率槽只支持整数瓦。二进制输入的小数在切换模式后仍可能留在共用参数中。
  if (
    params.sharedFeedMode != null &&
    !Number.isSafeInteger(params.targetPower)
  ) {
    return null;
  }
  // 对实际承载的配置无法证明保真时，只允许走原有失败路径。
  if (findSharePreservationIssue(params)) return null;
  const flat = flattenOverrides(params);
  // v1.11.1: keep historical bit slots but always encode the wide-window values.
  flat.maxWaste = 1000;
  flat.maxWasteWide =
    Number(params.maxWaste) > GAME_CONFIG.solver.maxWaste
      ? Number(params.maxWaste)
      : 0;
  flat.minBatteryPercent = 5;
  flat.maxBranches = 4;
  // 目标功率超过历史 15 bit 上限时，历史槽写 32767，真值写尾部扩展槽
  if (Number(flat.targetPower) > LEGACY_TARGET_POWER_MAX) {
    flat.targetPowerWide = Number(flat.targetPower);
    flat.targetPower = LEGACY_TARGET_POWER_MAX;
  } else {
    flat.targetPowerWide = 0;
  }
  const activeBranchCount = clampMaxBranches(flat.maxBranches);

  // 比例供能：中间特征字段 + 载荷（非比例时全 0）
  const ratioConfig = (params as ShareParams).ratioConfig;
  const ratioParts = Array.isArray(ratioConfig?.parts)
    ? ratioConfig.parts.slice(0, RATIO_SLOTS)
    : [];
  if (ratioParts.length === 1) return null;
  flat.ratioSupply = ratioParts.length;
  for (let i = 0; i < ratioParts.length; i += 1) {
    const part = ratioParts[i];
    const fuelIndex = encodeOptionIndex(FUEL_OPTIONS, part?.fuelId, -1);
    if (fuelIndex < 0) return null;
    const share = Math.round(Number(part?.share));
    if (!Number.isSafeInteger(share) || share < 1 || share > 15) return null;
    flat[`ratioPart${i + 1}Fuel`] = FUEL_OPTIONS[fuelIndex].id;
    flat[`ratioPart${i + 1}Share`] = share;
  }
  const toleranceIndex = RATIO_TOLERANCE_STEPS.indexOf(
    Math.round(Number(ratioConfig?.tolerancePct ?? 10)),
  );
  flat.ratioTolerance = toleranceIndex >= 0 ? toleranceIndex : 2;
  flat.ratioCrossRegion = ratioConfig?.crossRegion === true ? true : undefined;

  // 自定义震荡热能池
  const pools = Array.isArray((params as { oscPools?: unknown[] }).oscPools)
    ? (
        (params as { oscPools?: unknown[] }).oscPools as Array<
          Record<string, unknown>
        >
      ).slice(0, POOL_SLOTS)
    : [];
  flat._hasPools = pools.length > 0;
  let needsWideConfig = false;
  for (let i = 0; i < POOL_SLOTS; i += 1) {
    const slot = pools[i];
    const idx = i + 1;
    flat[`pool${idx}Fuel`] = slot?.fuelId ?? FUEL_OPTIONS[0].id;
    const rate = Number(slot?.maxPerMin ?? 0);
    const limit = Number(slot?.deviceLimit ?? GAME_CONFIG.device.budget);
    if (
      !Number.isFinite(rate) ||
      rate < 0 ||
      !Number.isSafeInteger(limit) ||
      limit < 1
    )
      return null;
    const legacyRate = Math.min(1023, Math.round(rate * 10));
    flat[`pool${idx}Rate`] = legacyRate;
    flat[`pool${idx}Limit`] = Math.min(127, limit);
    needsWideConfig ||= rate !== legacyRate / 10 || limit > 127;
    const bytes = new DataView(new ArrayBuffer(8));
    bytes.setFloat64(0, rate);
    flat[`widePool${idx}RateHigh`] = bytes.getUint32(0);
    flat[`widePool${idx}RateLow`] = bytes.getUint32(4);
    flat[`widePool${idx}Limit`] = limit;
    flat[`pool${idx}Enabled`] = slot ? slot.enabled !== false : false;
    flat[`pool${idx}PreferUse`] = slot?.preferUse === true ? true : undefined;
    flat[`pool${idx}LockFeedRate`] =
      slot?.lockFeedRate === true ? true : undefined;
    flat[`pool${idx}DisableGate`] = slot?.allowGate === false;
  }

  // 手动常驻行
  const baseLines = Array.isArray(
    (params as { manualBaseLines?: unknown[] }).manualBaseLines,
  )
    ? (
        (params as { manualBaseLines?: unknown[] }).manualBaseLines as Array<
          Record<string, unknown>
        >
      ).slice(0, BASE_SLOTS)
    : [];
  flat._hasBase = baseLines.length > 0;
  for (let i = 0; i < BASE_SLOTS; i += 1) {
    const slot = baseLines[i];
    const idx = i + 1;
    flat[`base${idx}Fuel`] = slot?.fuelId ?? FUEL_OPTIONS[0].id;
    const count = Number(slot?.count ?? 0);
    if (!Number.isSafeInteger(count) || count < 0) return null;
    flat[`base${idx}Count`] = Math.min(15, count);
    flat[`wideBase${idx}Count`] = count;
    needsWideConfig ||= count > 15;
  }
  flat._wideConfig = needsWideConfig ? true : undefined;
  if (!needsWideConfig) {
    for (const field of WIDE_CONFIG_FIELDS) delete flat[field.key];
  }
  appendDraftState(flat, params, pools, baseLines);

  let packed = 0n;
  let offset = 0n;

  for (const field of LAYOUT_FIELDS) {
    const phaseOffsetIndex = getPhaseOffsetBranchIndex(field.key);
    const isInactivePhaseOffset =
      phaseOffsetIndex != null && phaseOffsetIndex > activeBranchCount;
    const sourceValue = isInactivePhaseOffset
      ? field.missingRawValue
      : flat[field.key];
    const encodedValue = field.encode(sourceValue);
    if (!isValidNonNegativeInt(encodedValue)) return null;
    if (encodedValue > field.maxEncodedValue) return null;

    packed |= BigInt(encodedValue) << offset;
    offset += BigInt(field.bits);
  }

  return toBase52(packed);
}

export function decodeShareParams(value: unknown): ShareParams | null {
  if (!value || typeof value !== "string") return null;
  let cursor = fromBase52(value);
  if (cursor === null) return null;

  const decoded: ShareParams = {};

  for (const field of LAYOUT_FIELDS) {
    const rawValue = Number(cursor & field.mask);
    cursor >>= BigInt(field.bits);

    const decodedValue = field.decode(rawValue);
    if (decodedValue === null || decodedValue === undefined) {
      if (field.optional && rawValue === field.missingRawValue) continue;
      return null;
    }

    decoded[field.key] = decodedValue;
  }

  const activeBranchCount = clampMaxBranches(decoded.maxBranches);
  for (const key of PHASE_OFFSET_FIELD_KEYS) {
    const index = getPhaseOffsetBranchIndex(key);
    if (index != null && index > activeBranchCount) {
      delete decoded[key];
    }
  }

  // Restore exact values before constructing the public configuration.
  if (decoded._wideConfig === true) {
    for (let i = 1; i <= POOL_SLOTS; i += 1) {
      const bytes = new DataView(new ArrayBuffer(8));
      bytes.setUint32(0, Number(decoded[`widePool${i}RateHigh`]) || 0);
      bytes.setUint32(4, Number(decoded[`widePool${i}RateLow`]) || 0);
      const rate = bytes.getFloat64(0);
      if (!Number.isFinite(rate) || rate < 0) return null;
      decoded[`pool${i}Rate`] = rate;
      decoded[`pool${i}Limit`] = decoded[`widePool${i}Limit`];
    }
    for (let i = 1; i <= BASE_SLOTS; i += 1) {
      decoded[`base${i}Count`] = decoded[`wideBase${i}Count`];
    }
  }

  // 自定义震荡热能池
  if (decoded._hasPools === true || decoded._hasDraftPools === true) {
    const pools: Array<Record<string, unknown>> = [];
    for (let i = 1; i <= POOL_SLOTS; i += 1) {
      const fuel = decoded[`pool${i}Fuel`];
      const rate = Number(decoded[`pool${i}Rate`]) || 0;
      const limit =
        Number(decoded[`pool${i}Limit`]) || GAME_CONFIG.device.budget;
      const enabled = decoded[`pool${i}Enabled`] !== false;
      const locked = decoded[`pool${i}LockFeedRate`] === true;
      const originalRate = decoded._wideConfig === true ? rate : rate / 10;
      if (
        typeof fuel === "string" &&
        (rate > 0 || decoded[`pool${i}HasDraft`] === true)
      ) {
        pools.push({
          id: `pool_${i}`,
          fuelId: fuel,
          enabled,
          deviceLimit: limit,
          maxPerMin: locked ? toFeedTenths(originalRate) / 10 : originalRate,
          preferUse: decoded[`pool${i}PreferUse`] === true,
          lockFeedRate: locked,
          ...(decoded[`pool${i}DisableGate`] === true
            ? { allowGate: false }
            : {}),
        });
      }
    }
    if (pools.length > 0) decoded.oscPools = pools;
    else if (decoded._hasDraftPools === true) decoded.oscPools = [];
  }
  for (let i = 1; i <= POOL_SLOTS; i += 1) {
    delete decoded[`pool${i}Fuel`];
    delete decoded[`pool${i}Rate`];
    delete decoded[`pool${i}Limit`];
    delete decoded[`pool${i}Enabled`];
    delete decoded[`pool${i}PreferUse`];
    delete decoded[`pool${i}LockFeedRate`];
    delete decoded[`pool${i}DisableGate`];
    delete decoded[`pool${i}HasDraft`];
  }
  delete decoded._hasPools;
  delete decoded._hasDraftPools;

  // 手动常驻行
  if (decoded._hasBase === true || decoded._hasDraftBase === true) {
    const lines: Array<Record<string, unknown>> = [];
    for (let i = 1; i <= BASE_SLOTS; i += 1) {
      const fuel = decoded[`base${i}Fuel`];
      const count = Number(decoded[`base${i}Count`]) || 0;
      if (
        typeof fuel === "string" &&
        (count > 0 || decoded[`base${i}HasDraft`] === true)
      ) {
        lines.push({ id: `mbl_${i}`, fuelId: fuel, count });
      }
    }
    if (lines.length > 0) decoded.manualBaseLines = lines;
  }
  for (let i = 1; i <= BASE_SLOTS; i += 1) {
    delete decoded[`base${i}Fuel`];
    delete decoded[`base${i}Count`];
    delete decoded[`base${i}HasDraft`];
  }
  delete decoded._hasBase;
  delete decoded._hasDraftBase;
  for (const field of WIDE_CONFIG_FIELDS) delete decoded[field.key];

  // 比例供能：先还原特征位，再做合法性校验（策略 A：非法即判失败）
  const ratioSupply = Number(decoded.ratioSupply) || 0;
  delete decoded.ratioSupply;
  if (ratioSupply > 0) {
    if (ratioSupply < 2) return null;
    const parts: Array<{ fuelId: string; share: number }> = [];
    const seenFuels = new Set<string>();
    for (let i = 1; i <= RATIO_SLOTS; i += 1) {
      const fuel = decoded[`ratioPart${i}Fuel`];
      const share = Number(decoded[`ratioPart${i}Share`]);
      delete decoded[`ratioPart${i}Fuel`];
      delete decoded[`ratioPart${i}Share`];
      if (i > ratioSupply) continue;
      if (typeof fuel !== "string" || !fuel) return null;
      if (!Number.isSafeInteger(share) || share < 1 || share > 15) return null;
      if (seenFuels.has(fuel)) return null;
      seenFuels.add(fuel);
      parts.push({ fuelId: fuel, share });
    }
    if (parts.length !== ratioSupply) return null;
    const toleranceIndex = Number(decoded.ratioTolerance);
    delete decoded.ratioTolerance;
    decoded.ratioConfig = {
      parts,
      tolerancePct:
        RATIO_TOLERANCE_STEPS[toleranceIndex] ?? RATIO_TOLERANCE_STEPS[2],
      crossRegion: decoded.ratioCrossRegion === true,
    };
  } else {
    for (let i = 1; i <= RATIO_SLOTS; i += 1) {
      delete decoded[`ratioPart${i}Fuel`];
      delete decoded[`ratioPart${i}Share`];
    }
    delete decoded.ratioTolerance;
  }
  delete decoded.ratioCrossRegion;

  unflattenOverrides(decoded);
  // 目标功率扩展槽：有值就覆盖历史 15 bit 槽
  const widePower = Number(decoded.targetPowerWide);
  delete decoded.targetPowerWide;
  if (Number.isFinite(widePower) && widePower > LEGACY_TARGET_POWER_MAX) {
    decoded.targetPower = widePower;
  }
  // v1.11.1: keep historical bit slots on the wire, but lock solver-window values.
  decoded.maxWaste = 1000;
  if (Number(decoded.maxWasteWide) > GAME_CONFIG.solver.maxWaste)
    decoded.maxWaste = Number(decoded.maxWasteWide);
  delete decoded.maxWasteWide;
  decoded.minBatteryPercent = 5;
  decoded.maxBranches = 4;
  return decoded;
}

/** 本地原生应用与测试页不能把 localhost 当作可分享的公开地址。 */
export const CANONICAL_WEB_ORIGIN = SITE_CONFIG.canonicalOrigin;

export function getShareBaseUrl(): string {
  if (typeof window === "undefined") return CANONICAL_WEB_ORIGIN;
  const { protocol, origin, hostname } = window.location;
  if (
    protocol === "capacitor:" ||
    protocol === "ionic:" ||
    hostname === "localhost" ||
    hostname === "127.0.0.1" ||
    hostname.endsWith(".localhost")
  ) {
    return CANONICAL_WEB_ORIGIN;
  }
  return origin;
}

export function getShareParamsFromUrl(): ShareParams | null {
  if (typeof window === "undefined") return null;

  const params = new URLSearchParams(window.location.search);
  const token = params.get(SHARE_PARAM_KEY);
  return decodeShareParams(token);
}

export function buildShareUrl(params: ShareParams): string | null {
  const token = encodeShareParams(params);
  if (!token) return null;
  const base = getShareBaseUrl();
  const url = new URL(base.endsWith("/") ? base : `${base}/`);
  url.searchParams.set(SHARE_PARAM_KEY, token);
  if (typeof window !== "undefined") {
    const current = new URLSearchParams(window.location.search);
    current.forEach((value, key) => {
      if (key !== SHARE_PARAM_KEY && !url.searchParams.has(key)) {
        url.searchParams.set(key, value);
      }
    });
  }
  return url.toString();
}

export { SHARE_PARAM_KEY };
