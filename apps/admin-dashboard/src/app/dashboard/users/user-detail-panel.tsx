'use client';

/**
 * UserDetailPanel — the profile + emergency-contacts content of the admin
 * user detail page at /dashboard/users/[id] (FEAT-044, Screen 20 "User
 * detail"). Presentational only: fetching, loading/error states, and the
 * Suspend/Force Delete actions live in [id]/page.tsx.
 *
 * The emergency-contacts card deliberately mirrors the one on
 * trips/[id] (FEAT-043) so admins see the same contact layout everywhere.
 */

import { Mail, MessageCircle, PhoneCall, Users } from 'lucide-react';
import { displayValue, formatJoinedDate, roleLabel, telHref } from './user-detail';

/** Shape returned by GET /v1/admin/users/:id → emergencyContacts. */
export interface EmergencyContact {
  name: string;
  relationship?: string;
  phone: string;
  phoneWhatsappEnabled?: boolean;
  email?: string;
}

/** Fields of the GET /v1/admin/users/:id response that this panel renders. */
export interface UserDetailPanelProps {
  detail: {
    fullName: string | null;
    email: string | null;
    phone: string | null;
    role: string;
    isActive: boolean;
    createdAt: string;
    deletedAt?: string | null;
    emergencyContacts?: EmergencyContact[] | null;
  };
}

/** One label/value row in the profile list. */
function DetailField({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex justify-between gap-4">
      <dt className="text-slate-500">{label}</dt>
      <dd className="text-right font-medium text-slate-700">{children}</dd>
    </div>
  );
}

export function UserDetailPanel({ detail }: UserDetailPanelProps) {
  const contacts = detail.emergencyContacts ?? [];

  return (
    <div className="grid gap-6 md:grid-cols-2">
      {/* Left column: profile */}
      <section aria-labelledby="user-info-heading">
        <p id="user-info-heading" className="mb-3 text-xs font-medium uppercase tracking-wider text-slate-400">
          User Information
        </p>
        <dl className="space-y-2 text-sm">
          <DetailField label="Full name">{displayValue(detail.fullName)}</DetailField>
          <DetailField label="Phone">
            {detail.phone ? (
              <a href={telHref(detail.phone)} className="text-primary hover:underline">
                {displayValue(detail.phone)}
              </a>
            ) : (
              displayValue(detail.phone)
            )}
          </DetailField>
          <DetailField label="Email">
            {detail.email ? (
              <a href={`mailto:${detail.email}`} className="text-primary hover:underline">
                {displayValue(detail.email)}
              </a>
            ) : (
              displayValue(detail.email)
            )}
          </DetailField>
          <DetailField label="Role">
            <span className="capitalize">{roleLabel(detail.role)}</span>
          </DetailField>
          <DetailField label="Status">
            <span
              className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${
                detail.isActive ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-600'
              }`}
            >
              {detail.isActive ? 'Active' : 'Suspended'}
            </span>
          </DetailField>
          <DetailField label="Joined">{formatJoinedDate(detail.createdAt)}</DetailField>
        </dl>
        {/* Screen 20 edge case: anonymized accounts show scrubbed fields ('—')
            plus an explicit deletion notice so the empty values read as intended. */}
        {detail.deletedAt && (
          <p className="mt-3 text-xs text-slate-500">
            Account deleted and anonymized on {formatJoinedDate(detail.deletedAt)}.
          </p>
        )}
      </section>

      {/* Right column: emergency contacts */}
      <section aria-labelledby="emergency-contacts-heading">
        <div className="mb-3 flex items-center gap-2">
          <Users className="h-4 w-4 text-slate-400" />
          <p id="emergency-contacts-heading" className="text-xs font-medium uppercase tracking-wider text-slate-400">
            Emergency Contacts
          </p>
        </div>
        {contacts.length === 0 ? (
          <p className="text-sm text-slate-400">No emergency contacts on file.</p>
        ) : (
          <ul className="space-y-3">
            {contacts.map((contact, i) => (
              <li
                key={i}
                className="flex items-center justify-between gap-3 rounded-lg border border-slate-100 bg-white px-3 py-2"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-slate-700">{contact.name}</p>
                  <p className="truncate text-xs text-slate-500">
                    {contact.relationship ? `${contact.relationship} · ` : ''}
                    {contact.phone}
                  </p>
                  {contact.email && (
                    <a
                      href={`mailto:${contact.email}`}
                      className="inline-flex items-center gap-1 truncate text-xs text-primary hover:underline"
                    >
                      <Mail className="h-3 w-3 shrink-0" />
                      {contact.email}
                    </a>
                  )}
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  {contact.phoneWhatsappEnabled && (
                    <span
                      title="WhatsApp available on this number"
                      className="inline-flex items-center gap-1 rounded-full bg-green-100 px-2 py-0.5 text-xs font-medium text-green-700"
                    >
                      <MessageCircle className="h-3 w-3" />
                      WhatsApp
                    </span>
                  )}
                  {/* Quick-call action, same as the trip detail contact card. */}
                  <a
                    href={telHref(contact.phone)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-50"
                  >
                    <PhoneCall className="h-3.5 w-3.5" />
                    Call
                  </a>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
