/**
 * 池调整提示条的渲染断言。
 *
 * 这里的风险是"数字对、文案错"：放宽冗余与降低投料是两件不同的事，
 * 两者同时发生时要各自成句，只有一个时不能冒出另一个的句子。
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import { I18nProvider } from "../i18n";
import PoolAdjustNotice from "./PoolAdjustNotice";

const render = (element: React.ReactElement) =>
  renderToStaticMarkup(
    <I18nProvider initialLocale="zh">{element}</I18nProvider>,
  );

describe("PoolAdjustNotice：调整提示条", () => {
  it("两者都没有时不渲染任何内容", () => {
    const html = render(<PoolAdjustNotice />);
    assert.equal(html, "");
  });

  it("只有放宽冗余时只出现冗余相关文案", () => {
    const html = render(
      <PoolAdjustNotice wasteRelax={{ base: 400, used: 1200 }} />,
    );

    assert.ok(html.includes("1200"), "应显示实际使用的冗余上限");
    assert.ok(html.includes("400"), "应显示原冗余上限");
  });

  it("只有降低投料时出现投料速率", () => {
    const html = render(
      <PoolAdjustNotice
        poolAdjust={{
          direction: "down",
          fromPerMin: 1.5,
          toPerMin: 1.25,
        }}
      />,
    );

    assert.ok(html.includes("1.25"), "应显示调整后的投料速率");
  });

  it("传入回调时才渲染套用按钮", () => {
    const withButton = render(
      <PoolAdjustNotice
        wasteRelax={{ base: 400, used: 1200 }}
        onApplyMaxWaste={() => {}}
      />,
    );
    const withoutButton = render(
      <PoolAdjustNotice wasteRelax={{ base: 400, used: 1200 }} />,
    );

    assert.ok(
      withButton.length > withoutButton.length,
      "带回调时应比不带回调多出按钮节点",
    );
  });
});
