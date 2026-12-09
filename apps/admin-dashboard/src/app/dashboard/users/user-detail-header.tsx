/**
 * UserDetailHeader — page header for the admin user detail page
 * (FEAT-044, Screen 20 "User detail", now a dedicated page at
 * /dashboard/users/[id] instead of an expanded table row).
 *
 * Purely presentational: no fetching, no navigation state — so it can be
 * smoke-tested with react-dom/server. The back link points at the user
 * list; everything below it describes the account being viewed.
 */

import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { roleLabel } from './user-detail';

export interface UserDetailHeaderProps {
  userId: string;
  fullName: string | null;
  role: string;
  isActive: boolean;
}

export function UserDetailHeader({ userId, fullName, role, isActive }: UserDetailHeaderProps) {
  // Screen 20 edge case: anonymized accounts have a scrubbed name — the
  // header still needs a readable title, so it falls back to "User".
  const displayName = fullName?.trim() || 'User';

  return (
    <header>
      <Link
        href="/dashboard/users"
        className="inline-flex items-center gap-1.5 text-sm text-slate-500 transition-colors hover:text-slate-700"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to users
      </Link>

      <div className="mt-3 flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-bold text-slate-dark">{displayName}</h1>
        <span className="inline-flex rounded-full bg-primary/10 px-2.5 py-0.5 text-xs font-medium capitalize text-primary">
          {roleLabel(role)}
        </span>
        <span
          className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${
            isActive ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-600'
          }`}
        >
          {isActive ? 'Active' : 'Suspended'}
        </span>
      </div>

      {/* Record identifier for support references — kept small/mono so it
          doesn't compete with the name. */}
      <p className="mt-1 font-mono text-xs text-slate-400">ID: {userId}</p>
    </header>
  );
}
