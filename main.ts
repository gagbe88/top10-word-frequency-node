/**
 * Top ten word frequency, as fast as plain Node can go.
 *
 * The file is read as one Buffer and scanned byte by byte. Words are hashed
 * with FNV-1a and stored in an open addressing table held in typed arrays, so
 * no string is created while counting. Strings are only materialised for the
 * handful of candidates that can reach the top ten, which is where the
 * lexicographic tie break needs them.
 */

import { readFileSync, writeFileSync, mkdirSync, readdirSync, statSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const TOP = 10;

// Every separator in the input is at or below the space character, and every
// word byte is above it, so one unsigned comparison separates them.
const SEP_LIMIT = 32;
// the hash table marks empty slots with this value, so no occupancy array runs
// alongside it and each probe costs one array read
const EMPTY = 0xffffffff;

interface Entry {
  word: string;
  count: number;
}

function better(a: Entry, b: Entry): boolean {
  if (a.count !== b.count) return a.count > b.count;
  return a.word < b.word;
}

function siftUp(heap: Entry[], i: number): void {
  while (i > 0) {
    const parent = (i - 1) >> 1;
    if (!better(heap[parent], heap[i])) break;
    const tmp = heap[parent];
    heap[parent] = heap[i];
    heap[i] = tmp;
    i = parent;
  }
}

function siftDown(heap: Entry[], i: number): void {
  const n = heap.length;
  for (;;) {
    const left = 2 * i + 1;
    if (left >= n) break;
    let worst = left;
    const right = left + 1;
    if (right < n && better(heap[left], heap[right])) worst = right;
    if (!better(heap[i], heap[worst])) break;
    const tmp = heap[worst];
    heap[worst] = heap[i];
    heap[i] = tmp;
    i = worst;
  }
}

export function topTen(buf: Buffer): string {
  const n = buf.length;
  // Reading one past the end of a Buffer yields undefined, and every
  // comparison against undefined is false, so the scan needs no bounds checks
  // and no sentinel copy of the file.
  const data = buf;
  let cap = 1 << 11;
  let mask = cap - 1;
  let hashes = new Uint32Array(cap).fill(EMPTY);
  let starts = new Int32Array(cap);
  let lens = new Int32Array(cap);
  let counts = new Int32Array(cap);
  let filled = 0;
  let distinct = 0;

  let i = 0;
  for (;;) {
    while (data[i] <= SEP_LIMIT) i++;
    if (i >= n) break;
    const start = i;
    let h = 0x811c9dc5 | 0;
    let b = data[i];
    do {
      h = (Math.imul(h, 16777619) ^ b) | 0;
      i++;
      b = data[i];
    } while (b > SEP_LIMIT);
    const len = i - start;
    let uh = h >>> 0;
    if (uh === EMPTY) uh = EMPTY - 1;

    let slot = h & mask;
    for (;;) {
      const stored = hashes[slot];
      if (stored === EMPTY) {
        hashes[slot] = uh;
        starts[slot] = start;
        lens[slot] = len;
        counts[slot] = 1;
        filled++;
        distinct++;
        break;
      }
      if (stored === uh && lens[slot] === len) {
        const other = starts[slot];
        let k = 0;
        while (k < len && data[start + k] === data[other + k]) k++;
        if (k === len) {
          counts[slot]++;
          break;
        }
      }
      slot = (slot + 1) & mask;
    }

    if (filled * 5 > cap * 3) {
      const ncap = cap << 1;
      const nmask = ncap - 1;
      const nhashes = new Uint32Array(ncap).fill(EMPTY);
      const nstarts = new Int32Array(ncap);
      const nlens = new Int32Array(ncap);
      const ncounts = new Int32Array(ncap);
      for (let s = 0; s < cap; s++) {
        const hv = hashes[s];
        if (hv === EMPTY) continue;
        let t = hv & nmask;
        while (nhashes[t] !== EMPTY) t = (t + 1) & nmask;
        nhashes[t] = hv;
        nstarts[t] = starts[s];
        nlens[t] = lens[s];
        ncounts[t] = counts[s];
      }
      hashes = nhashes;
      starts = nstarts;
      lens = nlens;
      counts = ncounts;
      cap = ncap;
      mask = nmask;
    }
  }

  const heap: Entry[] = [];
  for (let s = 0; s < cap; s++) {
    if (hashes[s] === EMPTY) continue;
    const c = counts[s];
    if (heap.length < TOP) {
      heap.push({ word: data.toString("latin1", starts[s], starts[s] + lens[s]), count: c });
      siftUp(heap, heap.length - 1);
      continue;
    }
    const root = heap[0];
    if (c < root.count) continue;
    const word = data.toString("latin1", starts[s], starts[s] + lens[s]);
    const cand: Entry = { word, count: c };
    if (!better(cand, root)) continue;
    heap[0] = cand;
    siftDown(heap, 0);
  }

  heap.sort((a, b) => (better(a, b) ? -1 : better(b, a) ? 1 : 0));
  let out = "";
  for (const e of heap) out += e.word + " " + e.count + "\n";
  return out;
}

function reference(text: string): string {
  const counts = new Map<string, number>();
  for (const w of text.split(/[\s]+/)) {
    if (w.length === 0) continue;
    counts.set(w, (counts.get(w) ?? 0) + 1);
  }
  const rows = [...counts.entries()].map(([word, count]) => ({ word, count }));
  rows.sort((a, b) => (better(a, b) ? -1 : better(b, a) ? 1 : 0));
  return rows.slice(0, TOP).map((e) => e.word + " " + e.count + "\n").join("");
}

function locateInput(argv: string[]): string | null {
  for (let a = 2; a < argv.length; a++) {
    const arg = argv[a];
    if (arg.startsWith("-")) continue;
    try {
      if (statSync(arg).isFile()) return arg;
    } catch {
      /* not a path */
    }
  }
  for (const dir of ["/input", "input", join(dirname(resolve(argv[1] ?? ".")), "input")]) {
    try {
      const names = readdirSync(dir).filter((f) => f.endsWith(".in")).sort();
      if (names.length > 0) return join(dir, names[0]);
    } catch {
      /* keep looking */
    }
  }
  return null;
}

function writeOutput(name: string, body: string): string | null {
  const here = dirname(resolve(process.argv[1] ?? "."));
  const targets = [join("/output", name), join("output", name), join(here, "output", name)];
  for (const target of targets) {
    try {
      mkdirSync(dirname(target), { recursive: true });
      writeFileSync(target, body);
      return target;
    } catch {
      /* try the next location */
    }
  }
  return null;
}

function makeWords(vocab: number): string[] {
  const words: string[] = [];
  for (let i = 0; i < vocab; i++) {
    let s = "";
    let v = i + 1;
    while (v > 0) {
      s += String.fromCharCode(97 + (v % 26));
      v = Math.floor(v / 26);
    }
    words.push(s);
  }
  return words;
}

function buildText(words: string[], count: number, seed0: number): string {
  const parts: string[] = [];
  let seed = seed0;
  for (let made = 0; made < count; made++) {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    const r = seed / 0x7fffffff;
    const idx = Math.min(words.length - 1, Math.floor(words.length * r * r * r));
    parts.push(words[idx]);
    parts.push(made % 97 === 0 ? "\r\n" : made % 7 === 0 ? "  " : " ");
  }
  return parts.join("");
}

// The large text is assembled in chunks. Building twelve million fragments in
// one array leaves the heap in a state where a major collection lands inside
// the timed runs, which made earlier numbers look worse than the solver is.
function buildBuffer(words: string[], count: number, seed0: number): Buffer {
  const chunk = 250000;
  const out: Buffer[] = [];
  let seed = seed0;
  for (let base = 0; base < count; base += chunk) {
    const stop = Math.min(count, base + chunk);
    const parts: string[] = [];
    for (let made = base; made < stop; made++) {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      const r = seed / 0x7fffffff;
      const idx = Math.min(words.length - 1, Math.floor(words.length * r * r * r));
      parts.push(words[idx]);
      parts.push(made % 97 === 0 ? "\r\n" : made % 7 === 0 ? "  " : " ");
    }
    out.push(Buffer.from(parts.join(""), "latin1"));
  }
  return Buffer.concat(out);
}

function check(): void {
  const cases: string[] = [
    "",
    "   \n\t\r\n  ",
    "one",
    "b a",
    "a a a b b c",
    "the cat the dog the cat\r\nthe bird\r\n",
    "   leading and trailing   \n\n",
    "z y x w v u t s r q p o n m l k j i h g f e d c b a",
    Array.from({ length: 40 }, (_, i) => "word" + i).join(" "),
    "tie tie tie b c d e f g h i j k",
    "x".repeat(5000) + " " + "y".repeat(3) + " " + "y".repeat(3),
  ];
  for (const text of cases) {
    const got = topTen(Buffer.from(text, "latin1"));
    const want = reference(text);
    if (got !== want) {
      console.error("mismatch on case:", JSON.stringify(text.slice(0, 40)));
      console.error("got:\n" + got + "want:\n" + want);
      process.exit(1);
    }
  }
  console.log("correctness: " + cases.length + " edge cases match the reference");

  const medium = buildText(makeWords(40000), 400000, 999);
  const got = topTen(Buffer.from(medium, "latin1"));
  const want = reference(medium);
  if (got !== want) {
    console.error("mismatch on the 400k word text");
    console.error("got:\n" + got + "want:\n" + want);
    process.exit(1);
  }
  console.log("correctness: 400k word text matches the reference");
}

function bench(): void {
  // The timed section runs before the reference checks. Those checks leave a
  // large map behind, and a major collection inside the timed runs added about
  // fifty milliseconds per run that had nothing to do with the solver.
  const words = makeWords(40000);
  const buf = buildBuffer(words, 6000000, 12345);
  console.log("generated 6000000 words, " + (buf.length / 1048576).toFixed(1) + " MiB");

  const runs: number[] = [];
  let out = "";
  for (let k = 0; k < 7; k++) {
    const t0 = process.hrtime.bigint();
    out = topTen(buf);
    const t1 = process.hrtime.bigint();
    runs.push(Number(t1 - t0) / 1e6);
  }
  runs.sort((a, b) => a - b);
  const ms = runs[3];
  console.log("solve " + ms.toFixed(1) + " ms median of 7, best " + runs[0].toFixed(1)
    + " ms, " + (6 / (ms / 1000)).toFixed(1) + " M words/s");
  console.log(out.trimEnd());

  check();
}

function main(): number {
  const argv = process.argv;
  if (argv.includes("--bench")) {
    bench();
    return 0;
  }
  const path = locateInput(argv);
  if (path === null) {
    console.error("no input file found");
    return 1;
  }
  const buf = readFileSync(path);
  const body = topTen(buf);
  let stem = basename(path);
  if (stem.endsWith(".in")) stem = stem.slice(0, -3);
  const out = writeOutput(stem + ".out", body);
  if (out === null) {
    console.error("no writable output location");
    return 1;
  }
  console.log(path + " -> " + out + " (" + body.length + " bytes)");
  return 0;
}

const entry = process.argv[1] ? resolve(process.argv[1]) : "";
if (entry === fileURLToPath(import.meta.url)) process.exit(main());
