// Deterministic randomness: every depth and every staged screenshot rebuilds identically from its seed.

export function hashSeedText(text) {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export function makeSeededRandom(seedText) {
  let state = hashSeedText(String(seedText)) || 1;
  const nextFloat = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
  return {
    nextFloat,
    nextInt(limit) { return Math.floor(nextFloat() * limit); },
    range(low, high) { return low + nextFloat() * (high - low); },
    pick(items) { return items[Math.floor(nextFloat() * items.length)]; },
    shuffle(items) {
      const copy = items.slice();
      for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(nextFloat() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
      }
      return copy;
    },
  };
}

export function cellKey(x, y) { return x + "," + y; }
export function clampNumber(value, low, high) { return Math.max(low, Math.min(high, value)); }
export function lerpNumber(a, b, t) { return a + (b - a) * t; }
