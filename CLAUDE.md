# CLAUDE.md

本文档为 Claude Code 提供项目级开发规范。  
处理本项目代码时 **必须** 遵循以下规则。

---

## 项目概览

- **名称**：D.I.G.E.（Dijiang Integrated Generator Efficiency）
- **用途**：明日方舟：终末地（Arknights: Endfield）热能池最优发电方案计算器
- **技术栈**：React 19 + Vite + Tailwind CSS v4 + Chart.js
- **包管理**：pnpm
- **支持语言**：中文 (zh)、英文 (en)、日文 (ja)、韩文 (ko)、俄文 (ru)、法文 (fr)、德文 (de)、印尼文 (id)

---

## i18n 多语言翻译（强制规则）

### 核心原则

- **zh (中文) 是唯一的 source of truth**，所有 key 以 `locales.zh.json` 为基准
- **每次新增/修改 key，必须同步所有 8 种语言**：zh、en、ja、ko、ru、fr、de、id
- **必须使用 `i18n` 命令行工具**，禁止手动逐文件编辑 locale JSON

### 命令

```bash
# 检查各语言的同步状态
pnpm run i18n translate

# 新增 / 更新翻译（必须同时提供 8 种语言）
pnpm run i18n translate add <key> --zh "中文" --en "English" --ja "日本語" --ko "한국어" --ru "Русский" --fr "Français" --de "Deutsch" --id "Bahasa Indonesia"

# 批量新增（一条命令添加多个 key）
pnpm run i18n translate add <key1> --zh "..." --en "..." --ja "..." --ko "..." --ru "..." --fr "..." --de "..." --id "..." \
                         add <key2> --zh "..." --en "..." --ja "..." --ko "..." --ru "..." --fr "..." --de "..." --id "..."

# 生成待翻译模板（格式: [key][lang][xxx]）
pnpm run i18n translate generate <output.json> <key1> [<key2> ...]

# 从模板批量写回翻译
pnpm run i18n translate apply <input.json>

# 删除 key
pnpm run i18n translate delete <key1> [<key2> ...]

# 清理代码中未使用的 key
pnpm run i18n prune --write
```

### 工作流

1. 确定需要新增的 key 名称（camelCase，语义清晰）
2. 选择以下任一方式写入翻译：
   - 方式 A（直接写入）：准备 8 语言翻译后使用 `pnpm run i18n translate add`
   - 方式 B（模板写入）：先 `generate` 生成模板，手动填写后用 `apply` 批量写回
3. 脚本会自动校验同步状态，确认输出 `All locale files are in sync`

### 模板格式（generate / apply）

```json
{
  "keyName": {
    "zh": "中文",
    "en": "English",
    "ja": "日本語",
    "ko": "한국어",
    "ru": "Русский",
    "fr": "Français",
    "de": "Deutsch",
    "id": "Bahasa Indonesia"
  }
}
```

### 翻译规范

| 规则 | 说明 |
|------|------|
| Source of truth | **zh (中文)** 为基准，其他语言以 zh 的 key 集合为标准 |
| 语言完整性 | 每个 key 必须同时提供 zh / en / ja / ko / ru / fr / de / id 八种翻译，缺一不可 |
| 翻译质量 | 符合游戏（明日方舟：终末地）语境，简洁专业 |
| 术语一致 | 保持各语言间术语统一（如 震荡发电 → Oscillating → 振動 → 진동） |
| Key 命名 | camelCase，语义清晰；同义候选优先保留信息更完整、更易懂的名字，如 `hudRecenterPicker`（重新将选择盘居中）优于 `hudPickerCenter` |
| 文件格式 | 扁平 key-value JSON，禁止嵌套结构 |

### 禁止事项

- 禁止手动编辑 `locales.*.json` 文件来添加/修改翻译
- 禁止只添加部分语言（必须 8 语言齐全）
- 禁止使用嵌套结构
- 禁止留下未翻译的占位符（如 `"TODO"`、空字符串）

### 文件结构

```
src/i18n/
├── index.jsx          # I18nProvider + useI18n hook
├── locales.js         # locale 文件导入汇总
├── locales.zh.json    # 中文 (source of truth)
├── locales.en.json    # 英文
├── locales.ja.json    # 日文
├── locales.ko.json    # 韩文
├── locales.ru.json    # 俄文
├── locales.fr.json    # 法文
├── locales.de.json    # 德文
└── locales.id.json    # 印尼文

scripts/
└── i18n.ts            # 统一 i18n 工具（translate + prune）
```

---

## 更新日志（Changelog）编写规范

更新日志位于 `src/i18n/announcement/locales.*.json`，面向终端用户展示。

### 编写原则

| 规则 | 说明 |
|------|------|
| 面向用户 | 用用户能理解的语言描述，避免技术实现细节（如 Header、侧边栏、API 等） |
| 简洁明了 | 每条更新一句话概括，不冗长 |
| 语言限制 | 若功能仅在特定语言/地区可用，需明确说明（如「仅中文界面显示」） |
| 同步更新 | 新增或修改条目时，必须同步更新 zh / en / ja / ko / ru / fr / de / id 八种语言 |

### 示例

- 好的：`新增加入 QQ 群功能，方便交流（仅中文界面显示）`
- 好的：`Added QQ group join feature (Chinese only)`
- 坏的：`新增中文用户 QQ 群入口（Header 悬停二维码、侧边栏、公告）`（技术细节、用户不关心）

### 版本号与更新日志

| 规则 | 说明 |
|------|------|
| package.json | **两条线并存**：**正式发布用三位 `x.y.z`**（面向全部玩家），**内测 / 先行服用四位 `x.y.z.w`**（提前交付给部分玩家试用）。四位线的第四位按功能级事项递增，例如 `1.12.2` 正式发布后，先行服为 `1.12.2.1`，其返修为 `1.12.2.2`。**前三位只有用户明确指示才变更**，不得自行按传统 SemVer 递增第三位。同一功能轮的实现与反馈返修共用该号，不按 commit 数递增 |
| changelog | **每次发版开新小节**，版本号与 `package.json` 完全一致（三位或四位皆可）；最新小节 `defaultOpen: true`，其余全部折叠；历史小节不伪改版本。八语言同步，由 `scripts/selftest-i18n-release.mjs` 校验。归属与递增见 `docs/dev-history/VERSIONING.md` |

### 文件位置

```
src/i18n/announcement/
├── locales.zh.json
├── locales.en.json
├── locales.ja.json
├── locales.ko.json
├── locales.ru.json
├── locales.fr.json
├── locales.de.json
└── locales.id.json
```

changelog 结构：`changelog.sections[].items` 为字符串数组，按版本分组。

---

## 通用开发规范

### 开发文档与会话交接（强制）

- **每完成一个功能 / 修复模块并通过对应检查，立即同步项目开发文档，不等整轮任务结束。** 更新 `docs/handover.md` 的现行行为、待办和已知坑；涉及结构或接口时，同步 `docs/architecture.md`、`docs/pool-adjust-chain.md` 等对应专章，并在当前任务书记录改动与验收证据。
- 文档必须区分「已有代码」「已批准但未实施」「已验证」，不得因有未提交实现就标为已验收；交接时补充当前分支、基线、未提交改动与下一步。
- 后续模型或新话题以现行文档、当前任务书和 `git status` 为准，不依赖上一条会话的记忆。完整流程见 [`docs/dev-workflow.md`](docs/dev-workflow.md)。

### 代码风格

- 组件使用 `.jsx` 文件，函数式组件 + Hooks
- 样式使用 Tailwind CSS 实用类，不写自定义 CSS
- 工具脚本使用 TypeScript (`.ts`)，通过 `tsx` 运行

### 响应式设计

- 移动端优先，使用 Tailwind 的 `sm:` / `md:` 断点
- 侧边栏在移动端为抽屉式叠加，桌面端为固定面板

### 提交前检查

- 运行 `pnpm run i18n translate` 确认翻译同步
- 确保无 linter 错误
- 不提交包含 secrets 的文件

### 提交信息（Commit Message）

采用 Conventional Commits，英文小写：

| 类型 | 格式 | 示例 |
|------|------|------|
| 功能 | `feat(scope): 描述` | `feat(v1.7.1): add QQ group entry for Chinese users` |
| 修复 | `fix: 描述` | `fix: prevent auto-translate DOM mutation` |
| 重构 | `refactor(scope): 描述` | `refactor(i18n): merge translate and prune into unified CLI` |

版本发布时 scope 使用完整四位版本，例如 `v1.12.1.0`。
