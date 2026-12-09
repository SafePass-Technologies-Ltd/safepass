/// Render smoke test for UserDetailPanel (FEAT-044) via react-dom/server —
/// the app has no @testing-library/react, so this verifies the expanded row's
/// sections, empty states, and contact actions by inspecting the static HTML.
import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { UserDetailPanel } from '../user-detail-panel';

function renderPanel(detail: Parameters<typeof UserDetailPanel>[0]['detail']) {
  return renderToStaticMarkup(createElement(UserDetailPanel, { detail }));
}

const baseDetail = {
  fullName: 'Amina Bello',
  email: 'amina@example.com',
  phone: '+234 801 234 5678',
  role: 'user',
  isActive: true,
  createdAt: '2025-06-15T10:30:00.000Z',
  deletedAt: null as string | null,
  emergencyContacts: [] as Array<{
    name: string;
    relationship?: string;
    phone: string;
    phoneWhatsappEnabled?: boolean;
    email?: string;
  }>,
};

describe('UserDetailPanel', () => {
  it('renders the User Information and Emergency Contacts section headings', () => {
    const html = renderPanel(baseDetail);
    expect(html).toContain('User Information');
    expect(html).toContain('Emergency Contacts');
  });

  it('renders profile fields, role label, and status pill', () => {
    const html = renderPanel(baseDetail);
    expect(html).toContain('Amina Bello');
    expect(html).toMatch(/Full name/);
    expect(html).toMatch(/Joined/);
    expect(html).toMatch(/Active|Suspended/);
  });

  it('renders "—" for missing profile fields instead of "undefined"', () => {
    const html = renderPanel({
      ...baseDetail,
      fullName: null,
      email: null,
      phone: null,
    });
    expect(html).not.toContain('undefined');
    expect((html.match(/—/g) ?? []).length).toBeGreaterThanOrEqual(3);
  });

  it('shows the empty-state message when there are no emergency contacts', () => {
    const html = renderPanel(baseDetail);
    expect(html).toContain('No emergency contacts on file.');
  });

  it('lists contacts with relationship, tel: call link, mailto link, and WhatsApp indicator', () => {
    const html = renderPanel({
      ...baseDetail,
      emergencyContacts: [
        {
          name: 'Musa Bello',
          relationship: 'Brother',
          phone: '+234 802 345 6789',
          phoneWhatsappEnabled: true,
          email: 'musa@example.com',
        },
      ],
    });
    expect(html).toContain('Musa Bello');
    expect(html).toContain('Brother · +234 802 345 6789');
    expect(html).toContain('href="tel:+2348023456789"');
    expect(html).toContain('href="mailto:musa@example.com"');
    expect(html).toContain('WhatsApp');
    expect(html).toContain('Call');
  });

  it('omits the WhatsApp indicator when phoneWhatsappEnabled is falsy', () => {
    const html = renderPanel({
      ...baseDetail,
      emergencyContacts: [{ name: 'Zainab Bello', phone: '+234 803 456 7890' }],
    });
    expect(html).not.toContain('WhatsApp');
    expect(html).toContain('href="tel:+2348034567890"');
  });

  it('shows the anonymized-account notice when deletedAt is set', () => {
    const html = renderPanel({ ...baseDetail, deletedAt: '2025-11-01T00:00:00.000Z' });
    expect(html).toContain('Account deleted and anonymized on');
  });
});
