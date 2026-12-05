/**
 * 兜底界面的渲染断言。
 *
 * 这层界面平时看不见，一旦出问题就是"白屏之后还要再修一次"。
 * 用静态渲染锁住：两档文案、错误摘要截断、按钮文案与重试回调存在性。
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import ErrorFallback, { describeError } from "./ErrorFallback";

describe("ErrorFallback：渲染兜底界面", () => {
  it("fatal 档给出刷新按钮与存档安全提示", () => {
    const html = renderToStaticMarkup(<ErrorFallback level="fatal" />);

    assert.ok(html.includes("界面出错了"), "应给中文说明");
    assert.ok(html.includes("Something went wrong"), "应给英文说明");
    assert.ok(html.includes("刷新页面"), "应给刷新按钮");
    assert.ok(html.includes("存档"), "应告知本地存档不受影响");
  });

  it("recoverable 档只占一块并给重试", () => {
    const html = renderToStaticMarkup(<ErrorFallback level="recoverable" />);

    assert.ok(html.includes("渲染失败"), "应说明是局部失败");
    assert.ok(html.includes("重试"), "应给重试按钮");
    assert.ok(!html.includes("min-h-screen"), "局部兜底不应占满整屏");
  });

  it("错误摘要截断到 200 字符以内", () => {
    const long = new Error("x".repeat(500));
    const detail = describeError(long);

    assert.equal(detail.length, 200);
    assert.ok(!detail.includes("\n"), "摘要里不应出现换行");
  });

  it("非 Error 输入也能安全摘要", () => {
    assert.equal(describeError(undefined), "");
    assert.equal(describeError("boom"), "boom");
    assert.equal(describeError({ a: 1 }), "[object Object]");
  });
});
