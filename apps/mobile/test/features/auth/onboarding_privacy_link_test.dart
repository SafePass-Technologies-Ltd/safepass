/// Widget tests for the Privacy Policy action on the onboarding screen.
///
/// FEAT requires a visible, tappable "Privacy Policy" action near the
/// Terms of Service consent card. The checkbox itself must not open the
/// link — only the dedicated button does.
library;

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:safepass_mobile/features/auth/screens/onboarding_screen.dart';

void main() {
  testWidgets('onboarding shows a tappable Privacy Policy action', (
    tester,
  ) async {
    await tester.pumpWidget(
      const MaterialApp(home: OnboardingScreen()),
    );
    // Let the _needsPhone future resolve (it fails fast without an
    // initialized Dio and is caught, defaulting to "phone needed").
    await tester.pumpAndSettle();

    // The action is a real tappable TextButton labelled "Privacy Policy",
    // not just the phrase inside the consent copy.
    expect(
      find.widgetWithText(TextButton, 'Privacy Policy'),
      findsOneWidget,
    );
  });

  testWidgets('tapping the Privacy Policy action leaves consent unchecked', (
    tester,
  ) async {
    await tester.pumpWidget(
      const MaterialApp(home: OnboardingScreen()),
    );
    await tester.pumpAndSettle();

    // The link lives inside the Terms of Service card but must not toggle
    // the consent checkbox — reading the policy is separate from accepting.
    final checkboxBefore = tester.widget<Checkbox>(
      find.byType(Checkbox).first,
    );
    expect(checkboxBefore.value, isFalse);

    await tester.tap(find.widgetWithText(TextButton, 'Privacy Policy'));
    await tester.pump();

    final checkboxAfter = tester.widget<Checkbox>(
      find.byType(Checkbox).first,
    );
    expect(checkboxAfter.value, isFalse);
  });
}
