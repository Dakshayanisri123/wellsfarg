/**
 * Deterministic Mulberry32 PRNG for reproducible synthetic data generation.
 */
export function createSeededRng(seedInput) {
  let seed = typeof seedInput === 'number' ? Math.floor(seedInput) : hashString(String(seedInput || 42));
  if (seed === 0) seed = 1;

  const next = () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  return {
    next,
    int(min, max) {
      const lo = Math.ceil(min);
      const hi = Math.floor(max);
      if (hi <= lo) return lo;
      return Math.floor(next() * (hi - lo + 1)) + lo;
    },
    float(min, max, decimals = 2) {
      const val = next() * (max - min) + min;
      return Number(val.toFixed(decimals));
    },
    pick(arr) {
      if (!arr || arr.length === 0) return null;
      return arr[Math.floor(next() * arr.length)];
    },
    weightedPick(items, weights) {
      if (!items || items.length === 0) return null;
      const total = weights.reduce((acc, w) => acc + Math.max(0, Number(w) || 0), 0);
      if (total <= 0) return items[Math.floor(next() * items.length)];
      let r = next() * total;
      for (let i = 0; i < items.length; i += 1) {
        r -= Math.max(0, Number(weights[i]) || 0);
        if (r <= 0) return items[i];
      }
      return items[items.length - 1];
    },
    normal(mean = 0, stdDev = 1) {
      let u1 = next();
      let u2 = next();
      if (u1 < 1e-10) u1 = 1e-10;
      const z0 = Math.sqrt(-2.0 * Math.log(u1)) * Math.cos(2.0 * Math.PI * u2);
      return mean + z0 * stdDev;
    },
    skewed(min, max, skew = 2.2) {
      const r = Math.pow(next(), skew);
      return min + r * (max - min);
    },
    uuid() {
      const hex = () => Math.floor(next() * 16).toString(16);
      const seg = (len) => Array.from({ length: len }, hex).join('');
      const v = ['8', '9', 'a', 'b'][Math.floor(next() * 4)];
      return `${seg(8)}-${seg(4)}-4${seg(3)}-${v}${seg(3)}-${seg(12)}`;
    },
    bool(trueProb = 0.5) {
      return next() < trueProb;
    },
  };
}

function hashString(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
