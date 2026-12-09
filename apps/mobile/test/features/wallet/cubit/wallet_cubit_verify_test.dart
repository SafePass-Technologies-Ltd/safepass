/// Tests for `WalletCubit.verifyPayment` — the settlement-lag retry policy and
/// the always-reload guarantee.
///
/// Contract context (CONTRACTS.md):
///   * `POST /v1/payments/verify` answers 200 `{ status, payment, walletCredited }`
///     when settled, or `402 { error: { message } }` when the gateway has not
///     settled the charge yet.
///   * `GET /v1/wallets/me/transactions` returns `{ wallet, transactions }`.
///
/// The bug this locks in: a failed/402 verify used to be swallowed WITHOUT
/// reloading the wallet, so the balance never updated even when the Paystack
/// webhook had already credited it.
library;

import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:safepass_mobile/core/api/api_client.dart';
import 'package:safepass_mobile/features/wallet/cubit/wallet_cubit.dart';

import '../../../helpers/api_test_helpers.dart';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  late ScriptedAdapter adapter;
  late Dio dio;

  // Non-zero but instant backoff so retry counts stay observable in fast tests.
  final tinyRetries = List.filled(3, const Duration(milliseconds: 1));

  setUp(() async {
    final storage = installMemorySecureStorage({
      'access_token': 'test-access',
      'refresh_token': 'test-refresh',
    });
    ApiClient.instance.initialize(
      baseUrl: 'http://api.test.local',
      secureStorage: storage,
    );
    dio = ApiClient.instance.dio;
  });

  /// A scripted adapter for the wallet endpoints. [verifyResponse] is invoked
  /// once per attempt — `ResponseBody` streams are single-use, so each verify
  /// call must get a fresh body.
  ScriptedAdapter walletStub({
    required ResponseBody Function() verifyResponse,
  }) {
    return ScriptedAdapter((options) async {
      if (options.uri.path.endsWith('/v1/payments/verify')) {
        return verifyResponse();
      }
      if (options.uri.path.endsWith('/v1/wallets/me/transactions')) {
        return respondJson(
          200,
          body: {
            'wallet': {
              'id': 'w-1',
              'balance': 5000,
              'currency': 'NGN',
              'isActive': true,
            },
            'transactions': [
              {
                'id': 't-1',
                'transactionType': 'deposit',
                'amount': 5000,
                'balanceBefore': 0,
                'balanceAfter': 5000,
                'description': 'Wallet top-up',
                'status': 'completed',
                'createdAt': '2026-12-09T10:00:00.000Z',
              },
            ],
          },
        );
      }
      fail('unexpected request: ${options.method} ${options.uri.path}');
    });
  }

  int verifyAttempts(ScriptedAdapter a) =>
      a.requestLog
          .where((e) => e.startsWith('POST /v1/payments/verify'))
          .length;

  group('verifyPayment retry policy', () {
    test('settles on the first verify and reloads the wallet', () async {
      adapter = walletStub(
        verifyResponse:
            () => respondJson(
              200,
              body: {'status': 'success', 'walletCredited': true},
            ),
      );
      dio.httpClientAdapter = adapter;

      final cubit = WalletCubit(verifyRetryDelays: tinyRetries);
      await cubit.verifyPayment('REF-1');

      expect(verifyAttempts(adapter), 1);
      expect(cubit.state.status, WalletStatus.loaded);
      expect(cubit.state.wallet?.balance, 5000);
      expect(cubit.state.errorMessage, isNull);
    });

    test('retries a bounded number of times on 402 settlement lag', () async {
      var attempts = 0;
      adapter = ScriptedAdapter((options) async {
        if (options.uri.path.endsWith('/v1/payments/verify')) {
          attempts++;
          if (attempts <= 2) {
            // Gateway not settled yet for the first two attempts.
            return respondJson(
              402,
              body: {
                'error': {'code': 402, 'message': 'Payment not successful yet'},
              },
            );
          }
          return respondJson(200, body: {'status': 'success'});
        }
        if (options.uri.path.endsWith('/v1/wallets/me/transactions')) {
          return respondJson(
            200,
            body: {
              'wallet': {'id': 'w-1', 'balance': 2500, 'currency': 'NGN'},
              'transactions': [],
            },
          );
        }
        fail('unexpected request: ${options.method} ${options.uri.path}');
      });
      dio.httpClientAdapter = adapter;

      final cubit = WalletCubit(verifyRetryDelays: tinyRetries);
      await cubit.verifyPayment('REF-LAG');

      expect(verifyAttempts(adapter), 3); // 1 initial + 3 retries max
      expect(cubit.state.wallet?.balance, 2500);
      expect(cubit.state.errorMessage, isNull);
    });

    test('gives up after bounded retries but ALWAYS reloads the wallet '
        '(webhook may have credited it anyway)', () async {
      adapter = walletStub(
        verifyResponse:
            () => respondJson(
              402,
              body: {
                'error': {'code': 402, 'message': 'Payment not successful yet'},
              },
            ),
      );
      dio.httpClientAdapter = adapter;

      final cubit = WalletCubit(verifyRetryDelays: tinyRetries);
      await cubit.verifyPayment('REF-NEVER');

      // 1 initial attempt + 3 bounded retries.
      expect(verifyAttempts(adapter), 4);
      // The core fix: even an inconclusive verification refreshes the wallet
      // from the server instead of leaving a stale balance on screen.
      expect(cubit.state.wallet?.balance, 5000);
      // And the inconclusive verdict is still surfaced to the user (error
      // status + refreshed data renders as the normal view with a snackbar —
      // the full error screen only appears when the wallet itself is null).
      expect(cubit.state.status, WalletStatus.error);
      expect(cubit.state.errorMessage, 'Payment not successful yet');
    });

    test(
      'permanent 400 verdict is not retried, wallet still reloads',
      () async {
        adapter = walletStub(
          verifyResponse:
              () => respondJson(
                400,
                body: {
                  'error': {
                    'code': 400,
                    'message': 'Unknown payment reference',
                  },
                },
              ),
        );
        dio.httpClientAdapter = adapter;

        final cubit = WalletCubit(verifyRetryDelays: tinyRetries);
        await cubit.verifyPayment('REF-BAD');

        expect(verifyAttempts(adapter), 1);
        expect(cubit.state.wallet?.balance, 5000);
        expect(cubit.state.errorMessage, 'Unknown payment reference');
      },
    );

    test(
      'network failure during verify is retried, wallet still reloads',
      () async {
        adapter = ScriptedAdapter((options) async {
          if (options.uri.path.endsWith('/v1/payments/verify')) {
            throw networkError(options);
          }
          if (options.uri.path.endsWith('/v1/wallets/me/transactions')) {
            return respondJson(
              200,
              body: {
                'wallet': {'id': 'w-1', 'balance': 0, 'currency': 'NGN'},
                'transactions': [],
              },
            );
          }
          fail('unexpected request: ${options.method} ${options.uri.path}');
        });
        dio.httpClientAdapter = adapter;

        final cubit = WalletCubit(verifyRetryDelays: tinyRetries);
        await cubit.verifyPayment('REF-NET');

        expect(verifyAttempts(adapter), 4);
        expect(cubit.state.wallet, isNotNull);
        expect(cubit.state.errorMessage, isNotNull);
      },
    );
  });
}
