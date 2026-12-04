/**
 * 「上一次发起计算时的输入」快照。
 *
 * 一句话定位：把「参数是否已修改」从手工维护的布尔开关，改成「当前输入 vs 上次计算输入」的比较。
 *
 * 为什么要有这个模块：旧实现靠 2 处置位、6 处手工清除（首解到达、选档案、保存档案、删档案、
 * 导入、还原）。只要有一条计算路径忘了清，界面就会一直挂着「参数已修改」；
 * 而空解 / 超时 / 取消根本走不到清除那一行，于是点过「计算」也照样提示。
 *
 * 口径：
 * 1. 只看用户输入（组合参数），发电方式不参与——它决定的是这份结果归谁；
 * 2. 按内容比较，不比对象引用（React 每次渲染都换引用）；
 * 3. 快照做深拷贝，避免后续 state 更新把快照一起改掉。
 */

export interface CalcInputSnapshot<T = unknown> {
  params: T;
}

/**
 * 序列化成可比较的规范形式：对象键排序、数组保持顺序、丢弃 undefined。
 * 参数对象很小（几百字节），直接序列化比手写深比较更容易保证口径唯一。
 */
function canonical(value: unknown): string {
  return JSON.stringify(sortValue(value));
}

function sortValue(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortValue);
  if (value && typeof value === "object") {
    const source = value as Record<string, unknown>;
    const out: Record<string, unknown> = {};
    for (const key of Object.keys(source).sort()) {
      const item = source[key];
      if (item === undefined) continue;
      out[key] = sortValue(item);
    }
    return out;
  }
  return value;
}

/** 复制一份纯数据快照（CalcParams 是可序列化的普通对象） */
function clonePlain<T>(value: T): T {
  if (value === null || typeof value !== "object") return value;
  return JSON.parse(JSON.stringify(value)) as T;
}

/** 一份输入的规范指纹：用来判断「这份结果是不是按当前输入算出来的」 */
export function calcInputKey(params: unknown): string {
  return canonical(params);
}

export function takeCalcInput<T>(params: T): CalcInputSnapshot<T> {
  return { params: clonePlain(params) };
}

/** 两份输入是否等价（键顺序无关） */
export function sameCalcInput(
  left: CalcInputSnapshot | null | undefined,
  right: CalcInputSnapshot | null | undefined,
): boolean {
  if (!left || !right) return left === right;
  return canonical(left.params) === canonical(right.params);
}
