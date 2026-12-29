/**
 * 分享码字段工厂（一句话定位：把「一个字段 = 键名 + 位宽 + 取值映射」这件事做成三个构造器）。
 *
 * 为什么单独拆：布局表里 300 行都是 `createXxxField({...})` 的调用；工厂与表混在
 * 同一个文件里，想改一个字段得先绕开构造器实现，想改构造器又得滚过整张表。
 */

import {
  assertOptionsFitBits,
  bitMaskFromBits,
  decodeOptionId,
  encodeOptionIndex,
  isValidNonNegativeInt,
  maxValueFromBits,
} from "./shareBits";

interface NumberFieldConfig {
  index?: number;
  key: string;
  bits: number;
  min?: number;
  max: number;
  optional?: boolean;
  missingRawValue?: number;
}

interface OptionFieldConfig {
  index?: number;
  key: string;
  bits: number;
  options: { id: string }[];
  fallbackIndex?: number;
  optional?: boolean;
  missingRawValue?: number;
}

interface BooleanFieldConfig {
  index?: number;
  key: string;
  bits?: number;
  optional?: boolean;
  missingRawValue?: number;
}

export interface ShareField {
  index: number;
  key: string;
  bits: number;
  mask: bigint;
  maxEncodedValue: number;
  optional: boolean;
  missingRawValue: number;
  encode: (value: unknown) => number | null;
  decode: (value: number) => unknown;
}

export const createNumberField = ({
  index,
  key,
  bits,
  min = 0,
  max,
  optional = false,
  missingRawValue = 0,
}: NumberFieldConfig): ShareField => {
  const maxEncodedValue = maxValueFromBits(bits);
  return {
    index: index ?? 0,
    key,
    bits,
    mask: bitMaskFromBits(bits),
    maxEncodedValue,
    optional,
    missingRawValue,
    encode: (value) => {
      if (optional && (value === undefined || value === null || value === "")) {
        return missingRawValue;
      }
      const rounded = Math.round(Number(value));
      if (!isValidNonNegativeInt(rounded)) return null;
      if (rounded < min || rounded > max) return null;
      if (rounded > maxEncodedValue) return null;
      return rounded;
    },
    decode: (value) => {
      if (!isValidNonNegativeInt(value)) return null;
      if (value < min || value > max) return null;
      return value;
    },
  };
};

export const createOptionField = ({
  index,
  key,
  bits,
  options,
  fallbackIndex = -1,
  optional = false,
  missingRawValue = 0,
}: OptionFieldConfig): ShareField => {
  assertOptionsFitBits(key, options, bits);
  const maxEncodedValue = maxValueFromBits(bits);
  return {
    index: index ?? 0,
    key,
    bits,
    mask: bitMaskFromBits(bits),
    maxEncodedValue,
    optional,
    missingRawValue,
    encode: (value) => {
      const encoded = encodeOptionIndex(options, value, fallbackIndex);
      if (!isValidNonNegativeInt(encoded) || encoded > maxEncodedValue)
        return null;
      return encoded;
    },
    decode: (value) => decodeOptionId(options, value),
  };
};

export const createBooleanField = ({
  index,
  key,
  bits = 2,
  optional = false,
  missingRawValue = 0,
}: BooleanFieldConfig): ShareField => {
  const maxEncodedValue = maxValueFromBits(bits);
  return {
    index: index ?? 0,
    key,
    bits,
    mask: bitMaskFromBits(bits),
    maxEncodedValue,
    optional,
    missingRawValue,
    encode: (value) => {
      if (value === true) return 1;
      // 单比特开关以 0 表示关闭，既有双比特字段继续区分缺失和 false。
      if (value === false) return bits === 1 ? 0 : 2;
      if (optional && (value === undefined || value === null))
        return missingRawValue;
      return null;
    },
    decode: (value) => {
      if (bits === 1) return value === 1;
      if (optional && value === missingRawValue) return null;
      if (value === 1) return true;
      if (value === 2) return false;
      return null;
    },
  };
};

export const assignFieldIndices = (fields: ShareField[]): ShareField[] =>
  fields.map((field, index) => ({ ...field, index }));
