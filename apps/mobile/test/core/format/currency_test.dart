/// Unit tests for `formatNaira` — Naira currency display formatting.
///
/// Covers grouping separators, fractional digits, zero/small/large values,
/// and negative handling (the sign must stay outside the symbol; call sites
/// pass absolute values for signed transaction rows).
library;

import 'package:flutter_test/flutter_test.dart';
import 'package:safepass_mobile/core/format/currency.dart';

void main() {
  group('formatNaira', () {
    test('zero renders with two decimals by default', () {
      expect(formatNaira(0), '₦0.00');
    });

    test('values below one thousand have no separator', () {
      expect(formatNaira(999), '₦999.00');
    });

    test('one thousand gains a thousands separator', () {
      expect(formatNaira(1000), '₦1,000.00');
    });

    test('fractional values are rounded to two decimals', () {
      expect(formatNaira(1234.5), '₦1,234.50');
    });

    test('millions group in threes', () {
      expect(formatNaira(1000000), '₦1,000,000.00');
    });

    test('negative values keep the minus sign before the symbol', () {
      expect(formatNaira(-2500), '-₦2,500.00');
    });

    test('zero decimal digits render whole-naira amounts (transaction rows)', () {
      expect(formatNaira(12500, decimalDigits: 0), '₦12,500');
    });

    test('zero decimal digits round fractional input', () {
      expect(formatNaira(1234.5, decimalDigits: 0), '₦1,235');
    });

    test('zero with zero decimal digits has no trailing decimal point', () {
      expect(formatNaira(0, decimalDigits: 0), '₦0');
    });
  });
}
