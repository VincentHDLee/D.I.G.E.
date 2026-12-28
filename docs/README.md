# D.I.G.E. 接手指南

[项目首页](../README.md) · [开发与交付指南](dev-workflow.md) · [开发记录索引](dev-history/README.md)

## 一、接手项目

### 新会话导入文案

复制下方文字，再补充本次具体任务。

```text
项目 D.I.G.E. 位于 D:\SoftwareDevelopCase\dige，使用 React 19、Vite、Tailwind v4、Chart.js 和 pnpm，游戏 1.7 口径。
先核对 git status -sb、git log -1 与 git diff --stat fork/main..HEAD，再按 docs/README.md 的表格顺序阅读四份资料。继续控电研究时再读第二节链接的讨论稿。
中文回复，结论先行，证据附文件和行号。先写任务书，经确认再编码，一次一项，不新增依赖。指纹或金样本变化先解释，保留原期望值。
按 docs/dev-workflow.md 完成验证。改 src 必须重新构建，删除或移动被导入的文件后必须实开开发页。提交用英文小写 Conventional Commits，未经明确指定不推送。
```

### 接手阅读顺序

| 顺序 | 阅读范围 | 解决的问题 |
| --- | --- | --- |
| 1 | [交接快照与已知坑](handover.md) | 当前讨论、维护顺序、操作边界。先读顶部与「八、已知坑」 |
| 2 | [均匀二进制探索](dev-history/2026-12-10_均匀二进制分流_探索与任务书.md) | 第十四至十六节记录同速率实验、测法纠错与相位重测 |
| 3 | [现行架构](architecture.md) | 求解、预检、分享、UI 与第八节的九条已知坑 |
| 4 | [产品状态与验证基线](CURRENT_STATE.md) | 以顶部 12 月 5 日收口记录为准，后文留作发布审计 |

## 二、继续研究控电

[三种控电路线讨论稿](dev-history/2026-12-14_三种控电路线_待议.md)记录研究结论；其中均匀二进制已按 2026-12-28 方案 A 落地为顶栏「二进制稳流」计算器（纯参数计算，不接入求解器），其余路线仍在讨论。

| 方向 | 已知结果 | 下一步要核实 |
| --- | --- | --- |
| D.I.G.E. 震荡发电 | 不同结构的错相收益不同 | 区分相对错相与整体平移异常 |
| 均匀二进制 | 原单池等速率实验最大差 0.21 kJ | 独立比较设备预算、功率精度、燃料与实际起燃序列 |
| 占空比机组 | 课件给出循环占空比、后处理与初填公式 | 外壳回补、消峰时序、暖机和产线影响的测量条件 |

2026-12-28 补充：外部[均匀二进制发电实例](https://kokobird28144.github.io/endfield-skydoc/zh/applications-of-some-theories)（@c 整理，CC BY-SA 4.0；更上游为 EdwardKerman 的 Bilibili 视频 [BV17tfVBmE8v](https://www.bilibili.com/video/BV17tfVBmE8v/)）与 [EnKAD planner](https://enkad.enka.network/planner) 的评估见[资料内化评估](dev-history/2026-12-28_均匀二进制发电实例_资料内化评估_待议.md)；已按方案 A 实现[均匀二进制稳流计算器](dev-history/2026-12-28_均匀二进制稳流计算器_任务书.md)。

## 三、按任务查资料

| 任务 | 入口 |
| --- | --- |
| 求解与兼容性 | [池预检调整链](pool-adjust-chain.md) · [电网码](grid-code.md) · [完整 CI 步骤](../.github/workflows/ci.yml) |
| 开发与交付 | [项目约定](../CLAUDE.md) · [版本规则](dev-history/VERSIONING.md) · [本地开发、验证、部署与上游同步](dev-workflow.md) |
| 维护记录 | [模块拆分与验证](dev-history/2026-12-05_模块合规化_任务书.md) · [分支描述与图片导出](dev-history/2026-12-05_分支描述i18n与图片表头_方案.md) · [PWA 生命周期待办](dev-history/2026-12-01_v1.12.3_PWA生命周期_待办.md) |
| 历史研究 | [比例供能复盘](dev-history/2026-12-04_比例供能开发问题复盘.md) · [移除方案](dev-history/2026-12-04_移除比例供能模块_方案.md) · [专题归档](archive/README.md) · [早期架构草案](mixed-feed-mvc.md) · [上游议题记录](upstream-issue-2-loopback.md) |

日期文档保存当时的结论。查当前实现用产品状态和架构，查未决问题用交接快照和讨论稿。历史证据中指向 `.tmp-recovery` 的附件依赖原工作区，其他检出目录可能缺少这些文件。
