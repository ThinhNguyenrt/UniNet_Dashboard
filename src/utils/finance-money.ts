// API amounts are decimal text; never coerce financial values through Number.
export function moneyText(value: string | number): string {
  const [whole, fraction = ''] = String(value).split('.');
  const digits = fraction.replace(/0+$/, '');
  return BigInt(whole).toLocaleString('vi-VN') + (digits ? ',' + digits : '') + ' ₫';
}
function minor(value: string): bigint {
  const [whole, fraction = ''] = value.split('.');
  return BigInt(whole) * 100n + BigInt((fraction + '00').slice(0, 2));
}
export function refundableVnd(amount: string, reserved: string): string {
  const available = minor(amount) - minor(reserved);
  return (available > 0n ? available / 100n : 0n).toString();
}
export function parseVndInteger(input: string): number | null {
  const trimmed = input.trim();
  if (!/^\d+$/.test(trimmed)) return null;
  const parsed = BigInt(trimmed);
  if (parsed <= 0n || parsed > BigInt(Number.MAX_SAFE_INTEGER)) return null;
  return Number(parsed);
}
export function vndStringToInteger(input: string): number | null {
  const [whole, fraction = ''] = input.trim().split('.');
  if (!/^\d+$/.test(whole)) return null;
  if (fraction && !/^0*$/.test(fraction)) return null;
  const parsed = BigInt(whole);
  if (parsed <= 0n || parsed > BigInt(Number.MAX_SAFE_INTEGER)) return null;
  return Number(parsed);
}

/**
 * Parse a decimal VND string into bigint if valid and non-negative, otherwise null.
 */
export function parseMoneyBigInt(value?: string | null): bigint | null {
  if (value === undefined || value === null) return null;
  const trimmed = String(value).trim();
  if (!/^-?\d+(\.\d+)?$/.test(trimmed)) return null;
  const [whole] = trimmed.split('.');
  return BigInt(whole);
}

/**
 * Calculate illustrative commission split matching BE midpoint-away-from-zero rounding on VND.
 */
export function calculateCommissionPreview(
  baseFeeVnd: bigint,
  assessorRate: number
): { assessorAmount: string; uninetAmount: string } {
  const rate = BigInt(assessorRate);
  const assessorAmount = (baseFeeVnd * rate + 50n) / 100n;
  const uninetAmount = baseFeeVnd - assessorAmount;
  return {
    assessorAmount: assessorAmount.toString(),
    uninetAmount: uninetAmount.toString(),
  };
}

/**
 * Compute UniNet's expected share from payment total and assessor snapshot amount using BigInt.
 * Returns null if either value is missing or invalid.
 */
export function calculateUninetSnapshotAmount(
  totalAmount?: string | null,
  assessorAmount?: string | null
): string | null {
  if (
    totalAmount === undefined ||
    totalAmount === null ||
    assessorAmount === undefined ||
    assessorAmount === null
  ) {
    return null;
  }
  const totalTrimmed = String(totalAmount).trim();
  const assessorTrimmed = String(assessorAmount).trim();
  if (
    !/^\d+(\.\d+)?$/.test(totalTrimmed) ||
    !/^\d+(\.\d+)?$/.test(assessorTrimmed)
  ) {
    return null;
  }
  const diffMinor = minor(totalTrimmed) - minor(assessorTrimmed);
  if (diffMinor < 0n) return null;
  const whole = diffMinor / 100n;
  const frac = diffMinor % 100n;
  if (frac === 0n) return whole.toString();
  return `${whole}.${frac.toString().padStart(2, '0').replace(/0+$/, '')}`;
}

/**
 * Parse raw user input strictly as an integer in [0, 100].
 * Rejects empty strings, decimals, signs, and non-digit characters.
 */
export function parseCommissionRateInput(input: string): number | null {
  const trimmed = input.trim();
  if (!/^\d+$/.test(trimmed)) return null;
  const num = Number(trimmed);
  if (!Number.isInteger(num) || num < 0 || num > 100) return null;
  return num;
}
