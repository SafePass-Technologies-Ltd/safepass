/// Privacy Policy link — shared entry point for opening the policy.
///
/// Every screen that references the Privacy Policy (onboarding consent,
/// Profile & Settings) opens it through [openPrivacyPolicy] so the URL and
/// the failure feedback stay consistent.
library;

import 'package:flutter/material.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../app/theme.dart';

/// Canonical Privacy Policy URL — do not inline elsewhere.
const String kPrivacyPolicyUrl = 'https://www.safepass-tech.com/privacy';

/// Opens the Privacy Policy in the device browser.
///
/// Uses [LaunchMode.externalApplication] so the policy renders outside the
/// app (a legal document reads better full-page, and it keeps the WebView
/// stack free for payment checkout). If no handler can open the URL, shows
/// a snackbar explaining the failure instead of failing silently.
///
/// Safe to call without awaiting; the snackbar is guarded by
/// [BuildContext.mounted] because the launch is async.
Future<void> openPrivacyPolicy(BuildContext context) async {
  final uri = Uri.parse(kPrivacyPolicyUrl);
  try {
    final opened = await launchUrl(uri, mode: LaunchMode.externalApplication);
    if (opened) return;
  } catch (_) {
    // Fall through to the error snackbar below — a missing browser or a
    // blocked URL should not crash the calling screen.
  }
  if (context.mounted) {
    ScaffoldMessenger.of(context).showSnackBar(
      const SnackBar(
        content: Text(
          "Couldn't open the Privacy Policy. Check that you have a browser "
          'installed and try again.',
        ),
        backgroundColor: AppColors.emergencyRed,
      ),
    );
  }
}
