/**
 * 燃料消耗表的渲染断言。
 *
 * 这张表是"数据对但显示错"的高发区：BOM 与旧字段两条数据源、
 * 多语言燃料名回退、以及"没有消耗数据时整块不渲染"。
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import { I18nProvider } from "../../../i18n";
import { makeSolution } from "../../../test/fixtures";
import FuelConsumptionTable from "./FuelConsumptionTable";

const render = (solution: ReturnType<typeof makeSolution>, locale = "zh") =>
  renderToStaticMarkup(
    <I18nProvider initialLocale={locale}>
      <FuelConsumptionTable solution={solution} locale={locale} />
    </I18nProvider>,
  );

describe("FuelConsumptionTable：燃料消耗表", () => {
  it("按语言显示燃料名与每分钟消耗", () => {
    const html = render(makeSolution());

    assert.ok(html.includes("高容武陵电池"), "中文界面应显示中文燃料名");
    assert.ok(html.includes("2.5"), "应显示每分钟消耗");
  });

  it("英文界面回退到英文燃料名", () => {
    const html = render(makeSolution(), "en");
    assert.ok(html.includes("High Wuling Battery"), "英文界面应显示英文燃料名");
  });

  it("没有消耗数据时整块不渲染", () => {
    const solution = makeSolution();
    // 两条数据源都清空：BOM 与 fuelConsumption
    const stripped = {
      ...solution,
      fuelBOM: undefined,
      fuelConsumption: undefined,
    } as unknown as ReturnType<typeof makeSolution>;

    assert.equal(render(stripped), "");
  });
});
