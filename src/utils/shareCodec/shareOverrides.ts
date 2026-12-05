/**
 * 主副燃料覆盖值的展开与还原（一句话定位：把 `fuelOverrides` 压进 `_hasOverrides` 与四个
 * `_*Override` 内部字段，解码时再还原）。
 *
 * 自定义燃料强制编码覆盖值；内置燃料只在偏离基础值时编码。
 */

import { FUELS, isCustomFuel } from "../constants";
import type { ShareParams } from "./shareParamsType";

/** Flatten fuelOverrides into internal _hasOverrides / _*Override fields */
export function flattenOverrides(params: ShareParams): ShareParams {
  const flat: ShareParams = { ...params };
  const ov = params.fuelOverrides;

  const primaryId = params.primaryFuelId;
  const secondaryId = params.secondaryFuelId;
  const primaryBase = primaryId ? FUELS[primaryId] : null;
  const secondaryBase =
    secondaryId && secondaryId !== "none" ? FUELS[secondaryId] : null;

  const pOv = primaryId ? ov?.[primaryId] : undefined;
  const sOv = secondaryId ? ov?.[secondaryId] : undefined;

  // 自定义燃料始终编码 override 值
  const hasPrimary =
    primaryId &&
    primaryBase &&
    (isCustomFuel(primaryId) ||
      (pOv &&
        ((pOv.power !== undefined && pOv.power !== primaryBase.power) ||
          (pOv.burnTime !== undefined &&
            pOv.burnTime !== primaryBase.burnTime))));
  const hasSecondary =
    secondaryId &&
    secondaryBase &&
    (isCustomFuel(secondaryId) ||
      (sOv &&
        ((sOv.power !== undefined && sOv.power !== secondaryBase.power) ||
          (sOv.burnTime !== undefined &&
            sOv.burnTime !== secondaryBase.burnTime))));

  const flags = (hasPrimary ? 1 : 0) | (hasSecondary ? 2 : 0);
  flat._hasOverrides = flags;

  if (hasPrimary && primaryBase) {
    flat._primaryPowerOverride = pOv?.power ?? primaryBase.power;
    flat._primaryBurnTimeOverride = pOv?.burnTime ?? primaryBase.burnTime;
  }
  if (hasSecondary && secondaryBase) {
    flat._secondaryPowerOverride = sOv?.power ?? secondaryBase.power;
    flat._secondaryBurnTimeOverride = sOv?.burnTime ?? secondaryBase.burnTime;
  }

  return flat;
}

/** Reconstruct fuelOverrides from internal _hasOverrides / _*Override fields */
export function unflattenOverrides(decoded: ShareParams): void {
  const flags = Number(decoded._hasOverrides) || 0;
  delete decoded._hasOverrides;

  const primaryPower = decoded._primaryPowerOverride as number | undefined;
  const primaryBurn = decoded._primaryBurnTimeOverride as number | undefined;
  const secondaryPower = decoded._secondaryPowerOverride as number | undefined;
  const secondaryBurn = decoded._secondaryBurnTimeOverride as
    | number
    | undefined;
  delete decoded._primaryPowerOverride;
  delete decoded._primaryBurnTimeOverride;
  delete decoded._secondaryPowerOverride;
  delete decoded._secondaryBurnTimeOverride;

  if (flags === 0) return;

  const overrides: Record<string, { power?: number; burnTime?: number }> = {};
  const primaryId = decoded.primaryFuelId;
  const secondaryId = decoded.secondaryFuelId;

  if (
    flags & 1 &&
    primaryId &&
    primaryPower !== undefined &&
    primaryBurn !== undefined
  ) {
    overrides[primaryId] = { power: primaryPower, burnTime: primaryBurn };
  }
  if (
    flags & 2 &&
    secondaryId &&
    secondaryId !== "none" &&
    secondaryPower !== undefined &&
    secondaryBurn !== undefined
  ) {
    overrides[secondaryId] = { power: secondaryPower, burnTime: secondaryBurn };
  }

  if (Object.keys(overrides).length > 0) {
    decoded.fuelOverrides = overrides;
  }
}
