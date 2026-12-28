# 自动相位模式与 UI · task-1

目标：普通模式只算四路零相位。高级默认关闭自动相位，手动四路独立保存。开启只读展示求解器结果。

边界：只改 calc、defaultParams、profileParams、modePolicy、App/useCalculation、Sidebar/AdvancedSettingsField、SolutionList/PhaseTrial、i18n 与相关测试。求解器、选择保持由其他成员负责。依次定义类型、隔离所有运行入口、更新界面和翻译、验证配置与模式。专项测试与 Biome 后交负责人构建、集成和提交。回滚按任务差异撤销，保留其他成员改动。

初查：App 有两处直接调用 runCalculation，随机也绕过投影，需统一。已联系 selection 协调提示与挂载区域。

1. 已定义 CalcParams.autoPhase、SolutionResult.autoPhaseReport。默认关闭，存档仅接受布尔开关，原四路数值保留。

2. 普通模式清零四路并关闭自动。随机、存档激活、锁投料及常规计算均走 calculate，记录原输入，求解时投影，删除自动建议写回手动值的路径。

3. 高级设置仅在高级震荡展示。开关收起手动编辑，结果直接读取 autoPhaseReport 和实际各支路。普通和未重算的脏输入不挂载试算。

4. 项目 CLI 写入 autoPhase、autoPhaseHint、phaseComparison、selectionExpired、solverRefining。八语 373 键同步，强调零相位基线。

5. pnpm exec tsx --test 验证 modePolicy、profileParams、shareParams.layout 共 24 项及 useCalculation 入口 1 项，均通过。普通及高级两模式均覆盖随机、外部参数和常规求解。Biome 仅发现 selection 编辑的提示行需换行，已通知其处理。未做构建、提交、真人验收。保留现有分享码布局，自动开关不写入旧分享码。
