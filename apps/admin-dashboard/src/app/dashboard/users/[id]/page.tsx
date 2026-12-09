'use client';

/**
 * Admin user detail page — /dashboard/users/[id] (FEAT-044, Screen 20).
 *
 * Replaces the expanded-row panel from the user list: the list table now
 * navigates here, and this page fetches GET /v1/admin/users/:id (Frozen,
 * admin+) on mount and shows profile + emergency contacts (UserDetailPanel)
 * plus an Account actions card with Suspend/Activate, the deletion-request
 * note, and the super_admin-only Force Delete flow.
 */

import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { RotateCcw, Trash2, UserCheck, UserX } from 'lucide-react';
import { apiClient } from '@/lib/api-client';
import { suspendUser } from '../user-actions';
import { UserDetailPanel } from '../user-detail-panel';
import type { EmergencyContact } from '../user-detail-panel';
import { UserDetailHeader } from '../user-detail-header';

interface DeletionRequestSummary {
  id: string;
  status: 'pending' | 'cancelled' | 'legal_hold' | 'completed' | 'force_deleted';
  scheduledFor: string;
}

/** Fields of the GET /v1/admin/users/:id response this page renders. */
interface AdminUserDetail {
  id: string;
  fullName: string | null;
  email: string | null;
  phone: string | null;
  role: string;
  isActive: boolean;
  createdAt: string;
  deletedAt?: string | null;
  emergencyContacts?: EmergencyContact[] | null;
  deletionRequest?: DeletionRequestSummary | null;
}

type InFlightAction = 'suspend' | 'force_delete' | null;

/**
 * Deletion Status Note (screens.md Screen 15 semantics, carried over from the
 * old expanded row): pending/legal_hold link into the Account Deletions
 * queue; completed/force_deleted read as done; anything else (incl. no
 * request at all) shows the neutral empty line.
 */
function DeletionRequestNote({ request }: { request?: DeletionRequestSummary | null }) {
  if (!request || request.status === 'cancelled') {
    return <p className="text-sm text-slate-400">No account deletion request on file.</p>;
  }
  if (request.status === 'pending' || request.status === 'legal_hold') {
    return (
      <p className="text-sm text-slate-600">
        {request.status === 'pending'
          ? `Account scheduled for deletion on ${new Date(request.scheduledFor).toLocaleDateString()}`
          : 'Deletion on hold — see Legal Hold Queue'}{' '}
        <a href="/dashboard/account-deletions" className="text-primary underline">
          View in Account Deletions
        </a>
      </p>
    );
  }
  return (
    <p className="text-sm text-slate-500">
      Account deleted {request.status === 'force_deleted' ? '(force-deleted by an admin)' : ''}
    </p>
  );
}

export default function UserDetailPage() {
  const params = useParams<{ id: string }>();
  const userId = typeof params.id === 'string' ? params.id : '';

  const [detail, setDetail] = useState<AdminUserDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [currentRole, setCurrentRole] = useState<string | null>(null);
  const [pendingAction, setPendingAction] = useState<InFlightAction>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [forceDeleteOpen, setForceDeleteOpen] = useState(false);
  const [forceDeleteReason, setForceDeleteReason] = useState('');

  const isSuperAdmin = currentRole === 'super_admin';

  const fetchUser = useCallback(async () => {
    if (!userId) return;
    setLoading(true);
    setError(null);
    try {
      const data = await apiClient<AdminUserDetail>(`/v1/admin/users/${userId}`);
      setDetail(data);
    } catch {
      setError('Failed to load this user.');
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    fetchUser();
  }, [fetchUser]);

  // The Force Delete action is super_admin-only, so we need the viewer's role.
  useEffect(() => {
    apiClient<{ role: string }>('/v1/users/me')
      .then((data) => setCurrentRole(data.role))
      .catch(() => setCurrentRole(null));
  }, []);

  async function toggleSuspend() {
    if (!detail) return;
    setPendingAction('suspend');
    setActionError(null);
    try {
      await suspendUser(detail.id, !detail.isActive);
      setDetail((prev) => (prev ? { ...prev, isActive: !prev.isActive } : prev));
    } catch {
      setActionError('Failed to update user status.');
    } finally {
      setPendingAction(null);
    }
  }

  async function confirmForceDelete() {
    if (!detail) return;
    const trimmed = forceDeleteReason.trim();
    if (!trimmed) return;

    setPendingAction('force_delete');
    setActionError(null);
    try {
      await apiClient(`/v1/admin/users/${detail.id}/force-delete`, {
        method: 'POST',
        body: { reason: trimmed },
      });
      setForceDeleteOpen(false);
      setForceDeleteReason('');
      // Reload the account so the page reflects the deletion (anonymized
      // fields, updated deletion-request status).
      await fetchUser();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to force-delete account.');
    } finally {
      setPendingAction(null);
    }
  }

  const deletionRequest = detail?.deletionRequest;
  // Force-deleted accounts are anonymized: nothing left to suspend, activate,
  // or force-delete again (QA F-2).
  const isDeleted = !!detail?.deletedAt;
  // Same gating as the old expanded row: no Force Delete on already-deleted
  // (anonymized) accounts or ones whose deletion has been carried out.
  const canForceDelete =
    isSuperAdmin &&
    !!detail &&
    !isDeleted &&
    deletionRequest?.status !== 'completed' &&
    deletionRequest?.status !== 'force_deleted';

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      {loading ? (
        <div className="flex items-center justify-center py-16">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
        </div>
      ) : error || !detail ? (
        <div className="flex flex-col items-center justify-center gap-3 py-16 text-center">
          <p className="text-sm text-red-700">{error ?? 'Failed to load this user.'}</p>
          <button
            onClick={fetchUser}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-600 transition-colors hover:bg-slate-50"
          >
            <RotateCcw className="h-4 w-4" /> Retry
          </button>
        </div>
      ) : (
        <>
          <UserDetailHeader
            userId={detail.id}
            fullName={detail.fullName}
            role={detail.role}
            isActive={detail.isActive}
          />

          <UserDetailPanel detail={detail} />

          <section
            aria-labelledby="account-actions-heading"
            className="rounded-xl border border-slate-200 bg-white p-6"
          >
            <h2
              id="account-actions-heading"
              className="mb-4 text-xs font-medium uppercase tracking-wider text-slate-400"
            >
              Account actions
            </h2>

            <div className="flex flex-wrap items-center gap-3">
              {isDeleted ? (
                /* QA F-2: a force-deleted account cannot be reactivated —
                   replace the Suspend/Activate control with a tombstone note. */
                <p className="text-sm text-slate-400">
                  Account deleted — no further actions available.
                </p>
              ) : (
                <button
                  onClick={toggleSuspend}
                  disabled={pendingAction === 'suspend'}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-sm font-medium transition-colors disabled:opacity-50 ${
                    detail.isActive
                      ? 'border-red-200 text-red-600 hover:bg-red-50'
                      : 'border-green-200 text-green-700 hover:bg-green-50'
                  }`}
                >
                  {detail.isActive ? (
                    <>
                      <UserX className="h-4 w-4" /> Suspend account
                    </>
                  ) : (
                    <>
                      <UserCheck className="h-4 w-4" /> Activate account
                    </>
                  )}
                </button>
              )}

              {canForceDelete && (
                <button
                  onClick={() => {
                    setForceDeleteReason('');
                    setForceDeleteOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 px-3 py-1.5 text-sm font-medium text-red-600 transition-colors hover:bg-red-50"
                >
                  <Trash2 className="h-4 w-4" /> Force delete account
                </button>
              )}
            </div>

            {actionError && (
              <p className="mt-3 text-sm text-red-700">{actionError}</p>
            )}

            {/* FEAT-004/FEAT-048: Deletion Status Note (screens.md Screen 15). */}
            <div className="mt-4 border-t border-slate-100 pt-4">
              <DeletionRequestNote request={deletionRequest} />
            </div>
          </section>
        </>
      )}

      {forceDeleteOpen && detail && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-md rounded-xl bg-white p-6 shadow-xl">
            <h2 className="text-lg font-semibold text-slate-dark">Force delete account</h2>
            <p className="mt-1 text-sm text-slate-500">
              This immediately deletes {detail.fullName ?? 'this user'}&rsquo;s account,
              bypassing the 14-day cooling-off period. Blocked by an open legal hold unless already
              overridden. This action is logged with your name, reason, and timestamp.
            </p>
            <textarea
              value={forceDeleteReason}
              onChange={(e) => setForceDeleteReason(e.target.value)}
              placeholder="Justification reason (required)"
              rows={4}
              className="mt-4 w-full rounded-lg border border-slate-200 p-3 text-sm focus:border-primary focus:outline-none"
            />
            <div className="mt-4 flex justify-end gap-2">
              <button
                onClick={() => setForceDeleteOpen(false)}
                disabled={pendingAction === 'force_delete'}
                className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                onClick={confirmForceDelete}
                disabled={pendingAction === 'force_delete' || !forceDeleteReason.trim()}
                className="rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-50"
              >
                {pendingAction === 'force_delete' ? 'Deleting...' : 'Force delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
