// random.js - seeded randomness for the mountain.
// Every run of the game is fixed by its seed: the same seed always builds the
// same pass, the same quest and the same clue, so a run can be replayed exactly.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// A small RNG object built on mulberry32, with the helpers the generator uses.
export function makeRng(seed) {
  const next = mulberry32(seed);
  return {
    next,
    // Integer in [min, max] inclusive; a flipped range still works.
    int(min, max) {
      if (max < min) {
        const tmp = min;
        min = max;
        max = tmp;
      }
      return min + Math.floor(next() * (max - min + 1));
    },
    // One element of an array, uniformly.
    pick(list) {
      return list[Math.floor(next() * list.length)];
    },
    // True with probability p.
    chance(p) {
      return next() < p;
    },
    // A shuffled copy of an array (Fisher-Yates).
    shuffle(list) {
      const out = list.slice();
      for (let i = out.length - 1; i > 0; i--) {
        const j = Math.floor(next() * (i + 1));
        const tmp = out[i];
        out[i] = out[j];
        out[j] = tmp;
      }
      return out;
    },
  };
}

// Spread a small seed number into a wide 32-bit one so neighbouring seeds
// (1, 2, 3...) build visibly different mountains.
export function spreadSeed(seed) {
  let x = (seed >>> 0) ^ 0x9e3779b9;
  x = Math.imul(x ^ (x >>> 16), 0x21f0aaad);
  x = Math.imul(x ^ (x >>> 15), 0x735a2d97);
  return (x ^ (x >>> 15)) >>> 0;
}
