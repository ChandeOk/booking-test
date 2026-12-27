/**
 * Extracts up to 10 national digits of a Russian phone number from arbitrary user input.
 *
 * @param rawInput - Current input value (for example `+7 (900) 000-00-01` or `89000000001`).
 * @returns Up to 10 digits without the country/trunk prefix.
 * @remarks See {@link http://localhost:3002/docs/features/auth#phone | Phone normalization}.
 */
export function extractNationalPhoneDigits(rawInput: string): string {
  const trimmedInput = rawInput.trim();
  let digits = trimmedInput.replace(/\D/g, '');
  if (trimmedInput.startsWith('+7')) {
    digits = digits.slice(1);
  } else if (digits.length > 10 && (digits.startsWith('7') || digits.startsWith('8'))) {
    digits = digits.slice(1);
  } else if (digits === '7' || digits === '8') {
    digits = '';
  }
  return digits.slice(0, 10);
}

/**
 * Formats user input as a Russian phone mask `+7 (900) 000-00-00` while typing.
 *
 * @param rawInput - Current input value.
 * @returns Formatted mask value (starts with `+7`).
 * @remarks The masked value is converted to `+7XXXXXXXXXX` by `normalizePhoneInput` before sending. See {@link http://localhost:3002/docs/features/auth#phone | Phone normalization}.
 */
export function formatRussianPhoneInput(rawInput: string): string {
  const nationalDigits = extractNationalPhoneDigits(rawInput);
  if (nationalDigits === '') {
    return '+7';
  }

  let formattedPhone = `+7 (${nationalDigits.slice(0, 3)}`;
  if (nationalDigits.length > 3) {
    formattedPhone += `) ${nationalDigits.slice(3, 6)}`;
  }
  if (nationalDigits.length > 6) {
    formattedPhone += `-${nationalDigits.slice(6, 8)}`;
  }
  if (nationalDigits.length > 8) {
    formattedPhone += `-${nationalDigits.slice(8, 10)}`;
  }
  return formattedPhone;
}
