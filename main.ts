import { readdirSync, readFileSync, writeFileSync } from "node:fs";

// Keep each line's last occurrence, byte-exact, in order of last occurrence.
// Walk the buffer backwards: the first time a line is met from the end is
// its last occurrence. A custom open-addressing table remembers lines met;
// hash matches are always verified byte for byte, so hash collisions in the
// tests cannot change the answer. Kept lines are copied together towards
// the end of the same buffer, and the table points at those copies, which
// never move again (later copies only prepend), so verification stays valid.
// The scan and the hash share one backward pass over the bytes: while
// looking for the previous LF, fold each byte into an FNV-1a style hash.
// That avoids a second pass and any per-line native call overhead, which
// measured several times faster on the practice file than word reads.

const inDir = process.argv[2] ?? "/input";
const outDir = process.argv[3] ?? "/output";
const name = readdirSync(inDir)[0];
const buf = readFileSync(inDir + "/" + name);
const n = buf.length;

if (n > 0) {
  // Table sized from the file: lines average a few bytes, so capacity
  // around n/4 keeps the load factor moderate without a huge zeroing cost.
  let cap = 1024;
  while (cap < n / 4) cap <<= 1;
  const mask = cap - 1;
  const starts = new Int32Array(cap); // copy start + 1, 0 = empty slot
  const hashes = new Int32Array(cap);

  let wp = n; // write pointer: kept bytes live in buf[wp..n)
  let end = n; // current line segment is buf[start..end), ending in LF
  while (end > 0) {
    // Scan backwards to the previous LF, hashing content bytes on the way.
    let h = 0x811c9dc5;
    let i = end - 2;
    while (i >= 0 && buf[i] !== 10) {
      h = Math.imul(h ^ buf[i], 0x01000193);
      i--;
    }
    const start = i + 1;
    const len = end - 1 - start;
    h = Math.imul(h ^ len, 0x01000193);
    h ^= h >>> 13;

    let idx = h & mask;
    for (;;) {
      const st = starts[idx];
      if (st === 0) {
        wp -= end - start;
        buf.copy(buf, wp, start, end);
        starts[idx] = wp + 1;
        hashes[idx] = h;
        break;
      }
      if (hashes[idx] === h) {
        const s = st - 1;
        // Same line iff the first len bytes match and the stored line
        // ends right there (its LF sits at s + len).
        if (buf[s + len] === 10) {
          let same = true;
          for (let j = 0; j < len; j++) {
            if (buf[s + j] !== buf[start + j]) { same = false; break; }
          }
          if (same) break; // duplicate: a later copy is already kept
        }
      }
      idx = (idx + 1) & mask;
    }
    end = start;
  }
  writeFileSync(outDir + "/" + name.replace(/\.in$/, ".out"), buf.subarray(wp));
} else {
  writeFileSync(outDir + "/" + name.replace(/\.in$/, ".out"), buf);
}
