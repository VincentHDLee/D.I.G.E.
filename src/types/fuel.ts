/**
 * 燃料类型（一句话定位：**燃料的形状属于领域类型，不该定义在 utils 里**）。
 *
 * 原本 `Fuel` / `FuelName` 定义在 `utils/constants.ts`，导致 `types/calc.ts`
 * 反向依赖 utils。搬到这里后 types 层只依赖 types，`utils/constants.ts`
 * 继续再导出，外部导入路径不变。
 */

export interface FuelName {
  en: string;
  zh: string;
  ja: string;
  ko: string;
  ru: string;
  fr: string;
  de: string;
  id: string;
  [key: string]: string;
}

export interface Fuel {
  id: string;
  name: FuelName;
  power: number;
  burnTime: number;
  image: string;
}
