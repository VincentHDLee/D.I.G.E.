/**
 * 周期图表控制行的可见性断言。
 *
 * 这里钉的是「周期显示里不能冒出时间显示那张子表单」：
 * 六档时间窗口按钮只属于时间显示，默认的周期档必须一个都不渲染。
 * 用 `react-dom/server` 静态渲染，不装 jsdom、不装 testing-library。
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import { I18nProvider } from "../../../i18n";
import { makeSolution } from "../../../test/fixtures";
import ChartSection from "./ChartSection";
import { showsTimeWindowChoices } from "./chartWindowControls";

const WINDOW_ID = 'id="chart-window-choices"';
/** 六个时间档的中文标签；周期档里一个都不该出现 */
const WINDOW_LABELS = ["10分钟", "30分钟", "2小时", "12小时", "1天", "7天"];

const render = () =>
  renderToStaticMarkup(
    <I18nProvider initialLocale="zh">
      <ChartSection
        solution={makeSolution()}
        targetPower={8000}
        minBatteryThreshold={5}
        preciseValues={false}
        setPreciseValues={() => {}}
        hideHoverDetails={false}
        setHideHoverDetails={() => {}}
      />
    </I18nProvider>,
  );

describe("ChartSection：周期档不渲染时间窗口子表单", () => {
  it("默认周期档只留下两档拨档，不带六档时间窗口", () => {
    const html = render();

    assert.ok(!html.includes(WINDOW_ID), "周期档不该渲染时间窗口 fieldset");
    assert.ok(html.includes("周期显示"), "周期显示按钮必须还在");
    assert.ok(html.includes("时间显示"), "时间显示按钮必须还在");

    for (const label of WINDOW_LABELS) {
      assert.ok(!html.includes(label), `周期档不该出现时间档标签 ${label}`);
    }
  });

  it("可见性判定：周期档隐藏、时间档显示", () => {
    assert.equal(showsTimeWindowChoices("cycle"), false);
    assert.equal(showsTimeWindowChoices("time"), true);
  });
});
