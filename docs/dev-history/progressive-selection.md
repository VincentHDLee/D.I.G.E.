# P1-03 渐进求解中的手选保持

## 1. 核对与实施边界

已领取 task-2。useSolverState 在每次 present 时回写 view.selectedIndex，无增量的 complete 可能带回旧索引。切换模式经 setSolutions 恢复缓存，原 worker 仍可能继续回写。计划仅改求解状态 hook、同目录测试、App 与 SolutionList 的提示及传参。沿用候选签名与池偏好，不变更排序、预算、求解器、缓存协议。与 mode-ui 协调翻译 selectionExpired 和 solverRefining。

先按候选身份保留手选，失效回退推荐，再隔离过期响应，最后接提示、验证。用 tsx 单测、Biome 和类型检查验收，回退只撤销本模块相关片段。按分工不提交、不构建。

## 2. 手选与回退

已在 useSolverState 记录用户点选的候选签名，优先于池偏好和旧索引。签名缺失时回到匹配池或默认格，置失效状态，新点选及新计算清除提示。使用项目现有候选去重口径。待接界面与回归。

## 3. 过期结果

重算、恢复模式缓存和卸载共用 cancelCurrent，先清除 worker 引用，再取消并终止。消息、错误、等待结束与异常路径都检查本轮所有权。模式还原同步更新索引引用，避免用原模式下标接收增量。

## 4. 界面联接

App 向 SolutionList 传入 isRefining、selectionExpired，结果区滚动容器上方显示提示，首解可立即点选。mode-ui 已确认八语 CLI 同步。

## 5. 自动验收

`pnpm exec tsx --test src/hooks/useSolverState.test.ts src/utils/progressiveMatrix.test.ts src/utils/progressiveRunClient.test.ts` 通过 15/15。新增 3 测覆盖无增量完成与重排、失效回退及未手选、真实 hook 挂载配合模拟 Worker 检查重算和缓存恢复后的迟到结果。`pnpm run typecheck` 及四个变动 TS/TSX 文件的 Biome 检查均通过。尚未浏览器手测，未提交、未构建。手选身份沿用现有去重签名，缺失即回退，不额外保留已淘汰的候选。
