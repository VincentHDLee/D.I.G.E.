#!/usr/bin/env node
/**
 * AKEData 离线提取：把官方配置表转成本项目用的电池数据。
 *
 *   node scripts/akedata-extract.mjs [--check]
 *
 * 设计原则
 * - **不在运行时联网**：本脚本只在开发期跑，产物 `src/config/akedata.generated.json` 入库。
 * - **不猜数据**：配方链只要有一步对不上，就把该电池标为 unresolved 并列出缺失项，
 *   绝不退回"看起来差不多"的数值。
 * - **可复核**：产物里带上游版本号、文件 MD5、以及每个数值的推导路径。
 *
 * 数据来源（见 AKEDatabase 的 DATA_API.md）
 *   manifest.json                → 版本清单
 *   asset-sync-index.json        → 各版本 TableCfg 文件清单
 *   {tableCfgPath}/{表名}.json    → 具体配置表
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const DATA_ROOT = "https://data.akedata.wiki";
const OUT_FILE = path.resolve("src/config/akedata.generated.json");

/** 我们要提取的配置表 */
const TABLES = [
  "FactoryFuelItemTable.json",
  "FactoryBatteryItemTable.json",
  "FactoryMachineCraftTable.json",
  "FactoryDomainItemTransmissionTable.json",
];

/**
 * 源矿当量折算（用户确认的游戏机制口径）：
 *   1 源矿 = 1 源石粉末
 *   2 源石粉末 + 1 辅料 = 1 致密源石粉末
 * 其余工业中间品不折算源矿（按机制约定计 0）。
 */
const ORE_UNIT_COST = {
  item_originium_powder: 1,
  item_originium_enr_powder: 2,
};

/** 按配方直接累加源矿当量；不追溯非源石原料 */
const oreCostFromRecipe = (itemId, craftsByOutcome) => {
  const craft = craftsByOutcome.get(itemId);
  if (!craft) return { ore: null, missing: [`no-recipe:${itemId}`], chain: [] };
  const ingredients = ingredientsOf(craft);
  let ore = 0;
  const chain = [];
  for (const ingredient of ingredients) {
    const unit = ORE_UNIT_COST[ingredient.id] ?? 0;
    if (unit > 0) {
      ore += unit * ingredient.count;
      chain.push(`${ingredient.count}×${ingredient.id}@${unit}`);
    }
  }
  return { ore, missing: [], chain };
};

/** 电池 id → 本项目燃料键 */
const BATTERY_KEYS = {
  item_proc_battery_4: "wulingLow",
  item_proc_battery_5: "wulingMid",
  item_proc_battery_6: "wulingHigh",
  item_proc_battery_1: "valleyLow",
  item_proc_battery_2: "valleyMid",
  item_proc_battery_3: "valleyHigh",
};

const fetchJson = async (url) => {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url} → HTTP ${response.status}`);
  const buffer = Buffer.from(await response.arrayBuffer());
  return {
    json: JSON.parse(buffer.toString("utf8")),
    md5: crypto.createHash("md5").update(buffer).digest("hex"),
    bytes: buffer.length,
  };
};

/** 取出配方的输入表：[{ id, count }]，忽略 group 的或关系（当前数据每个 group 只有一组） */
const ingredientsOf = (craft) => {
  const out = [];
  for (const group of craft?.ingredients ?? []) {
    for (const entry of group?.group ?? []) {
      if (typeof entry?.id === "string" && Number(entry.count) > 0) {
        out.push({ id: entry.id, count: Number(entry.count) });
      }
    }
  }
  return out;
};

const outcomesOf = (craft) => {
  const out = [];
  for (const group of craft?.outcomes ?? []) {
    for (const entry of group?.group ?? []) {
      if (typeof entry?.id === "string" && Number(entry.count) > 0) {
        out.push({ id: entry.id, count: Number(entry.count) });
      }
    }
  }
  return out;
};

const main = async () => {
  const manifest = await fetchJson(`${DATA_ROOT}/manifest.json`);
  const latest = manifest.json.versions.find(
    (row) => row.id === manifest.json.latest,
  );
  if (!latest) throw new Error("manifest 中找不到 latest 对应版本");

  const index = await fetchJson(`${DATA_ROOT}/asset-sync-index.json`);
  const versionEntry = index.json.tableCfgData?.versions?.[latest.id];
  if (!versionEntry) throw new Error(`资产索引缺少版本 ${latest.id}`);
  if (versionEntry.root !== latest.tableCfgPath) {
    throw new Error(
      `索引目录与 manifest 不一致：${versionEntry.root} vs ${latest.tableCfgPath}`,
    );
  }

  const tables = {};
  const files = {};
  for (const name of TABLES) {
    if (!versionEntry.files?.[name]) {
      throw new Error(`资产索引缺少表 ${name}`);
    }
    const fetched = await fetchJson(
      `${DATA_ROOT}/${latest.tableCfgPath}/${name}`,
    );
    tables[name] = fetched.json;
    files[name] = { md5: fetched.md5, bytes: fetched.bytes };
  }

  const fuel = tables["FactoryFuelItemTable.json"];
  const battery = tables["FactoryBatteryItemTable.json"];
  const crafts = tables["FactoryMachineCraftTable.json"];
  const transmission = tables["FactoryDomainItemTransmissionTable.json"];

  const craftsByOutcome = new Map();
  for (const craft of Object.values(crafts)) {
    for (const outcome of outcomesOf(craft)) {
      if (!craftsByOutcome.has(outcome.id))
        craftsByOutcome.set(outcome.id, craft);
    }
  }

  const fuels = {};
  for (const [itemId, key] of Object.entries(BATTERY_KEYS)) {
    const fuelRow = fuel[itemId];
    const batteryRow = battery[itemId];
    if (!fuelRow) throw new Error(`缺燃料行：${itemId}`);
    const cost = oreCostFromRecipe(itemId, craftsByOutcome);
    fuels[key] = {
      akedataId: itemId,
      powerW: Number(fuelRow.powerProvide),
      burnTimeSec: Number(fuelRow.progressRound),
      energyJ: Number(fuelRow.fuelEnergy),
      batteryEnergyJ: batteryRow ? Number(batteryRow.BatteryEnergy) : null,
      oreCostPerItem: cost.ore == null ? null : Number(cost.ore.toFixed(4)),
      oreChain: cost.chain,
      unresolved: cost.ore == null ? cost.missing : [],
    };
  }

  // 源矿本身也作为燃料出现在表里
  const oreRow = fuel.item_originium_ore;
  const oreFuel = oreRow
    ? {
        akedataId: "item_originium_ore",
        powerW: Number(oreRow.powerProvide),
        burnTimeSec: Number(oreRow.progressRound),
        energyJ: Number(oreRow.fuelEnergy),
        oreCostPerItem: 1,
      }
    : null;

  // 超库存传输：取各 domain 的最高容量
  const transmissionCapacities = Object.values(transmission).map((row) => {
    const capacities = Object.values(row.levelToCapacity ?? {}).map(Number);
    return { domainId: row.domainId, maxCapacity: Math.max(0, ...capacities) };
  });

  const output = {
    $comment:
      "由 scripts/akedata-extract.mjs 生成，请勿手改。数据来源见 AKEDatabase 的 DATA_API.md。",
    source: {
      gameVersion: latest.gameVersion,
      hotfixVersion: latest.hotfixVersion,
      versionId: latest.id,
      tableCfgPath: latest.tableCfgPath,
      extractedAt: new Date().toISOString(),
      manifestUpdatedAt: manifest.json.updatedAt ?? null,
      files,
    },
    fuels,
    oreFuel,
    transmissionCapacities,
  };

  fs.writeFileSync(OUT_FILE, `${JSON.stringify(output, null, 2)}\n`, "utf8");

  // ---- 交叉核对：与项目现有常量比较 ----
  const current = {
    wulingLow: 30,
    wulingMid: 40,
    wulingHigh: 40,
    valleyLow: 10,
    valleyMid: 15,
    valleyHigh: 30,
  };
  const rows = [];
  let mismatched = 0;
  for (const [key, value] of Object.entries(fuels)) {
    const expect = current[key];
    const actual = value.oreCostPerItem;
    const ok = actual != null && Math.abs(actual - expect) < 1e-6;
    if (!ok) mismatched += 1;
    rows.push({
      key,
      powerW: value.powerW,
      burnTimeSec: value.burnTimeSec,
      oreCost: actual,
      currentOreCost: expect,
      ok,
      unresolved: value.unresolved,
    });
  }
  console.log(`AKEData 版本：${latest.id}`);
  console.table(rows);
  if (mismatched > 0) {
    console.log(
      `\n⚠ ${mismatched} 个电池的矿当量与现有一致性不符，需人工确认后再改常量。`,
    );
  } else {
    console.log("\n✅ 全部电池的矿当量与现有常量一致。");
  }
};

main().catch((error) => {
  console.error("akedata-extract 失败：", error.message);
  process.exitCode = 1;
});
