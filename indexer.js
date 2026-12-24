// OpenBook Indexer core: turns course notes into a one-page index for open-book exams.
// Pure functions, no DOM, so the page and the tests share them.

export const STOPWORDS = new Set(("a an and are as at be been but by can could did do does each either for from had has have how if in into is it its may might more most must no not of on or our over shall should so some such than that the their them then there these they this those to under up was we were what when where which while who why will with would you your also use used using one two three first second new via per vs etc e.g i.e eg ie let given thus hence therefore however where example examples figure fig table see note lecture lectures chapter week unit units year years total gives give between reacts placing why what makes make keep kept larger smaller high low").split(/\s+/));

/**
 * Split raw text into located lines. Recognises page markers ("--- page 12 ---", "[p. 12]",
 * "Page 12" on its own line, or a form feed) and headings (Markdown #, "1.2 Title",
 * "Chapter 3", "Lecture 4", or short Title Case / ALL CAPS lines).
 */
export function locate(text, source) {
  const out = [];
  let page = 1;
  let section = "";
  let lineNo = 0;
  for (const original of String(text).replace(/\r\n?/g, "\n").split("\n")) {
    const parts = original.split("\f");
    for (let i = 0; i < parts.length; i++) {
      if (i > 0) page += 1;
      const line = parts[i].trim();
      lineNo += 1;
      if (!line) continue;
      const marker = line.match(/^(?:-{2,}\s*)?(?:\[\s*)?(?:page|p\.)\s*(\d{1,4})(?:\s*\])?(?:\s*-{2,})?$/i);
      if (marker) {
        page = Number(marker[1]);
        continue;
      }
      const h = headingOf(line);
      if (h) {
        section = h;
        out.push({ kind: "heading", text: h, source, page, section, lineNo });
        continue;
      }
      out.push({ kind: "text", text: line, source, page, section, lineNo });
    }
  }
  return out;
}

export function headingOf(line) {
  let m = line.match(/^#{1,6}\s+(.+)$/);
  if (m) return clean(m[1]);
  m = line.match(/^((?:chapter|lecture|week|unit|topic|section)\s+\d+[a-z]?[:.\-–]?\s*.*)$/i);
  if (m && line.length <= 90) return clean(m[1]);
  m = line.match(/^(\d{1,2}(?:\.\d{1,2}){0,3})\.?\s+([A-Z][^.!?]{2,80})$/);
  if (m && !/[=:;]/.test(m[2])) return clean(`${m[1]} ${m[2]}`);
  if (line.length <= 60 && /^[A-Z][A-Z0-9 &/\-]{3,}$/.test(line) && /[A-Z]{3}/.test(line)) return clean(titleCase(line));
  return null;
}

function clean(s) {
  return s.replace(/[*_`]+/g, "").replace(/\s+/g, " ").trim();
}

function titleCase(s) {
  return s.toLowerCase().replace(/\b[a-z]/g, (c) => c.toUpperCase());
}

/** Definitions: "**Term** — text", "Term: text", "Term is defined as", "Term refers to", "Term means". */
export function definitions(lines) {
  const defs = [];
  const seen = new Set();
  for (const l of lines) {
    if (l.kind !== "text") continue;
    let term = null;
    let body = null;
    let m = l.text.match(/^(?:[-*•]\s*)?\*\*([^*]{2,60})\*\*\s*[:\-–—]\s*(.{8,})$/);
    if (m) [term, body] = [m[1], m[2]];
    if (!term) {
      m = l.text.match(/^(?:[-*•]\s*)?([A-Z][A-Za-z0-9()'’\- ]{1,50}?)\s*[:–—]\s+(.{12,})$/);
      if (m && m[1].split(" ").length <= 6 && !/=/.test(m[1])) [term, body] = [m[1], m[2]];
    }
    if (!term) {
      m = l.text.match(/^(?:[-*•]\s*)?(?:an?\s+|the\s+)?([A-Za-z][A-Za-z0-9()'’\- ]{1,50}?)\s+(?:is defined as|is called|refers to|means|is the)\s+(.{8,})$/i);
      if (m && m[1].split(" ").length <= 5) [term, body] = [m[1], m[2]];
    }
    if (!term) continue;
    term = clean(term);
    const key = term.toLowerCase();
    if (seen.has(key) || STOPWORDS.has(key)) continue;
    seen.add(key);
    defs.push({ term, text: clean(body).replace(/\s*\.$/, "."), loc: locOf(l) });
  }
  return defs;
}

/** Formula lines: an equals sign, or Σ ∫ √ ≤ ≥ etc., with a few symbols around them. */
export function formulas(lines) {
  const out = [];
  for (const l of lines) {
    if (l.kind !== "text") continue;
    const t = l.text.replace(/^[-*•]\s*/, "");
    const hasOp = /[=≈≤≥∝]|\\frac|Σ|∑|∫|√/.test(t);
    const symbols = (t.match(/[=+\-*/^()_√Σ∑∫≈≤≥∝]/g) || []).length;
    const words = t.split(/\s+/).length;
    if (hasOp && symbols >= 2 && words <= 25 && !/https?:/.test(t)) {
      out.push({ text: t.replace(/\*\*/g, "").replace(/\s+/g, " ").trim(), loc: locOf(l) });
    }
  }
  return out;
}

function tokens(text) {
  return text.toLowerCase().replace(/[^a-z0-9\- ]+/g, " ").split(/\s+/).filter((w) => w.length > 2 && !STOPWORDS.has(w) && !/^\d+$/.test(w));
}

/**
 * Key terms: bold or quoted phrases, capitalised multi-word names, and frequent 1–3 word
 * phrases scored by TF-IDF across sections. Each comes with every location it appears in.
 */
export function keyTerms(lines, limit = 80) {
  const textLines = lines.filter((l) => l.kind === "text" || l.kind === "heading");
  const sectionKey = (l) => `${l.source}|${l.section}`;
  const sections = new Map();
  const counts = new Map();
  const forced = new Set();
  for (const l of textLines) {
    for (const m of l.text.matchAll(/\*\*([^*]{2,50})\*\*|“([^”]{2,40})”|"([^"]{2,40})"/g)) {
      forced.add((m[1] || m[2] || m[3]).toLowerCase().trim());
    }
    for (const m of l.text.matchAll(/\b([A-Z][a-z]+(?:\s+[A-Z][a-z]+){1,3})\b/g)) {
      if (m.index > 0 && l.kind === "text") forced.add(m[1].toLowerCase());
    }
    for (const m of l.text.matchAll(/\b([A-Z]{2,6})\b/g)) {
      forced.add(m[1].toLowerCase());
    }
    const tk = tokens(l.text);
    const sk = sectionKey(l);
    if (!sections.has(sk)) sections.set(sk, new Set());
    for (let n = 1; n <= 3; n++) {
      for (let i = 0; i + n <= tk.length; i++) {
        const g = tk.slice(i, i + n).join(" ");
        counts.set(g, (counts.get(g) || 0) + 1);
        sections.get(sk).add(g);
      }
    }
  }
  const N = Math.max(1, sections.size);
  const df = new Map();
  for (const set of sections.values()) for (const g of set) df.set(g, (df.get(g) || 0) + 1);
  const scored = [];
  for (const [g, c] of counts) {
    const n = g.split(" ").length;
    if ((n === 1 ? c < 3 : c < 2) && !forced.has(g)) continue;
    const idf = Math.log(1 + N / (df.get(g) || 1));
    const score = c * idf * (n === 1 ? 1 : n === 2 ? 1.8 : 2.2) + (forced.has(g) ? 6 : 0);
    scored.push({ g, score });
  }
  for (const f of forced) if (!counts.has(f) && f.length > 2) scored.push({ g: f, score: 6 });
  scored.sort((a, b) => b.score - a.score);
  const chosen = [];
  for (const s of scored) {
    if (chosen.length >= limit) break;
    // Skip a single word already inside a chosen phrase with a similar score.
    if (chosen.some((c) => c.g.includes(s.g) && c.g !== s.g && s.g.split(" ").length === 1)) continue;
    chosen.push(s);
  }
  const withLocs = chosen.map((s) => ({ term: s.g, locs: locationsOf(s.g, textLines) })).filter((t) => t.locs.length);
  // Drop a term whose every location is covered by a longer chosen term that contains it,
  // and the plural or singular twin of a chosen term.
  const names = new Set(withLocs.map((t) => t.term));
  return withLocs.filter((t) => {
    if (t.term.endsWith("s") && names.has(t.term.slice(0, -1))) return false;
    return !withLocs.some((o) => o !== t && o.term.length > t.term.length
      && ` ${o.term.replace(/[()]/g, "")} `.includes(` ${t.term} `)
      && t.locs.every((loc) => o.locs.includes(loc)));
  });
}

function locationsOf(term, lines) {
  const re = new RegExp(`(^|[^a-z0-9])${term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "[^a-z0-9]+")}($|[^a-z0-9])`, "i");
  const locs = [];
  const seen = new Set();
  for (const l of lines) {
    if (re.test(l.text)) {
      const key = locOf(l);
      if (!seen.has(key)) {
        seen.add(key);
        locs.push(key);
      }
    }
  }
  return locs;
}

export function locOf(l) {
  const src = l.source ? `${l.source} ` : "";
  return `${src}p${l.page}`;
}

/** Group key terms A–Z, compressing locations ("L1 p3, p4, p5" → "L1 p3–5"). */
export function azIndex(terms) {
  const groups = new Map();
  for (const t of [...terms].sort((a, b) => a.term.localeCompare(b.term))) {
    const letter = /[a-z]/i.test(t.term[0]) ? t.term[0].toUpperCase() : "#";
    if (!groups.has(letter)) groups.set(letter, []);
    groups.get(letter).push({ term: t.term, where: compress(t.locs) });
  }
  return [...groups.entries()].map(([letter, items]) => ({ letter, items }));
}

export function compress(locs) {
  const bySrc = new Map();
  for (const loc of locs) {
    const m = loc.match(/^(.*?)\s*p(\d+)$/);
    if (!m) continue;
    const src = m[1];
    if (!bySrc.has(src)) bySrc.set(src, []);
    bySrc.get(src).push(Number(m[2]));
  }
  const parts = [];
  for (const [src, pages] of bySrc) {
    const ps = [...new Set(pages)].sort((a, b) => a - b);
    const runs = [];
    let start = ps[0];
    let prev = ps[0];
    for (const p of ps.slice(1).concat([Infinity])) {
      if (p === prev + 1) {
        prev = p;
        continue;
      }
      runs.push(start === prev ? `${start}` : `${start}–${prev}`);
      start = prev = p;
    }
    parts.push(`${src ? src + " " : ""}p${runs.join(", ")}`);
  }
  return parts.join("; ");
}

/** Build everything for a set of documents: [{name, text}]. */
export function buildIndex(docs, options = {}) {
  const lines = [];
  docs.forEach((d, i) => {
    const label = docs.length > 1 ? (d.label || `L${i + 1}`) : "";
    lines.push(...locate(d.text, label));
  });
  const headings = lines.filter((l) => l.kind === "heading").map((l) => ({ text: l.text, loc: locOf(l) }));
  const defs = definitions(lines);
  const forms = formulas(lines);
  const terms = keyTerms(lines, options.maxTerms || 80);
  return {
    sources: docs.map((d, i) => ({ label: docs.length > 1 ? (d.label || `L${i + 1}`) : "", name: d.name })),
    outline: headings,
    definitions: defs,
    formulas: forms,
    index: azIndex(terms),
    stats: { lines: lines.length, terms: terms.length, definitions: defs.length, formulas: forms.length },
  };
}

/** Markdown export of the sheet. */
export function toMarkdown(sheet, title = "Open-book index") {
  const out = [`# ${title}`, ""];
  if (sheet.sources.length > 1) out.push(sheet.sources.map((s) => `**${s.label}** = ${s.name}`).join(" · "), "");
  if (sheet.outline.length) {
    out.push("## Outline");
    for (const h of sheet.outline) out.push(`- ${h.text} (${h.loc})`);
    out.push("");
  }
  if (sheet.definitions.length) {
    out.push("## Definitions");
    for (const d of sheet.definitions) out.push(`- **${d.term}** — ${d.text} (${d.loc})`);
    out.push("");
  }
  if (sheet.formulas.length) {
    out.push("## Formulas");
    for (const f of sheet.formulas) out.push(`- \`${f.text}\` (${f.loc})`);
    out.push("");
  }
  out.push("## A–Z index");
  for (const g of sheet.index) {
    out.push(`**${g.letter}** ` + g.items.map((i) => `${i.term} ${i.where}`).join(" · "));
  }
  return out.join("\n") + "\n";
}

/** Find a term in the sheet: true when an index term, definition or formula contains it. */
export function covers(sheet, query) {
  const q = query.toLowerCase().trim();
  if (!q) return [];
  const hits = [];
  for (const g of sheet.index) for (const i of g.items) if (i.term.includes(q)) hits.push({ kind: "index", text: i.term, where: i.where });
  for (const d of sheet.definitions) if (d.term.toLowerCase().includes(q) || d.text.toLowerCase().includes(q)) hits.push({ kind: "definition", text: d.term, where: d.loc });
  for (const f of sheet.formulas) if (f.text.toLowerCase().includes(q)) hits.push({ kind: "formula", text: f.text, where: f.loc });
  return hits;
}
