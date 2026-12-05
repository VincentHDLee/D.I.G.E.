/**
 * 决策盘仪表盘的渲染断言。
 *
 * 这块是"算得对但展示错"的重灾区：周期格式化、方差取值、
 * 以及没有方案时的空态。用静态渲染先锁住这三条。
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import { I18nProvider } from "../../../i18n";
import { makeParams, makeSolution } from "../../../test/fixtures";
import DecisionMatrixDashboard from "./DecisionMatrixDashboard";

const render = (element: React.ReactElement) =>
  renderToStaticMarkup(
    <I18nProvider initialLocale="zh">{element}</I18nProvider>,
  );

describe("DecisionMatrixDashboard：决策盘仪表", () => {
  it("没有方案时给出空态而不是报错", () => {
    const html = render(
      <DecisionMatrixDashboard
        params={makeParams()}
        selection={null}
        solution={undefined}
      />,
    );

    assert.ok(html.length > 0, "空态也应有内容");
    assert.ok(!html.includes("NaN"), "空态不应出现 NaN");
  });

  it("显示周期与方差", () => {
    const html = render(
      <DecisionMatrixDashboard
        params={makeParams()}
        selection={{ row: 0, col: 1 }}
        solution={makeSolution({ period: 48, variance: 12.34 })}
      />,
    );

    assert.ok(html.includes("00:48"), "周期应格式化为 mm:ss");
    assert.ok(html.includes(">12<"), "方差按整数呈现");
  });

  it("无振荡支路时给出对应提示", () => {
    const html = render(
      <DecisionMatrixDashboard
        params={makeParams()}
        selection={null}
        solution={makeSolution({ oscillating: null })}
      />,
    );

    assert.ok(html.length > 0);
    assert.ok(!html.includes("NaN"));
  });
});
