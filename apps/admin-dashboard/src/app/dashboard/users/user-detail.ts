/**
 * Pure display helpers for the admin User Management expanded row
 * (FEAT-044 / Screen 20 "User detail" panel). Kept free of React and API
 * imports so they can be unit-tested directly.
 */

/** Missing-value placeholder used across the admin dashboard tables/panels. */
export const MISSING_VALUE = '—';

/**
 * Human display for a nullable string field. Returns the placeholder for
 * null/undefined/whitespace-only values so a scrubbed or absent field never
 * renders as "undefined" (Screen 20 edge case: anonymized accounts).
 */
export function displayValue(value: string | null | undefined): string {
  const trimmed = value?.trim();
  return trimmed ? trimmed : MISSING_VALUE;
}

/**
 * Locale-formatted date for the "Joined" field. Falls back to the
 * placeholder for absent or unparseable input instead of "Invalid Date".
 */
export function formatJoinedDate(iso: string | null | undefined): string {
  if (!iso) return MISSING_VALUE;
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? MISSING_VALUE : date.toLocaleDateString();
}

/** Role code ("monitoring_officer") → display text ("monitoring officer"). */
export function roleLabel(role: string): string {
  return role.replace(/_/g, ' ');
}

/**
 * `tel:` href for a stored phone number. Strips spaces and common separators
 * so diallers (mobile OS handlers, softphones) parse the number cleanly.
 */
export function telHref(phone: string): string {
  return `tel:${phone.replace(/[\s().-]/g, '')}`;
}
