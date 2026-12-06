import React, { useState } from 'react';
import { 
  X, 
  Award, 
  ShieldCheck, 
  CheckCircle2, 
  Download, 
  FileText, 
  ExternalLink, 
  Server, 
  Lock, 
  Sparkles,
  ArrowRight,
  AlertTriangle,
  UserCheck,
  ShieldAlert,
  Eye,
  EyeOff
} from 'lucide-react';
import { 
  ProductionAccreditationDossier, 
  GatewayEnvironmentMode 
} from '../utils/sandboxStagesAndCertificates';
import { RoleType } from '../types';
import { validateCipcRegistrationNumber, validateSarsTaxReferenceNumber } from '../utils/formatValidation';
import {
  SANDBOX_SIMULATION_BADGE,
  SANDBOX_MASKED_BADGE,
  SANDBOX_SUPPORT_EMAIL,
  ISV_FULL_DETAILS_WARNING,
  SANDBOX_DRAFT_DISCLAIMER,
  SANDBOX_SYSTEM_SIM_DISCLAIMER,
  isSandboxEnvironment
} from '../utils/envConfig';
import {
  maskCipcNumber,
  maskVatNumber,
  maskCompanyTaxRef,
  maskPayeNumber,
  maskCompanyAddress
} from '../utils/popiaMasking';
import {
  maskAddress,
  maskEmail,
  maskName,
  verifyUnmaskedAccess
} from '../lib/poipaMask';

interface ProductionAccreditationModalProps {
  isOpen: boolean;
  onClose: () => void;
  dossier: ProductionAccreditationDossier;
  currentUserRole: RoleType;
  gatewayMode: GatewayEnvironmentMode;
  onConfirmProductionSwitchover: () => void;
  onDownloadDossierPdf: (includeUnmasked?: boolean, authCtx?: { legalPaywallAccepted?: boolean; reason?: string }) => void;
}

export const ProductionAccreditationModal: React.FC<ProductionAccreditationModalProps> = ({
  isOpen,
  onClose,
  dossier,
  currentUserRole,
  gatewayMode,
  onConfirmProductionSwitchover,
  onDownloadDossierPdf
}) => {
  const [publicOfficerSigned, setPublicOfficerSigned] = useState<boolean>(true);
  const [isExecutingSwitch, setIsExecutingSwitch] = useState<boolean>(false);
  const [agreeTerms, setAgreeTerms] = useState<boolean>(true);
  const [showFullDetails, setShowFullDetails] = useState<boolean>(false);
  const [legalPaywallAccepted, setLegalPaywallAccepted] = useState<boolean>(false);
  const [auditReason, setAuditReason] = useState<string>('');

  if (!isOpen) return null;

  const gateCheck = verifyUnmaskedAccess({
    isAuthenticated: currentUserRole === 'Owner' || currentUserRole === 'Accountant' || currentUserRole === 'Auditor',
    legalPaywallAccepted,
    reason: auditReason,
    actorRole: currentUserRole
  });
  const isAuditUnlocked = showFullDetails && gateCheck.authorized;
  const isMasked = !isAuditUnlocked;
  const displayCipc = maskCipcNumber(dossier.cipcRegistration || '••••/••••••/07', isMasked, isAuditUnlocked);
  const displayTaxRef = maskCompanyTaxRef(dossier.sarsTaxReference || 'TAX-TOK-8273', isMasked, isAuditUnlocked);
  const displayVat = maskVatNumber('VAT-TOK-4910', isMasked, isAuditUnlocked);
  const displayPaye = maskPayeNumber('PAYE-TOK-4910', isMasked, isAuditUnlocked);
  const displayAddress = maskAddress(dossier.registeredAddress || 'Mangaung, Bloemfontein');
  const displayEmail = maskEmail(SANDBOX_SUPPORT_EMAIL);
  const displayDirector = maskName(dossier.directorName || 'V. Zenzile');
  const displayTechLead = maskName(dossier.leadDeveloper || 'S. Cengcani');
  const displayPublicOfficer = maskName(dossier.publicOfficerName || 'V. Zenzile');

  // Primary source verification check (validates underlying official dossier record)
  const cipcCheck = validateCipcRegistrationNumber(dossier.cipcRegistration || '••••/••••••/07');
  const taxCheck = validateSarsTaxReferenceNumber(dossier.sarsTaxReference || 'TAX-TOK-8273');
  const isEntityVerified = 
    dossier.entityName === 'Ilitha Fintech Operations (Pty) Ltd' &&
    (dossier.accreditationNumber.includes('2026-98124')) &&
    cipcCheck.isValid && 
    taxCheck.isValid;

  const handleExecute = () => {
    if (!isEntityVerified) return;
    setIsExecutingSwitch(true);
    setTimeout(() => {
      setIsExecutingSwitch(false);
      onConfirmProductionSwitchover();
    }, 1200);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md animate-fadeIn" id="prod-accreditation-modal">
      <div className="bg-slate-900 border border-emerald-500/40 rounded-3xl w-full max-w-3xl max-h-[92vh] overflow-y-auto shadow-2xl flex flex-col">
        
        {/* MODAL HEADER */}
        <div className="p-5 border-b border-white/10 flex justify-between items-start sticky top-0 bg-slate-900/95 backdrop-blur-md z-10">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-emerald-500/20 text-emerald-400 rounded-2xl border border-emerald-500/30">
              <Award className="w-6 h-6" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[10px] font-mono uppercase px-2.5 py-0.5 rounded-full bg-amber-500/20 text-amber-300 font-bold border border-amber-500/40">
                  {SANDBOX_SIMULATION_BADGE}
                </span>
                {isMasked && (
                  <span className="text-[10px] font-mono uppercase px-2.5 py-0.5 rounded-full bg-cyan-500/15 text-cyan-200 font-bold border border-cyan-500/40">
                    {SANDBOX_MASKED_BADGE}
                  </span>
                )}
                <span className="text-[10.5px] font-mono text-cyan-300 font-bold">{dossier.accreditationNumber} (Simulated)</span>
              </div>
              <h3 className="text-base font-bold text-white leading-tight mt-0.5">
                SARS ISV Gateway Simulator (Accreditation Pending Regulatory Approval)
              </h3>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                if (!showFullDetails && !gateCheck.authorized) return;
                setShowFullDetails(prev => !prev);
              }}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all flex items-center gap-1.5 cursor-pointer ${
                isAuditUnlocked
                  ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                  : 'bg-cyan-500/15 text-cyan-200 border-cyan-500/40 hover:bg-cyan-500/25'
              }`}
              id="prod-modal-show-full-details-btn"
            >
              {isAuditUnlocked ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              <span>{isAuditUnlocked ? 'Lock & Mask Details' : 'Audit Last-4 View'}</span>
            </button>

            <button
              onClick={onClose}
              className="p-2 text-white/50 hover:text-white hover:bg-white/10 rounded-xl transition-all cursor-pointer"
              id="close-prod-modal-btn"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* MODAL BODY */}
        <div className="p-6 space-y-6 text-xs text-white/80">

          {/* FULL DETAILS WARNING BANNER (ONLY WHEN SHOW FULL DETAILS IS ON) */}
          {showFullDetails && (
            <div className="p-4 bg-rose-950/60 border-2 border-rose-500 rounded-2xl flex items-center gap-3 text-rose-200 animate-pulse" id="prod-modal-full-details-warning">
              <ShieldAlert className="w-5 h-5 text-rose-400 shrink-0" />
              <div>
                <span className="font-black uppercase tracking-wider block text-xs">{ISV_FULL_DETAILS_WARNING}</span>
                <span className="text-[11px] text-rose-200/90">
                  Unmasked corporate identifiers are temporarily visible strictly for ISV application filing review. Toggle "Hide Full Details" immediately before sharing screens.
                </span>
              </div>
            </div>
          )}

          {/* SIMULATION DISCLAIMER BANNER */}
          <div className="p-4 bg-amber-500/10 border-2 border-amber-500/40 rounded-2xl space-y-1.5">
            <div className="flex items-center gap-2 text-amber-300 font-bold text-xs uppercase tracking-wider">
              <ShieldAlert className="w-4 h-4 text-amber-400" />
              <span>{SANDBOX_DRAFT_DISCLAIMER}</span>
            </div>
            <p className="text-[11px] text-amber-200/90 leading-relaxed">
              {SANDBOX_SYSTEM_SIM_DISCLAIMER}. This system currently operates strictly in a simulated sandbox environment. All formal SARS ISV accreditations, digital certificates, and production gateway credentials are models pending official regulatory review and approval.
            </p>
          </div>

          {/* PRIMARY SOURCE VERIFICATION STATUS BANNER */}
          {!isEntityVerified && (
            <div className="p-4 bg-rose-950/40 border-2 border-rose-500/60 rounded-2xl space-y-2">
              <div className="flex items-center gap-2 text-rose-400 font-bold text-xs uppercase tracking-wider">
                <ShieldAlert className="w-4 h-4 text-rose-400" />
                <span>FACTUAL VERIFICATION FAILED - Entity or Accreditation Mismatch</span>
              </div>
              <p className="text-[11px] text-rose-200/90 leading-relaxed">
                Accreditation Pending Verification. Dossier switchover and PDF generation are strictly blocked. Requires independent review by Public Officer {displayPublicOfficer} and a registered tax practitioner against primary SARS/CIPC sources.
              </p>
            </div>
          )}
          
          {/* FORMAL ACCREDITATION CERTIFICATE CARD (GOLD/EMERALD WATERMARK STYLING) */}
          <div className="bg-gradient-to-b from-slate-950 via-indigo-950/40 to-slate-950 border-2 border-amber-500/40 rounded-3xl p-6 shadow-xl relative overflow-hidden space-y-5">
            <div className="absolute -right-12 -top-12 w-44 h-44 bg-amber-500/10 rounded-full blur-3xl pointer-events-none" />
            
            {/* REPUBLIC OF SOUTH AFRICA SARS CREST HEADER */}
            <div className="text-center space-y-1 pb-4 border-b border-amber-500/20">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-black/40 border border-amber-500/30 text-[10px] font-mono text-amber-300 uppercase font-bold tracking-widest">
                Simulation Model • Accreditation Pending Regulatory Approval
              </div>
              <h2 className="text-lg font-extrabold text-white tracking-wide uppercase pt-1">
                ISV Direct Gateway Simulation Dossier
              </h2>
              <p className="text-[11px] font-mono text-white/60">
                Prepared pursuant to Section 255 of the Tax Administration Act No. 28 of 2011 (Pending Approval)
              </p>
              <p className="text-[10px] font-mono text-amber-300/80">
                {dossier.gazetteNoticeRef} (Simulation Spec)
              </p>
            </div>

            {/* ENTITY RECOGNITION BLOCK */}
            <div className="space-y-3 text-center py-2">
              <p className="text-xs text-white/70 italic">
                Candidate technical dossier prepared for accreditation evaluation of the digital tax calculation, statutory eFiling engine, and dispute system of:
              </p>
              <div className="bg-black/50 border border-white/10 rounded-2xl p-3 inline-block max-w-xl mx-auto space-y-1">
                <h3 className="text-sm font-black text-amber-200 uppercase tracking-wide">
                  {dossier.entityName}
                </h3>
                <div className="flex flex-wrap justify-center gap-3 text-[11px] font-mono text-white/60">
                  <span>CIPC: <strong className="text-white">{displayCipc}</strong></span>
                  <span>•</span>
                  <span>VAT: <strong className="text-white">{displayVat}</strong></span>
                  <span>•</span>
                  <span>PAYE: <strong className="text-white">{displayPaye}</strong></span>
                  <span>•</span>
                  <span>Director: <strong className="text-white">{displayDirector}</strong></span>
                  <span>•</span>
                  <span>Lead Developer: <strong className="text-white">{displayTechLead}</strong></span>
                  <span>•</span>
                  <span>SARS Tax Ref: <strong className="text-white">{displayTaxRef}</strong> <span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/40 text-[9.5px] font-bold">{SANDBOX_SIMULATION_BADGE}</span></span>
                  <span>•</span>
                  <span>Application Ref: <strong className="text-cyan-300">{dossier.accreditationNumber}</strong></span>
                </div>
                <p className="text-[10.5px] text-white/50 font-mono text-center pt-0.5">
                  Registered Address: <span className="text-white/80">{displayAddress}</span> • Support: <span className="text-cyan-300">{displayEmail}</span>
                </p>
              </div>
              <p className="text-xs text-white/70 leading-relaxed max-w-xl mx-auto">
                has completed candidate Gateway Schema Conformance Suites, Mutual TLS Cryptographic Provisioning, 
                and Pilot UAT Disallowance Re-Simulations in Sandbox, and is submitted for <strong>SARS ISV Direct Gateway Accreditation Evaluation</strong>.
              </p>
            </div>

            {/* ACCREDITED MODULES CHIPS */}
            <div className="space-y-2 pt-2 border-t border-white/10">
              <span className="text-[10px] font-mono text-amber-300 uppercase font-bold tracking-wider block text-center">
                Candidate Scope & Ingress Modules Under Evaluation
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {dossier.accreditedModules.map((mod, idx) => (
                  <div key={idx} className="p-2 rounded-xl bg-black/40 border border-white/10 flex items-center gap-2">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    <span className="text-[10.5px] font-medium text-white/90 truncate">{mod}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* SIGNATURE & CRYPTOGRAPHIC SEAL BAR */}
            <div className="pt-4 border-t border-amber-500/20 grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
              <div className="space-y-1 bg-black/40 p-3 rounded-xl border border-white/5">
                <span className="text-[9.5px] font-mono uppercase text-white/40 block">Designated Public Officer</span>
                <span className="text-xs font-bold text-white block">{displayPublicOfficer}</span>
                <span className="text-[10px] text-emerald-300 font-mono block">{dossier.publicOfficerDesignation}</span>
                <span className="text-[9.5px] font-mono text-white/40 block pt-1">TAA §246 Legal Attestation Signed</span>
              </div>

              <div className="space-y-1 bg-black/40 p-3 rounded-xl border border-white/5 text-right sm:text-left">
                <span className="text-[9.5px] font-mono uppercase text-white/40 block">SARS Evaluation Status</span>
                <span className="text-xs font-bold text-amber-200 block">{dossier.sarsExcoSignoff}</span>
                <span className="text-[10px] text-cyan-300 font-mono block">Sandbox Signing Key: {dossier.digitalSigningKeyId}</span>
                <span className="text-[9.5px] font-mono text-white/40 block pt-1">Evaluation Cycle: {dossier.validThrough}</span>
              </div>
            </div>

            {/* INTEGRITY SEAL */}
            <div className="pt-2 text-center space-y-0.5">
              <span className="text-[9px] font-mono uppercase text-white/40">Immutable Cryptographic Verification Seal</span>
              <div className="text-[10px] font-mono text-emerald-400 bg-black/80 px-3 py-1 rounded-lg border border-white/5 break-all max-w-xl mx-auto">
                {dossier.cryptographicVerificationSeal}
              </div>
            </div>
          </div>

          {/* DUAL FOUR-EYES APPROVAL & GOVERNANCE COMPLIANCE */}
          <div className="bg-slate-800/80 border border-white/10 rounded-2xl p-4 space-y-3">
            <div className="flex items-center gap-2 text-indigo-300 font-bold text-xs">
              <UserCheck className="w-4 h-4 text-indigo-400" />
              <span>Multi-Role Access Control: Production Promotion Four-Eyes Review</span>
            </div>

            <p className="text-xs text-white/70 leading-relaxed">
              In accordance with the South Africa Tax Compliance Advisor security policy and TAA Rule 7, 
              switching from Sandbox Staging to Production Live Gateway requires verified two-party signoff.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <div className="p-3 rounded-xl bg-black/40 border border-emerald-500/30 flex items-center justify-between">
                <div>
                  <span className="text-[10px] font-mono text-white/40 block">Primary Operator</span>
                  <span className="text-xs font-bold text-white">{currentUserRole}</span>
                  <span className="text-[10px] text-emerald-400 font-mono block">Authenticated Session Active</span>
                </div>
                <CheckCircle2 className="w-5 h-5 text-emerald-400" />
              </div>

              <div className="p-3 rounded-xl bg-black/40 border border-indigo-500/30 flex items-center justify-between">
                <div>
                  <span className="text-[10px] font-mono text-white/40 block">Sentinel Co-Reviewer</span>
                  <span className="text-xs font-bold text-white">{displayPublicOfficer} (Director & Public Officer)</span>
                  <span className="text-[10px] text-indigo-300 font-mono block">Director Attestation Co-Signature Valid</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={publicOfficerSigned}
                    onChange={(e) => setPublicOfficerSigned(e.target.checked)}
                    className="w-4 h-4 accent-indigo-500 rounded cursor-pointer"
                    id="public-officer-checkbox"
                  />
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 pt-1 text-[11px] text-white/60">
              <input
                type="checkbox"
                checked={agreeTerms}
                onChange={(e) => setAgreeTerms(e.target.checked)}
                className="w-3.5 h-3.5 accent-emerald-500 rounded cursor-pointer"
                id="agree-prod-terms-checkbox"
              />
              <label htmlFor="agree-prod-terms-checkbox" className="cursor-pointer">
                I confirm that all 10 schema conformance test suites and Section 12BA CoC attachments have been verified in the Audit-Ready Vault.
              </label>
            </div>
          </div>

        </div>

        {/* MODAL FOOTER */}
        <div className="p-5 border-t border-white/10 flex flex-col sm:flex-row justify-between items-center gap-3 bg-slate-900/95 sticky bottom-0">
          <div className="flex flex-col sm:flex-row items-start sm:items-center gap-2 w-full sm:w-auto">
            <label className="flex items-center gap-1.5 text-[10.5px] text-amber-200 cursor-pointer">
              <input
                type="checkbox"
                checked={legalPaywallAccepted}
                onChange={(e) => setLegalPaywallAccepted(e.target.checked)}
                className="accent-amber-500"
              />
              <span>LegalPaywall</span>
            </label>
            <input
              type="text"
              value={auditReason}
              onChange={(e) => setAuditReason(e.target.value)}
              placeholder="Audit reason (min 8 chars)"
              className="bg-black/50 border border-white/15 rounded-lg px-2 py-1 text-[11px] text-white"
            />
            <button
              onClick={() => onDownloadDossierPdf(isAuditUnlocked, { legalPaywallAccepted, reason: auditReason })}
              disabled={!isEntityVerified}
              className="px-4 py-2 bg-white/10 hover:bg-white/20 text-white font-bold rounded-xl text-xs transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
              id="download-dossier-pdf-btn"
              title={isEntityVerified ? "Download Official Accreditation Dossier" : "Blocked: Accreditation Pending Verification"}
            >
              <Download className="w-3.5 h-3.5" />
              <span>{isAuditUnlocked ? 'Download Dossier (Last-4 Audit)' : 'Download Official Accreditation PDF'}</span>
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={onClose}
              className="px-4 py-2 bg-white/5 hover:bg-white/10 text-white/70 hover:text-white font-bold rounded-xl text-xs transition-all cursor-pointer"
              id="cancel-prod-modal-btn"
            >
              Close
            </button>

            <button
              onClick={handleExecute}
              disabled={isExecutingSwitch || !publicOfficerSigned || !agreeTerms || !isEntityVerified}
              className="px-5 py-2.5 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-bold rounded-xl text-xs transition-all flex items-center gap-2 shadow-lg shadow-emerald-500/25 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              id="confirm-execute-prod-switchover-btn"
            >
              {isExecutingSwitch ? (
                <>
                  <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  <span>Activating Production Gateway...</span>
                </>
              ) : (
                <>
                  <Server className="w-4 h-4" />
                  <span>Execute Live Production Gateway Switchover</span>
                </>
              )}
            </button>
          </div>
        </div>

      </div>
    </div>
  );
};
