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
///   * some callback flows land on the merchant domain with NO reference at
///     all — leaving the checkout host to a non-gateway destination is the
///     fallback return signal (the caller still verifies server-side, so a
///     cancel simply ends up as an inconclusive verification, never a credit).
library;

/// How to interpret one navigation inside the payment WebView.
enum PaymentNavigationKind {
  /// The exact URL we were told to open — no completion signal.
  initial,

  /// The URL carries the payment reference (`reference` / `trxref` query
  /// params) — the user completed payment and the gateway sent them back.
  /// This fires on gateway-hosted success pages AND merchant callbacks.
  paymentReturn,

  /// Navigation left the checkout host to a non-gateway destination after the
  /// checkout page has been seen. Some gateway flows redirect back to the
  /// merchant without echoing the reference, so the host change is the return
  /// signal. The caller still verifies server-side — a user who cancelled and
  /// landed on a plain merchant page produces an inconclusive verify, never a
  /// false credit.
  leftGateway,

  /// Gateway-internal navigation (checkout steps, error pages, interstitials)
  /// with no reference — no completion signal.
  other,
}

/// Gateway hosts whose pages never count as `leftGateway`.
const Set<String> _gatewayHosts = {'paystack.co', 'flutterwave.com'};

/// Query keys under which gateways echo the payment reference back to us.
const Set<String> _referenceQueryKeys = {'reference', 'trxref'};

/// Whether [host] belongs to one of the payment gateways (exact host or any
/// subdomain of it).
bool _isGatewayHost(String host) {
  final lower = host.toLowerCase();
  for (final gateway in _gatewayHosts) {
    if (lower == gateway || lower.endsWith('.$gateway')) return true;
  }
  return false;
}

/// Classify a navigation [url] seen inside the payment WebView.
///
/// [checkoutUrl] is the authorization URL the WebView was opened with,
/// [reference] the payment reference from C-009. The "after the initial load"
/// qualifier for [PaymentNavigationKind.leftGateway] is stateful and therefore
/// enforced by the screen, not here: it only honours `leftGateway` once the
/// checkout page has actually finished loading, so gateway redirects that
/// bounce through foreign domains during the FIRST load cannot trigger a
/// premature verify.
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
  // Path occurrences deliberately don't count: only query-param echoes do.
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

  final leftCheckoutHost =
      uri.host.toLowerCase() != (checkout?.host.toLowerCase() ?? '');

  // Rule 2 — a non-gateway destination we did not open ourselves.
  if (leftCheckoutHost && !_isGatewayHost(uri.host)) {
    return PaymentNavigationKind.leftGateway;
  }

  // Everything else (gateway-internal steps, the checkout path reopened, other
  // gateway subdomains) carries no completion evidence.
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
