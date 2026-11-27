/**
 * CELTM Precision & Numeric Formatting Utilities
 * Standardizes number representation to at most 3 decimal places across the portal.
 * Prevents IEEE-754 precision artifacts like -17.700000000000003 or -7.799999999999997.
 */

export function formatNum(val: number | string | null | undefined, maxDecimals = 3): string {
  if (val === null || val === undefined || val === '') return '0';
  const n = typeof val === 'number' ? val : Number(val);
  if (isNaN(n)) return '0';
  const factor = Math.pow(10, maxDecimals);
  const rounded = Math.round((n + Number.EPSILON) * factor) / factor;
  return rounded.toString();
}

export function roundTo(val: number | string | null | undefined, maxDecimals = 3): number {
  if (val === null || val === undefined || val === '') return 0;
  const n = typeof val === 'number' ? val : Number(val);
  if (isNaN(n)) return 0;
  const factor = Math.pow(10, maxDecimals);
  return Math.round((n + Number.EPSILON) * factor) / factor;
}
