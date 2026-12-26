// Frame times are already sorted for the percentiles. Both the per-frame and
// per-run summaries must average the middle pair when the sample size is even.
export function medianSorted(values) {
  const n = values.length;
  if (!n) return null;
  const middle = Math.floor(n / 2);
  return n % 2 ? values[middle] : (values[middle - 1] + values[middle]) / 2;
}

export function median(values) {
  return medianSorted(values.filter(Number.isFinite).sort((a, b) => a - b));
}
