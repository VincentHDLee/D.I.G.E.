/**
 * 顶栏按钮共用的样式串（一句话定位：那颗 9/10 见方图标的统一外观）。
 *
 * 为什么单独成文件：`Header` 与 `MoreMenu` 都要用它，而 `MoreMenu` 被 `Header` 导入，
 * 放在 `Header` 里再导出会形成循环引用。样式字符串本身没有逻辑，单独一篇最省事。
 */

/** 顶栏图标按钮：正方形、灰底、悬停变黄 */
export const BTN_ICON =
  "h-9 w-9 sm:h-10 sm:w-10 bg-endfield-gray border border-endfield-gray-light hover:border-endfield-yellow transition-colors flex items-center justify-center text-endfield-text-light hover:text-endfield-yellow";
