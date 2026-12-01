# D.I.G.E. Grid Code（电网蓝图码）

方案 **B：全粘连（Fully-Concatenated）**。参数分享码，不携带求解结果。

## 先区分本产品编码与游戏官方蓝图

这里的“电网蓝图码”是 **D.I.G.E.自定义的 Grid Code B**，只承载本项目可识别的参数，供本站及兼容工具导入导出，**不是明日方舟：终末地官方游戏内可直接导入的蓝图码**。

项目生成的 JSON / 图片用于展示 **分流器＋汇流器的摆法**，供玩家参照铺设，不是游戏官方蓝图文件，也不承诺游戏内一键导入。以上边界已由用户在 2026-12-01 验收时确认；若未来需要官方格式，必须另行取得格式样本、独立立项和验证，不能从本工具的编码外形推断兼容性。

## 格式

```text
DIGE + <R:1> + <power:1-5 digits> + <primary:2> + <secondary:2> + <mode:1> + <Base52 payload>
```

示例（载荷示意）：

```text
DIGEW7300WMVHA9aK7Z2…
DIGEV5800VHNOA…
DIGEF2500WLORM…
```

- **无** `-` / `+` / `#` 分隔符（canonical 无空格；UI 可加空格展示，导入时 strip）。
- **权威数据**：Base52 `payload` = 既有 `encodeShareParams` / `decodeShareParams`（`src/utils/shareParams.ts`）。
- **人读头**：仅展示与粗校验；与 payload 不一致时 **以 payload 为准** 并提示。

## 正则

```text
^DIGE([VWF])(\d{1,5})([A-Z]{2})([A-Z]{2})([ALMPS])([A-Za-z]+)$
```

## 字典

### 地区 `factoryRegion`

| 值 | 码 |
|----|-----|
| valley | V |
| wuling | W |
| free | F |

### 燃料

| fuelId | 码 |
|--------|-----|
| ore | OR |
| valleyLow | VL |
| valleyMid | VM |
| valleyHigh | VH |
| wulingLow | WL |
| wulingMid | WM |
| wulingHigh | WH |
| customPrimary | CP |
| customSecondary | CS |
| none（副） | NO |

### 模式 `multiFuelMode`

| 值 | 码 |
|----|-----|
| auto | A |
| legacy | L |
| mixed | M |
| primaryOnly | P |
| secondaryOnly | S |

## 双轨兼容

| 形态 | 说明 |
|------|------|
| Grid Code B | `DIGEW7300WMVHA…` |
| URL | `?p=<Base52>`（冷启动 → 临时会话） |
| 裸 token | 纯 Base52 |

## 载荷边界（v1）

- **包含**：与 `ShareParams` 相同（含 fuelOverrides、factoryRegion、multiFuelMode 等）。
- **包含**：现行协议明确支持的字段。正台数 `manualBaseLines` 与有效池投料可按协议恢复，但原始行 / 池 ID 会重编号。
- **不包含 / 不保证原样保留**：profile 元数据、计算结果与日志、原始条目 ID 和额外未编码字段、`count=0` 草稿、`maxPerMin=0` 池草案；仅被额外行 / 池使用而不属于当前主副燃料的覆盖值，也不在完整往返承诺内。

## 编码前保真准入（v1.12.1.5）

`encodeShareParams()` 在原有展开和位域编码之前，检查当前实际承载的池 / 常驻行燃料及其覆盖差异。有正投料或正台数引用的燃料若不能映射到既有合法槽位，或其实际消费的覆盖值超出了现有主副燃料传输范围，则编码失败，走现有分享失败提示，而不是伪造一份语义不同的分享码。

缺省覆盖与基础值完全相同，以及完全不参与当前方案的未使用覆盖项不会因此被误拦。零投料池、零台数草稿、原始条目 ID 与未登记扩展字段的保留，仍是独立的协议设计问题；本轮不扩造其编码能力，也不把准入通过扩大为无损备份或官方游戏导入承诺。

## 产品行为

1. **head ≠ payload**：按 payload 载入 + Toast 提示真实功率。
2. **显式导入**（Import 弹窗）：新建本地存档槽并切换。
3. **URL 冷启动**：`isUrlSession`，不自动写档。
4. **分享弹窗**：蓝图码优先，完整链接并列。

## 实现

- `src/utils/gridCode.ts` — 编解码与 `parseImportInput`
- `ShareModal` / `ImportProfileModal` — UI

## 自测

```bash
pnpm exec tsx scripts/selftest-grid-code.mjs
```
