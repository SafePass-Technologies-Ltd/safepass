/// URL classification for payment-checkout navigation events.
///
/// Pure and stateless so the WebView screen's detection rules are unit-testable
/// (see `test/features/wallet/logic/payment_url_classifier_test.dart`).
///
/// Why this exists: the checkout screen used to require BOTH a gateway domain
/// (paystack.co / flutterwave.com) AND `widget.reference` inside the URL before
/// it treated a navigation as "payment done". Paystack normally redirects to
/// the merchant callback URL (`?trxref=...&reference=...`) which is NOT on a
/// gateway domain, so detection never fired and the only way back to the wallet
/// was the AppBar close button. These rules describe what actually happens:
///
///   * the gateway echoes the reference back in query params (`reference` /
///     `trxref`) on BOTH gateway-hosted success pages and merchant callbacks —
///     the reference param is the completion signal, not the domain;
///   * the API's frozen public return page `GET /v1/payments/callback` is the
///     deterministic strong signal — fundWallet sends it as `callbackUrl` on
///     initialize, so the gateway lands there on completion (with or without
///     echoing the reference).
///
/// Deliberately NOT a signal: leaving the gateway host for any foreign domain.
/// Paystack routes bank / 3-D Secure / wallet-provider steps through third
/// parties mid-payment; treating "left the gateway" as "payment returned" used
/// to auto-pop the checkout screen mid-payment. Foreign navigations are
/// `other` — the user leaves via close/back, or the gateway eventually lands
/// on the callback URL or echoes the reference.
library;

/// How to interpret one navigation inside the payment WebView.
enum PaymentNavigationKind {
  /// The exact URL we were told to open — no completion signal.
  initial,

  /// The gateway returned control to us: either the URL carries the payment
  /// reference (`reference` / `trxref` query params) or it is the frozen
  /// callback page `/v1/payments/callback`.
  paymentReturn,

  /// Anything else — gateway-internal steps (checkout pages on paystack.com /
  /// paystack.co / flutterwave.com), foreign bank / 3DS / merchant pages
  /// without a reference, error pages, interstitials. No completion signal.
  other,
}

/// Gateway hosts (exact host or any subdomain): `paystack.co` (Paystack's API
/// host), `paystack.com` (checkout + redirect interstitials) and
/// `flutterwave.com`. Navigations ON these hosts never signal completion by
/// themselves — that knowledge is documented here rather than enforced as a
/// host allowlist, because foreign navigations (bank / 3DS pages, merchant
/// hosts) are `other` too; the classifier only reacts to positive signals.
///
/// Query keys under which gateways echo the payment reference back to us.
const Set<String> _referenceQueryKeys = {'reference', 'trxref'};

/// Path suffix of the frozen public return page (C-009 rev 2): the URL the
/// gateway redirects to once the user has completed (or abandoned) payment.
const String _callbackPathSuffix = '/v1/payments/callback';

/// Classify a navigation [url] seen inside the payment WebView.
///
/// [checkoutUrl] is the authorization URL the WebView was opened with,
/// [reference] the payment reference from C-009.
PaymentNavigationKind classifyPaymentNavigation({
  required String url,
  required String checkoutUrl,
  required String reference,
}) {
  final uri = Uri.tryParse(url.trim());
  if (uri == null || uri.host.isEmpty) return PaymentNavigationKind.other;

  final checkout = Uri.tryParse(checkoutUrl.trim());

  // Rule 0 — the URL we were told to open is never a return, even if the
  // gateway embeds the reference in its path (e.g. checkout.paystack.com/<ref>).
  // Path occurrences of the reference deliberately don't count: only
  // query-param echoes do.
  if (checkout != null && uri.toString() == checkout.toString()) {
    return PaymentNavigationKind.initial;
  }

  // Rule 1 — the reference echoed back as a query param on ANY host
  // (gateway success page or merchant callback) is the strongest signal.
  for (final key in _referenceQueryKeys) {
    final values = uri.queryParametersAll[key] ?? const [];
    if (values.any((v) => v == reference)) {
      return PaymentNavigationKind.paymentReturn;
    }
  }

  // Rule 2 — the frozen callback page is the deterministic return signal,
  // independent of which host serves it and of whether the gateway echoed
  // the reference.
  if (uri.path.toLowerCase().endsWith(_callbackPathSuffix)) {
    return PaymentNavigationKind.paymentReturn;
  }

  // Everything else carries no completion evidence — including navigation to
  // foreign bank / 3DS / merchant domains mid-payment. Never auto-dismiss on
  // a mere host change.
  return PaymentNavigationKind.other;
}

/// One-shot latch guaranteeing the verify-then-pop sequence runs exactly once.
///
/// Navigation callbacks (`onUrlChange`, `onPageFinished`), the AppBar close
/// button, the Android back gesture and the delayed completion timer can all
/// race to trigger completion; the first caller claims the guard, everyone
/// else becomes a no-op (or a plain pop, depending on the call site).
class PaymentCompletionGuard {
  bool _claimed = false;

  /// Whether the verify-then-pop sequence has already been started.
  bool get isClaimed => _claimed;

  /// Atomically claims the guard. Returns true only for the first caller.
  bool tryClaim() {
    if (_claimed) return false;
    _claimed = true;
    return true;
  }
}
