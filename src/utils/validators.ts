export function isValidIndianMobile(mobile: string): boolean {
  const digits = mobile.replace(/\D/g, '');
  if (digits.length === 10) return /^[6-9]\d{9}$/.test(digits);
  if (digits.length === 12 && digits.startsWith('91')) return /^91[6-9]\d{9}$/.test(digits);
  return false;
}

export function isPositiveNumber(val: number): boolean {
  return Number.isFinite(val) && val > 0;
}

export function isNonNegativeNumber(val: number): boolean {
  return Number.isFinite(val) && val >= 0;
}

export function normalizeText(text: string): string {
  return text.trim().toLowerCase().replace(/\s+/g, ' ');
}

export interface ValidationErrors {
  [field: string]: string;
}

export function hasErrors(errors: ValidationErrors): boolean {
  return Object.keys(errors).length > 0;
}
