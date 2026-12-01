import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

// This is a release integration assertion: run after create + append for this version.
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const pkg = JSON.parse(
  await fs.readFile(path.join(root, "package.json"), "utf8"),
);
const version = `v${pkg.version}`;
const locales = ["zh", "en", "ja", "ko", "ru", "fr", "de", "id"];
const shape = {};

for (const locale of locales) {
  const file = path.join(
    root,
    "src",
    "i18n",
    "announcement",
    `locales.${locale}.json`,
  );
  const json = JSON.parse(await fs.readFile(file, "utf8"));
  const sections = json.changelog?.sections;
  assert.ok(Array.isArray(sections), `${locale}: changelog sections`);
  const matches = sections.filter((section) => section?.version === version);
  assert.equal(
    matches.length,
    1,
    `${locale}: exactly one release section for ${version}`,
  );
  const section = matches[0];
  assert.equal(
    section.defaultOpen,
    true,
    `${locale}: newest release opens by default`,
  );
  assert.ok(
    section.title.startsWith(`${version} `),
    `${locale}: localized release title`,
  );
  assert.ok(
    Array.isArray(section.items) && section.items.length > 0,
    `${locale}: appended item exists`,
  );
  assert.ok(
    section.items.every(
      (item) => typeof item === "string" && item.trim().length > 0,
    ),
    `${locale}: non-empty localized items`,
  );
  assert.ok(
    sections
      .filter((other) => other !== section)
      .every((other) => other.defaultOpen === false),
    `${locale}: older versions default collapsed`,
  );
  shape[locale] = {
    title: section.title,
    itemCount: section.items.length,
    firstItem: section.items[0],
  };
}

if (version === "v1.12.2") {
  assert.ok(
    shape.zh.firstItem.includes("草稿"),
    "zh must describe actual draft preservation",
  );
  assert.ok(
    shape.zh.firstItem.includes("时间图"),
    "zh must describe chart-window behavior",
  );
  assert.ok(
    shape.en.firstItem.includes("multi-day"),
    "en must describe multi-day chart behavior",
  );
}
console.log(
  `selftest-i18n-release: OK; ${JSON.stringify({ version, locales, shape })}`,
);
