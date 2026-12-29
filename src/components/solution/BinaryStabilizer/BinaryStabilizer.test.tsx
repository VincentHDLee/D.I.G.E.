/**
 * 二进制稳流页面静态渲染断言（一句话定位：**周期页面的静态测试同款方式，
 * 只验证「给这组参数时页面上该出现的数字与文字」**）。
 *
 * 不装 jsdom / testing-library；流程图与计算结果都走服务端静态标记。
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import { I18nProvider } from "../../../i18n";
import type { CalcParams } from "../../../types/calc";
import { DEFAULT_PARAMS } from "../../../utils/defaultParams";
import { evaluateUniformBinary } from "../../../utils/uniformBinaryPower";
import BinaryBlueprintDiagram from "./BinaryBlueprintDiagram";
import BinaryStabilizer from "./index";

const params = (overrides: Partial<CalcParams> = {}): CalcParams => ({
  ...DEFAULT_PARAMS,
  factoryRegion: "wuling",
  targetPower: 5600,
  primaryFuelId: "wulingMid",
  secondaryFuelId: "none",
  inputSourceId: "warehouse",
  ...overrides,
});

const render = (p: CalcParams) =>
  renderToStaticMarkup(
    <I18nProvider initialLocale="zh">
      <BinaryStabilizer params={p} />
    </I18nProvider>,
  );

describe("BinaryStabilizer：均匀二进制稳流页面", () => {
  it("5600 W 中容：显示 x、12 位位串、24/25 限流与流程图节点", () => {
    const html = render(params());

    assert.ok(html.includes("5600 W"), "应显示目标与平均功率");
    assert.ok(html.includes("1080"), "应显示分子 x=1080");
    assert.ok(html.includes("000111000010"), "应显示低位在左的位串");
    assert.ok(html.includes("111000010"), "应显示省略低位 0 后的布线串");
    assert.ok(html.includes("24/25"), "应显示 24/25 阻塞限流器");
    assert.ok(html.includes("未使用的电池应回仓"), "说明应提醒回仓");
    assert.ok(
      html.includes("先关闭储存箱的传输功能，再手动填满同种电池"),
      "流程图应显示先关箱再填电池的红字说明",
    );
    assert.ok(html.includes("均匀二进制"), "流程图应出现均匀二进制节点");
    assert.ok(html.includes("热能池"), "流程图应出现热能池节点");
    assert.ok(html.includes("5400 W"));
    assert.ok(html.includes("70.8 – 71.6 kJ"));
    assert.ok(!html.includes('role="alert"'));
    assert.ok(html.includes("方案流程图"), "应复用方案流程图的折叠区块标题");
  });

  it("770 W 中容：保留结构但提示低于保守下限", () => {
    const html = render(params({ targetPower: 770 }));

    assert.ok(html.includes("114"), "x=114");
    assert.ok(html.includes("1120"), "含主核心的保守低负载参考值");
    assert.ok(html.includes("储电可能耗尽"));
  });

  it("区分工具的 5% 余量与储电耗尽，覆盖高负载多池", () => {
    const low = render(params({ targetPower: 1000 }));
    assert.ok(low.includes("2.4 – 4 kJ"));
    assert.ok(low.includes("低于本工具预留的 5%"));
    assert.ok(!low.includes("储电可能耗尽"));
    const high = render(
      params({ targetPower: 41155, primaryFuelId: "wulingHigh" }),
    );
    assert.ok(high.includes("-17.33 kJ"));
    assert.ok(high.includes("储电可能耗尽"));
  });

  it("未知燃料：给出原因而不显示位串", () => {
    const html = render(params({ primaryFuelId: "none" }));

    assert.ok(html.includes("不适用"), "应说明当前燃料不适用");
    assert.ok(!html.includes("000111000010"), "不应显示中源位串");
  });

  it("谷地高容与源矿可显示各自档位，稀疏档位给出最近目标", () => {
    const valley = render(
      params({ targetPower: 255, primaryFuelId: "valleyHigh" }),
    );
    assert.ok(valley.includes("55 × 1 = 255 W"), "应显示 55 W 档位公式");
    assert.ok(valley.includes("255 W"));
    const ore = render(params({ targetPower: 205, primaryFuelId: "ore" }));
    assert.ok(ore.includes("5 × 1 = 205 W"), "源矿应命中 5 W 档位");
    const missed = render(
      params({ targetPower: 5600, primaryFuelId: "valleyHigh" }),
    );
    assert.ok(missed.includes("5590"), "应提示下方最近档位");
    assert.ok(missed.includes("5645"), "应提示上方最近档位");
  });

  it("目标不是 5 W 步长：给出最近可构造目标", () => {
    const html = render(params({ targetPower: 5601 }));

    assert.ok(html.includes("5600"), "应提示最接近的可构造目标");
    assert.ok(html.includes("5605"), "应提示另一侧最近目标");
  });
});

describe("BinaryBlueprintDiagram：蓝图示意拼图", () => {
  it("5600 中容：按文档示例拼出带回路与输入/输出带的蓝图格阵", () => {
    const result = evaluateUniformBinary({
      targetPower: 5600,
      fuelId: "wulingMid",
    });
    if (result.status !== "ok") {
      throw new Error("expected an ok plan");
    }
    const html = renderToStaticMarkup(
      <I18nProvider initialLocale="zh">
        <BinaryBlueprintDiagram plan={result} />
      </I18nProvider>,
    );

    assert.ok(
      html.includes("/svg/bg_logistic_log_splitter.png"),
      "应使用现有 splitter 图块",
    );
    assert.ok(
      html.includes("/svg/bg_logistic_log_converger.png"),
      "应使用现有 converger 图块",
    );
    assert.ok(html.includes("/svg/icon_belt_grid.png"), "应使用现有 belt 图块");
    assert.ok(
      html.includes("/svg/icon_belt_corner_1.png"),
      "应使用现有弯带图块",
    );
    assert.ok(html.includes("111"), "应显示位组标签 111");
    assert.ok(html.includes("0000"), "应显示位组标签 0000");
    assert.ok(html.includes("输出"), "应标出输出带");
    assert.ok(html.includes("回仓"), "应标出回仓带");
    assert.ok(
      html.includes("来自 24/25 限流器"),
      "均匀二进制输入应标为来自 24/25 限流器，而不是满带输入",
    );
    assert.ok(
      html.includes("24/25 限流器输出（24/25）→ 均匀二进制输入"),
      "应标出 24/25 限流器输出到均匀二进制输入的连接",
    );
    assert.ok(!/>满带输入</.test(html), "不得把均匀二进制输入标签写成满带输入");
    assert.ok(html.includes("24/25"), "应画出 24/25 阻塞限流器");
    assert.ok(html.includes("箱子"), "应画 24/25 的箱子");
    assert.ok(
      html.includes("先关闭储存箱的传输功能，再手动填满同种电池"),
      "24/25 限流器标题旁应有先关箱再填电池的红字说明",
    );
    assert.ok(
      html.includes("1/3 与 0 位的区别"),
      "应保留 1/3 与 0 位的文字说明",
    );
    assert.ok(
      html.includes("如果二进制最右侧（最高位）为 1"),
      "1/3 相位说明应提及最右侧（最高位）为 1 的条件",
    );
    assert.ok(
      html.includes("看起来像 0 位模块"),
      "应说明 1/3 的局部摆放看起来像 0 位模块",
    );
    assert.ok(html.includes("传送带距离保持为 6"), "1/3 相位说明应写明距离 6");
    assert.ok(
      html.includes("111 只是示例"),
      "应说明原图左侧的 111 没有特殊含义",
    );
    assert.ok(html.includes("4n 卡 1s 替代 24/25"), "应画出 4n 卡 1s 替代结构");
    assert.ok(
      html.includes("4n/(4n+0.5)=12/12.5=24/25"),
      "应写出 4n 卡 1s 对应的 24/25 比例",
    );
    assert.ok(
      html.includes("半速输入 + 4n 卡 1s"),
      "应说明半速输入与 4n 卡 1s 的原文实例",
    );
    assert.ok(html.includes("示意拼图"), "应明确这是示意而非可照抄蓝图");
    assert.ok(html.includes("blueprint-grid"), "应沿用蓝图格阵容器");
  });
});
