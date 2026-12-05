/**
 * 「用户是否亲手设过目标发电量」的本地标记。
 *
 * 为什么单独存一条：用"当前值是否等于某个默认值"来推断是不可靠的——
 * 用户完全可能把数字改成恰好等于一次随机结果，那不该被当成"没设过"。
 *
 * 语义：
 * - 没有这条标记 = 从没设过 → 每次打开按地区重新随机；
 * - 有了 = 用户输入 / 导入 / 选择存档过 → 永远用保存的值。
 */

const STORAGE_KEY = "dige_target_power_touched_v1";

export function isTargetPowerTouched(): boolean {
  if (typeof window === "undefined") return true;
  try {
    return window.localStorage.getItem(STORAGE_KEY) === "1";
  } catch {
    // 隐私模式读不到存储：保守地认为"设过"，避免反复覆盖用户数字
    return true;
  }
}

export function markTargetPowerTouched(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, "1");
  } catch {
    // 写不进去就退化成"本会话内按已设过处理"
  }
}
