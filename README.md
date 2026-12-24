# OpenBook Indexer

Turn your lecture notes into a printable **one-page index for open-book exams**: an A–Z term list with page numbers, a glossary of definitions and a formula sheet. Everything runs in your browser, so your notes never leave your device.

## Why

Open-book exams reward students who can *find* things fast. Most of us spend the night before hand-writing an index. OpenBook Indexer does the boring part in seconds, so you can spend the time actually studying.

## Features

- Load several `.txt` / `.md` files (one per lecture) or paste text.
- Reads page markers (`--- page 12 ---`, `[p. 12]`, `Page 12`, form feeds) and headings (`#`, `1.2 Title`, `Lecture 3`, ALL CAPS).
- Extracts **definitions** (`**Term**: …`, `Term — …`, "X is defined as / refers to / means …").
- Extracts **formulas** (lines with `=`, `≈`, `Σ`, `√`, `∫` …).
- Picks **key terms** with TF-IDF over sections plus bold/quoted/capitalised phrases, and lists every page each one appears on, compressed to ranges (`L1 p3–5; L2 p1`).
- **Coverage check**: type a topic and see whether, and where, your notes cover it.
- Print-ready A4 layout with 2–4 columns and 7–9 pt text; export to Markdown.

## Run it

It is a static site with no build step.

```bash
python3 -m http.server 8000   # then open http://localhost:8000
```

## Test

```bash
node --test test.mjs
```

## How it works

`indexer.js` holds the pure logic (locate → definitions / formulas / key terms → A–Z index), shared by the page (`app.js`) and the tests. No server, no tracking, no external API.

## Built with

HTML, CSS and vanilla JavaScript (ES modules); Node's built-in test runner. AI tools used: Claude (AI coding assistant) helped write and test the code.

## License

MIT
