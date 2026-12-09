/// Tests for the payment WebView's URL classification rules.
///
/// Covers the acceptance matrix for the wallet-funding auto-return fix:
///   * merchant callback URL with `reference` / `trxref` -> paymentReturn,
///   * Paystack-hosted success URL with `trxref` -> paymentReturn,
///   * the initial checkout URL -> initial (no false positive, even when the
///     gateway embeds the reference in its path),
///   * cancel / no-return navigations (gateway page, foreign merchant page
///     without a reference) -> no `paymentReturn` signal.
library;

import 'package:flutter_test/flutter_test.dart';
import 'package:safepass_mobile/features/wallet/logic/payment_url_classifier.dart';

void main() {
  const checkoutUrl = 'https://checkout.paystack.com/k6lt19xabc';
  const reference = 'SPW-TU-20261209-1234567890';

  PaymentNavigationKind classify(String url) => classifyPaymentNavigation(
        url: url,
        checkoutUrl: checkoutUrl,
        reference: reference,
      );

  group('classifyPaymentNavigation', () {
    test('initial checkout URL is not a return (no false positive)', () {
      expect(classify(checkoutUrl), PaymentNavigationKind.initial);
    });

    test('gateway URL that embeds the reference in its PATH is not a return', () {
      // Paystack embeds the reference in the checkout path itself — a path
      // occurrence must never be mistaken for the gateway echoing it back.
      expect(
        classify('https://checkout.paystack.com/$reference'),
        PaymentNavigationKind.other,
      );
    });

    test('merchant callback URL with reference is a return', () {
      expect(
        classify(
          'https://merchant.example.com/wallet/callback'
          '?trxref=$reference&reference=$reference',
        ),
        PaymentNavigationKind.paymentReturn,
      );
    });

    test('Paystack-hosted success URL with trxref is a return', () {
      // Reference echoed on a gateway host still signals completion — the
      // old gateway-domain requirement blocked exactly this shape.
      expect(
        classify(
          'https://checkout.paystack.com/success'
          '?trxref=$reference&reference=$reference',
        ),
        PaymentNavigationKind.paymentReturn,
      );
    });

    test('URL-encoded reference query values still match', () {
      expect(
        classify(
          'https://merchant.example.com/callback'
          '?reference=${Uri.encodeComponent(reference)}',
        ),
        PaymentNavigationKind.paymentReturn,
      );
    });

    test('a DIFFERENT reference in the query is not a return', () {
      expect(
        classify(
          'https://merchant.example.com/callback'
          '?reference=SPW-TU-someone-elses-ref',
        ),
        PaymentNavigationKind.leftGateway,
      );
    });

    test('cancel on the gateway (no reference) is not a return', () {
      // User cancelled: the gateway shows its own page. No completion signal —
      // the user leaves via close/back and the wallet refreshes on return.
      expect(
        classify('https://checkout.paystack.com/cancelled'),
        PaymentNavigationKind.other,
      );
    });

    test('foreign merchant page without a reference is leftGateway, not a return', () {
      // Some callback flows redirect without echoing the reference. The host
      // change is the (weaker) return signal; the screen still verifies
      // server-side, so a cancel here ends up inconclusive — never credited.
      expect(
        classify('https://merchant.example.com/wallet/thank-you'),
        PaymentNavigationKind.leftGateway,
      );
    });

    test('gateway subdomains never count as leaving the gateway', () {
      expect(
        classify('https://api.paystack.co/page/checkout'),
        PaymentNavigationKind.other,
      );
      expect(
        classify('https://checkout.flutterwave.com/pay/abc'),
        PaymentNavigationKind.other,
      );
    });

    test('lookalike hosts (paystack.co.evil.example) are not gateway hosts', () {
      expect(
        classify('https://paystack.co.evil.example/steal'),
        PaymentNavigationKind.leftGateway,
      );
    });

    test('unparseable URL is ignored', () {
      expect(classify('::not a url::'), PaymentNavigationKind.other);
    });
  });

  group('PaymentCompletionGuard', () {
    test('exactly one caller wins the verify-then-pop race', () {
      final guard = PaymentCompletionGuard();

      expect(guard.tryClaim(), isTrue);
      // Every racing signal afterwards (second navigation event, close
      // button tap, system back) must be turned away.
      expect(guard.tryClaim(), isFalse);
      expect(guard.tryClaim(), isFalse);
      expect(guard.isClaimed, isTrue);
    });
  });
}
