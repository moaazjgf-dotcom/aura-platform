export const EGYPT_PHONE_REGEX = /^01[0125][0-9]{8}$/;

export function isValidEgyptianPhone(value: string): boolean {
  return EGYPT_PHONE_REGEX.test(String(value ?? "").trim());
}
