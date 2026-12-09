# SafePass — API Contracts

## Purpose and source

This file freezes the API surface the SafePass team builds against. It was derived from the implemented backend (`apps/api/src/routes/`) and the canonical validation schemas in `@safepass/shared` (`packages/shared/src/schemas/`). Every endpoint listed is `Frozen`: a change after freeze is a change request, updating this file (revision) and re-dispatching the owning frontend and backend slices. The shared Zod schemas are the authoritative request/response shape source; this file states the surface and the highest-traffic contracts in detail.

## Conventions

- **Base path:** `https://api.safepass-tech.com` (dev: `http://localhost:3000`). All API routes live under `/v1`; a small set of public deep-link routes live at the root.
- **Auth:** `Authorization: Bearer <accessToken>` on authenticated routes. Access tokens are short-lived (15 min); `POST /v1/auth/refresh` issues a new pair. Exceptions: token-exchange, refresh, lead intake (service key), and the public root routes are unauthenticated.
- **Roles:** `user`, `admin`, `super_admin`, `monitoring_officer`, `corporate_admin`, `transport_partner`. Admin routes require an admin, super admin, or monitoring officer role as noted.
- **Error envelope:** every error response is `{ "error": { "code": <string|number>, "message": <string> } }`.
- **Rate limiting:** global 100 req/min per IP; `/v1/auth/*` 10 req/min per IP.
- **Money:** all amounts are in naira (NGN), stored as decimal values.
- **Enums:** trip status, incident type, marker type, verification status, severity, lead type/status, and all other enums are defined in `packages/shared/src/schemas/` and `apps/api/src/db/schema/enums.ts`.

## Contract inventory

### Public root routes (no `/v1`, unauthenticated)

| Method | Path | Contract | Purpose |
|---|---|---|---|
| GET | `/health` | Frozen | Health check |
| GET | `/health/ready` | H-001 | Readiness: process up **and** database reachable |
| GET | `/join/:token` | Frozen | Resolve an org invite token (deep link) |
| GET | `/verify/v/:token` | Frozen | Public vehicle QR verification |
| GET | `/.well-known/apple-app-site-association` | Frozen | iOS universal link file |
| GET | `/.well-known/assetlinks.json` | Frozen | Android app link file |

### v1 — user and public API

| Method | Path | Auth | Contract | Purpose |
|---|---|---|---|---|
| POST | `/v1/auth/token-exchange` | none | C-001 | Exchange sign-in token for a session |
| POST | `/v1/auth/refresh` | none | C-002 | Refresh access token |
| POST | `/v1/leads` | service key | C-003 | Marketing lead intake |
| GET | `/v1/users/me` | user | Frozen | Current profile |
| PATCH | `/v1/users/me` | user | Frozen | Update profile |
| GET | `/v1/users/me/emergency-contacts` | user | Frozen | List emergency contacts |
| PUT | `/v1/users/me/emergency-contacts` | user | Frozen | Replace emergency contacts |
| GET | `/v1/users/me/vehicles` | user | Frozen | List saved vehicles |
| POST | `/v1/users/me/vehicles` | user | Frozen | Add saved vehicle |
| PATCH | `/v1/users/me/vehicles/:vehicleId` | user | Frozen | Update saved vehicle |
| DELETE | `/v1/users/me/vehicles/:vehicleId` | user | Frozen | Delete saved vehicle |
| POST | `/v1/users/me/fcm-token` | user | Frozen | Register push token |
| DELETE | `/v1/users/me/fcm-token` | user | Frozen | Unregister push token |
| POST | `/v1/users/me/deletion-request` | user | Frozen | Request account deletion |
| GET | `/v1/users/me/deletion-request` | user | Frozen | Read deletion request |
| DELETE | `/v1/users/me/deletion-request` | user | Frozen | Cancel deletion request |
| POST | `/v1/trips/scheduled` | user | Frozen | Create scheduled journey |
| GET | `/v1/trips/scheduled` | user | Frozen | List scheduled journeys |
| PATCH | `/v1/trips/scheduled/:id` | user | Frozen | Update scheduled journey |
| DELETE | `/v1/trips/scheduled/:id` | user | Frozen | Cancel scheduled journey |
| POST | `/v1/trips` | user | C-004 | Create trip (draft) |
| POST | `/v1/trips/start` | user | C-005 | Start monitoring (charge or cover) |
| GET | `/v1/trips` | user | Frozen | List own trips |
| GET | `/v1/trips/destinations/recent` | user | Frozen | Recent destinations |
| GET | `/v1/trips/:tripId` | user | Frozen | Trip detail |
| GET | `/v1/trips/:tripId/summary` | user | Frozen | Trip summary stats |
| POST | `/v1/trips/:tripId/gps` | user | C-006 | Report GPS position |
| POST | `/v1/trips/:tripId/complete` | user | Frozen | Confirm safe arrival |
| POST | `/v1/trips/:tripId/cancel` | user | Frozen | Cancel trip |
| PATCH | `/v1/trips/:tripId/vehicle` | user | Frozen | Update draft vehicle fields |
| POST | `/v1/trips/:tripId/tag-invites` | user | Frozen | Tag an org member on the journey |
| POST | `/v1/trips/tag-invites/:inviteId/accept` | user | Frozen | Accept a tag invite |
| GET | `/v1/wallets/me` | user | C-008 | Own wallet balance |
| GET | `/v1/wallets/me/transactions` | user | C-008 | Own transaction history |
| POST | `/v1/payments/initialize` | user | C-009 | Initialize a wallet top-up |
| GET | `/v1/payments/callback` | none | Implemented | Gateway return page (public HTML) |
| POST | `/v1/payments/verify` | user | Frozen | Verify a payment reference |
| POST | `/v1/payments/webhook` | gateway | Frozen | Gateway charge callback |
| GET | `/v1/messages/conversations` | officer+ | Frozen | List conversations |
| GET | `/v1/messages/conversations/:tripId/messages` | officer+ | Frozen | Conversation thread |
| POST | `/v1/messages` | officer+ | C-012 | Send a journey-scoped message (officer/admin surface) |
| GET | `/v1/trips/:tripId/messages` | user/admin | Frozen | Trip message thread |
| POST | `/v1/trips/:tripId/messages` | user/admin | C-012 | Send trip message |
| POST | `/v1/trips/:tripId/messages/read` | user/admin | Frozen | Mark thread read |
| POST | `/v1/incidents` | user | C-013 | Report an incident |
| GET | `/v1/incidents` | user | Frozen | List own incident reports |
| GET | `/v1/incidents/nearby` | user | Frozen | Proximity incidents |
| GET | `/v1/markers/nearby` | user | C-014 | Markers near a point |
| POST | `/v1/markers/:id/interact` | user | C-014 | Act on a marker (confirm, dispute, reclassify) |
| GET | `/v1/markers/:id/interactions` | user | Frozen | Marker interaction history |
| POST | `/v1/organizations` | user | Frozen | Register an organization |
| GET | `/v1/organizations/:id` | member | Frozen | Org profile |
| PATCH | `/v1/organizations/:id` | member | Frozen | Update org profile |
| GET | `/v1/organizations/:id/staff` | member | Frozen | List org staff |
| POST | `/v1/organizations/:id/staff` | member | Frozen | Register a staff trip |
| DELETE | `/v1/organizations/:id/staff/:userId` | member | Frozen | Remove staff |
| GET | `/v1/organizations/:id/wallet` | member | Frozen | Org wallet |
| GET | `/v1/organizations/:id/wallet/transactions` | member | Frozen | Org wallet transactions |
| GET | `/v1/org/slots` | org admin | Frozen | List slots |
| POST | `/v1/org/slots` | org admin | Frozen | Create slot |
| POST | `/v1/org/slots/generate-token` | org admin | Frozen | Generate invite token |
| POST | `/v1/org/slots/bulk-generate-tokens` | org admin | Frozen | Bulk generate tokens |
| POST | `/v1/org/slots/bulk-export-csv` | org admin | Frozen | Export tokens CSV |
| DELETE | `/v1/org/slots/:slotId/member` | org admin | Frozen | Revoke member |
| POST | `/v1/org/join/resolve` | user | C-015 | Resolve invite token to org |
| POST | `/v1/org/join` | user | C-015 | Join org with token |
| GET | `/v1/org/membership` | user | Frozen | Read membership |
| DELETE | `/v1/org/membership` | user | Frozen | Leave org |
| GET | `/v1/org/subscription` | org admin | Frozen | Read subscription |
| GET | `/v1/org/subscription/price` | org admin | Frozen | Plan pricing |
| POST | `/v1/org/subscription/activate` | org admin | Frozen | Activate a plan |
| POST | `/v1/org/subscription/request` | org admin | Frozen | Request plan change |
| GET | `/v1/geocoding/reverse` | user | Frozen | Reverse geocode |
| GET | `/v1/geocoding/autocomplete` | user | Frozen | Place search |
| GET | `/v1/geocoding/place` | user | Frozen | Resolve a place |
| GET | `/v1/vehicles` | partner | Frozen | List fleet vehicles |
| POST | `/v1/vehicles` | partner | Frozen | Add vehicle |
| PATCH | `/v1/vehicles/:id` | partner | Frozen | Update vehicle |
| GET | `/v1/vehicles/:id` | partner | Frozen | Vehicle detail |
| POST | `/v1/vehicles/:id/qr` | partner | Frozen | Generate vehicle QR |
| DELETE | `/v1/vehicles/:id` | partner | Frozen | Remove vehicle |
| GET | `/v1/drivers` | partner | Frozen | List drivers |
| POST | `/v1/drivers` | partner | Frozen | Add driver |
| PATCH | `/v1/drivers/:id/vehicle` | partner | Frozen | Assign driver to vehicle |
| GET | `/v1/documents` | partner | Frozen | List documents |
| POST | `/v1/documents` | partner | Frozen | Upload document |
| DELETE | `/v1/documents/:id` | partner | Frozen | Delete document |
| POST | `/v1/emergency/trigger` | user | C-010 | Trigger emergency (panic) |
| POST | `/v1/emergency/:id/audio` | user | C-011 | Upload an audio chunk |
| POST | `/v1/emergency/:tripId/check-in` | user | Frozen | Emergency check-in response |
| GET | `/v1/emergency/alerts` | user | Frozen | Emergency alert state |
| POST | `/v1/role-upgrades/request` | user | Frozen | Request role upgrade |
| GET | `/v1/role-upgrades/mine` | user | Frozen | Read own upgrade requests |

### v1/admin — operations (role-gated)

| Method | Path | Auth | Contract | Purpose |
|---|---|---|---|---|
| GET | `/v1/admin/trips/active` | officer+ | Frozen | Live active trips |
| GET | `/v1/admin/trips/:tripId` | officer+ | Frozen | Admin trip detail |
| GET | `/v1/admin/trips/:tripId/route-history` | officer+ | Frozen | Sampled route history |
| PATCH | `/v1/admin/trips/:tripId/status` | officer+ | Frozen | Change trip status (complete = admin+) |
| GET | `/v1/admin/wallets/:ownerType/:ownerId` | admin+ | Frozen | Wallet by owner |
| GET | `/v1/admin/wallets/:walletId/transactions` | admin+ | Frozen | Wallet transactions |
| POST | `/v1/admin/wallets/:walletId/freeze` | admin+ | Frozen | Freeze or unfreeze wallet |
| GET | `/v1/admin/users` | admin+ | Frozen | Search users |
| GET | `/v1/admin/users/:id` | admin+ | Frozen | User detail |
| PATCH | `/v1/admin/users/:id/suspend` | admin+ | Frozen | Suspend or activate |
| POST | `/v1/admin/users/:id/force-delete` | super_admin | Frozen | Force delete (legal erasure) |
| GET | `/v1/admin/incidents` | officer+ | Frozen | Incident queue |
| GET | `/v1/admin/incidents/:id` | officer+ | Frozen | Incident detail |
| PATCH | `/v1/admin/incidents/:id/verify` | officer+ | Frozen | Verify or reject incident |
| DELETE | `/v1/admin/incidents/:id` | officer+ | Frozen | Delete incident |
| GET | `/v1/admin/markers` | officer+ | Frozen | Marker list |
| POST | `/v1/admin/markers` | officer+ | Frozen | Place marker |
| GET | `/v1/admin/markers/csv-template` | officer+ | Frozen | CSV import template |
| POST | `/v1/admin/markers/bulk-import` | officer+ | Frozen | Bulk import markers |
| GET | `/v1/admin/markers/:id` | officer+ | Frozen | Marker detail |
| PATCH | `/v1/admin/markers/:id` | officer+ | Frozen | Update marker |
| DELETE | `/v1/admin/markers/:id` | officer+ | Frozen | Remove marker |
| GET | `/v1/admin/organizations` | admin+ | Frozen | Organization list |
| PATCH | `/v1/admin/organizations/:id/verify` | admin+ | Frozen | Verify organization |
| GET | `/v1/admin/emergencies` | officer+ | Frozen | Emergency queue |
| GET | `/v1/admin/emergencies/:id` | officer+ | Frozen | Emergency detail |
| GET | `/v1/admin/emergencies/:id/audio/url` | officer+ | Frozen | Evidence playback URL |
| PATCH | `/v1/admin/emergencies/:id` | officer+ | Frozen | Resolve or update emergency |
| GET | `/v1/admin/escalations` | officer+ | Frozen | Escalation list |
| POST | `/v1/admin/escalations` | officer+ | Frozen | Create escalation |
| PATCH | `/v1/admin/escalations/:id` | officer+ | Frozen | Update escalation |
| GET | `/v1/admin/checkins` | officer+ | Frozen | Check-in list |
| POST | `/v1/admin/checkins` | officer+ | Frozen | Log check-in |
| PATCH | `/v1/admin/checkins/:id` | officer+ | Frozen | Update check-in |
| GET | `/v1/admin/messages/unread-count` | officer+ | Frozen | Unread message count |
| GET | `/v1/admin/role-upgrades` | admin+ | Frozen | Role upgrade queue |
| PATCH | `/v1/admin/role-upgrades/:id` | admin+ | Frozen | Approve or reject |
| GET | `/v1/admin/subscriptions` | admin+ | Frozen | Subscription requests |
| PATCH | `/v1/admin/subscriptions/:id/approve` | admin+ | Frozen | Approve subscription |
| PATCH | `/v1/admin/subscriptions/:id/reject` | admin+ | Frozen | Reject subscription |
| GET | `/v1/admin/account-deletions` | admin+ | Frozen | Deletion queue |
| POST | `/v1/admin/account-deletions/:id/override` | super_admin | Frozen | Override hold or force |
| GET | `/v1/admin/leads` | admin+ | Frozen | Marketing leads |
| PATCH | `/v1/admin/leads/:id` | admin+ | Frozen | Triage a lead |

`PATCH /v1/admin/users/:id/suspend` returns `409` (standard error envelope) when the account is deleted/anonymized (`deletedAt` set); a tombstoned account cannot be reactivated.

## Core contract details

### H-001 — GET /health/ready
Status: Frozen
Description: Readiness probe. Answers whether this task can actually reach PostgreSQL, not merely whether the process is alive. Added after the 2026-11-13 incident, when `GET /health` returned 200 for hours while every sign-in failed because the database instance no longer existed.
Auth: none. Subject to the global 100 req/min IP limiter.

Response 200 (database reachable):
```json
{ "status": "ready", "checks": { "database": { "ok": true, "latencyMs": 45 } } }
```
Response 503 (database unreachable or probe exceeded its 2s deadline):
```json
{ "status": "not_ready", "checks": { "database": { "ok": false, "error": "database_unreachable" } } }
```
Notes: `latencyMs` is an integer. `error` is a fixed token — SQLSTATE, host, user, and stack trace are written to a structured log line only and never returned. The probe is `SELECT 1` with a hard 2s deadline, so a hung pool reports not-ready rather than hanging.
`GET /health` is unchanged and remains the static liveness answer the ALB target group probes: pointing the target group at this endpoint would drain every task during a database fault, so that change is a separate, explicit decision (DELIVERY.md D-013 / T-044).

### C-001 — POST /v1/auth/token-exchange
Status: Frozen
Description: Exchange a sign-in provider token for a SafePass session.
Auth: none (rate-limited 10/min).

Request:
```json
{ "firebaseIdToken": "string" }
```
Response 200:
```json
{
  "accessToken": "string",
  "refreshToken": "string",
  "user": { "id": "string", "role": "string", "phone": "string|null", "fullName": "string" }
}
```
Errors: 401 (invalid sign-in token).

### C-002 — POST /v1/auth/refresh
Status: Frozen (revision 2)
Revision 2 note (2026-11-13): the previous text allowed only `401` and did not distinguish a dead session from a dead server. Every failure — including a database outage — was answered `401 "Invalid or expired refresh token"`, and the mobile client responds to any refresh failure by clearing stored tokens, which logged every user out during an infrastructure fault. Revision 2 splits the classes. Request and response shapes are unchanged from revision 1.

Description: Issue a new token pair from a valid refresh token.
Auth: none.

Request:
```json
{ "refreshToken": "string" }
```
Response 200: `{ "accessToken": "string", "refreshToken": "string" }`

Errors:
- `401` — **only** when the refresh token itself is unusable: bad signature, expired, or the user no longer exists / is inactive. The session is dead and the client must re-authenticate.
- `500` — infrastructure failure that says nothing about the session: database unreachable, signing secret unavailable, token decode failure caused by configuration. The session may still be valid.

Client contract (binding on every client):
- `401` ⇒ discard the stored session and send the user to sign in.
- `5xx` or a network failure ⇒ retry with backoff and **keep** the stored session. A 5xx is never evidence that the user is logged out.

Logging: failures are staged as `token_verify | user_lookup | token_issue` on one structured log line. The stage never appears in the response body.

### C-003 — POST /v1/leads
Status: Frozen
Description: Marketing lead intake from the landing site. Shape per `lead.schema.ts` in `@safepass/shared`.
Auth: service key (anonymous visitor).
Request: `LeadSubmission` per docs/SafePassLanding/schema.md (submissionId, leadType, sourcePage, submittedAt, contact and type-specific fields).
Response 201: `{ "id": "string", "submissionId": "string", "status": "received" }`
Errors: 400 (validation). A duplicate submissionId is not an error: the backend returns 200 with the already-received lead.
Note: the landing site never stores leads; this endpoint is the system of record.

### C-004 — POST /v1/trips
Status: Frozen
Description: Create a trip in draft state with the unified journey form data.
Auth: user.
Request:
```json
{
  "origin": { "name": "string", "lat": "number", "lng": "number" },
  "destination": { "name": "string", "lat": "number", "lng": "number" },
  "transportCompany": "string|null",
  "vehiclePlateNumber": "string|null",
  "vehicleDescription": "string|null",
  "scheduledDeparture": "date|null"
}
```
Response 201: `{ "id": "string", "status": "draft", "routePolyline": "string|null" }`
Errors: 400 (validation), 401.

### C-005 — POST /v1/trips/start
Status: Frozen
Description: Begin monitoring. Individual travellers are charged the monitoring fee from their wallet; active org members start covered.
Auth: user.
Request: `{ "tripId": "string" }`
Response 200: `{ "tripId": "string", "status": "active", "coveredByOrg": "boolean", "balanceAfter": "number|null" }`
Errors: 400, 402 (insufficient wallet balance), 409 (trip already started or another trip active).

### C-006 — POST /v1/trips/:tripId/gps
Status: Frozen
Description: Report a GPS position during an active trip. Writes the live-state entry and, on significant change, a sampled history point.
Auth: user (trip owner).
Request: `{ "latitude": "number", "longitude": "number", "speed": "number|null", "heading": "number|null", "recordedAt": "date" }`
Response 200: `{ "status": "ok" }`
Errors: 400, 404, 422 (trip not found, not owned, or not active).

### C-007 — POST /v1/trips/:tripId/complete · POST /v1/trips/:tripId/cancel
Status: Frozen
Description: End the trip. Completion writes the trip summary archive; both terminal states disable messaging.
Auth: user (trip owner).
Response 200: `{ "tripId": "string", "status": "completed|cancelled" }`
Errors: 409 (invalid state transition).

### C-008 — GET /v1/wallets/me · GET /v1/wallets/me/transactions
Status: Frozen
Description: Own wallet balance and transaction history.
Auth: user.
Response 200 (wallet): `{ "id": "string", "balance": "number", "currency": "NGN" }`
Response 200 (transactions): `{ "wallet": { "id": "string", "balance": "number" }, "transactions": [{ "id": "string", "transactionType": "string", "amount": "number", "balanceAfter": "number", "description": "string|null", "createdAt": "date" }] }`

### C-009 - POST /v1/payments/initialize
Status: Implemented (revision 2)
Description: Initialize a wallet top-up at the payment gateway and return the checkout redirect. Revision 2 adds the optional `callbackUrl` so the in-app checkout WebView has a deterministic return signal; the server forwards it to the gateway as `callback_url` only when it is an `https://` URL (plain-http/dev values are omitted so local test checkout keeps working).
Auth: user.
Request: `{ "amount": "number" (min 2000), "email": "string|null", "gateway": "paystack|flutterwave" (default paystack), "callbackUrl": "https://…/v1/payments/callback" (optional) }`
Response 201: `{ "paymentId": "string", "authorizationUrl": "string", "reference": "string" }`
Errors: 400 (amount below minimum / invalid callback URL), 500 (gateway error).

### Public payment return — GET /v1/payments/callback
Status: Implemented
Description: Unauthenticated HTML page the gateway redirects the checkout WebView to after a payment attempt (`?trxref=…&reference=…` appended by the gateway). It performs no crediting — verification stays on `POST /v1/payments/verify` and the signed webhook. The mobile WebView detects this path (or the echoed reference) and verifies/pops.
Auth: none.
Response 200: `text/html` confirmation page. Errors: none expected (always renders).

### C-010 — POST /v1/emergency/trigger
Status: Frozen
Description: Raise an emergency for a monitored trip (panic flow). Flags the trip emergency and broadcasts to officers.
Auth: user (trip owner).
Request: `{ "tripId": "string", "latitude": "number", "longitude": "number", "speed": "number|null" }`
Response 201: the emergency event row `{ "id": "string", "tripId": "string", "triggerType": "panic_button", "status": "active", "latitude": "number", "longitude": "number", ... }`
Errors: 403 (not the trip owner), 404 (trip not found), 422 (trip not active or delayed).

### C-011 — POST /v1/emergency/:id/audio
Status: Frozen
Description: Upload one finished audio chunk; appends to the emergency's recording URLs.
Auth: user (trip owner).
Request: multipart audio file.
Response 201: `{ "emergencyEventId": "string", "audioRecordingUrls": "string[]" }`
Errors: 403 (not the emergency owner), 404 (emergency not found).

### C-012 — POST /v1/messages · POST /v1/trips/:tripId/messages
Status: Frozen
Description: Send a message. The officer and admin surface uses `conversationId` (the trip id) and is restricted to officers and admins; the traveller sends through the trip-scoped route.
Auth: officer or admin for `POST /v1/messages`; trip owner for `POST /v1/trips/:tripId/messages`.
Request: `{ "conversationId": "string (uuid, equals tripId)", "content": "string" }`
Response 201: `{ "id": "string", "conversationId": "string", "content": "string", "senderRole": "string", "createdAt": "date" }`
Errors: 403 (non-officer on the admin surface), 404 (trip not found), 422 (trip ended).

### C-013 — POST /v1/incidents
Status: Frozen
Description: Report an incident. Enters the verification queue; never appears on the map unverified.
Auth: user.
Request:
```json
{
  "incidentType": "string",
  "location": { "lat": "number", "lng": "number" },
  "description": "string",
  "tripId": "string|null",
  "photoUrl": "string|null"
}
```
Response 201: `{ "id": "string", "verificationStatus": "unverified" }`
Errors: 400.

### C-014 — GET /v1/markers/nearby · POST /v1/markers/:id/interact
Status: Frozen
Description: Markers near a point for route alerts; user interactions that move verification state.
Auth: user.
Request (nearby, query params): `?latitude=<number>&longitude=<number>&radius=<meters>`
Request (interact): `{ "action": "confirm|dispute_not_there|reclassify_police|reclassify_suspicious" }`
Response 200 (nearby): `{ "markers": [{ "id", "markerType", "latitude", "longitude", "title", "severity", "verificationStatus" }] }`
Response 201 (interact): the interaction row `{ "id": "string", "markerId": "string", "userId": "string", "action": "string", "notes": "string|null", "createdAt": "date" }`

### C-015 — POST /v1/org/join/resolve · POST /v1/org/join
Status: Frozen
Description: Resolve an invite token to its org, then join with consent.
Auth: user.
Request (resolve): `{ "token": "string" }`
Request (join): `{ "token": "string" }`
Response 200 (resolve): `{ "data": { "orgId": "string", "orgName": "string", "orgType": "corporate|transport_partner" } }`
Response 200 (join): the membership record `{ "organization": { "id": "string", "name": "string", "type": "string" }, ... }`
Errors: 404 (invalid token), 410 (expired token), 409 (already in an org).

## Change process

A change to any Frozen contract is a change request: update this file to `Frozen (revision N)`, re-dispatch the owning backend and frontend slices, and re-verify. The shared Zod schemas in `@safepass/shared` must be updated in the same change.