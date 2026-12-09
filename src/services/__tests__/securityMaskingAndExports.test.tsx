import { describe, expect, it } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import App from '../../App';
import { SessionSecurityModal } from '../../components/SessionSecurityModal';
import { ClientInviteModal } from '../../components/ClientInviteModal';
import { SarsStateComplianceHub } from '../../components/SarsStateComplianceHub';
import { ZataxRealComplianceAndFilingPanel } from '../../components/ZataxRealComplianceAndFilingPanel';
import { Emp501InterimReconciliation } from '../../components/Emp501InterimReconciliation';
import { VatFilingCenter } from '../../components/VatFilingCenter';
import TaxVisuals from '../../components/TaxVisuals';
import { initialTaxProfile, initialTransactions, initialInvoices } from '../../data/mockData';
import { initialEmp501InterimDeclaration } from '../../data/emp501Data';
import { generateLiveTaxSnapshot } from '../../utils/taxCalculations';

const noop = () => {};

describe('Security Fix: Masking Tokens/PINs and Locking Exports to Admin', () => {
  it('logged-out App renders ZERO tokens, ZERO export buttons, and includes the 4 requested controls', () => {
    const html = renderToStaticMarkup(<App />);

    // ZERO exposed token substrings in logged-out UI
    expect(html).not.toContain('open-session-security-btn');
    expect(html).not.toMatch(/Token:\s*[0-9a-f]{4,}/i);
    expect(html).not.toContain('e7c541');

    // ZERO Export buttons visible when logged out / locked
    expect(html).not.toContain('export-ledger-csv-btn');
    expect(html).not.toContain('Export CSV');
    expect(html).not.toContain('Export SARS &amp; State Pack');
    expect(html).not.toContain('Export SARS & State Pack');
    expect(html).not.toContain('Download Filing Pack PDF');
    expect(html).not.toContain('Generate Full Tax Report (PDF)');
    expect(html).not.toContain('Export EMP501 File');
    expect(html).not.toContain('Download Schedule CSV');
    expect(html).not.toContain('Export Schedule CSV');
    expect(html).not.toContain('Export Rules');
    expect(html).not.toContain('Export Dossier');

    // Required live operational controls & security assertions
    expect(html).toContain('live-secure-mode-pill');
    expect(html).toContain('LIVE · SECURE');
    expect(html).toContain('Secure Mode ON');
    expect(html).toContain('header-backup-now-btn');
    expect(html).toContain('Backup Now');
    expect(html).toContain('nav-audit-log-btn');
    expect(html).toContain('Audit Log');
    expect(html).toContain('header-invite-client-btn');
    expect(html).toContain('Invite Client (Read-Only, 24h expiry)');

    // Sandbox & Test Data Only banners must be removed in Go Live mode
    expect(html).not.toContain('SANDBOX SIMULATION - NOT LODGED WITH SARS - TEST DATA ONLY - REQUIRES PRACTITIONER REVIEW');
    expect(html).not.toContain('SANDBOX SIMULATION');
    expect(html).not.toContain('TEST DATA ONLY');
  });

  it('SessionSecurityModal never exposes raw token when logged out or on initial Admin render', () => {
    const secretToken = 'e7c54199887766554433221100ffeeddccbbaa99887766554433221100aabbcc';
    const session = {
      token: secretToken,
      userName: 'Taxpayer Account',
      userRole: 'Owner' as const,
      issuedAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + 3600_000).toISOString(),
      status: 'ACTIVE' as const,
      ipAddress: '127.0.0.1',
      deviceFingerprint: 'FP-TEST-0001',
      scopes: ['READ_LEDGER', 'AUDIT_LOG'],
    };

    const loggedOutHtml = renderToStaticMarkup(
      <SessionSecurityModal
        session={session}
        isOpen={true}
        isAdmin={false}
        isAuthenticated={false}
        onClose={noop}
        onRotateToken={noop}
        onRevokeSession={noop}
        onExtendSession={noop}
        showBanner={noop}
      />
    );
    expect(loggedOutHtml).toContain('Admin Authentication Required');
    expect(loggedOutHtml).not.toContain('e7c541');
    expect(loggedOutHtml).not.toContain(secretToken);

    const adminInitialHtml = renderToStaticMarkup(
      <SessionSecurityModal
        session={session}
        isOpen={true}
        isAdmin={true}
        isAuthenticated={true}
        onClose={noop}
        onRotateToken={noop}
        onRevokeSession={noop}
        onExtendSession={noop}
        showBanner={noop}
      />
    );
    expect(adminInitialHtml).toContain('••••••');
    expect(adminInitialHtml).toContain('toggle-session-token-visibility-btn');
    expect(adminInitialHtml).not.toContain('e7c541');
    expect(adminInitialHtml).not.toContain(secretToken);
  });

  it('ClientInviteModal blocks non-admins and masks invite secrets as •••••• by default for Admin', () => {
    const secretCode = 'ztx_inv_secret_9876543210';
    const invites = [
      {
        id: 'inv-1',
        inviteCode: secretCode,
        inviteUrl: `https://siseko.vercel.app/?invite=${secretCode}`,
        clientEmailMasked: 'c***@client.co.za',
        entityName: 'Test Client Entity (Pty) Ltd',
        createdAt: new Date().toISOString(),
        expiresAt: new Date(Date.now() + 24 * 3600_000).toISOString(),
        status: 'ACTIVE' as const,
      },
    ];

    const nonAdminHtml = renderToStaticMarkup(
      <ClientInviteModal
        isOpen={true}
        isAdmin={false}
        entityName="Test Client Entity (Pty) Ltd"
        invites={invites}
        onClose={noop}
        onCreateInvite={noop}
        onRevokeInvite={noop}
        showBanner={noop}
      />
    );
    expect(nonAdminHtml).toContain('Admin Sign-In Required');
    expect(nonAdminHtml).not.toContain(secretCode);

    const adminInitialHtml = renderToStaticMarkup(
      <ClientInviteModal
        isOpen={true}
        isAdmin={true}
        entityName="Test Client Entity (Pty) Ltd"
        invites={invites}
        onClose={noop}
        onCreateInvite={noop}
        onRevokeInvite={noop}
        showBanner={noop}
      />
    );
    expect(adminInitialHtml).toContain('••••••');
    expect(adminInitialHtml).not.toContain(secretCode);
    expect(adminInitialHtml).toContain('toggle-invite-secret-eye-btn-inv-1');
  });

  it('Compliance & Export views render ZERO export buttons and mask signatures when isAdmin=false', () => {
    const liveSnapshot = generateLiveTaxSnapshot(initialTransactions, initialInvoices, initialTaxProfile);

    const hubHtml = renderToStaticMarkup(
      <SarsStateComplianceHub
        profile={initialTaxProfile}
        transactions={initialTransactions}
        invoices={initialInvoices}
        liveSnapshot={liveSnapshot}
        currentUserRole="Owner"
        isAdmin={false}
        addAuditLog={noop}
        showBanner={noop}
      />
    );
    expect(hubHtml).not.toContain('export-sars-state-pack-btn');
    expect(hubHtml).not.toContain('Export SARS &amp; State Pack');

    const filingPanelHtml = renderToStaticMarkup(
      <ZataxRealComplianceAndFilingPanel
        currentUser={null}
        unlocked={false}
        isAdmin={false}
        activePlanLabel="Locked"
        formatZAR={(v) => `R ${v}`}
        onOpenAuth={noop}
        onOpenPricing={noop}
        showBanner={noop}
      />
    );
    expect(filingPanelHtml).not.toContain('download-filing-pack-pdf-btn');
    expect(filingPanelHtml).not.toContain('Download Filing Pack PDF');

    const empHtml = renderToStaticMarkup(
      <Emp501InterimReconciliation
        profile={initialTaxProfile}
        currentUserRole="Owner"
        isAdmin={false}
        checkPermission={() => false}
        addAuditLog={noop}
        showBanner={noop}
      />
    );
    expect(empHtml).not.toContain('Export EMP501 File');
    expect(empHtml).not.toContain('Download EMP501 Audit Manifest');
    expect(empHtml).not.toContain(initialEmp501InterimDeclaration.cryptographicSignature);

    const vatHtml = renderToStaticMarkup(
      <VatFilingCenter
        profile={initialTaxProfile}
        currentUserRole="Owner"
        isAdmin={false}
        checkPermission={() => false}
        addAuditLog={noop}
        showBanner={noop}
      />
    );
    expect(vatHtml).not.toContain('download-vat201-schedule-btn');
    expect(vatHtml).not.toContain('download-vat201-receipt-btn');
    expect(vatHtml).not.toContain('Download Schedule CSV');
    expect(vatHtml).not.toContain('Download SARS Receipt');

    const visualsHtml = renderToStaticMarkup(
      <TaxVisuals
        transactions={initialTransactions}
        invoices={initialInvoices}
        profile={initialTaxProfile}
        snapshot={liveSnapshot}
        isAdmin={false}
      />
    );
    expect(visualsHtml).not.toContain('view-full-tax-pdf-report-btn');
    expect(visualsHtml).not.toContain('Generate Full Tax Report (PDF)');
  });
});
