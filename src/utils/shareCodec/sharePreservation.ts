/**
 * 编码前保真准入（一句话定位：能不能无损编码，先在这里证明；证明不了就让分享失败）。
 *
 * 只检查当前实际承载的配置，不扩出另一套协议；不静默把未知燃料当成源矿。
 */

import { FUEL_OPTIONS, FUELS, resolveFuel } from "../constants";
import { BASE_SLOTS, POOL_SLOTS } from "./shareBits";
import type { ShareParams } from "./shareParamsType";

/** 编码前保真校验：只检查当前实际承载的配置，不扩出另一套协议。 */
type SharePreservationIssue = {
  reason: "unsupported_fuel" | "uncarried_override";
  fuelId: string;
  source: string;
};

const NESTED_FUEL_IDS = new Set(FUEL_OPTIONS.map((fuel) => fuel.id));

export function asSlotRecord(
  value: unknown,
): Record<string, unknown> | undefined {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined;
}

export function isEncodableNestedFuel(value: unknown): value is string {
  return typeof value === "string" && NESTED_FUEL_IDS.has(value);
}

function findUncarriedOverride(
  params: ShareParams,
  fuelId: string,
  source: SharePreservationIssue["source"],
): SharePreservationIssue | null {
  // 主副燃料的覆盖值已经有独立的展开和还原字段，沿用原有实现。
  if (fuelId === params.primaryFuelId || fuelId === params.secondaryFuelId) {
    return null;
  }

  const overrides = params.fuelOverrides;
  const base = FUELS[fuelId];
  const effective = resolveFuel(fuelId, overrides);
  const fail = (): SharePreservationIssue => ({
    reason: "uncarried_override",
    fuelId,
    source,
  });
  if (!base || !effective) return fail();

  for (const field of ["power", "burnTime"] as const) {
    // 缺省覆盖与原 resolveFuel 一样回落基础值，不是被消费的差异。
    if (overrides?.[fuelId]?.[field] === undefined) continue;
    const effectiveValue = effective[field];
    if (
      typeof effectiveValue !== "number" ||
      !Number.isFinite(effectiveValue) ||
      effectiveValue !== base[field]
    ) {
      return fail();
    }
  }
  return null;
}

function findReferenceIssue(
  slot: Record<string, unknown>,
  source: SharePreservationIssue["source"],
  value: unknown,
  params: ShareParams,
): SharePreservationIssue | null {
  const quantity = Number(value ?? 0);
  // 非正值沿用原编码校验与草稿边界，不在这个检查里解释草稿语义。
  if (!Number.isFinite(quantity) || quantity <= 0) return null;
  if (!isEncodableNestedFuel(slot.fuelId)) {
    return {
      reason: "unsupported_fuel",
      fuelId: String(slot.fuelId ?? ""),
      source,
    };
  }
  return findUncarriedOverride(params, slot.fuelId, source);
}

export function findSharePreservationIssue(
  params: ShareParams,
): SharePreservationIssue | null {
  const pools = Array.isArray(params.oscPools) ? params.oscPools : [];
  for (const [index, value] of pools.slice(0, POOL_SLOTS).entries()) {
    const slot = asSlotRecord(value);
    if (!slot) continue;
    const issue = findReferenceIssue(slot, "pool", slot.maxPerMin, params);
    if (issue) return { ...issue, source: `pool_${index + 1}` };
  }

  const baseLines = Array.isArray(params.manualBaseLines)
    ? params.manualBaseLines
    : [];
  for (const [index, value] of baseLines.slice(0, BASE_SLOTS).entries()) {
    const slot = asSlotRecord(value);
    if (!slot) continue;
    const issue = findReferenceIssue(slot, "base", slot.count, params);
    if (issue) return { ...issue, source: `base_${index + 1}` };
  }
  return null;
}
