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
