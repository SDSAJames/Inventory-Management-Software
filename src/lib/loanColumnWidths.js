// Fit flexible columns between their readable minimum and their natural width.
// Once every value fits, distribute surplus space evenly. Manual widths stay fixed.
export function fitLoanColumns(columns, available, manual) {
  const widths = {};
  const flexible = [];
  let remaining = available;
  let demand = 0;
  for (const { key, minimum, preferred, fixed } of columns) {
    const locked = fixed || manual[key] != null;
    widths[key] = Math.max(minimum, manual[key] ?? (fixed ? preferred : minimum));
    remaining -= widths[key];
    if (!locked) {
      const extra = Math.max(0, preferred - minimum);
      flexible.push({ key, extra });
      demand += extra;
    }
  }
  if (remaining <= 0) return widths;
  const surplus = Math.max(0, remaining - demand);
  let cumulative = 0;
  let allocated = 0;
  for (const { key, extra } of flexible) {
    cumulative += surplus ? extra + surplus / flexible.length : extra * remaining / demand;
    widths[key] += Math.round(cumulative) - allocated;
    allocated = Math.round(cumulative);
  }
  return widths;
}
