/**
 * Payment Callback Tests — C-009 revision 2 / T-065.
 *
 * Covers the deterministic "checkout finished" signal the in-app WebView
 * needs:
 *   1. POST /v1/payments/initialize threads `callbackUrl` down to the gateway
 *      as `callback_url`, but ONLY for an absolute https URL. The REAL
 *      payment.service runs here (only the DB, wallet service, auth and
 *      global fetch are stubbed) so the https-only rule is exercised where it
 *      lives, not just at the route boundary.
 *   2. GET /v1/payments/callback is a public, inert HTML page: no auth, no DB
 *      access, always 200, and it never reflects query data back into the
 *      markup.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { Hono } from 'hono';

const hoisted = vi.hoisted(() => ({
  getWallet: vi.fn(),
  createWallet: vi.fn(),
  creditWallet: vi.fn(),
  insert: vi.fn(),
  values: vi.fn(),
  returning: vi.fn(),
  findFirst: vi.fn(),
  update: vi.fn(),
  transaction: vi.fn(),
  fetchCalls: [] as Array<{ url: string; body: Record<string, unknown> }>,
}));

vi.mock('../../env', () => ({
  env: {
    NODE_ENV: 'test',
    PAYSTACK_FALLBACK_EMAIL: 'support@safepass-tech.com',
  },
}));

// Only the chain initializePayment touches is stubbed; the route's page must
// never reach any of it, which the callback-page tests assert.
vi.mock('../../db', () => ({
  db: {
    insert: hoisted.insert,
    query: { payments: { findFirst: hoisted.findFirst } },
    update: hoisted.update,
    transaction: hoisted.transaction,
  },
}));

vi.mock('../../services/wallet.service', () => ({
  getWallet: hoisted.getWallet,
  createWallet: hoisted.createWallet,
  creditWallet: hoisted.creditWallet,
}));

// payment.routes.ts only needs the placeholder-domain constant; stubbing it
// keeps the real auth.service (Firebase admin init) out of this unit test.
vi.mock('../../services/auth.service', () => ({
  PLACEHOLDER_EMAIL_DOMAIN: '@user.safepass',
}));

// Stand-in for the JWT middleware: sets the same `user` context key the real
// one does, without needing a signed token.
vi.mock('../../middleware/auth', () => ({
  authMiddleware: async (
    c: { set: (key: string, value: unknown) => void },
    next: () => Promise<void>
  ) => {
    c.set('user', { sub: 'user-1', email: 'rider@example.com' });
    await next();
  },
}));

import { paymentRoutes } from '../payment.routes';

const app = new Hono();
app.route('/v1/payments', paymentRoutes);

const TEST_SECRET = 'sk_test_payment-callback-secret';

function initialize(body: Record<string, unknown>) {
  return app.request('/v1/payments/initialize', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  hoisted.fetchCalls.length = 0;
  process.env.PAYSTACK_SECRET_KEY = TEST_SECRET;

  hoisted.getWallet.mockResolvedValue({ id: 'wallet-1', balance: 0, currency: 'NGN' });
  hoisted.returning.mockResolvedValue([{ id: 'payment-1' }]);
  hoisted.values.mockReturnValue({ returning: hoisted.returning });
  hoisted.insert.mockReturnValue({ values: hoisted.values });

  // Gateway stub: records the JSON body it was handed and answers like a
  // successful Paystack transaction/initialize.
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      hoisted.fetchCalls.push({
        url: String(url),
        body: JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>,
      });
      return {
        json: async () => ({
          status: true,
          message: 'Authorization URL created',
          data: {
            authorization_url: 'https://checkout.paystack.com/abc123',
            reference: 'SP-TESTREF',
            access_code: 'abc123',
          },
        }),
      };
    })
  );
});

afterEach(() => {
  delete process.env.PAYSTACK_SECRET_KEY;
  vi.unstubAllGlobals();
});

describe('POST /v1/payments/initialize — callbackUrl handling', () => {
  it('forwards an https callbackUrl to the gateway as callback_url', async () => {
    const callbackUrl = 'https://api.safepass-tech.com/v1/payments/callback';

    const res = await initialize({ amount: 5000, callbackUrl });

    expect(res.status).toBe(201);
    const body = (await res.json()) as { authorizationUrl: string };
    expect(body.authorizationUrl).toBe('https://checkout.paystack.com/abc123');

    expect(hoisted.fetchCalls).toHaveLength(1);
    expect(hoisted.fetchCalls[0].url).toContain('/transaction/initialize');
    expect(hoisted.fetchCalls[0].body.callback_url).toBe(callbackUrl);
    // Naira → kobo conversion is unchanged by this revision.
    expect(hoisted.fetchCalls[0].body.amount).toBe(500_000);
  });

  it('omits callback_url for a plain-http callbackUrl (local dev / emulator)', async () => {
    const res = await initialize({
      amount: 5000,
      callbackUrl: 'http://10.0.2.2:3000/v1/payments/callback',
    });

    expect(res.status).toBe(201);
    expect(hoisted.fetchCalls).toHaveLength(1);
    // The field must be dropped entirely (not sent as null/empty): Paystack
    // rejects a non-HTTPS callback and would fail the whole checkout.
    expect('callback_url' in hoisted.fetchCalls[0].body).toBe(false);
  });

  it('omits callback_url when no callbackUrl is supplied', async () => {
    const res = await initialize({ amount: 5000 });

    expect(res.status).toBe(201);
    expect(hoisted.fetchCalls).toHaveLength(1);
    expect('callback_url' in hoisted.fetchCalls[0].body).toBe(false);
  });

  it('rejects a callbackUrl that is not an absolute URL (400, gateway untouched)', async () => {
    const res = await initialize({ amount: 5000, callbackUrl: 'not-a-url' });

    expect(res.status).toBe(400);
    expect(hoisted.fetchCalls).toHaveLength(0);
  });
});

describe('GET /v1/payments/callback — public gateway return page', () => {
  it('renders the return page without auth and without touching the database', async () => {
    const res = await app.request('/v1/payments/callback?trxref=SP-TESTREF&reference=SP-TESTREF');

    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('text/html');

    const html = await res.text();
    expect(html).toContain('Payment in progress');
    expect(html).toContain('SafePass');

    // Inert by contract: no crediting path may run from a public GET.
    expect(hoisted.insert).not.toHaveBeenCalled();
    expect(hoisted.findFirst).not.toHaveBeenCalled();
    expect(hoisted.update).not.toHaveBeenCalled();
    expect(hoisted.transaction).not.toHaveBeenCalled();
    expect(hoisted.fetchCalls).toHaveLength(0);
  });

  it('never claims the payment succeeded (the gateway bounces here on cancel too)', async () => {
    const res = await app.request('/v1/payments/callback?trxref=SP-TESTREF');

    expect(res.status).toBe(200);
    const html = await res.text();
    // Neutral wording only: "in progress" / "confirming", never a success or
    // money-received claim that a cancelled checkout would contradict.
    expect(html).not.toMatch(/payment received/i);
    expect(html).not.toMatch(/top-up (was|is) successful/i);
    expect(html).not.toMatch(/money has/i);
    expect(html).not.toMatch(/thanks/i);
  });

  it('renders with an empty or malformed query string', async () => {
    const empty = await app.request('/v1/payments/callback');
    expect(empty.status).toBe(200);

    const malformed = await app.request('/v1/payments/callback?&&trxref=%ZZ&reference=');
    expect(malformed.status).toBe(200);
    expect(await malformed.text()).toContain('Payment in progress');
  });

  it('never reflects query values into the markup (no reflected XSS)', async () => {
    const payload = '<script>alert(1)</script>';
    const res = await app.request(
      `/v1/payments/callback?trxref=${encodeURIComponent(payload)}&reference=${encodeURIComponent('"><img src=x onerror=alert(1)>')}`
    );

    expect(res.status).toBe(200);
    const html = await res.text();
    expect(html).not.toContain('<script>alert(1)</script>');
    expect(html).not.toContain('onerror=');
  });
});
