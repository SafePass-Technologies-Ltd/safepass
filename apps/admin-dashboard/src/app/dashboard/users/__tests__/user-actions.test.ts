/// Regression test for QA F-1: the suspend/activate PATCH body must be a
/// plain object. apiClient stringifies `body` itself, so a caller that
/// pre-stringifies sends a double-encoded body the API's Zod validator
/// rejects with 400. Mocks @/lib/api-client (resolved relatively — the repo
/// runs Vitest with no alias config) to inspect what actually crosses the
/// boundary.
import { describe, expect, it, vi, beforeEach } from 'vitest';

vi.mock('../../../../lib/api-client', () => ({
  apiClient: vi.fn(),
}));

import { apiClient } from '../../../../lib/api-client';
import { suspendPayload, suspendUser } from '../user-actions';

const apiClientMock = vi.mocked(apiClient);

beforeEach(() => {
  apiClientMock.mockReset();
  apiClientMock.mockResolvedValue(undefined);
});

describe('suspendPayload', () => {
  it('returns an object, never a pre-stringified body', () => {
    expect(suspendPayload(false)).toEqual({ isActive: false });
    expect(suspendPayload(true)).toEqual({ isActive: true });
    expect(typeof suspendPayload(false)).toBe('object');
  });
});

describe('suspendUser', () => {
  it('PATCHes the suspend endpoint with an object body (not JSON.stringify output)', async () => {
    await suspendUser('usr_123', false);
    expect(apiClientMock).toHaveBeenCalledOnce();
    expect(apiClientMock).toHaveBeenCalledWith('/v1/admin/users/usr_123/suspend', {
      method: 'PATCH',
      body: { isActive: false },
    });
  });

  it('sends isActive=true when activating', async () => {
    await suspendUser('usr_456', true);
    expect(apiClientMock).toHaveBeenCalledWith('/v1/admin/users/usr_456/suspend', {
      method: 'PATCH',
      body: { isActive: true },
    });
  });

  it('propagates API errors to the caller', async () => {
    apiClientMock.mockRejectedValueOnce(new Error('HTTP 409'));
    await expect(suspendUser('usr_789', false)).rejects.toThrow('HTTP 409');
  });
});
