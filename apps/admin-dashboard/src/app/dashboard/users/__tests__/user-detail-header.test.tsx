/// Render smoke test for UserDetailHeader (FEAT-044) via react-dom/server —
/// the app has no @testing-library/react, so this verifies the dedicated
/// user detail page's header (back link, name fallback, badges, record id)
/// by inspecting the static HTML.
import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { UserDetailHeader } from '../user-detail-header';

function renderHeader(props: Parameters<typeof UserDetailHeader>[0]) {
  return renderToStaticMarkup(createElement(UserDetailHeader, props));
}

const baseProps = {
  userId: 'usr_123',
  fullName: 'Amina Bello',
  role: 'user',
  isActive: true,
};

describe('UserDetailHeader', () => {
  it('renders the back link to the user list', () => {
    const html = renderHeader(baseProps);
    expect(html).toContain('Back to users');
    expect(html).toContain('href="/dashboard/users"');
  });

  it('renders the name, role badge, and status badge', () => {
    const html = renderHeader(baseProps);
    expect(html).toContain('Amina Bello');
    expect(html).toMatch(/Active|Suspended/);
    expect(html).not.toMatch(/super admin|monitoring officer/);
  });

  it('capitalizes multi-word role codes in the role badge', () => {
    const html = renderHeader({ ...baseProps, role: 'monitoring_officer' });
    expect(html).toContain('monitoring officer');
  });

  it('falls back to "User" when the name is missing (anonymized account)', () => {
    const html = renderHeader({ ...baseProps, fullName: null });
    expect(html).toContain('User');
    expect(html).not.toContain('undefined');
  });

  it('shows the record id in mono text', () => {
    const html = renderHeader(baseProps);
    expect(html).toContain('ID: usr_123');
  });

  it('shows Suspended when the account is inactive', () => {
    const html = renderHeader({ ...baseProps, isActive: false });
    expect(html).toContain('Suspended');
    expect(html).not.toContain('>Active<');
  });
});
