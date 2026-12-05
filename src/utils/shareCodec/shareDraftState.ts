/**
 * 草稿状态附录（一句话定位：零投料 / 零台数 / 显式空数组这些「用户意图」要不要写进码）。
 *
 * 只在有真实意图时追加字段；缺失仍按旧语义回落，不触发新的 presence 解释。
 */

import type { ShareParams } from "./shareParamsType";
import { asSlotRecord, isEncodableNestedFuel } from "./sharePreservation";

function hasDraftPoolIntent(value: unknown): boolean {
  const slot = asSlotRecord(value);
  return (
    slot !== undefined &&
    Number(slot.maxPerMin ?? 0) === 0 &&
    isEncodableNestedFuel(slot.fuelId)
  );
}

function hasDraftBaseIntent(value: unknown): boolean {
  const slot = asSlotRecord(value);
  return (
    slot !== undefined &&
    Number(slot.count ?? 0) === 0 &&
    isEncodableNestedFuel(slot.fuelId)
  );
}

function setDraftFlag(flat: ShareParams, key: string, present: boolean): void {
  if (present) flat[key] = true;
  else delete flat[key];
}

export function appendDraftState(
  flat: ShareParams,
  params: ShareParams,
  pools: ReadonlyArray<Record<string, unknown> | undefined>,
  baseLines: ReadonlyArray<Record<string, unknown> | undefined>,
): void {
  const hasExplicitPoolArray =
    Array.isArray(params.oscPools) && pools.length === 0;
  setDraftFlag(
    flat,
    "_hasDraftPools",
    hasExplicitPoolArray || pools.some(hasDraftPoolIntent),
  );
  setDraftFlag(flat, "_hasDraftBase", baseLines.some(hasDraftBaseIntent));

  pools.forEach((slot, index) => {
    setDraftFlag(flat, `pool${index + 1}HasDraft`, hasDraftPoolIntent(slot));
  });
  baseLines.forEach((slot, index) => {
    setDraftFlag(flat, `base${index + 1}HasDraft`, hasDraftBaseIntent(slot));
  });
}
