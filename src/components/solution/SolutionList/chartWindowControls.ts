/**
 * 周期 / 时间两档下「时间窗口六档按钮」的可见性规则
 * （一句话定位：只有时间显示才带那张子表单，周期档不该出现）。
 *
 * 为什么单独成模块：`ChartSection` 的档位是组件内部 state，静态渲染（`react-dom/server`）
 * 点不动按钮，把判定抽成纯函数后两条分支都能直接断言，不必为测试加一个假初始档位的 prop。
 */
import type { ChartDisplayMode } from "../../../utils/chartWindow";

/** 周期档只画周期曲线；六档时间窗口属于时间显示，不能串到周期档上。 */
export function showsTimeWindowChoices(mode: ChartDisplayMode): boolean {
  return mode === "time";
}
