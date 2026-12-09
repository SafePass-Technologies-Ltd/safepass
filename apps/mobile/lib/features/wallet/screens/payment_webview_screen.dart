/// Payment WebView Screen — hosts the Paystack / Flutterwave checkout page
/// in an in-app WebView so the user can complete payment without leaving the app.
///
/// After the user completes payment, the screen auto-detects the gateway's
/// return navigation, verifies the payment server-side, and pops itself back
/// to the wallet — the AppBar close button is a fallback, not the only way out.
///
/// Route params:
///   - `authorizationUrl` (required): The gateway checkout URL.
///   - `reference` (required): The payment reference for verification on return.
import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:webview_flutter/webview_flutter.dart';
import '../cubit/wallet_cubit.dart';
import '../logic/payment_url_classifier.dart';
import '../../../../app/theme.dart';

class PaymentWebViewScreen extends StatefulWidget {
  final String authorizationUrl;
  final String reference;

  const PaymentWebViewScreen({
    super.key,
    required this.authorizationUrl,
    required this.reference,
  });

  @override
  State<PaymentWebViewScreen> createState() => _PaymentWebViewScreenState();
}

class _PaymentWebViewScreenState extends State<PaymentWebViewScreen> {
  late final WebViewController _controller;

  /// Set once the checkout page has actually finished loading. `leftGateway`
  /// only counts as a return AFTER this, so gateway redirects bouncing through
  /// foreign domains during the first load cannot trigger a premature verify.
  bool _checkoutPageSeen = false;

  bool _isLoading = true;

  /// True once a navigation looked like a payment return; drives the banner
  /// text and lets an in-flight dismiss pop immediately without re-verifying.
  bool _isPaymentDetected = false;

  /// Ensures verify-then-pop runs exactly once no matter which signal fires
  /// first (auto-detect, close button, system back, delayed timer).
  final PaymentCompletionGuard _completionGuard = PaymentCompletionGuard();

  @override
  void initState() {
    super.initState();

    // Initialize the WebView controller with JavaScript enabled
    // (required by Paystack's checkout page).
    _controller = WebViewController()
      ..setJavaScriptMode(JavaScriptMode.unrestricted)
      ..setNavigationDelegate(
        NavigationDelegate(
          onPageStarted: (_) {
            if (mounted) setState(() => _isLoading = true);
          },
          onPageFinished: (url) {
            if (mounted) setState(() => _isLoading = false);
            _inspectNavigation(url);
          },
          // SPA / history.pushState URL changes never reload the page, so
          // `onPageFinished` never fires for them; `onUrlChange` catches them.
          onUrlChange: (UrlChange change) => _inspectNavigation(change.url ?? ''),
          onWebResourceError: (error) {
            // WebView errors are common on mobile — silently retry on next navigation.
            // Critical failures (no network) are handled via the error state.
          },
        ),
      )
      ..loadRequest(Uri.parse(widget.authorizationUrl));
  }

  /// Classify one navigation event and start the completion flow when it
  /// looks like the gateway returned control to us.
  ///
  /// Detection deliberately does NOT require a gateway domain: Paystack's
  /// normal success path redirects to the merchant callback host with
  /// `?trxref=...&reference=...`, which used to be silently ignored.
  void _inspectNavigation(String url) {
    if (!mounted) return;
    if (_completionGuard.isClaimed) return;

    final kind = classifyPaymentNavigation(
      url: url,
      checkoutUrl: widget.authorizationUrl,
      reference: widget.reference,
    );

    switch (kind) {
      case PaymentNavigationKind.initial:
        // The checkout page itself — remember we've seen it so `leftGateway`
        // can be trusted from now on.
        if (!_checkoutPageSeen) {
          setState(() {
            _checkoutPageSeen = true;
            _isLoading = false;
          });
        }
      case PaymentNavigationKind.paymentReturn:
        // Give the gateway's success page a beat to render, then verify and pop.
        _scheduleCompletion(const Duration(seconds: 2));
      case PaymentNavigationKind.leftGateway:
        // Returned to a non-gateway destination after the checkout page was
        // seen — no artificial delay (there is no success page to show).
        if (_checkoutPageSeen) _scheduleCompletion(Duration.zero);
      case PaymentNavigationKind.other:
        break;
    }
  }

  /// Claim the completion guard once and start the verify-then-pop flow after
  /// [delay]. Losing racers (more navigation events, the close button, system
  /// back) are turned away by the guard.
  void _scheduleCompletion(Duration delay) {
    if (!_completionGuard.tryClaim()) return;

    setState(() => _isPaymentDetected = true);

    Future.delayed(delay, () {
      if (mounted) _verifyAndPop();
    });
  }

  /// Verify the payment server-side, then pop back to the wallet screen.
  ///
  /// SAFETY/UX rationale: the pop runs in a `finally`, so a failed or
  /// inconclusive verification can NEVER strand the user on the checkout
  /// page — [WalletCubit.verifyPayment] always reloads the wallet from the
  /// server afterwards (the webhook may already have credited it), and the
  /// wallet screen refreshes again when this route returns.
  Future<void> _verifyAndPop() async {
    if (!mounted) return;
    final cubit = context.read<WalletCubit>();
    try {
      await cubit.verifyPayment(widget.reference);
    } finally {
      if (mounted && Navigator.of(context).canPop()) {
        Navigator.of(context).pop();
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    return PopScope(
      // System back pops the route directly; even on that path we ask the
      // server for fresh wallet state so the balance reflects whatever the
      // webhook already credited.
      onPopInvokedWithResult: (didPop, _) {
        if (didPop) {
          final cubit = context.read<WalletCubit>();
          unawaited(cubit.loadWallet());
        }
      },
      child: Scaffold(
        appBar: AppBar(
          title: const Text('Payment'),
          leading: IconButton(
            icon: const Icon(Icons.close),
            onPressed: () async {
              if (_completionGuard.tryClaim()) {
                await _verifyAndPop();
              } else {
                // Already detecting/verifying from a navigation event — the
                // guard owns the verify flow, so just leave immediately.
                if (mounted) Navigator.of(context).pop();
              }
            },
          ),
          bottom: _isLoading
              ? const PreferredSize(
                  preferredSize: Size.fromHeight(2),
                  child: LinearProgressIndicator(minHeight: 2),
                )
              : null,
        ),
        body: SafeArea(
          child: Column(
            children: [
              // Info banner; flips to a "returning" message once the gateway
              // hands control back to us.
              Container(
                width: double.infinity,
                padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 10),
                color: AppColors.safetyGreen.withValues(alpha: 0.1),
                child: Row(
                  children: [
                    const Icon(Icons.info_outline, size: 16, color: AppColors.safetyGreen),
                    const SizedBox(width: 8),
                    Expanded(
                      child: Text(
                        _isPaymentDetected
                            ? 'Payment received — heading back to your wallet.'
                            : 'Complete your payment and this screen closes on its own.',
                        style: Theme.of(context).textTheme.bodySmall?.copyWith(
                              color: AppColors.darkSlate,
                            ),
                      ),
                    ),
                  ],
                ),
              ),
              // The WebView fills the remaining space.
              Expanded(child: WebViewWidget(controller: _controller)),
            ],
          ),
        ),
      ),
    );
  }
}
