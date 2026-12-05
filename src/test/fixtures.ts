/**
 * 组件测试夹具（一句话定位：**造一份最小但合法的 SolutionResult / CalcParams**）。
 *
 * 为什么单独放：组件测试需要大量字段，直接内联会让每个用例都变成 40 行字面量，
 * 改一次字段形状要改十几处。这里统一给默认值，用例只覆盖自己关心的字段。
 *
 * 不引入 testing-library：项目是零测试依赖，用 `react-dom/server` 渲染静态标记，
 * 足以断言"给定输入渲染出什么"，也不需要 jsdom。
 */

import type { CalcParams, SolutionResult } from "../types/calc";
import type { Fuel } from "../utils/constants";
import { DEFAULT_PARAMS } from "../utils/defaultParams";

const fuel: Fuel = {
  id: "wulingHigh",
  name: {
    en: "High Wuling Battery",
    zh: "高容武陵电池",
    ja: "高容量武陵電池",
    ko: "고용량 우링 배터리",
    ru: "Высокая батарея Улин",
    fr: "Batterie Wuling haute",
    de: "Hohe Wuling-Batterie",
    id: "Baterai Wuling Tinggi",
  },
  power: 6400,
  burnTime: 40,
  image: "/fuel/wulingHigh.webp",
};

/** 一份最小可渲染的方案：默认是"两路震荡、无池"的普通解 */
export function makeSolution(
  overrides: Partial<SolutionResult> = {},
): SolutionResult {
  return {
    baseConfig: { totalPower: 0, generators: 0, belts: 0 },
    baseFuel: fuel,
    oscillating: null,
    oscillatingFuel: null,
    fuel,
    isPrimary: true,
    inputInterval: 0.5,
    inputSourceId: "storage",
    excludeBelt: false,
    avgPower: 8000,
    waste: 200,
    variance: 0,
    period: 48,
    minBattery: 80000,
    minBatteryPercent: 37.9,
    branchCount: 2,
    totalSplitters: 2,
    batteryLog: [],
    powerLog: [],
    burnStateLog: [],
    preciseBatteryLog: [],
    precisePowerLog: [],
    preciseBurnStateLog: [],
    fuelConsumption: {
      base: { fuel, perSecond: 0, perMinute: 0, perHour: 0, perDay: 0 },
      oscillating: {
        fuel,
        perSecond: 0.0417,
        perMinute: 2.5,
        perHour: 150,
        perDay: 3600,
      },
    },
    ...overrides,
  };
}

/** 一份最小可用的参数 */
export function makeParams(overrides: Partial<CalcParams> = {}): CalcParams {
  return { ...DEFAULT_PARAMS, ...overrides };
}
