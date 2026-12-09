/// Unit tests for the pure display helpers behind the User Management
/// expanded row (FEAT-044). Guards the missing-value placeholder contract:
/// absent profile fields render as "—", never "undefined" or "Invalid Date".
import { describe, expect, it } from 'vitest';
import { displayValue, formatJoinedDate, roleLabel, telHref } from '../user-detail';

describe('displayValue', () => {
  it('returns the placeholder for null, undefined, and whitespace-only values', () => {
    expect(displayValue(null)).toBe('—');
    expect(displayValue(undefined)).toBe('—');
    expect(displayValue('')).toBe('—');
    expect(displayValue('   ')).toBe('—');
  });

  it('returns the trimmed value when present', () => {
    expect(displayValue('Amina Bello')).toBe('Amina Bello');
    expect(displayValue('  padded  ')).toBe('padded');
  });
});

describe('formatJoinedDate', () => {
  it('returns the placeholder for absent or unparseable input', () => {
    expect(formatJoinedDate(null)).toBe('—');
    expect(formatJoinedDate(undefined)).toBe('—');
    expect(formatJoinedDate('not-a-date')).toBe('—');
  });

  it('formats a valid ISO timestamp in the current locale', () => {
    const iso = '2025-06-15T10:30:00.000Z';
    expect(formatJoinedDate(iso)).toBe(new Date(iso).toLocaleDateString());
  });
});

describe('roleLabel', () => {
  it('converts role codes to readable text', () => {
    expect(roleLabel('monitoring_officer')).toBe('monitoring officer');
    expect(roleLabel('super_admin')).toBe('super admin');
    expect(roleLabel('user')).toBe('user');
  });
});

describe('telHref', () => {
  it('strips spaces and separators so diallers parse the number', () => {
    expect(telHref('+234 801 234 5678')).toBe('tel:+2348012345678');
    expect(telHref('(0801) 234-5678')).toBe('tel:08012345678');
  });

  it('leaves already-clean numbers untouched', () => {
    expect(telHref('+2348012345678')).toBe('tel:+2348012345678');
  });
});
