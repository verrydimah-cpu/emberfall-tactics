// Seeded PRNG (mulberry32) so battles, ember spread and the staged
// screenshot scenes are fully deterministic for a given seed.

export function makeRng(seed) {
  let a = (seed >>> 0) || 1;
  return {
    next() {
      a |= 0; a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    },
    int(n) { return Math.floor(this.next() * n); },
    range(lo, hi) { return lo + this.next() * (hi - lo); },
    chance(p) { return this.next() < p; },
    pick(arr) { return arr[this.int(arr.length)]; },
  };
}

/** Stable 0..1 hash of a tile coordinate, for per-tile decoration variety. */
export function tileHash(x, y, salt = 0) {
  let h = Math.imul(x + 1, 374761393) + Math.imul(y + 1, 668265263) + Math.imul(salt + 1, 2246822519);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
