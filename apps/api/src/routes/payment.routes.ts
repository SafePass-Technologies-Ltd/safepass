/**
 * Payment Routes — wallet funding and payment verification.
 *
 * /v1/payments           — User-facing payment operations
 */
import { Hono } from 'hono';
import { zValidator } from '@hono/zod-validator';
import { z } from 'zod';
import { authMiddleware } from '../middleware/auth';
import { env } from '../env';
import {
  initializePayment,
  verifyPayment,
  handlePaystackWebhook,
  verifyPaystackWebhookSignature,
} from '../services/payment.service';
import { PLACEHOLDER_EMAIL_DOMAIN } from '../services/auth.service';

/**
 * Loose but sufficient check -- Paystack itself does the strict validation.
 * Also rejects auth.service.ts's generated phone-auth placeholder
 * (`phone_<uid>@user.safepass`): it's syntactically well-formed so
 * z.string().email() alone would accept it, but Paystack rejects it
 * ("Invalid Email Address Passed") since `user.safepass` isn't a real,
 * resolvable domain -- so it must be treated as "no usable email" here too.
 */
const isValidEmail = (value: string | undefined | null): value is string =>
  !!value &&
  z.string().email().safeParse(value).success &&
  !value.endsWith(PLACEHOLDER_EMAIL_DOMAIN);

const paymentRoutes = new Hono();

/**
 * POST /v1/payments/initialize
 * Initialize a wallet top-up payment.
 * Returns a Paystack authorization URL for the checkout page.
 */
paymentRoutes.post(
  '/initialize',
  authMiddleware,
  zValidator(
    'json',
    z.object({
      amount: z.number().min(2000, 'Minimum top-up is ₦2,000'),
      email: z.string().email().optional(),
      gateway: z.enum(['paystack', 'flutterwave']).optional().default('paystack'),
      // C-009 revision 2: the in-app checkout WebView's return URL. Only a
      // well-formed absolute URL is accepted here; the https-only rule (plain
      // http values are dropped rather than sent to the gateway) lives in
      // payment.service.ts's paystackInitialize.
      callbackUrl: z.string().url('callbackUrl must be an absolute URL').optional(),
    })
  ),
  async (c) => {
    const user = c.get('user') as { sub: string; email: string };
    const { amount, email, gateway, callbackUrl } = c.req.valid('json');

    // Phone-signup users have no email on file (user.email is empty/absent),
    // and Paystack rejects transactions outright without one ("Invalid
    // Email Address Passed"). Fall back to a placeholder address in that
    // case -- see PAYSTACK_FALLBACK_EMAIL in env.ts for how to change it.
    const paystackEmail = isValidEmail(email)
      ? email
      : isValidEmail(user.email)
        ? user.email
        : env.PAYSTACK_FALLBACK_EMAIL;

    try {
      const result = await initializePayment({
        userId: user.sub,
        amount,
        email: paystackEmail,
        gateway,
        callbackUrl,
      });

      return c.json(
        {
          paymentId: result.paymentId,
          authorizationUrl: result.authorizationUrl,
          reference: result.reference,
        },
        201
      );
    } catch (err: unknown) {
      if (err instanceof Error) {
        return c.json(
          { error: { code: 500, message: err.message } },
          500
        );
      }
      throw err;
    }
  }
);

// ────────────────────────────────────────────────────────────
// Public gateway return page (C-009 revision 2)
// ────────────────────────────────────────────────────────────
//
// The in-app checkout WebView sends this URL to Paystack as the transaction
// `callback_url`, so after a payment attempt the WebView always lands on a
// URL the app recognises (Paystack appends `?trxref=…&reference=…`) and can
// verify the charge and dismiss the sheet.
//
// The gateway redirects here on abandon and on cancel as well as success, so
// the copy is deliberately neutral: it says the payment is being confirmed,
// never that it succeeded or that money arrived.
//
// SAFETY: this page is deliberately inert. It performs NO verification, NO
// crediting and NO database work — crediting stays on the signed webhook
// (POST /v1/payments/webhook) and on POST /v1/payments/verify, both of which
// confirm the charge with the gateway first. Anyone can hit this public URL,
// so it must never be able to move money. It also renders with an empty,
// malformed or hostile query string: nothing from the request is echoed into
// the markup, so there is no reflected-XSS surface.

// Tokenized palette from docs/SafePass/branding.md:
//   primary #0EA5E9 · success #0D904F · ink/text #1E293B
//   surface #F8FAFC · border #E2E8F0
const RETURN_PAGE_STYLES = `
  body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
         background: #F8FAFC; color: #1E293B; margin: 0; min-height: 100vh;
         display: flex; align-items: center; justify-content: center; padding: 24px; }
  .card { max-width: 420px; width: 100%; background: #FFFFFF; border: 1px solid #E2E8F0;
          border-radius: 16px; padding: 32px 28px; box-shadow: 0 10px 40px rgba(15,23,42,0.08); text-align: center; }
  .logo { display: inline-flex; align-items: center; gap: 8px; font-size: 20px; font-weight: 700;
          color: #0EA5E9; margin-bottom: 12px; }
  .mark { display: inline-flex; align-items: center; justify-content: center; width: 56px; height: 56px;
          border-radius: 999px; background: rgba(14,165,233,0.12); margin-bottom: 8px; }
  h1 { font-size: 20px; margin: 4px 0 8px; color: #1E293B; }
  p { font-size: 14px; line-height: 1.6; color: rgba(30,41,59,0.75); margin: 0 0 12px; }
  .hint { font-size: 13px; color: rgba(30,41,59,0.55); margin: 0; }
`;

// Inline SVG rather than an emoji glyph, tinted with the primary token. The
// page is a neutral "we're handing you back" screen: Paystack redirects here
// on abandon and cancel as well as success, so nothing here may imply the
// charge worked. The heading carries the meaning on its own, never colour.
const CLOCK_ICON = `<svg width="28" height="28" viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="12" cy="12" r="9" stroke="#0EA5E9" stroke-width="2"/><path d="M12 7.5v5l3.2 2" stroke="#0EA5E9" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const SHIELD_MARK = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 2 4 5v6c0 5.25 3.4 10.15 8 11 4.6-.85 8-5.75 8-11V5l-8-3Z" fill="#0EA5E9"/><path d="m9 11.5 2 2 4-4.5" stroke="#FFFFFF" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" fill="none"/></svg>`;

// Static by construction — no request data is interpolated, so the same string
// is safe for every caller and can be built once at module load.
const CALLBACK_PAGE_HTML = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <meta name="robots" content="noindex" />
  <title>Returning to SafePass</title>
  <style>${RETURN_PAGE_STYLES}</style>
</head>
<body>
  <div class="card">
    <div class="logo">${SHIELD_MARK}<span>SafePass</span></div>
    <div class="mark">${CLOCK_ICON}</div>
    <h1>Payment in progress</h1>
    <p>We're confirming your payment now. The result will show in the SafePass app in a moment.</p>
    <p class="hint">You can close this page and go back to SafePass.</p>
  </div>
</body>
</html>`;

// No auth middleware and no zValidator: the gateway appends arbitrary query
// parameters and the page must always render, for every caller.
/**
 * GET /v1/payments/callback
 * Public, unauthenticated HTML return page for the checkout WebView.
 */
paymentRoutes.get('/callback', (c) => c.html(CALLBACK_PAGE_HTML, 200));

/**
 * POST /v1/payments/verify
 * Verify a payment by gateway reference.
 * Called client-side after the user returns from the checkout page.
 */
paymentRoutes.post(
  '/verify',
  authMiddleware,
  zValidator(
    'json',
    z.object({
      reference: z.string().min(1, 'Payment reference is required'),
    })
  ),
  async (c) => {
    const { reference } = c.req.valid('json');

    try {
      const result = await verifyPayment(reference);
      return c.json(
        {
          status: 'success',
          payment: result.payment,
          walletCredited: result.walletCredited,
        },
        200
      );
    } catch (err: unknown) {
      if (err instanceof Error) {
        const code = (err as { statusCode?: number }).statusCode ?? 402;
        return c.json({ error: { code, message: err.message } }, code as 400 | 404 | 402);
      }
      throw err;
    }
  }
);

/**
 * POST /v1/payments/webhook
 * Paystack webhook endpoint (unauthenticated — validated by HMAC signature).
 *
 * SECURITY: the `x-paystack-signature` header MUST match an HMAC-SHA512 of
 * the raw request body computed with PAYSTACK_SECRET_KEY. Unverified
 * requests get 401 and are never processed (fail-closed — this endpoint
 * credits wallets, so a forged event that passes would mint money). The raw
 * body is read once as text and parsed here so the exact bytes the gateway
 * signed are the exact bytes we verify — never a re-serialized JSON object.
 */
paymentRoutes.post('/webhook', async (c) => {
  const rawBody = await c.req.text();
  const signature = c.req.header('x-paystack-signature');

  if (!verifyPaystackWebhookSignature(rawBody, signature)) {
    return c.json({ error: { code: 401, message: 'Invalid webhook signature' } }, 401);
  }

  let body: { event: string; data: { reference: string; status: string; amount: number } };
  try {
    body = JSON.parse(rawBody) as {
      event: string;
      data: { reference: string; status: string; amount: number };
    };
  } catch {
    return c.json({ status: 'ignored', reason: 'Invalid payload' }, 400);
  }

  const event = body.event;
  const data = body.data;

  if (!event || !data?.reference) {
    return c.json({ status: 'ignored', reason: 'Invalid payload' }, 400);
  }

  try {
    const result = await handlePaystackWebhook(event, data);
    return c.json({ status: result.processed ? 'ok' : 'error', message: result.message }, 200);
  } catch {
    return c.json({ status: 'error', message: 'Webhook processing failed' }, 500);
  }
});

export { paymentRoutes };
