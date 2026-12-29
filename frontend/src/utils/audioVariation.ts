// tiny helpers that keep repeated sounds from sounding copy-pasted: random spread around a value,
// random detune, and round-robin variant selection (two successive plays of a sound never pick the
// same variant).

const rrState = new Map<string, number>();

// `value` scaled by a random factor in [1 - spread, 1 + spread]
export function vary(value: number, spread: number): number {
  return value * (1 + (Math.random() * 2 - 1) * spread);
}

// a random frequency ratio within +-`cents`
export function detuneRatio(cents: number): number {
  return Math.pow(2, ((Math.random() * 2 - 1) * cents) / 1200);
}

// uniform random number in [lo, hi)
export function between(lo: number, hi: number): number {
  return lo + Math.random() * (hi - lo);
}

// THE NEXT VARIANT INDEX FOR `key` (0..count-1), CYCLING; THE FIRST PICK IS RANDOM
export function roundRobin(key: string, count: number): number {
  if (count <= 1) return 0;
  const prev = rrState.get(key);
  const next = prev === undefined ? Math.floor(Math.random() * count) : (prev + 1) % count;
  rrState.set(key, next);
  return next;
}

export function pick<T>(items: readonly T[]): T {
  return items[Math.floor(Math.random() * items.length)];
}
