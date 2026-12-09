/**
 * Account action helpers shared by the admin user list (page.tsx) and the
 * user detail page ([id]/page.tsx) — FEAT-044.
 */

// Relative import (not the usual "@/lib/api-client"): the repo runs Vitest
// with no alias config, and a mocked relative specifier is what lets the
// regression test in __tests__/ intercept this module's apiClient import.
import { apiClient } from '../../../lib/api-client';

/** Request body for PATCH /v1/admin/users/:id/suspend (CONTRACTS.md, Frozen). */
export interface SuspendPayload {
  isActive: boolean;
}

/**
 * Pure body builder for the suspend/activate PATCH. apiClient stringifies
 * `body` itself, so callers must pass the plain object — pre-stringifying
 * here sent a double-encoded body (`"{\"isActive\":false}"`) and the API's
 * Zod validator rejected it with 400 (QA F-1).
 */
export function suspendPayload(isActive: boolean): SuspendPayload {
  return { isActive };
}

/**
 * Suspend (isActive=false) or activate (isActive=true) a user account.
 * Resolves on success; throws (ApiError) on failure for the caller to
 * surface.
 */
export async function suspendUser(userId: string, isActive: boolean): Promise<void> {
  await apiClient(`/v1/admin/users/${userId}/suspend`, {
    method: 'PATCH',
    body: suspendPayload(isActive),
  });
}
