import { buildIndex, toMarkdown, covers } from "./indexer.js";

const $ = (s) => document.querySelector(s);
const docs = [];
let sheet = null;

function el(tag, text, cls) {
  const e = document.createElement(tag);
  if (text != null) e.textContent = text;
  if (cls) e.className = cls;
  return e;
}

function listDocs() {
  const ul = $("#doc-list");
  ul.replaceChildren();
  docs.forEach((d, i) => {
    const li = el("li", `L${i + 1} · ${d.name} (${d.text.length.toLocaleString()} chars) `);
    const rm = el("button", "Remove");
    rm.type = "button";
    rm.addEventListener("click", () => { docs.splice(i, 1); listDocs(); });
    li.append(rm);
    ul.append(li);
  });
}

async function addFiles(files) {
  for (const f of files) docs.push({ name: f.name, text: await f.text() });
  listDocs();
}

async function addSamples() {
  for (const n of ["lecture1-forecasting.md", "lecture2-inventory.md"]) {
    const r = await fetch(`samples/${n}`);
    docs.push({ name: n, text: await r.text() });
  }
  listDocs();
}

function render() {
  const root = $("#sheet");
  root.replaceChildren();
  root.style.setProperty("--pt", `${$("#size").value}pt`);
  root.style.setProperty("--cols", $("#cols").value);
  root.append(el("h1", $("#title").value || "Open-book index"));
  if (sheet.sources.length > 1) root.append(el("p", sheet.sources.map((s) => `${s.label} = ${s.name}`).join(" · "), "legend"));
  const body = el("div", null, "cols");
  const block = (title, items) => {
    if (!items.length) return;
    body.append(el("h2", title));
    for (const it of items) body.append(it);
  };
  block("Outline", sheet.outline.map((h) => el("p", `${h.text} · ${h.loc}`, "outline")));
  block("Definitions", sheet.definitions.map((d) => {
    const p = el("p", null, "def");
    p.append(el("b", d.term), document.createTextNode(` ${d.text} `), el("span", d.loc, "loc"));
    return p;
  }));
  block("Formulas", sheet.formulas.map((f) => {
    const p = el("p", null, "formula");
    p.append(el("code", f.text), document.createTextNode(" "), el("span", f.loc, "loc"));
    return p;
  }));
  block("A–Z index", sheet.index.map((g) => {
    const p = el("p", null, "az");
    p.append(el("b", g.letter + " "));
    g.items.forEach((i, k) => {
      if (k) p.append(document.createTextNode(" · "));
      p.append(document.createTextNode(i.term + " "), el("span", i.where, "loc"));
    });
    return p;
  }));
  root.append(body);
}

function build() {
  const all = [...docs];
  const pasted = $("#paste").value.trim();
  if (pasted) all.push({ name: "pasted notes", text: pasted });
  if (!all.length) {
    $("#status").textContent = "Add at least one file or paste some notes first.";
    return;
  }
  sheet = buildIndex(all, { maxTerms: Number($("#max-terms").value) || 80 });
  render();
  const s = sheet.stats;
  $("#status").textContent = `Built: ${s.terms} index terms, ${s.definitions} definitions, ${s.formulas} formulas from ${all.length} source(s).`;
  $("#print").disabled = false;
  $("#download").disabled = false;
  search();
}

function search() {
  const ul = $("#hits");
  ul.replaceChildren();
  const q = $("#query").value;
  if (!sheet || !q.trim()) return;
  const hits = covers(sheet, q);
  if (!hits.length) ul.append(el("li", "Not found in your index. You may want to add a note on it."));
  for (const h of hits.slice(0, 12)) ul.append(el("li", `${h.kind}: ${h.text} — ${h.where}`));
}

$("#files").addEventListener("change", (e) => addFiles(e.target.files));
$("#sample").addEventListener("click", addSamples);
$("#build").addEventListener("click", build);
$("#query").addEventListener("input", search);
for (const id of ["#size", "#cols", "#title"]) $(id).addEventListener("input", () => sheet && render());
$("#print").addEventListener("click", () => window.print());
$("#download").addEventListener("click", () => {
  const blob = new Blob([toMarkdown(sheet, $("#title").value)], { type: "text/markdown" });
  const a = el("a");
  a.href = URL.createObjectURL(blob);
  a.download = "open-book-index.md";
  a.click();
  URL.revokeObjectURL(a.href);
});
