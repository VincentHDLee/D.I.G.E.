/**
 * 方案摘要条的渲染断言。
 *
 * 用 `react-dom/server` 渲染静态标记：不装 jsdom、不装 testing-library，
 * 只验证"给定方案，界面上必须出现的数字"。
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import { I18nProvider } from "../../../i18n";
import { makeSolution } from "../../../test/fixtures";
import SolutionSummary from "./SolutionSummary";

const render = (element: React.ReactElement) =>
  renderToStaticMarkup(
    <I18nProvider initialLocale="zh">{element}</I18nProvider>,
  );

describe("SolutionSummary：方案摘要条", () => {
  it("渲染支路数、实际功率、周期与最低电量", () => {
    const html = render(
      <SolutionSummary solution={makeSolution({ branchCount: 3 })} />,
    );

    assert.ok(html.includes("8000.0w"), "应显示实际功率");
    assert.ok(html.includes("37.9%"), "应显示最低电量百分比");
    assert.ok(html.includes("路:"), "应带支路标签");
    assert.ok(html.includes(">3<"), "应显示支路数 3");
  });

  it("没有方案时不渲染任何内容", () => {
    const html = render(<SolutionSummary solution={undefined} />);
    assert.equal(html, "");
  });

  it("功率与冗余都按一位小数呈现，且冗余带正负号", () => {
    const html = render(
      <SolutionSummary
        solution={makeSolution({ avgPower: 8022.25, waste: 57.2 })}
      />,
    );

    assert.ok(html.includes("8022.3w"), "功率应四舍五入到一位小数");
    assert.ok(html.includes("+57.2"), "正冗余应带加号");
  });

  it("冗余为负时不带加号", () => {
    const html = render(
      <SolutionSummary solution={makeSolution({ waste: -120.4 })} />,
    );

    assert.ok(html.includes("-120.4"), "负冗余应保留原符号");
    assert.ok(!html.includes("+-120.4"), "不应出现双符号");
  });
});
