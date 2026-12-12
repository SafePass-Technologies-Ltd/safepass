/// Naira currency formatting helpers.
///
/// Centralises the `₦` money display used across the app (wallet balance,
/// transaction amounts, minimums) so grouping separators are consistent
/// everywhere. Uses the `en_NG` locale via `intl` — already a dependency —
/// so `1234.5` renders as `₦1,234.50`, never `₦1234.5`.
library;

import 'package:intl/intl.dart';

/// Naira symbol used by all SafePass money display.
const String kNairaSymbol = '₦';

/// Formats [value] as a Naira amount with thousands separators.
///
/// [decimalDigits] controls fractional digits: the default of 2 suits the
/// wallet balance; transaction rows pass 0 for whole-naira amounts.
/// The returned string includes the `₦` symbol; a leading `-` on the value
/// is preserved (call sites handling credits/debits pass `amount.abs()`
/// and add their own `+` sign so the sign stays outside the symbol).
///
/// ```dart
/// formatNaira(1234.5)              // '₦1,234.50'
/// formatNaira(12500, decimalDigits: 0) // '₦12,500'
/// ```
String formatNaira(num value, {int decimalDigits = 2}) {
  final format = NumberFormat.currency(
    locale: 'en_NG',
    symbol: kNairaSymbol,
    decimalDigits: decimalDigits,
  );
  return format.format(value);
}
