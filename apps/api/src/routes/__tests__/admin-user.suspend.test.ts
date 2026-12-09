/**
 * Admin user suspension tests — F-2 (deleted accounts must not be resurrected).
 *
 * `PATCH /v1/admin/users/:id/suspend` toggles `isActive`. A deleted account is
 * an anonymized tombstone (`deletedAt` set, identity fields scrubbed), so
 * flipping its `isActive` flag would "reactivate" a row that no longer holds a
 * real person's data. The route must refuse that with 409 and leave the row
 * untouched; the normal suspend and activate paths must keep working.
 *
 * Only auth, the DB and the deletion service are stubbed. The route itself
 * runs for real.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { Hono } from 'hono';

const hoisted = vi.hoisted(() => ({
  findFirst: vi.fn(),
  update: vi.fn(),
  set: vi.fn(),
  where: vi.fn(),
  returning: vi.fn(),
}));

vi.mock('../../db', () => ({
  db: {
    query: { users: { findFirst: hoisted.findFirst } },
    update: hoisted.update,
  },
}));

vi.mock('../../services/account-deletion.service', () => ({
  forceDeleteUser: vi.fn(),
  getLatestDeletionRequest: vi.fn(),
}));

// The real JWT/role middleware needs signed tokens; these stand-ins set the
// same context keys and let every request through, so the route body is what
// is under test.
vi.mock('../../middleware/auth', () => ({
  authMiddleware: async (
    c: { set: (key: string, value: unknown) => void },
    next: () => Promise<void>
  ) => {
    c.set('user', { sub: 'admin-1', role: 'admin' });
    await next();
  },
  requireRole: () => async (_c: unknown, next: () => Promise<void>) => next(),
}));

import { adminUserRoutes } from '../admin-user.routes';

const app = new Hono();
app.route('/v1/admin/users', adminUserRoutes);

const ACTIVE_USER = {
  id: 'user-1',
  email: 'rider@example.com',
  fullName: 'Ada Obi',
  role: 'user',
  isActive: true,
  deletedAt: null,
  authProviderId: 'firebase-uid-1',
};

function suspend(id: string, isActive: boolean) {
  return app.request(`/v1/admin/users/${id}/suspend`, {
    method: 'PATCH',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ isActive }),
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  hoisted.returning.mockResolvedValue([ACTIVE_USER]);
  hoisted.where.mockReturnValue({ returning: hoisted.returning });
  hoisted.set.mockReturnValue({ where: hoisted.where });
  hoisted.update.mockReturnValue({ set: hoisted.set });
});

describe('PATCH /v1/admin/users/:id/suspend', () => {
  it('refuses a deleted (anonymized) account with 409 and writes nothing', async () => {
    hoisted.findFirst.mockResolvedValue({
      ...ACTIVE_USER,
      email: null,
      fullName: null,
      isActive: false,
      deletedAt: new Date('2026-01-01T00:00:00Z'),
    });

    const res = await suspend('user-1', true);

    expect(res.status).toBe(409);
    const body = (await res.json()) as { error: { code: number; message: string } };
    expect(body).toEqual({ error: { code: 409, message: 'Account is deleted' } });

    // No resurrection: the row is never written.
    expect(hoisted.update).not.toHaveBeenCalled();
  });

  it('suspends a live account (isActive: false)', async () => {
    hoisted.findFirst.mockResolvedValue(ACTIVE_USER);
    hoisted.returning.mockResolvedValue([{ ...ACTIVE_USER, isActive: false }]);

    const res = await suspend('user-1', false);

    expect(res.status).toBe(200);
    const body = (await res.json()) as { message: string; user: { isActive: boolean } };
    expect(body.message).toBe('User suspended');
    expect(body.user.isActive).toBe(false);
    expect(hoisted.set).toHaveBeenCalledWith(
      expect.objectContaining({ isActive: false })
    );
  });

  it('activates a live, previously suspended account (isActive: true)', async () => {
    hoisted.findFirst.mockResolvedValue({ ...ACTIVE_USER, isActive: false });

    const res = await suspend('user-1', true);

    expect(res.status).toBe(200);
    const body = (await res.json()) as { message: string };
    expect(body.message).toBe('User activated');
    expect(hoisted.set).toHaveBeenCalledWith(
      expect.objectContaining({ isActive: true })
    );
  });

  it('returns 404 for an unknown user', async () => {
    hoisted.findFirst.mockResolvedValue(undefined);

    const res = await suspend('missing-id', true);

    expect(res.status).toBe(404);
    const body = (await res.json()) as { error: { code: number } };
    expect(body.error.code).toBe(404);
    expect(hoisted.update).not.toHaveBeenCalled();
  });
});
