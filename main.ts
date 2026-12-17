'use strict';

const fs = require('node:fs');

const IN_DIR = '/input';
const OUT_DIR = '/output';

function findInput(dir) {
  const names = fs.readdirSync(dir);
  for (let i = 0; i < names.length; i++) {
    if (names[i].endsWith('.in')) return names[i];
  }
  return names.length > 0 ? names[0] : null;
}

function main() {
  const name = findInput(IN_DIR);
  if (name === null) return;
  const buf = fs.readFileSync(IN_DIR + '/' + name);
  const n = buf.length;

  let cap = 1024;
  const target = n >> 3;
  while (cap < target && cap < 4194304) cap <<= 1;

  let mask = cap - 1;
  let starts = new Int32Array(cap).fill(-1);
  let lens = new Int32Array(cap);
  let counts = new Int32Array(cap);
  let hashes = new Int32Array(cap);
  let distinct = 0;
  let growAt = (cap * 3) >> 2;

  let start = -1;
  let h = 2166136261;
  let b = 0;

  for (let i = 0; i < n; i++) {
    b = buf[i];
    if (b >= 97 && b <= 122) {
      if (start < 0) {
        start = i;
        h = 2166136261;
      }
      h = Math.imul(h ^ b, 16777619);
    } else if (start >= 0) {
      // word occupies [start, i)
      let idx = h & mask;
      let placed = false;
      for (;;) {
        const s = starts[idx];
        if (s < 0) {
          starts[idx] = start;
          lens[idx] = i - start;
          counts[idx] = 1;
          hashes[idx] = h;
          distinct++;
          placed = true;
          break;
        }
        // the stored hash and length reject nearly every colliding entry before any bytes are
        // compared, which is what keeps collision heavy inputs cheap
        if (hashes[idx] === h && lens[idx] === i - start) {
          let k = 0;
          const lim = i - start;
          while (k < lim && buf[s + k] === buf[start + k]) k++;
          if (k === lim) {
            counts[idx]++;
            placed = true;
            break;
          }
        }
        idx = (idx + 1) & mask;
      }
      start = -1;
      if (placed && distinct > growAt) {
        const ncap = cap << 1;
        const nmask = ncap - 1;
        const ns = new Int32Array(ncap).fill(-1);
        const nl = new Int32Array(ncap);
        const nc = new Int32Array(ncap);
        const nh = new Int32Array(ncap);
        for (let j = 0; j <= mask; j++) {
          const s = starts[j];
          if (s < 0) continue;
          // the hash already stored for the entry is reused, so a grow costs no rehashing work
          const hj = hashes[j];
          let p = hj & nmask;
          while (ns[p] >= 0) p = (p + 1) & nmask;
          ns[p] = s;
          nl[p] = lens[j];
          nc[p] = counts[j];
          nh[p] = hj;
        }
        starts = ns;
        lens = nl;
        counts = nc;
        hashes = nh;
        cap = ncap;
        mask = nmask;
        growAt = (cap * 3) >> 2;
      }
    }
  }

  if (start >= 0) {
    let idx = h & mask;
    for (;;) {
      const s = starts[idx];
      if (s < 0) {
        starts[idx] = start;
        lens[idx] = n - start;
        counts[idx] = 1;
        hashes[idx] = h;
        distinct++;
        break;
      }
      if (hashes[idx] === h && lens[idx] === n - start) {
        let k = 0;
        const lim = n - start;
        while (k < lim && buf[s + k] === buf[start + k]) k++;
        if (k === lim) {
          counts[idx]++;
          break;
        }
      }
      idx = (idx + 1) & mask;
    }
  }

  // Bounded selection of the ten best words: count descending, then bytes ascending.
  const bs = new Int32Array(10);
  const bl = new Int32Array(10);
  const bc = new Int32Array(10);
  let best = 0;

  for (let j = 0; j <= mask; j++) {
    const s = starts[j];
    if (s < 0) continue;
    const c = counts[j];
    const l = lens[j];
    if (best === 10 && c < bc[9]) continue;
    if (best === 10 && c === bc[9]) {
      // equal count at the last place: keep the smaller word
      let cmp = 0;
      const l2 = bl[9];
      const m = l < l2 ? l : l2;
      let k = 0;
      while (k < m) {
        const d = buf[s + k] - buf[bs[9] + k];
        if (d !== 0) {
          cmp = d;
          break;
        }
        k++;
      }
      if (cmp === 0) cmp = l - l2;
      if (cmp >= 0) continue;
    }
    // find insertion position from the end
    let pos = best < 10 ? best : 9;
    while (pos > 0) {
      const c2 = bc[pos - 1];
      let before;
      if (c !== c2) {
        before = c > c2;
      } else {
        const l2 = bl[pos - 1];
        const m = l < l2 ? l : l2;
        let k = 0;
        let d = 0;
        while (k < m) {
          d = buf[s + k] - buf[bs[pos - 1] + k];
          if (d !== 0) break;
          k++;
        }
        if (d === 0) d = l - l2;
        before = d < 0;
      }
      if (!before) break;
      bs[pos] = bs[pos - 1];
      bl[pos] = bl[pos - 1];
      bc[pos] = bc[pos - 1];
      pos--;
    }
    bs[pos] = s;
    bl[pos] = l;
    bc[pos] = c;
    if (best < 10) best++;
  }

  let out = '';
  for (let i = 0; i < best; i++) {
    out += buf.toString('latin1', bs[i], bs[i] + bl[i]) + ' ' + bc[i] + '\n';
  }

  const outName = OUT_DIR + '/' + name.slice(0, name.length - 3) + '.out';
  try {
    fs.writeFileSync(outName, out);
  } catch (e) {
    fs.mkdirSync(OUT_DIR, { recursive: true });
    fs.writeFileSync(outName, out);
  }
}

main();
