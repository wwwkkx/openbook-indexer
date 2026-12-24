import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { buildIndex, compress, covers, headingOf, toMarkdown, locate } from "./indexer.js";

const docs = await Promise.all(["lecture1-forecasting.md", "lecture2-inventory.md"].map(async (n) => ({ name: n, text: await readFile(new URL(`./samples/${n}`, import.meta.url), "utf8") })));
const sheet = buildIndex(docs);

test("headings and pages", () => {
  assert.equal(headingOf("## 1.2 Moving Average"), "1.2 Moving Average");
  assert.equal(headingOf("Lecture 4: Queues"), "Lecture 4: Queues");
  assert.equal(headingOf("INVENTORY BASICS"), "Inventory Basics");
  assert.equal(headingOf("The demand is high."), null);
  const l = locate("a\n--- page 7 ---\nb\fc", "");
  assert.deepEqual(l.map((x) => x.page), [1, 7, 8]);
  assert.ok(sheet.outline.some((h) => h.text === "2.2 Economic Order Quantity" && h.loc === "L2 p2"));
});

test("definitions", () => {
  const terms = sheet.definitions.map((d) => d.term);
  for (const t of ["Forecast", "Exponential smoothing", "MAD", "Tracking signal", "Safety stock", "Economic Order Quantity (EOQ)", "Reorder point", "Holding cost"]) {
    assert.ok(terms.includes(t), `missing ${t}: ${terms}`);
  }
  assert.equal(sheet.definitions.find((d) => d.term === "Safety stock").loc, "L2 p1");
});

test("formulas", () => {
  const f = sheet.formulas.map((x) => x.text);
  assert.ok(f.some((x) => x.startsWith("EOQ = √(2DS / H)")));
  assert.ok(f.some((x) => x.startsWith("F_{t+1}")));
  assert.ok(f.some((x) => x.startsWith("ROP")));
  assert.ok(!f.some((x) => x.startsWith("A longer window")));
});

test("index finds terms across lectures", () => {
  const hits = covers(sheet, "exponential smoothing");
  assert.ok(hits.some((h) => h.kind === "index" && /L1 p3/.test(h.where) && /L2 p3/.test(h.where)), JSON.stringify(hits));
  assert.equal(covers(sheet, "blockchain").length, 0);
});

test("compress page runs", () => {
  assert.equal(compress(["L1 p3", "L1 p4", "L1 p5", "L1 p9", "L2 p1"]), "L1 p3–5, 9; L2 p1");
  assert.equal(compress(["p2"]), "p2");
});

test("markdown export", () => {
  const md = toMarkdown(sheet, "Ops exam");
  assert.match(md, /^# Ops exam/);
  assert.match(md, /## A–Z index/);
  assert.match(md, /\*\*L1\*\* = lecture1-forecasting.md/);
});
