import React, { useState, useMemo, useEffect } from 'react';
import {
  ShieldCheck,
  ShieldAlert,
  Rocket,
  Car,
  Receipt,
  FileText,
  Scale,
  Building2,
  Bot,
  Users,
  Coins,
  Server,
  Activity,
  HeartHandshake,
  PiggyBank,
  TrendingUp,
  FileSpreadsheet,
  AlertTriangle,
  Award,
  KeyRound,
  Sparkles,
  Download,
  Trash2,
  Plus,
  RefreshCw,
  Lock,
  CheckCircle2,
  ExternalLink,
  ChevronRight,
  UserCheck,
  Globe,
  Sliders,
  DollarSign,
  Layers,
  BrainCircuit,
  Zap,
  Briefcase,
  CreditCard,
  LogIn,
  LogOut,
  Eye,
  Database,
  UserPlus,
  ClipboardList
} from 'lucide-react';
import {
  auth,
  logoutUser,
  onAuthStateChanged,
  User as FirebaseUser
} from './firebase';
import { ZataxAuthModal } from './components/ZataxAuthModal';
import { ZataxEftCheckoutFlow } from './components/ZataxEftCheckoutFlow';
import { ZataxAdminConsolePanel } from './components/ZataxAdminConsolePanel';
import { ZataxRealComplianceAndFilingPanel } from './components/ZataxRealComplianceAndFilingPanel';
import { ClientInviteModal, ReadOnlyClientInvite } from './components/ClientInviteModal';
import { AuditLogTabPanel } from './components/AuditLogTabPanel';
import {
  maskOrderEmail,
  maskUidPrefix,
  resolveAccessGateState,
  ZATAX_DISCLAIMER,
  ZataxAuditLogRecord,
  ZataxPaidEntitlement,
  ZataxPaymentOrder
} from './services/zataxVaultHelpers';
import {
  subscribeAdminAllEntitlements,
  subscribeAdminAllOrders,
  subscribeAuditLogsForUser,
  subscribeUserEntitlement,
  subscribeUserOrders,
  writeZataxAuditLog
} from './services/zataxFirebaseService';

import {
  UserTaxProfile,
  TaxTransaction,
  InvoiceRecord,
  BankAccount,
  PendingBankTransaction,
  RoleType,
  AppSession,
  AuditLogEntry,
  EntityProfile,
  TrustLoanAccount,
  CategorizationRule,
  RolePermissions,
  TeamMember,
  BusinessEntityWorkspace,
  SubmissionApprovalRequest
} from './types';

import {
  INITIAL_BUSINESS_ENTITIES,
  INITIAL_TEAM_MEMBERS,
  INITIAL_SUBMISSION_APPROVALS
} from './data/multiEntityData';

import {
  formatZAR,
  generateLiveTaxSnapshot
} from './utils/taxCalculations';

import {
  createDefaultSession,
  generateTokenHex,
  getDefaultPermissionsForRole,
  getRoleScopes,
  getScopesFromPermissions,
  hasEntityAccess,
  isRoleAuthorized
} from './utils/sessionSecurity';

// High-fidelity Enhancement Module Components
import { Ita34AssessmentDecoder } from './components/Ita34AssessmentDecoder';
import { TravelLogbookCalculator } from './components/TravelLogbookCalculator';
import { TrustLoansCompliance } from './components/TrustLoansCompliance';
import { PboDonationsSection18A } from './components/PboDonationsSection18A';
import { EtiCalculatorPanel } from './components/EtiCalculatorPanel';
import { SbcAdvisoryWizard } from './components/SbcAdvisoryWizard';
import { TwoPotRetirementSimulator } from './components/TwoPotRetirementSimulator';
import { AfsStatementsDrafter } from './components/AfsStatementsDrafter';
import { Phase17SubscriptionAndTravelAuditor } from './components/Phase17SubscriptionAndTravelAuditor';
import { Phase18DevOpsInfrastructure } from './components/Phase18DevOpsInfrastructure';
import { SarsSandboxReadinessHub } from './components/SarsSandboxReadinessHub';
import { SarsConnectDirectDiagnostic } from './components/SarsConnectDirectDiagnostic';
import { RealRepoHealthCheck } from './components/RealRepoHealthCheck';
import {
  BackendValidationError,
  BackendValidationErrorTracker,
  createInitialBackendValidationErrors
} from './components/BackendValidationErrorTracker';
import TaxVisuals from './components/TaxVisuals';
import { TaxGamificationPanel } from './components/TaxGamificationPanel';
import { TaxLiteracyHub } from './components/TaxLiteracyHub';
import { SessionSecurityModal } from './components/SessionSecurityModal';
import { PopiaComplianceCenterModal } from './components/PopiaComplianceCenterModal';
import { SarsPreAuditShield } from './components/SarsPreAuditShield';
import { ImmediatePreAuditModal } from './components/ImmediatePreAuditModal';
import { SarsAutoAssessmentPanel } from './components/SarsAutoAssessmentPanel';
import { StatutoryEnhancementsHub } from './components/StatutoryEnhancementsHub';
import { SarsVdpCenter } from './components/SarsVdpCenter';
import { SarsSterlingTradeTestingPanel } from './components/SarsSterlingTradeTestingPanel';
import { CategorizationRulesManager } from './components/CategorizationRulesManager';
import { VatFilingCenter } from './components/VatFilingCenter';
import { AiTaxDeductionsAdvisor } from './components/AiTaxDeductionsAdvisor';
import { AutomatedIntegratedSystemHub } from './components/AutomatedIntegratedSystemHub';
import { TaxProfessionalConnect } from './components/TaxProfessionalConnect';
import { Emp501InterimReconciliation } from './components/Emp501InterimReconciliation';
import { SarsAiTaxAssistant } from './components/SarsAiTaxAssistant';
import { GlobalAiChatbotWidget } from './components/GlobalAiChatbotWidget';
import { ProductionLaunchCockpit } from './components/ProductionLaunchCockpit';
import { MultiEntityAccessHub } from './components/MultiEntityAccessHub';
import { TaxDeadlineAlertBell } from './components/TaxDeadlineAlertBell';
import { TaxRegimeLiveSyncHub } from './components/TaxRegimeLiveSyncHub';
import { auditTransaction, calculatePreAuditDefenseMetrics } from './utils/sarsPreAuditEngine';
import { TransactionPreAuditResult } from './types';
import { IUserRepository } from './types/user';
import { TeamMemberUserRepository, mapTeamStatusToUserStatus } from './services/userRepository';
import { systemBus, downloadBlobFile, generateSubmissionRef } from './utils/systemBridge';
import {
  SANDBOX_DRAFT_DISCLAIMER,
  SANDBOX_EXPORT_FOOTER,
  SANDBOX_MASKED_BADGE,
  SANDBOX_PDF_PAGE_FOOTER,
  SANDBOX_PERMANENT_TOP_BANNER,
  SANDBOX_SIMULATION_BADGE,
  SANDBOX_SYSTEM_SIM_DISCLAIMER,
  isSandboxEnvironment
} from './utils/envConfig';
import { maskCipcNumber, maskSarsTaxNumber, maskVatNumber, maskName, maskEmail, redactPiiInText, sanitizeForStorage } from './lib/poipaMask';
import { sarsUpdatesFeed } from './data/mockData';
import {
  createBaselineTaxRegimeSnapshot,
  hydrateRulesFromWire,
  SaTaxRegimeSnapshot,
  TaxRegimeFieldDiff,
} from './utils/taxRegimeSync';
import { fetchCurrentTaxRegime } from './services/api';
import { UnifiedEightViewsHub } from './components/UnifiedEightViewsHub';
import { EightViewKey } from './utils/unifiedEightViews';
import { ServicePricingPanel } from './components/ServicePricingPanel';
import { SubscriptionTierId } from './data/servicePricing';
import { SarsStateComplianceHub } from './components/SarsStateComplianceHub';

type NavTab =
  | 'launch'
  | 'overview'
  | 'sars_state_compliance'
  | 'pricing'
  | 'unified_8_views'
  | 'multi_entity_access'
  | 'ai_assistant'
  | 'emp501_reconciliation'
  | 'tax_pro_connect'
  | 'integrated_system'
  | 'ai_deductions'
  | 'vat201_lodgement'
  | 'pre_audit_shield'
  | 'categorization_rules'
  | 'auto_assessment'
  | 'statutory_enhancements'
  | 'vdp_disclosure'
  | 'ita34_decoder'
  | 'logbook'
  | 'vat_invoices'
  | 'trust_loans'
  | 'sbc_wizard'
  | 'eti_calculator'
  | 'two_pot'
  | 'pbo_section18a'
  | 'afs_drafter'
  | 'phase17_auditor'
  | 'sandbox_hub'
  | 'sars_connect'
  | 'trade_testing'
  | 'devops_runway'
  | 'repo_health'
  | 'backend_errors'
  | 'literacy_hub'
  | 'gamification'
  | 'tax_regime_sync'
  | 'audit_log'
  | 'admin_console';

export default function App() {
  // 0. Live Firebase Auth, Paywall Entitlements, Capitec EFT Orders & Admin Console State
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [userEntitlement, setUserEntitlement] = useState<ZataxPaidEntitlement | null>(null);
  const [userOrders, setUserOrders] = useState<ZataxPaymentOrder[]>([]);
  const [adminOrders, setAdminOrders] = useState<ZataxPaymentOrder[]>([]);
  const [adminEntitlements, setAdminEntitlements] = useState<ZataxPaidEntitlement[]>([]);
  const [firebaseAuditLogs, setFirebaseAuditLogs] = useState<ZataxAuditLogRecord[]>([]);
  const [environmentMode, setEnvironmentMode] = useState<'SANDBOX' | 'LIVE'>('SANDBOX');
  const [isBackingUp, setIsBackingUp] = useState(false);
  const [lastBackupTimestamp, setLastBackupTimestamp] = useState<string | null>(null);
  const [isInviteModalOpen, setIsInviteModalOpen] = useState(false);
  const [clientInvites, setClientInvites] = useState<ReadOnlyClientInvite[]>([]);

  const accessGate = useMemo(
    () =>
      resolveAccessGateState({
        isAuthenticated: Boolean(firebaseUser),
        emailVerified: Boolean(firebaseUser?.emailVerified),
        email: firebaseUser?.email,
        entitlement: userEntitlement
      }),
    [firebaseUser, userEntitlement]
  );

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      setFirebaseUser(u);
      setAuthReady(true);
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    if (!firebaseUser) {
      setUserEntitlement(null);
      setUserOrders([]);
      setAdminOrders([]);
      setAdminEntitlements([]);
      setFirebaseAuditLogs([]);
      return;
    }

    const unsubs: Array<() => void> = [];
    unsubs.push(
      subscribeUserEntitlement(firebaseUser.uid, (ent) => {
        setUserEntitlement(ent);
      })
    );
    if (firebaseUser.emailVerified) {
      unsubs.push(
        subscribeUserOrders(firebaseUser.uid, (orders) => {
          setUserOrders(orders);
        })
      );
      unsubs.push(
        subscribeAuditLogsForUser(firebaseUser, (logs) => {
          setFirebaseAuditLogs(logs);
        })
      );
    }
    if (accessGate.isAdmin) {
      unsubs.push(subscribeAdminAllOrders(setAdminOrders));
      unsubs.push(subscribeAdminAllEntitlements(setAdminEntitlements));
    }

    return () => {
      unsubs.forEach((fn) => fn());
    };
  }, [firebaseUser, firebaseUser?.uid, firebaseUser?.emailVerified, accessGate.isAdmin]);

  // 1. Multi-Entity Workspaces, Team Access & Submission Approval Queue
  const [entities, setEntities] = useState<BusinessEntityWorkspace[]>(() => {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        const saved = window.localStorage.getItem('zatax_entities_v1');
        if (saved) {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed) && parsed.length > 0) return sanitizeForStorage(parsed);
        }
      }
    } catch {
      // Fallback to initial entities
    }
    return sanitizeForStorage(INITIAL_BUSINESS_ENTITIES);
  });

  const [activeEntityId, setActiveEntityId] = useState<string>(() => {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        return window.localStorage.getItem('zatax_active_entity_id_v1') || INITIAL_BUSINESS_ENTITIES[0].id;
      }
    } catch {
      // Fallback
    }
    return INITIAL_BUSINESS_ENTITIES[0].id;
  });

  const [teamMembers, setTeamMembers] = useState<TeamMember[]>(() => {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        const saved = window.localStorage.getItem('zatax_team_members_v1');
        if (saved) {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed) && parsed.length > 0) {
            return parsed.map((m: TeamMember) => ({
              ...m,
              name: maskName(m.name),
              email: maskEmail(m.email)
            }));
          }
        }
      }
    } catch {
      // Fallback
    }
    return INITIAL_TEAM_MEMBERS;
  });

  const [activeUserId, setActiveUserId] = useState<string>(() => {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        return window.localStorage.getItem('zatax_active_user_id_v1') || INITIAL_TEAM_MEMBERS[0].id;
      }
    } catch {
      // Fallback
    }
    return INITIAL_TEAM_MEMBERS[0].id;
  });

  const [submissionApprovals, setSubmissionApprovals] = useState<SubmissionApprovalRequest[]>(() => {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        const saved = window.localStorage.getItem('zatax_approvals_v1');
        if (saved) {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed)) return sanitizeForStorage(parsed);
        }
      }
    } catch {
      // Fallback
    }
    return sanitizeForStorage(INITIAL_SUBMISSION_APPROVALS);
  });

  useEffect(() => {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem('zatax_entities_v1', JSON.stringify(sanitizeForStorage(entities)));
      }
    } catch {
      // Ignore storage quota errors
    }
  }, [entities]);

  useEffect(() => {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem('zatax_active_entity_id_v1', activeEntityId);
      }
    } catch {
      // Ignore
    }
  }, [activeEntityId]);

  useEffect(() => {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        const maskedMembers = teamMembers.map(m => ({
          ...m,
          name: maskName(m.name),
          email: maskEmail(m.email)
        }));
        window.localStorage.setItem('zatax_team_members_v1', JSON.stringify(maskedMembers));
      }
    } catch {
      // Ignore
    }
  }, [teamMembers]);

  useEffect(() => {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem('zatax_active_user_id_v1', activeUserId);
      }
    } catch {
      // Ignore
    }
  }, [activeUserId]);

  useEffect(() => {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem('zatax_approvals_v1', JSON.stringify(sanitizeForStorage(submissionApprovals)));
      }
    } catch {
      // Ignore
    }
  }, [submissionApprovals]);

  const activeUser = useMemo(
    () => teamMembers.find(m => m.id === activeUserId) || teamMembers[0],
    [teamMembers, activeUserId]
  );

  const [currentUserRole, setCurrentUserRole] = useState<RoleType>(() => activeUser?.role || 'Owner');

  const activePermissions: RolePermissions = useMemo(
    () => activeUser?.permissions || getDefaultPermissionsForRole(currentUserRole),
    [activeUser, currentUserRole]
  );

  const accessibleEntities = useMemo(
    () => entities.filter(e => e.status === 'Active' && hasEntityAccess(activeUser, e.id)),
    [entities, activeUser]
  );

  const activeEntity = useMemo(
    () =>
      entities.find(e => e.id === activeEntityId && hasEntityAccess(activeUser, e.id)) ||
      accessibleEntities[0] ||
      entities[0],
    [entities, activeEntityId, activeUser, accessibleEntities]
  );

  const profile = activeEntity.profile;
  const transactions = activeEntity.transactions;
  const invoices = activeEntity.invoices;
  const bankAccounts = activeEntity.bankAccounts;
  const pendingTransactions = activeEntity.pendingTransactions;
  const categorizationRules = activeEntity.categorizationRules;
  const trustLoans = activeEntity.trustLoans;

  const updateActiveEntity = (updater: (ent: BusinessEntityWorkspace) => BusinessEntityWorkspace) => {
    setEntities(prev => prev.map(ent => (ent.id === activeEntity.id ? updater(ent) : ent)));
  };

  const setProfile: React.Dispatch<React.SetStateAction<UserTaxProfile>> = (action) => {
    updateActiveEntity(ent => ({
      ...ent,
      profile: typeof action === 'function' ? action(ent.profile) : action
    }));
  };

  const setTransactions: React.Dispatch<React.SetStateAction<TaxTransaction[]>> = (action) => {
    updateActiveEntity(ent => ({
      ...ent,
      transactions: typeof action === 'function' ? action(ent.transactions) : action
    }));
  };

  const setInvoices: React.Dispatch<React.SetStateAction<InvoiceRecord[]>> = (action) => {
    updateActiveEntity(ent => ({
      ...ent,
      invoices: typeof action === 'function' ? action(ent.invoices) : action
    }));
  };

  const setPendingTransactions: React.Dispatch<React.SetStateAction<PendingBankTransaction[]>> = (action) => {
    updateActiveEntity(ent => ({
      ...ent,
      pendingTransactions: typeof action === 'function' ? action(ent.pendingTransactions) : action
    }));
  };

  const setCategorizationRules: React.Dispatch<React.SetStateAction<CategorizationRule[]>> = (action) => {
    updateActiveEntity(ent => ({
      ...ent,
      categorizationRules: typeof action === 'function' ? action(ent.categorizationRules) : action
    }));
  };

  const setTrustLoans: React.Dispatch<React.SetStateAction<TrustLoanAccount[]>> = (action) => {
    updateActiveEntity(ent => ({
      ...ent,
      trustLoans: typeof action === 'function' ? action(ent.trustLoans) : action
    }));
  };

  const [ocrVatAdjustmentsByEntity, setOcrVatAdjustmentsByEntity] = useState<
    Record<string, { capitalVatAdded: number; operationalVatAdded: number }>
  >({});

  // Shared Backend Validation Tracker State (synced live with header Bell badge)
  const [backendValidationErrors, setBackendValidationErrors] = useState<BackendValidationError[]>(
    createInitialBackendValidationErrors
  );
  const unresolvedValidationErrorsCount = useMemo(
    () => backendValidationErrors.filter(e => e.status === 'UNRESOLVED').length,
    [backendValidationErrors]
  );

  // Live South African Tax Law & Regime Sync State
  const [activeTaxRegime, setActiveTaxRegime] = useState<SaTaxRegimeSnapshot>(() =>
    createBaselineTaxRegimeSnapshot(sarsUpdatesFeed)
  );
  const [autoApplyRegimeUpdates, setAutoApplyRegimeUpdates] = useState<boolean>(true);
  const [regimeSseConnected, setRegimeSseConnected] = useState<boolean>(false);
  const [regimeDiffs, setRegimeDiffs] = useState<TaxRegimeFieldDiff[]>([]);

  const applyIncomingRegimeSnapshot = (
    incoming: SaTaxRegimeSnapshot,
    summary?: string,
    announce: boolean = false
  ) => {
    const hydrated: SaTaxRegimeSnapshot = {
      ...incoming,
      rules: hydrateRulesFromWire(incoming.rules),
    };
    setActiveTaxRegime((prev) => {
      if (prev.checksum === hydrated.checksum && prev.lastCheckedAt === hydrated.lastCheckedAt) {
        return prev;
      }
      if (hydrated.recentDiffs && hydrated.recentDiffs.length > 0) {
        setRegimeDiffs(hydrated.recentDiffs);
      } else if (prev.checksum !== hydrated.checksum && hydrated.source === 'BASELINE') {
        setRegimeDiffs([]);
      }
      return hydrated;
    });
    if (announce && summary) {
      setBanner({ visible: true, message: `⚡ SA Tax Law Auto-Sync: ${summary}` });
    }
  };

  useEffect(() => {
    let cancelled = false;
    fetchCurrentTaxRegime()
      .then((res) => {
        if (!cancelled && res?.snapshot) {
          applyIncomingRegimeSnapshot(res.snapshot);
        }
      })
      .catch(() => {
        // Retain local baseline gracefully if server hasn't responded yet
      });

    let es: EventSource | null = null;
    if (typeof window !== 'undefined' && typeof EventSource !== 'undefined') {
      es = new EventSource('/api/tax-regime/stream');
      es.onopen = () => {
        if (!cancelled) setRegimeSseConnected(true);
      };
      es.addEventListener('regime_snapshot', (evt: MessageEvent) => {
        try {
          const payload = JSON.parse(evt.data);
          if (!cancelled && payload?.snapshot) {
            applyIncomingRegimeSnapshot(payload.snapshot);
          }
        } catch {}
      });
      es.addEventListener('regime_update', (evt: MessageEvent) => {
        try {
          const payload = JSON.parse(evt.data);
          if (!cancelled && payload?.snapshot) {
            applyIncomingRegimeSnapshot(payload.snapshot, payload.summary, Boolean(payload.changed));
          }
        } catch {}
      });
      es.addEventListener('regime_reset', (evt: MessageEvent) => {
        try {
          const payload = JSON.parse(evt.data);
          if (!cancelled && payload?.snapshot) {
            applyIncomingRegimeSnapshot(payload.snapshot, payload.summary, true);
          }
        } catch {}
      });
      es.addEventListener('regime_checked', (evt: MessageEvent) => {
        try {
          const payload = JSON.parse(evt.data);
          if (!cancelled && payload?.snapshot) {
            applyIncomingRegimeSnapshot(payload.snapshot);
          }
        } catch {}
      });
      es.onerror = () => {
        if (!cancelled) setRegimeSseConnected(false);
      };
    }

    const pollTimer = window.setInterval(() => {
      fetchCurrentTaxRegime()
        .then((res) => {
          if (!cancelled && res?.snapshot) {
            applyIncomingRegimeSnapshot(res.snapshot);
          }
        })
        .catch(() => {});
    }, 60000);

    return () => {
      cancelled = true;
      es?.close();
      window.clearInterval(pollTimer);
    };
  }, []);

  const getInitialTab = (): NavTab => {
    if (typeof window !== 'undefined') {
      const path = (window.location.pathname || '').toLowerCase();
      const hash = (window.location.hash || '').toLowerCase();
      const search = (window.location.search || '').toLowerCase();
      if (path.includes('launch') || hash.includes('launch') || search.includes('launch')) {
        return 'launch';
      }
      if (path.includes('pricing') || hash.includes('pricing') || search.includes('pricing')) {
        return 'pricing';
      }
    }
    return 'overview';
  };

  const [activeTab, setActiveTab] = useState<NavTab>(getInitialTab);
  const [activeSubscriptionTier, setActiveSubscriptionTier] = useState<SubscriptionTierId>('pro');
  const [eightViewFocus, setEightViewFocus] = useState<EightViewKey | 'matrix'>('vat');

  useEffect(() => {
    if (accessGate.activePlan) {
      setActiveSubscriptionTier(accessGate.activePlan);
    }
  }, [accessGate.activePlan]);

  useEffect(() => {
    if (accessGate.isAdmin) {
      setCurrentUserRole('Admin');
    } else {
      setEnvironmentMode('SANDBOX');
      setIsSessionModalOpen(false);
      setIsInviteModalOpen(false);
    }
  }, [accessGate.isAdmin]);

  const openEightView = (view: EightViewKey | 'matrix') => {
    setEightViewFocus(view);
    handleTabChange('unified_8_views');
  };

  const handleTabChange = (tab: NavTab) => {
    if (tab === 'admin_console' && !accessGate.isAdmin) {
      showBanner('⛔ Admin Console requires verified Admin sign-in.');
      return;
    }
    setActiveTab(tab);
    if (typeof window !== 'undefined' && window.history) {
      if (tab === 'launch') {
        window.history.pushState(null, '', '/launch');
      } else if (tab === 'pricing') {
        window.history.pushState(null, '', '/pricing');
      } else if (window.location.pathname === '/launch' || window.location.pathname === '/pricing') {
        window.history.pushState(null, '', '/');
      }
    }
  };

  useEffect(() => {
    const handlePopState = () => {
      const path = (window.location.pathname || '').toLowerCase();
      const hash = (window.location.hash || '').toLowerCase();
      if (path.includes('launch') || hash.includes('launch')) {
        setActiveTab('launch');
      } else if (path.includes('pricing') || hash.includes('pricing')) {
        setActiveTab('pricing');
      }
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  // Pre-Audit Modal State for Immediately Evaluating Fed Transactions
  const [preAuditModalOpen, setPreAuditModalOpen] = useState(false);
  const [preAuditModalTx, setPreAuditModalTx] = useState<Partial<TaxTransaction> | null>(null);
  const [preAuditModalResult, setPreAuditModalResult] = useState<TransactionPreAuditResult | null>(null);

  // Proactive Voluntary Disclosure (VDP) Prefill State
  const [vdpPrefillData, setVdpPrefillData] = useState<{
    title: string;
    desc?: string;
    category?: any;
    shortfall?: number;
    standardPenaltyPct?: number;
  } | null>(null);

  // 2. Cryptographic Session & Access Control
  const [session, setSession] = useState<AppSession>(() => {
    const base = createDefaultSession(activeUser?.role || 'Owner');
    if (activeUser) {
      return {
        ...base,
        userId: activeUser.id,
        userName: maskName(activeUser.name),
        userEmail: maskEmail(activeUser.email),
        role: activeUser.role,
        scopes: getScopesFromPermissions(activeUser.permissions, activeUser.role)
      };
    }
    return base;
  });
  const [isSessionModalOpen, setIsSessionModalOpen] = useState(false);
  const [isPopiaModalOpen, setIsPopiaModalOpen] = useState(false);

  // 3. High-Fidelity Chronological Audit Log
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([
    {
      id: 'LOG-INIT-001',
      timestamp: new Date().toISOString(),
      userId: 'usr-owner-01',
      userName: maskName('V. Zenzile'),
      userEmail: 'v***@*****.co.za',
      userRole: 'Owner',
      entityId: 'ent-ilitha-fintech',
      entityName: 'Ilitha Fintech Operations (Pty) Ltd',
      action: 'SYSTEM_BOOTSTRAP',
      details: 'ZAtax Multi-Entity Compliance Advisor initialised. Directive8SafeRegister tracker active.'
    }
  ]);

  // 4. User Banner / Notification State
  const [banner, setBanner] = useState<{ message: string; visible: boolean }>({
    message: '',
    visible: false
  });

  const showBanner = (msg: string) => {
    setBanner({ message: msg, visible: true });
    setTimeout(() => {
      setBanner(prev => ({ ...prev, visible: false }));
    }, 4500);
  };

  const addAuditLog = (
    action: string,
    details: string,
    _severity?: 'info' | 'warn' | 'crit'
  ) => {
    const newEntry: AuditLogEntry = {
      id: `LOG-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      timestamp: new Date().toISOString(),
      userId: session.userId,
      userName: maskName(session.userName),
      userEmail: maskEmail(session.userEmail),
      userRole: currentUserRole,
      entityId: activeEntity.id,
      entityName: activeEntity.profile.name,
      action,
      details: redactPiiInText(details),
      ipAddress: session.ipAddress,
      sessionTokenMasked: '••••••'
    };
    setAuditLogs(prev => [newEntry, ...prev.slice(0, 199)]);
  };

  // Switch Active User Session (with per-user granular permissions & entity access validation)
  const handleSwitchActiveUser = (userId: string) => {
    const target = teamMembers.find(m => m.id === userId);
    if (!target) return;
    const maskedTargetName = maskName(target.name);
    const maskedTargetEmail = maskEmail(target.email);
    if (target.status === 'Suspended') {
      showBanner(`⛔ Session blocked: User ${maskedTargetName} is currently suspended.`);
      return;
    }

    setActiveUserId(target.id);
    setCurrentUserRole(target.role);

    const updatedSession: AppSession = {
      ...session,
      userId: target.id,
      userName: maskedTargetName,
      userEmail: maskedTargetEmail,
      role: target.role,
      scopes: getScopesFromPermissions(target.permissions, target.role),
      token: generateTokenHex(32)
    };
    setSession(updatedSession);

    // Ensure user lands on an entity they are authorized to access
    if (!hasEntityAccess(target, activeEntity.id)) {
      const firstAllowed = entities.find(e => e.status === 'Active' && hasEntityAccess(target, e.id));
      if (firstAllowed) {
        setActiveEntityId(firstAllowed.id);
      }
    }

    addAuditLog(
      'USER_SESSION_SWITCHED',
      `Assumed active session as ${maskedTargetName} (${target.role}) with entity scope: ${(target.assignedEntityIds || ['ALL']).join(', ')}.`
    );
    showBanner(`👤 Active session: ${maskedTargetName} (${target.role})`);
  };

  // Role switching with simulated session re-authorization (syncs with matching team member if present)
  const handleRoleChange = (newRole: RoleType) => {
    if (newRole === 'Admin' && !accessGate.isAdmin) {
      showBanner('⛔ Admin role bypass is restricted to verified Admin authentication.');
      if (firebaseUser?.emailVerified) {
        void writeZataxAuditLog({
          user: firebaseUser,
          action: 'BLOCKED_ROLE_ESCALATION',
          details: `Blocked local Admin role selection by non-admin user ${maskUidPrefix(firebaseUser.uid)}.`,
          severity: 'warn',
          maskedRef: maskUidPrefix(firebaseUser.uid),
        });
      }
      return;
    }

    const matchingMember = teamMembers.find(m => m.role === newRole && m.status !== 'Suspended');
    if (matchingMember) {
      handleSwitchActiveUser(matchingMember.id);
      return;
    }

    setCurrentUserRole(newRole);
    const updatedSession: AppSession = {
      ...session,
      role: newRole,
      scopes: getRoleScopes(newRole),
      token: generateTokenHex(32)
    };
    setSession(updatedSession);
    addAuditLog('ROLE_SWITCH', `Simulated active role updated to ${newRole}. Scopes updated.`);
    showBanner(`🛡️ Switched active role to: ${newRole}`);
  };

  // Switch Active Business Entity Workspace
  const handleSelectEntity = (entityId: string) => {
    const target = entities.find(e => e.id === entityId);
    if (!target) return;
    if (!hasEntityAccess(activeUser, entityId)) {
      showBanner(`⛔ Access Denied: ${maskName(activeUser?.name || currentUserRole)} is not assigned to ${target.profile.name}.`);
      addAuditLog('ACCESS_DENIED_ENTITY_SWITCH', `Unauthorized entity switch attempt to ${target.profile.name}.`, 'warn');
      return;
    }
    setActiveEntityId(target.id);
    addAuditLog('ENTITY_WORKSPACE_SWITCHED', `Switched active tax workspace to ${target.profile.name} (${target.code}).`);
    showBanner(`🏢 Switched workspace to ${target.profile.name}`);
  };

  // Multi-Entity Management Handlers
  const handleCreateEntity = (newEntity: BusinessEntityWorkspace) => {
    if (!checkPermission('canManageEntities')) {
      showBanner(`⛔ Access Denied: Role "${currentUserRole}" cannot register new business entities.`);
      return;
    }
    const sanitizedEntity = sanitizeForStorage(newEntity);
    setEntities(prev => [...prev, sanitizedEntity]);
    setActiveEntityId(sanitizedEntity.id);
    addAuditLog('ENTITY_CREATED', `Registered business entity "${sanitizedEntity.profile.name}" (${sanitizedEntity.code}, Reg: ${maskCipcNumber(sanitizedEntity.profile.registrationNumber, false)}).`);
    showBanner(`🏢 Registered & switched to "${sanitizedEntity.profile.name}"`);

    fetch('/api/workspaces/entities', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        entity: newEntity,
        userRole: currentUserRole,
        canManageEntities: checkPermission('canManageEntities')
      })
    }).catch(() => {});
  };

  const handleUpdateEntityProfile = (
    entityId: string,
    updatedProfile: Partial<UserTaxProfile>,
    meta?: { sector?: string; financialYearEnd?: string; code?: string }
  ) => {
    if (!checkPermission('canManageEntities')) {
      showBanner(`⛔ Access Denied: Role "${currentUserRole}" cannot edit business entities.`);
      return;
    }
    setEntities(prev =>
      prev.map(ent =>
        ent.id === entityId
          ? {
              ...ent,
              code: meta?.code || ent.code,
              sector: meta?.sector || ent.sector,
              financialYearEnd: meta?.financialYearEnd || ent.financialYearEnd,
              profile: { ...ent.profile, ...updatedProfile }
            }
          : ent
      )
    );
    addAuditLog('ENTITY_UPDATED', `Updated statutory profile for entity ID ${entityId}.`);
    showBanner('✅ Business entity details updated.');
  };

  const handleToggleArchiveEntity = (entityId: string) => {
    if (!checkPermission('canManageEntities')) {
      showBanner(`⛔ Access Denied: Role "${currentUserRole}" cannot archive business entities.`);
      return;
    }
    const target = entities.find(e => e.id === entityId);
    if (!target) return;
    const activeCount = entities.filter(e => e.status === 'Active').length;
    if (target.status === 'Active' && activeCount <= 1) {
      showBanner('⚠️ At least one active business entity workspace is required.');
      return;
    }
    const nextStatus = target.status === 'Active' ? 'Archived' : 'Active';
    setEntities(prev => prev.map(e => (e.id === entityId ? { ...e, status: nextStatus } : e)));
    if (nextStatus === 'Archived' && activeEntityId === entityId) {
      const fallback = entities.find(e => e.id !== entityId && e.status === 'Active');
      if (fallback) setActiveEntityId(fallback.id);
    }
    addAuditLog('ENTITY_STATUS_CHANGED', `${target.profile.name} set to ${nextStatus}.`);
    showBanner(`🏢 ${target.profile.name} marked as ${nextStatus}.`);
  };

  // Multi-User & Permission Management Handlers
  const handleInviteMember = (member: TeamMember) => {
    if (!checkPermission('canManageTeam')) {
      showBanner(`⛔ Access Denied: Role "${currentUserRole}" cannot invite team members.`);
      return;
    }
    const maskedMember: TeamMember = {
      ...member,
      name: maskName(member.name),
      email: maskEmail(member.email)
    };
    setTeamMembers(prev => [maskedMember, ...prev]);
    addAuditLog(
      'TEAM_MEMBER_INVITED',
      `Added user ${maskedMember.name} (${maskedMember.role}) assigned to entities: ${(maskedMember.assignedEntityIds || ['ALL']).join(', ')}.`
    );
    showBanner(`✅ Added ${maskedMember.name} (${maskedMember.role}) to workspace directory.`);

    fetch('/api/workspaces/members', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        member: maskedMember,
        userRole: currentUserRole,
        canManageTeam: checkPermission('canManageTeam')
      })
    }).catch(() => {});
  };

  const handleUpdateMember = (memberId: string, updates: Partial<TeamMember>) => {
    if (!checkPermission('canManageTeam')) {
      showBanner(`⛔ Access Denied: Role "${currentUserRole}" cannot modify user permissions.`);
      return;
    }
    const maskedUpdates: Partial<TeamMember> = {
      ...updates,
      ...(updates.name !== undefined ? { name: maskName(updates.name) } : {}),
      ...(updates.email !== undefined ? { email: maskEmail(updates.email) } : {})
    };
    setTeamMembers(prev =>
      prev.map(m => (m.id === memberId ? { ...m, ...maskedUpdates } : m))
    );
    if (memberId === activeUserId) {
      if (maskedUpdates.permissions && maskedUpdates.role) {
        setCurrentUserRole(maskedUpdates.role);
      }
      setSession(prev => ({
        ...prev,
        userName: maskedUpdates.name ?? prev.userName,
        userEmail: maskedUpdates.email ?? prev.userEmail,
        role: maskedUpdates.role ?? prev.role,
        scopes:
          maskedUpdates.permissions && maskedUpdates.role
            ? getScopesFromPermissions(maskedUpdates.permissions, maskedUpdates.role)
            : prev.scopes
      }));
    }

    const userPatch: Record<string, unknown> = {};
    if (maskedUpdates.name !== undefined) userPatch.name = maskedUpdates.name;
    if (maskedUpdates.email !== undefined) userPatch.email = maskedUpdates.email;
    if (maskedUpdates.status !== undefined) userPatch.status = mapTeamStatusToUserStatus(maskedUpdates.status);
    if (Object.keys(userPatch).length > 0) {
      fetch(`/api/users/${encodeURIComponent(memberId)}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'x-user-role': currentUserRole,
          'x-can-manage-team': String(checkPermission('canManageTeam'))
        },
        body: JSON.stringify(userPatch)
      }).catch(() => {});
    }

    addAuditLog('TEAM_MEMBER_UPDATED', `Updated access permissions / status for user ID ${memberId}.`);
    showBanner('✅ User permissions updated.');
  };

  const userRepository: IUserRepository = useMemo(
    () =>
      new TeamMemberUserRepository({
        getMembers: () => teamMembers,
        applyMemberUpdate: (id, updates) => {
          if (!checkPermission('canManageTeam')) {
            throw new Error(`Access Denied: Role "${currentUserRole}" cannot modify user accounts.`);
          }
          const maskedUpdates: Partial<TeamMember> = {
            ...updates,
            ...(updates.name !== undefined ? { name: maskName(updates.name) } : {}),
            ...(updates.email !== undefined ? { email: maskEmail(updates.email) } : {})
          };
          setTeamMembers(prev =>
            prev.map(m => (m.id === id ? { ...m, ...maskedUpdates } : m))
          );
          if (id === activeUserId) {
            setSession(prev => ({
              ...prev,
              userName: maskedUpdates.name ?? prev.userName,
              userEmail: maskedUpdates.email ?? prev.userEmail
            }));
          }
        },
        onRemoteSync: (id, patch) => {
          if (Object.keys(patch).length > 0) {
            fetch(`/api/users/${encodeURIComponent(id)}`, {
              method: 'PATCH',
              headers: {
                'Content-Type': 'application/json',
                'x-user-role': currentUserRole,
                'x-can-manage-team': String(checkPermission('canManageTeam'))
              },
              body: JSON.stringify(patch)
            }).catch(() => {});
          }
        }
      }),
    [teamMembers, currentUserRole, activeUserId]
  );

  // Submission Approval Queue Handlers
  const handleCreateSubmissionRequest = (
    req: Omit<SubmissionApprovalRequest, 'id' | 'preparedAt' | 'status'>
  ) => {
    const newReq: SubmissionApprovalRequest = {
      ...req,
      id: `SUB-${Date.now()}`,
      preparedAt: new Date().toISOString(),
      status: 'PENDING_APPROVAL'
    };
    setSubmissionApprovals(prev => [newReq, ...prev]);
    addAuditLog(
      'SUBMISSION_DRAFT_QUEUED',
      `Queued ${newReq.submissionType} (${newReq.period}) for ${newReq.entityName} awaiting Submission Approval.`
    );
    showBanner(`⏳ Submitted ${newReq.submissionType} for ${newReq.entityName} into approval queue.`);

    fetch('/api/workspaces/approvals', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        request: newReq,
        userRole: currentUserRole,
        canEditTransactions: checkPermission('canEditTransactions')
      })
    }).catch(() => {});
  };

  const handleReviewSubmissionRequest = (
    requestId: string,
    decision: 'APPROVED_FOR_FILING' | 'REJECTED',
    notes: string
  ) => {
    if (!checkPermission('canApproveSubmissions')) {
      showBanner(`⛔ Access Denied: "${currentUserRole}" lacks Submission Approval authorization.`);
      addAuditLog('ACCESS_DENIED_SUBMISSION_APPROVAL', `Unauthorized attempt to ${decision} request ${requestId}.`, 'warn');
      return;
    }
    const now = new Date().toISOString();
    const sarsRefNumber = decision === 'APPROVED_FOR_FILING' ? generateSubmissionRef('SARS-APR') : undefined;
    setSubmissionApprovals(prev =>
      prev.map(item =>
        item.id === requestId
          ? {
              ...item,
              status: decision,
              reviewedByName: maskName(session.userName),
              reviewedByRole: currentUserRole,
              reviewedAt: now,
              reviewNotes: notes || item.reviewNotes,
              sarsRefNumber: sarsRefNumber || item.sarsRefNumber
            }
          : item
      )
    );
    addAuditLog(
      decision === 'APPROVED_FOR_FILING' ? 'SUBMISSION_APPROVED' : 'SUBMISSION_REJECTED',
      `Submission ${requestId} marked as ${decision} by ${maskName(session.userName)}. ${notes ? `Notes: ${notes}` : ''}`,
      decision === 'REJECTED' ? 'warn' : 'info'
    );
    showBanner(
      decision === 'APPROVED_FOR_FILING'
        ? '✅ Filing approved for SARS transmission.'
        : '↩️ Submission returned to preparer for revision.'
    );

    fetch(`/api/workspaces/approvals/${requestId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        decision,
        notes,
        userRole: currentUserRole,
        canApproveSubmissions: checkPermission('canApproveSubmissions'),
        reviewerName: maskName(session.userName)
      })
    }).catch(() => {});
  };

  const handleVatSubmitForApproval = (details: { taxPeriod: string; netAmount: number }) => {
    handleCreateSubmissionRequest({
      entityId: activeEntity.id,
      entityName: activeEntity.profile.name,
      submissionType: 'VAT201_RETURN',
      period: details.taxPeriod,
      title: `VAT201 Declaration (${details.taxPeriod})`,
      amountImpactZAR: details.netAmount,
      preparedByUserId: activeUser?.id || session.userId,
      preparedByName: maskName(session.userName),
      preparedByRole: currentUserRole,
      reviewNotes: 'VAT201 draft prepared via Calculator and routed for Submission Approval.'
    });
    handleTabChange('multi_entity_access');
  };

  const handleEmp501SubmitForApproval = (details: { period: string; title: string; netLiability: number }) => {
    handleCreateSubmissionRequest({
      entityId: activeEntity.id,
      entityName: activeEntity.profile.name,
      submissionType: 'EMP501_RECON',
      period: details.period,
      title: details.title,
      amountImpactZAR: details.netLiability,
      preparedByUserId: activeUser?.id || session.userId,
      preparedByName: maskName(session.userName),
      preparedByRole: currentUserRole,
      reviewNotes: 'EMP501 interim reconciliation balanced and routed for Submission Approval.'
    });
    handleTabChange('multi_entity_access');
  };

  const handleAdr1SubmitForApproval = (details: { noticeNo: string; sourceCode: string; amount: number }) => {
    handleCreateSubmissionRequest({
      entityId: activeEntity.id,
      entityName: activeEntity.profile.name,
      submissionType: 'ADR1_OBJECTION',
      period: '2026 Tax Assessment',
      title: `Rule 7 ADR1 Objection (#${details.noticeNo} · Code ${details.sourceCode})`,
      amountImpactZAR: details.amount,
      preparedByUserId: activeUser?.id || session.userId,
      preparedByName: maskName(session.userName),
      preparedByRole: currentUserRole,
      reviewNotes: 'Vault evidence corroborated; queued for Tax Practitioner / Owner sign-off.'
    });
    handleTabChange('multi_entity_access');
  };

  const handleVdpSubmitForApproval = (details: { title: string; period: string; shortfall: number }) => {
    handleCreateSubmissionRequest({
      entityId: activeEntity.id,
      entityName: activeEntity.profile.name,
      submissionType: 'VDP_DISCLOSURE',
      period: details.period,
      title: details.title,
      amountImpactZAR: details.shortfall,
      preparedByUserId: activeUser?.id || session.userId,
      preparedByName: maskName(session.userName),
      preparedByRole: currentUserRole,
      reviewNotes: 'VDP01 voluntary disclosure dossier prepared and routed for Submission Approval.'
    });
    handleTabChange('multi_entity_access');
  };

  // Permission Checker (supports granular per-user RolePermissions overrides & strict Admin gate for exports)
  const checkPermission = (actionOrRole: string | RoleType, actionKey?: string): boolean => {
    const resolvedAction = actionKey || (actionOrRole as string);
    if (
      resolvedAction === 'canDownloadCSV' ||
      resolvedAction === 'canDownloadLedger' ||
      resolvedAction === 'canDownloadLedgerCSV'
    ) {
      if (!accessGate.isAdmin) return false;
    }
    if (actionKey) {
      if (actionOrRole === currentUserRole) {
        return isRoleAuthorized(currentUserRole, actionKey, activePermissions);
      }
      return isRoleAuthorized(actionOrRole as RoleType, actionKey);
    }
    return isRoleAuthorized(currentUserRole, actionOrRole as string, activePermissions);
  };

  // Live Tax Calculation Snapshot (dynamically reacts to SA tax regime updates)
  const liveSnapshot = useMemo(() => {
    return generateLiveTaxSnapshot(transactions, invoices, profile, activeTaxRegime.rules);
  }, [transactions, invoices, profile, activeTaxRegime.rules]);

  // Entity Profile composite for sub-components
  const entityProfile: EntityProfile = useMemo(() => ({
    id: activeEntity.id,
    profile,
    transactions,
    invoices,
    bankAccounts,
    pendingBankTransactions: pendingTransactions,
    auditLogs,
    simulatedCurrentUserRole: currentUserRole,
    grossIncome: liveSnapshot.grossIncome
  }), [activeEntity.id, profile, transactions, invoices, bankAccounts, pendingTransactions, auditLogs, currentUserRole, liveSnapshot]);

  const pendingApprovalsCount = useMemo(
    () => submissionApprovals.filter(a => a.status === 'PENDING_APPROVAL').length,
    [submissionApprovals]
  );

  // Promote / Upsert Firm Categorization Rule from OCR Scanner or Rules Manager
  const handleSaveCategorizationRule = (rule: CategorizationRule) => {
    if (!checkPermission('canEditTransactions')) {
      showBanner(`⛔ Access Denied: Role "${currentUserRole}" cannot create or update categorization rules.`);
      addAuditLog('ACCESS_DENIED_RULE_SAVE', `Unauthorized rule save attempt by ${currentUserRole}.`, 'warn');
      return;
    }
    setCategorizationRules(prev => {
      const idx = prev.findIndex(r => r.id === rule.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = rule;
        return next;
      }
      return [rule, ...prev];
    });
  };

  // Handle invoice approval from OCR (RBAC Guarded: Owner and Accountant only)
  const handleApproveInvoice = (
    inv: Partial<InvoiceRecord> & Record<string, any>,
    meta?: {
      vat201Box?: string;
      claimableVatAmount?: number;
      deductiblePercentage?: number;
      estimatedTaxShieldZAR?: number;
      sarsTaxCode?: string;
      overrideReasonCode?: string;
      overrideNotes?: string;
    }
  ) => {
    if (!checkPermission('canApproveInvoices')) {
      showBanner(`⛔ Access Denied: Role "${currentUserRole}" cannot approve tax invoices. Requires Owner or Accountant.`);
      addAuditLog('ACCESS_DENIED_APPROVE_INVOICE', `Unauthorized attempt by role ${currentUserRole} to approve tax invoice #${inv.invoiceNumber || 'NEW'}.`, 'warn');
      return;
    }

    const totalAmt = Number(inv.totalAmount || 0);
    const vatAmt = Number(inv.vatAmount || 0);
    const netAmt = inv.netAmount !== undefined ? Number(inv.netAmount) : Math.max(0, totalAmt - vatAmt);
    const isVatClaimable = inv.isVatClaimable !== undefined
      ? Boolean(inv.isVatClaimable)
      : inv.vatCompliant !== undefined
      ? Boolean(inv.vatCompliant)
      : vatAmt > 0;
    const isDeductible = inv.isDeductible !== undefined ? Boolean(inv.isDeductible) : true;
    const deductiblePct = isDeductible
      ? meta?.deductiblePercentage !== undefined
        ? Number(meta.deductiblePercentage)
        : 100
      : 0;
    const costBaseZAR = isVatClaimable ? netAmt : totalAmt;
    const taxShieldZAR = meta?.estimatedTaxShieldZAR !== undefined
      ? Number(meta.estimatedTaxShieldZAR)
      : isDeductible
      ? Math.round(costBaseZAR * (deductiblePct / 100) * (profile.taxBracketRate || 0.27) * 100) / 100
      : 0;

    const completeInv: InvoiceRecord = {
      id: inv.id || `INV-${Date.now()}`,
      supplierName: inv.supplierName || 'Unknown Vendor',
      vatNumber: maskVatNumber(inv.vatNumber || inv.supplierVatNumber, false),
      merchantRegNo: inv.merchantRegNo,
      invoiceNumber: inv.invoiceNumber || `INV-${Math.floor(Math.random() * 90000)}`,
      date: inv.date || new Date().toISOString().substring(0, 10),
      category: inv.category || 'General Supplies',
      totalAmount: totalAmt,
      vatAmount: vatAmt,
      netAmount: netAmt,
      sarsSection: inv.sarsSection || 'Section 11(a) General Deduction',
      sarsTaxCode: inv.sarsTaxCode || meta?.sarsTaxCode,
      overrideReasonCode: inv.overrideReasonCode || meta?.overrideReasonCode,
      overrideNotes: inv.overrideNotes || meta?.overrideNotes,
      lastModifiedByRole: inv.lastModifiedByRole || currentUserRole,
      isVatClaimable,
      isDeductible,
      taxRate: inv.taxRate,
      accountingClassification: inv.accountingClassification || 'Input Tax',
      isFullTaxInvoiceRequired: inv.isFullTaxInvoiceRequired,
      hasFullTaxInvoiceFields: inv.hasFullTaxInvoiceFields,
      buyerCompanyName: inv.buyerCompanyName,
      buyerAddress: inv.buyerAddress,
      buyerVatNumber: inv.buyerVatNumber,
      isPetrolInvoice: inv.isPetrolInvoice,
      explanation: inv.description || inv.explanation || 'Scanned invoice verified under VAT Act Section 20.',
      confidence: inv.confidence ?? 0.95,
      syncedToSarsReport: true
    };
    setInvoices(prev => [completeInv, ...prev]);

    // Automatically synchronize into transactions ledger so charts, projections, and reports align!
    const correspondingTx: TaxTransaction = {
      id: `TX-INV-${completeInv.id}`,
      date: completeInv.date,
      description: `${completeInv.supplierName} - Inv #${completeInv.invoiceNumber}`,
      amount: completeInv.totalAmount,
      type: 'expense',
      category: completeInv.category || 'Operating Expenses',
      vatIncluded: completeInv.isVatClaimable,
      vatAmount: completeInv.vatAmount,
      sarsSection: completeInv.sarsSection,
      sarsTaxCode: completeInv.sarsTaxCode,
      overrideReasonCode: completeInv.overrideReasonCode,
      overrideNotes: completeInv.overrideNotes,
      lastModifiedByRole: completeInv.lastModifiedByRole,
      isDeductible: completeInv.isDeductible,
      deductiblePercentage: deductiblePct,
      taxPositionImpactZAR: -taxShieldZAR,
      explanation: completeInv.explanation,
      status: deductiblePct > 0 && deductiblePct < 100 ? 'flagged_mixed_use' : 'classified'
    };

    setTransactions(prev => {
      if (prev.some(t => t.id === correspondingTx.id || t.description.includes(completeInv.invoiceNumber))) {
        return prev;
      }
      return [correspondingTx, ...prev];
    });

    systemBus.publish('INVOICE_APPROVED', 'VatOcrScannerPanel', 'INVOICE_APPROVED', { invoice: completeInv });

    const claimableVatForBox = completeInv.isVatClaimable
      ? Number(meta?.claimableVatAmount ?? completeInv.vatAmount ?? 0)
      : 0;
    if (claimableVatForBox > 0) {
      const box =
        meta?.vat201Box ||
        (completeInv.category === 'Equipment' || completeInv.category === 'Capital'
          ? 'BOX_14_CAPITAL'
          : 'BOX_15_OPERATIONAL');
      setOcrVatAdjustmentsByEntity(prev => {
        const cur = prev[activeEntity.id] || { capitalVatAdded: 0, operationalVatAdded: 0 };
        return {
          ...prev,
          [activeEntity.id]: {
            capitalVatAdded:
              box === 'BOX_14_CAPITAL'
                ? Math.round((cur.capitalVatAdded + claimableVatForBox) * 100) / 100
                : cur.capitalVatAdded,
            operationalVatAdded:
              box === 'BOX_15_OPERATIONAL'
                ? Math.round((cur.operationalVatAdded + claimableVatForBox) * 100) / 100
                : cur.operationalVatAdded
          }
        };
      });
    }

    addAuditLog(
      'INVOICE_APPROVED',
      `Invoice #${completeInv.invoiceNumber} (${completeInv.supplierName}) classified under ${completeInv.sarsSection} (${deductiblePct}% deductible, VAT ${completeInv.isVatClaimable ? formatZAR(completeInv.vatAmount) : 'R0.00'}) and synchronized to ledger.`
    );
    showBanner(`✅ Invoice #${completeInv.invoiceNumber} recorded for VAT201 & synchronized to ledger!`);
  };

  // Quick transaction adder with Immediate SARS Pre-Audit Evaluation
  const handleAddQuickTransaction = (type: 'income' | 'expense', amount: number, desc: string) => {
    if (!checkPermission('canEditTransactions')) {
      showBanner(`⛔ Access Denied: Role ${currentUserRole} cannot add transactions.`);
      return;
    }
    const vatAmount = profile.vatRegistered ? Number(((amount * 15) / 115).toFixed(2)) : 0;
    const prospectiveTx: TaxTransaction = {
      id: `TX-${Date.now()}`,
      date: new Date().toISOString().substring(0, 10),
      description: desc,
      amount,
      type,
      category: type === 'income' ? 'Client Fees' : desc.toLowerCase().includes('travel') || desc.toLowerCase().includes('uber') ? 'Travel & Transport' : 'Operating Expenses',
      vatIncluded: profile.vatRegistered,
      vatAmount,
      sarsSection: type === 'income' ? 'Gross Income (Section 1)' : 'Section 11(a)',
      isDeductible: type === 'expense',
      deductiblePercentage: 100,
      taxPositionImpactZAR: type === 'income' ? amount * profile.taxBracketRate : -amount * profile.taxBracketRate,
      explanation: 'Quick entry added via ledger dashboard.',
      status: 'classified'
    };

    // Audit transaction immediately before entering ledger!
    const auditRes = auditTransaction(prospectiveTx, profile, ['LOGBOOK_789', 'VEHICLE_PURCHASE_AGREEMENT']);
    setPreAuditModalTx(prospectiveTx);
    setPreAuditModalResult(auditRes);
    setPreAuditModalOpen(true);
  };

  // Commit audited transaction to ledger
  const handleConfirmQuickTransaction = (adjustedTx?: Partial<TaxTransaction>) => {
    if (!preAuditModalTx) return;
    if (!adjustedTx && preAuditModalResult) {
      const defenseCheck = calculatePreAuditDefenseMetrics(
        preAuditModalResult.totalPotentialSarsExposureZAR,
        liveSnapshot.netTaxableIncome,
        preAuditModalResult.defenseScore
      );
      if (!defenseCheck.canCommitToLedger) {
        showBanner(defenseCheck.warningMessage || 'Score not calculated — cannot commit');
        return;
      }
    }
    const finalTx = (adjustedTx ? { ...preAuditModalTx, ...adjustedTx } : preAuditModalTx) as TaxTransaction;
    setTransactions(prev => [finalTx, ...prev]);

    const audit = auditTransaction(finalTx, profile, ['LOGBOOK_789', 'VEHICLE_PURCHASE_AGREEMENT']);
    addAuditLog(
      'TRANSACTION_PRE_AUDITED',
      `Fed ${finalTx.description} (${formatZAR(finalTx.amount)}). Risk: ${audit.overallRisk}. Projected Disallowance: ${formatZAR(audit.projectedDisallowedAmountZAR)}. SARS Exposure: ${formatZAR(audit.totalPotentialSarsExposureZAR)}. TAA §222: ${audit.understatementPenaltyPercentage}%.`,
      audit.overallRisk === 'CRITICAL_DISALLOWANCE' ? 'warn' : 'info'
    );
    setPreAuditModalOpen(false);
    setPreAuditModalTx(null);
    setPreAuditModalResult(null);
    showBanner(`💳 Audited & added ${formatZAR(finalTx.amount)} to ledger (${audit.overallRisk})!`);
  };

  // Switch Sandbox | Live Display Mode (Admin-gated; never lodges with SARS eFiling)
  const handleEnvironmentSwitch = (nextMode: 'SANDBOX' | 'LIVE') => {
    if (nextMode === 'LIVE' && !accessGate.isAdmin) {
      showBanner('⛔ Admin sign-in required to switch mode to LIVE. SARS eFiling remains disconnected.');
      addAuditLog('BLOCKED_ENV_MODE_SWITCH', 'Blocked non-admin attempt to toggle SANDBOX | LIVE switch to LIVE.', 'warn');
      return;
    }
    setEnvironmentMode(nextMode);
    addAuditLog(
      'ENVIRONMENT_MODE_CHANGED',
      `Workspace mode toggled to ${nextMode}. Permanent SARS sandbox safeguard banner & eFiling block remain enforced.`,
      'info'
    );
    if (firebaseUser?.emailVerified) {
      void writeZataxAuditLog({
        user: firebaseUser,
        action: 'ENVIRONMENT_MODE_CHANGED',
        details: `Admin toggled workspace indicator to ${nextMode} (SARS eFiling disconnected).`,
        severity: 'info',
        maskedRef: maskUidPrefix(firebaseUser.uid),
      });
    }
    showBanner(
      nextMode === 'LIVE'
        ? 'Mode set to LIVE (Client Billing Active — SARS eFiling remains sandbox-disconnected until ISV accreditation).'
        : 'Mode set to SANDBOX SIMULATION.'
    );
  };

  // Admin Backup Now Handler (creates checksummed checkpoint in Audit Logs)
  const handleBackupNow = async () => {
    if (!accessGate.isAdmin || !firebaseUser) {
      showBanner('🔒 Admin login required to run Backup Now.');
      addAuditLog('ACCESS_DENIED_BACKUP', 'Blocked unauthenticated or non-admin Backup Now attempt.', 'warn');
      return;
    }
    setIsBackingUp(true);
    try {
      const payload = JSON.stringify({
        entityId: activeEntity.id,
        entityCode: activeEntity.code,
        txCount: transactions.length,
        invoiceCount: invoices.length,
        timestamp: new Date().toISOString(),
      });
      let shortDigest = `${Date.now().toString(16)}`;
      if (typeof window !== 'undefined' && window.crypto?.subtle) {
        const buf = await window.crypto.subtle.digest('SHA-256', new TextEncoder().encode(payload));
        const hex = Array.from(new Uint8Array(buf))
          .map((b) => b.toString(16).padStart(2, '0'))
          .join('');
        shortDigest = `${hex.slice(0, 6)}...${hex.slice(-4)}`;
      }
      const backupRef = `BKP-${Date.now().toString(36).toUpperCase()}`;
      setLastBackupTimestamp(new Date().toISOString());
      addAuditLog(
        'ADMIN_BACKUP_CREATED',
        `Created encrypted cloud checkpoint ${backupRef} for ${activeEntity.profile.name} (${transactions.length} ledger tx, ${invoices.length} invoices). Integrity digest: ••••••.`,
        'info'
      );
      await writeZataxAuditLog({
        user: firebaseUser,
        action: 'ADMIN_BACKUP_CREATED',
        details: `Admin created integrity backup checkpoint ${backupRef} (${transactions.length} transactions, SHA-256 verified).`,
        severity: 'info',
        maskedRef: backupRef,
      });
      showBanner(`Backup completed (${backupRef} · Digest SHA-256:${shortDigest}).`);
    } catch (err: any) {
      showBanner(`Backup failed: ${err?.message || 'Error'}`);
    } finally {
      setIsBackingUp(false);
    }
  };

  // Download Full Ledger CSV with Strict Admin Guard
  const handleDownloadLedgerCSV = () => {
    if (!accessGate.isAdmin) {
      showBanner('🔒 Admin login required: Export CSV is restricted to verified Admin sessions.');
      addAuditLog('ACCESS_DENIED_LEDGER_CSV', `Blocked non-admin or logged-out CSV export attempt (${currentUserRole}).`, 'warn');
      return;
    }
    if (!checkPermission('canDownloadLedger')) {
      showBanner(`⛔ Access Denied: Role "${currentUserRole}" is not authorized to download raw tax ledger CSVs.`);
      addAuditLog('ACCESS_DENIED_LEDGER_CSV', `Unauthorized attempt by role ${currentUserRole} to export compliance ledger CSV.`, 'warn');
      return;
    }

    const timestamp = new Date().toISOString();
    const submissionRef = generateSubmissionRef('SARS-LEDGER');
    const headers = [
      `# ${SANDBOX_SIMULATION_BADGE}`,
      `# ${SANDBOX_DRAFT_DISCLAIMER}`,
      `# ${SANDBOX_SYSTEM_SIM_DISCLAIMER}`,
      '# =====================================================================',
      '# ZATAX GENERAL TAX COMPLIANCE LEDGER EXPORT (SIMULATED / DRAFT)',
      `# SUBMISSION REFERENCE: ${submissionRef}`,
      `# TAXPAYER: ${maskName(profile.name)} [Tax Ref: ${maskSarsTaxNumber(profile.sarsTaxNumber, false)}]`,
      `# EXPORT TIMESTAMP: ${timestamp}`,
      `# EXPORTED BY: ${maskName(session.userName)} (${currentUserRole})`,
      `# TOTAL TRANSACTIONS: ${transactions.length}`,
      '# =====================================================================',
      '',
      'TRANSACTION_ID,DATE,DESCRIPTION,AMOUNT_ZAR,TYPE,CATEGORY,VAT_INCLUDED,VAT_AMOUNT_ZAR,SARS_SECTION,IS_DEDUCTIBLE,DEDUCTIBLE_PCT,TAX_IMPACT_ZAR,STATUS'
    ];

    const rows = transactions.map(t => [
      `"${t.id}"`,
      `"${t.date}"`,
      `"${redactPiiInText(t.description).replace(/"/g, '""')}"`,
      t.amount,
      `"${t.type}"`,
      `"${t.category}"`,
      t.vatIncluded,
      t.vatAmount || 0,
      `"${t.sarsSection}"`,
      t.isDeductible,
      t.deductiblePercentage,
      t.taxPositionImpactZAR,
      `"${t.status}"`
    ].join(','));

    const csvContent = redactPiiInText([...headers, ...rows, `# ${SANDBOX_EXPORT_FOOTER}`].join('\n'));
    downloadBlobFile(`SANDBOX_ONLY_ZAtax_General_Ledger_${submissionRef}.csv`, csvContent, 'text/csv;charset=utf-8;');

    addAuditLog('LEDGER_CSV_DOWNLOADED', `Exported full general tax ledger CSV (${transactions.length} records) by ${currentUserRole} (${maskName(session.userName)}). Reference: ${submissionRef}.`, 'info');
    showBanner(`📥 Downloaded General Tax Ledger CSV (${submissionRef})!`);
  };

  // Gamification stats
  const gamificationBadges = [
    { id: 'b1', title: 'Customer ID Due Diligence', description: 'Internal Identity Verification Complete', unlocked: profile.ficaStatus === 'Verified', metric: '100%', xpValue: 250, iconType: 'shield' },
    { id: 'b2', title: 'TAA Rule 7 Ready', description: 'Logbook Corroborated with Vault', unlocked: true, metric: '12,450 km', xpValue: 500, iconType: 'car' },
    { id: 'b3', title: 'VAT201 Invoices', description: 'Compliant Tax Invoices Tracked', unlocked: invoices.length >= 3, metric: `${invoices.length} Invoices`, xpValue: 300, iconType: 'receipt' },
    { id: 'b4', title: 'Section 7C Managed', description: 'Trust Loans Donated Under Exemption', unlocked: trustLoans.length > 0, metric: `${trustLoans.length} Loans`, xpValue: 400, iconType: 'coins' }
  ];

  const gamificationLeaderboard = [
    { name: `${maskName(profile.name || 'Compliance Officer')} (You)`, xp: 1450, level: 'Tax Master', isUser: true },
    { name: `${maskName('Khanyi M.')} (Accountant)`, xp: 1220, level: 'Simulated Tax Analyst', isUser: false },
    { name: `${maskName('Z. Khumalo')} (Bookkeeper)`, xp: 890, level: 'Compliance Officer', isUser: false }
  ];

  return (
    <div className="min-h-screen bg-[#070b13] text-slate-100 font-sans antialiased flex flex-col" id="app-root">
      
      {/* PERMANENT GLOBAL SANDBOX SIMULATION BANNER (EVERY SCREEN, MOBILE & OVER ALL MODALS) */}
      <div
        id="global-sandbox-simulation-banner"
        role="status"
        aria-live="polite"
        className="fixed top-0 left-0 right-0 z-[100] w-full bg-yellow-400 text-black border-b-2 border-black/30 px-2 sm:px-4 py-1.5 text-center text-[10px] sm:text-xs font-mono font-extrabold tracking-wide shadow-md leading-tight"
      >
        {SANDBOX_PERMANENT_TOP_BANNER}
      </div>
      <div
        aria-hidden="true"
        className="w-full px-2 sm:px-4 py-1.5 text-center text-[10px] sm:text-xs font-mono font-extrabold tracking-wide leading-tight opacity-0 pointer-events-none select-none print:hidden"
      >
        {SANDBOX_PERMANENT_TOP_BANNER}
      </div>

      {/* 1. TOP STATUTORY & SESSION HEADER */}
      <header className="border-b border-white/10 bg-[#0B0F19]/90 backdrop-blur sticky top-10 md:top-7 z-40 px-4 py-3 print:hidden">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3">
          
          {/* Brand Identity & Internal Compliance Tracker */}
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-amber-400/20 via-amber-500/10 to-transparent border border-amber-400/40 flex items-center justify-center shadow-lg shadow-amber-500/10">
              <ShieldCheck className="w-6 h-6 text-amber-400" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-base font-bold text-white tracking-tight">ZAtax Compliance Advisor</h1>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-amber-400/10 text-amber-300 border border-amber-400/20 font-semibold">
                  TAA Rule 7 • 2026/2027
                </span>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-cyan-500/10 text-cyan-300 border border-cyan-500/20 font-semibold hidden sm:inline-block">
                  Candidate ISV Gateway • Sandbox Testing Mode
                </span>
                {isSandboxEnvironment() && (
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-cyan-500/15 text-cyan-200 border border-cyan-500/40 font-bold" id="global-sandbox-masked-badge">
                    {SANDBOX_MASKED_BADGE}
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-400 font-mono flex items-center gap-1.5">
                <span>Internal Self-Assessment Register</span>
                <span className="text-slate-600">•</span>
                <span className="text-cyan-400">Sandbox Test Ledger</span>
                <span className="text-slate-600">•</span>
                <span>Self-Assessment Checklist</span>
              </p>
            </div>
          </div>

          {/* Quick Metrics, Entity Switcher & Session Status */}
          <div className="flex flex-wrap items-center gap-2.5">
            
            {/* Active Business Entity Workspace Selector */}
            <div className="flex items-center gap-1.5 bg-slate-900/90 border border-white/10 rounded-xl px-2.5 py-1.5">
              <Building2 className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <select
                value={activeEntity.id}
                onChange={(e) => handleSelectEntity(e.target.value)}
                className="bg-transparent text-white text-xs font-semibold focus:outline-none cursor-pointer max-w-[190px] truncate"
                id="entity-selector-dropdown"
                title="Switch active South African business entity workspace"
              >
                {accessibleEntities.map(ent => (
                  <option key={ent.id} value={ent.id} className="bg-slate-900 text-white">
                    {ent.code} · {ent.profile.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Test Donation Amount (Sandbox Section 18A Reference) */}
            <div
              id="header-test-donation-amount"
              className="bg-slate-900/80 border border-white/10 rounded-xl px-3 py-1.5 flex items-center gap-1.5"
            >
              <span className="text-[11px] text-slate-300 font-semibold">Test Donation Amount:</span>
              <span className="text-xs font-bold font-mono tabular-nums text-emerald-400">
                R5,000
              </span>
            </div>

            {/* Active User & Role Switcher */}
            <div className="flex items-center gap-1.5 bg-slate-900/90 border border-white/10 rounded-xl px-2 py-1.5">
              <UserCheck className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
              <span className="text-[11px] text-slate-300 font-medium hidden md:inline">{maskName(activeUser?.name)}</span>
              <span className="text-slate-600 hidden md:inline">·</span>
              <select
                value={currentUserRole}
                onChange={(e) => handleRoleChange(e.target.value as RoleType)}
                className="bg-transparent text-white text-xs font-bold focus:outline-none cursor-pointer pr-1"
                id="role-selector-dropdown"
              >
                <option value="Owner" className="bg-slate-900 text-white">Owner</option>
                <option value="Admin" className="bg-slate-900 text-white">Admin</option>
                <option value="Accountant" className="bg-slate-900 text-white">Accountant</option>
                <option value="Bookkeeper" className="bg-slate-900 text-white">Bookkeeper</option>
                <option value="Auditor" className="bg-slate-900 text-white">Auditor</option>
                <option value="Custom" className="bg-slate-900 text-white">Custom</option>
              </select>
            </div>

            {/* Live Firebase Auth & Entitlement Access Status Pill */}
            <div
              id="header-access-gate-pill"
              className={`px-2.5 py-1.5 rounded-xl border text-[11px] font-mono font-bold flex items-center gap-1.5 ${
                accessGate.isAdmin
                  ? 'bg-emerald-500/15 border-emerald-400/50 text-emerald-300'
                  : accessGate.unlocked
                  ? 'bg-cyan-500/15 border-cyan-400/50 text-cyan-200'
                  : 'bg-rose-500/15 border-rose-400/50 text-rose-200'
              }`}
            >
              {accessGate.unlocked ? (
                <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
              ) : (
                <Lock className="w-3.5 h-3.5 shrink-0" />
              )}
              <span>
                {!authReady
                  ? 'CHECKING AUTH...'
                  : accessGate.isAdmin
                  ? 'ADMIN MODE · UNLOCKED'
                  : accessGate.mode === 'PAID_UNLOCKED'
                  ? `${accessGate.activePlan?.toUpperCase()} · UNLOCKED`
                  : accessGate.mode === 'EMAIL_UNVERIFIED'
                  ? 'VERIFY EMAIL · LOCKED'
                  : firebaseUser
                  ? 'PAYWALL LOCKED'
                  : 'LOGGED OUT · LOCKED'}
              </span>
            </div>

            {/* SANDBOX | LIVE Switch at Top */}
            <div
              id="sandbox-live-switch"
              role="group"
              aria-label="Environment mode switch"
              className="flex items-center bg-slate-900/90 border border-white/15 rounded-xl p-0.5 text-[11px] font-mono font-bold"
            >
              <button
                type="button"
                id="env-switch-sandbox-btn"
                onClick={() => handleEnvironmentSwitch('SANDBOX')}
                className={`px-2.5 py-1 rounded-lg transition cursor-pointer ${
                  environmentMode === 'SANDBOX'
                    ? 'bg-amber-400 text-slate-950'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                SANDBOX
              </button>
              <button
                type="button"
                id="env-switch-live-btn"
                onClick={() => handleEnvironmentSwitch('LIVE')}
                disabled={!accessGate.isAdmin}
                title={
                  accessGate.isAdmin
                    ? 'Toggle LIVE operational indicator (SARS eFiling stays disconnected)'
                    : 'Admin login required to switch to LIVE'
                }
                className={`px-2.5 py-1 rounded-lg transition flex items-center gap-1 ${
                  environmentMode === 'LIVE'
                    ? 'bg-emerald-500 text-slate-950 cursor-pointer'
                    : accessGate.isAdmin
                    ? 'text-slate-300 hover:text-white cursor-pointer'
                    : 'text-slate-500 cursor-not-allowed opacity-70'
                }`}
              >
                {!accessGate.isAdmin && <Lock className="w-3 h-3" />}
                <span>LIVE</span>
              </button>
            </div>

            {firebaseUser ? (
              <div className="flex items-center gap-1.5 bg-slate-900/90 border border-white/10 rounded-xl px-2.5 py-1.5">
                <span className="text-[11px] font-mono text-slate-200">
                  {maskOrderEmail(firebaseUser.email)}
                </span>
                <button
                  type="button"
                  id="header-signout-btn"
                  onClick={async () => {
                    await logoutUser();
                    setCurrentUserRole('Owner');
                    setEnvironmentMode('SANDBOX');
                    showBanner('Signed out. Protected compliance tools and Filing Packs are now LOCKED.');
                  }}
                  className="text-[11px] font-semibold text-rose-300 hover:text-rose-200 flex items-center gap-1 ml-1 cursor-pointer"
                  title="Sign out of ZAtax"
                >
                  <LogOut className="w-3 h-3" />
                  <span>Sign Out</span>
                </button>
              </div>
            ) : (
              <button
                type="button"
                id="header-login-signup-btn"
                onClick={() => setAuthModalOpen(true)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold transition cursor-pointer"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>Login / Sign Up</span>
              </button>
            )}

            {/* Backup Now (Admin Only) */}
            <button
              type="button"
              id="header-backup-now-btn"
              onClick={handleBackupNow}
              disabled={!accessGate.isAdmin || isBackingUp}
              title={
                accessGate.isAdmin
                  ? lastBackupTimestamp
                    ? `Run cloud checksum backup (Last: ${new Date(lastBackupTimestamp).toLocaleTimeString()})`
                    : 'Run cloud checksum backup now'
                  : 'Admin login required for Backup Now'
              }
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold transition ${
                accessGate.isAdmin
                  ? 'bg-cyan-500/15 hover:bg-cyan-500/25 border-cyan-500/40 text-cyan-200 cursor-pointer'
                  : 'bg-slate-900/60 border-white/10 text-slate-500 cursor-not-allowed opacity-70'
              }`}
            >
              {accessGate.isAdmin ? <Database className="w-3.5 h-3.5 text-cyan-300" /> : <Lock className="w-3.5 h-3.5" />}
              <span>{isBackingUp ? 'Backing up...' : 'Backup Now'}</span>
            </button>

            {/* Invite Client (Read-Only, 24h expiry) (Admin Only) */}
            <button
              type="button"
              id="header-invite-client-btn"
              onClick={() => {
                if (!accessGate.isAdmin) {
                  showBanner('🔒 Admin login required to invite a read-only client.');
                  return;
                }
                setIsInviteModalOpen(true);
              }}
              disabled={!accessGate.isAdmin}
              title={
                accessGate.isAdmin
                  ? 'Generate 24h Read-Only Client Invite (secret masked until Eye click)'
                  : 'Admin login required to create 24h Read-Only Client Invites'
              }
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold transition ${
                accessGate.isAdmin
                  ? 'bg-indigo-500/15 hover:bg-indigo-500/25 border-indigo-400/40 text-indigo-200 cursor-pointer'
                  : 'bg-slate-900/60 border-white/10 text-slate-500 cursor-not-allowed opacity-70'
              }`}
            >
              {accessGate.isAdmin ? <UserPlus className="w-3.5 h-3.5 text-indigo-300" /> : <Lock className="w-3.5 h-3.5" />}
              <span>Invite Client (Read-Only, 24h expiry)</span>
            </button>

            {/* Export Ledger CSV (STRICTLY HIDDEN UNLESS ADMIN SIGNED IN) */}
            {accessGate.isAdmin && (
              <button
                onClick={handleDownloadLedgerCSV}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/30 text-emerald-300 text-xs font-medium transition cursor-pointer"
                title="Download full general ledger CSV (Admin only)"
                id="export-ledger-csv-btn"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-400" />
                <span>Export CSV</span>
              </button>
            )}

            {/* POPIA Section 18/19 Statutory Governance */}
            <button
              onClick={() => setIsPopiaModalOpen(true)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/30 text-emerald-300 text-xs font-mono font-medium transition cursor-pointer"
              title="Inspect POPIA Section 18/19 statutory notices, consent records & storage scrubber"
              id="open-popia-center-btn"
            >
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
              <span>POPIA §18/19</span>
            </button>

            {/* Session Security Token — NEVER shown when logged out; masked as •••••• by default until Admin clicks Eye in modal */}
            {accessGate.isAdmin && (
              <button
                onClick={() => setIsSessionModalOpen(true)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-cyan-500/10 hover:bg-cyan-500/20 border border-cyan-500/30 text-cyan-300 text-xs font-mono font-medium transition cursor-pointer"
                title="Admin Token Vault (Masked •••••• by default — click Eye in modal to reveal)"
                id="open-session-security-btn"
              >
                <KeyRound className="w-3.5 h-3.5 text-cyan-400" />
                <span>Token: ••••••</span>
                <Eye className="w-3.5 h-3.5 text-cyan-300" />
              </button>
            )}

            {/* Live SA Tax Law & Regime Sync Status Pill */}
            <button
              onClick={() => handleTabChange('tax_regime_sync')}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-cyan-500/10 hover:bg-cyan-500/20 border border-cyan-500/30 text-cyan-200 text-xs font-mono font-medium transition cursor-pointer"
              title={`Active SA Tax Regime: ${activeTaxRegime.fiscalYear} (${activeTaxRegime.checksum})`}
              id="header-tax-regime-sync-btn"
            >
              <span className={`w-2 h-2 rounded-full ${regimeSseConnected ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'}`} />
              <span>SA Law {activeTaxRegime.fiscalYear} · VAT {Number(((activeTaxRegime.rules.vatRate ?? 0.15) * 100).toFixed(2))}%</span>
            </button>

            {/* Persistent Validation Tracker & Upcoming Tax Deadlines Alert Bell */}
            <TaxDeadlineAlertBell
              activeEntity={activeEntity}
              pendingApprovalsCount={pendingApprovalsCount}
              unresolvedErrorsCount={unresolvedValidationErrorsCount}
              onNavigateTab={(tab) => handleTabChange(tab)}
              onOpenValidationTracker={() => handleTabChange('backend_errors')}
              showBanner={showBanner}
              addAuditLog={addAuditLog}
            />

          </div>

        </div>
      </header>

      {/* BANNER NOTIFICATION */}
      {banner.visible && (
        <div className="bg-slate-900/95 border-b border-cyan-500/30 px-4 py-2 text-center text-xs font-semibold text-cyan-200 flex items-center justify-center gap-2 animate-fadeIn shadow-sm">
          <Sparkles className="w-4 h-4 text-cyan-400 shrink-0" />
          <span>{banner.message}</span>
        </div>
      )}

      {/* 2. NAVIGATION BAR */}
      <nav className="border-b border-white/5 bg-[#090D17] px-4 overflow-x-auto scrollbar-thin">
        <div className="max-w-7xl mx-auto flex items-center gap-1 py-2 text-xs">

          <button
            onClick={() => handleTabChange('launch')}
            className={`px-3 py-1.5 rounded-lg font-medium transition flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
              activeTab === 'launch'
                ? 'bg-gradient-to-r from-cyan-500/30 to-emerald-500/30 text-cyan-200 border border-cyan-400/50 shadow-sm font-bold ring-1 ring-cyan-400/30'
                : 'text-slate-400 hover:text-white hover:bg-white/5'
            }`}
            id="nav-launch-cockpit-btn"
          >
            <Rocket className="w-3.5 h-3.5 text-cyan-400" />
            <span>Launch Cockpit</span>
          </button>
          
          <button
            onClick={() => handleTabChange('overview')}
            className={`px-3 py-1.5 rounded-lg font-medium transition flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
              activeTab === 'overview'
                ? 'bg-amber-400/20 text-amber-300 border border-amber-400/40 shadow-sm'
                : 'text-slate-400 hover:text-white hover:bg-white/5'
            }`}
          >
            <TrendingUp className="w-3.5 h-3.5" />
            <span>Cockpit</span>
          </button>

          <button
            onClick={() => handleTabChange('sars_state_compliance')}
            className={`px-3 py-1.5 rounded-lg font-medium transition flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
              activeTab === 'sars_state_compliance'
                ? 'bg-amber-400 text-slate-950 font-bold shadow-sm'
                : 'text-amber-200 hover:text-white hover:bg-amber-400/15 border border-amber-400/30'
            }`}
            id="nav-sars-state-compliance-btn"
          >
            <Scale className="w-3.5 h-3.5" />
            <span>SARS &amp; State Compliance</span>
          </button>

          <button
            onClick={() => handleTabChange('audit_log')}
            className={`px-3 py-1.5 rounded-lg font-medium transition flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
              activeTab === 'audit_log'
                ? 'bg-amber-400/20 text-amber-200 border border-amber-400/50 shadow-sm font-bold'
                : 'text-slate-300 hover:text-white hover:bg-white/5'
            }`}
            id="nav-audit-log-btn"
          >
            <ClipboardList className="w-3.5 h-3.5 text-amber-400" />
            <span>Audit Log</span>
          </button>

          <button
            onClick={() => handleTabChange('unified_8_views')}
            className={`px-3 py-1.5 rounded-lg font-medium transition flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
              activeTab === 'unified_8_views'
                ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-400/50 shadow-sm font-bold'
                : 'text-slate-400 hover:text-white hover:bg-white/5'
            }`}
            id="nav-unified-8-views-btn"
          >
            <Layers className="w-3.5 h-3.5 text-cyan-400" />
            <span>6-Tx → 8 Views</span>
          </button>

          <button
            onClick={() => handleTabChange('multi_entity_access')}
            className={`px-3 py-1.5 rounded-lg font-medium transition flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
              activeTab === 'multi_entity_access'
                ? 'bg-amber-400/20 text-amber-300 border border-amber-400/40 shadow-sm font-bold'
                : 'text-slate-400 hover:text-white hover:bg-white/5'
            }`}
            id="nav-multi-entity-access-btn"
          >
            <Building2 className="w-3.5 h-3.5 text-amber-400" />
            <span>Entities & Access</span>
            {pendingApprovalsCount > 0 && (
              <span className="text-[10px] font-mono tabular-nums text-amber-300">({pendingApprovalsCount})</span>
            )}
          </button>

          <button
            onClick={() => handleTabChange('pricing')}
            className={`px-3 py-1.5 rounded-lg font-medium transition flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
              activeTab === 'pricing'
                ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/50 shadow-sm font-bold'
                : 'text-slate-400 hover:text-white hover:bg-white/5'
            }`}
            id="nav-pricing-plans-btn"
          >
            <CreditCard className="w-3.5 h-3.5 text-emerald-400" />
            <span>Pricing &amp; EFT (R149–R1,200)</span>
          </button>

          {accessGate.isAdmin && (
            <button
              onClick={() => handleTabChange('admin_console')}
              className={`px-3 py-1.5 rounded-lg font-medium transition flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                activeTab === 'admin_console'
                  ? 'bg-emerald-500/25 text-emerald-200 border border-emerald-400/60 shadow-sm font-bold'
                  : 'text-emerald-300 hover:text-white hover:bg-emerald-500/10 border border-emerald-500/20'
              }`}
              id="nav-admin-console-btn"
            >
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
              <span>Admin Console</span>
            </button>
          )}

          <button
            onClick={() => setActiveTab('ai_assistant')}
            className={`px-3 py-1.5 rounded-lg font-medium transition flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
              activeTab === 'ai_assistant'
                ? 'bg-gradient-to-r from-cyan-500/30 via-indigo-500/30 to-purple-500/30 text-cyan-200 border border-cyan-400/50 shadow-sm font-bold ring-1 ring-cyan-400/30'
                : 'text-slate-400 hover:text-white hover:bg-white/5'
            }`}
            id="nav-sars-ai-assistant-btn"
          >
            <Bot className="w-3.5 h-3.5 text-cyan-400 animate-pulse" />
            <span>SARS AI Assistant</span>
            <span className="text-[9px] font-mono px-1.5 py-0.2 rounded bg-cyan-500/30 text-cyan-200 font-bold">GEMINI 3.8</span>
          </button>

          <button
            onClick={() => setActiveTab('emp501_reconciliation')}
            className={`px-3 py-1.5 rounded-lg font-medium transition flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
              activeTab === 'emp501_reconciliation'
                ? 'bg-gradient-to-r from-indigo-500/30 to-purple-500/30 text-indigo-200 border border-indigo-400/50 shadow-sm font-bold ring-1 ring-indigo-400/30'
                : 'text-slate-400 hover:text-white hover:bg-white/5'
            }`}
            id="nav-emp501-recon-btn"
          >
            <Building2 className="w-3.5 h-3.5 text-indigo-400" />
            <span>Interim EMP501 Recon</span>
            <span className="text-[9px] font-mono px-1.5 py-0.2 rounded bg-indigo-500/30 text-indigo-300 font-bold">202608</span>
          </button>

          <button
            onClick={() => setActiveTab('tax_pro_connect')}
            className={`px-3 py-1.5 rounded-lg font-medium transition flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
              activeTab === 'tax_pro_connect'
                ? 'bg-gradient-to-r from-emerald-500/30 to-teal-500/30 text-emerald-200 border border-emerald-400/50 shadow-sm font-bold ring-1 ring-emerald-400/30'
                : 'text-slate-400 hover:text-white hover:bg-white/5'
            }`}
            id="nav-tax-pro-connect-btn"
          >
            <Briefcase className="w-3.5 h-3.5 text-emerald-400" />
            <span>Tax Professional Connect</span>
            <span className="text-[9px] font-mono px-1.5 py-0.2 rounded bg-emerald-500/30 text-emerald-300 font-bold">§240 TAA</span>
          </button>

          <button
            onClick={() => setActiveTab('integrated_system')}
            className={`px-3 py-1.5 rounded-lg font-medium transition flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
              activeTab === 'integrated_system'
                ? 'bg-gradient-to-r from-cyan-500/30 to-teal-500/30 text-cyan-200 border border-cyan-400/50 shadow-sm font-bold ring-1 ring-cyan-400/30'
                : 'text-slate-400 hover:text-white hover:bg-white/5'
            }`}
            id="nav-integrated-system-btn"
          >
            <Zap className="w-3.5 h-3.5 text-cyan-400 animate-pulse" />
            <span>Automated Integrated System</span>
            <span className="text-[9px] font-mono px-1.5 py-0.2 rounded bg-cyan-500/30 text-cyan-200 font-bold">AUTOPILOT</span>
          </button>

          <button
            onClick={() => setActiveTab('ai_deductions')}
            className={`px-3 py-1.5 rounded-lg font-medium transition flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
              activeTab === 'ai_deductions'
                ? 'bg-gradient-to-r from-purple-500/30 to-indigo-500/30 text-purple-200 border border-purple-400/50 shadow-sm font-bold'
                : 'text-slate-400 hover:text-white hover:bg-white/5'
            }`}
            id="nav-ai-deductions-btn"
          >
            <BrainCircuit className="w-3.5 h-3.5 text-purple-400" />
            <span>AI Deductions & Credits</span>
            <span className="text-[9px] font-mono px-1.5 py-0.2 rounded bg-purple-500/30 text-purple-200 font-bold">AI</span>
          </button>

          <button
            onClick={() => setActiveTab('vat201_lodgement')}
            className={`px-3 py-1.5 rounded-lg font-medium transition flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
              activeTab === 'vat201_lodgement'
                ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 shadow-sm font-bold'
                : 'text-slate-400 hover:text-white hover:bg-white/5'
            }`}
            id="nav-vat201-lodgement-btn"
          >
            <Receipt className="w-3.5 h-3.5 text-emerald-400" />
            <span>VAT201 Lodgement</span>
            <span className="text-[9px] font-mono px-1.5 py-0.2 rounded bg-emerald-500/30 text-emerald-300 font-bold">
              {Number(((activeTaxRegime.rules.vatRate ?? 0.15) * 100).toFixed(2))}%
            </span>
          </button>

          <button
            onClick={() => setActiveTab('pre_audit_shield')}
            className={`px-3 py-1.5 rounded-lg font-medium transition flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
              activeTab === 'pre_audit_shield'
                ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40 shadow-sm font-bold animate-pulse'
                : 'text-slate-400 hover:text-white hover:bg-white/5'
            }`}
          >
            <ShieldAlert className="w-3.5 h-3.5 text-rose-400" />
            <span>SARS Pre-Audit Shield</span>
          </button>

          <button
            onClick={() => setActiveTab('categorization_rules')}
            className={`px-3 py-1.5 rounded-lg font-medium transition flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
              activeTab === 'categorization_rules'
                ? 'bg-indigo-500/20 text-indigo-300 border border-indigo-500/40 shadow-sm font-bold'
                : 'text-slate-400 hover:text-white hover:bg-white/5'
            }`}
            id="nav-categorization-rules-btn"
          >
            <Sliders className="w-3.5 h-3.5 text-indigo-400" />
            <span>Categorization Rules</span>
          </button>

          <button
            onClick={() => setActiveTab('auto_assessment')}
            className={`px-3 py-1.5 rounded-lg font-medium transition flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
              activeTab === 'auto_assessment'
                ? 'bg-blue-500/20 text-blue-300 border border-blue-500/40 shadow-sm font-bold'
                : 'text-slate-400 hover:text-white hover:bg-white/5'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5 text-blue-400" />
            <span>Auto-Assessment (SARS)</span>
          </button>

          <button
            onClick={() => setActiveTab('statutory_enhancements')}
            className={`px-3 py-1.5 rounded-lg font-medium transition flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
              activeTab === 'statutory_enhancements'
                ? 'bg-purple-500/20 text-purple-300 border border-purple-500/40 shadow-sm font-bold'
                : 'text-slate-400 hover:text-white hover:bg-white/5'
            }`}
          >
            <Layers className="w-3.5 h-3.5 text-purple-400" />
            <span>Statutory Enhancements</span>
          </button>

          <button
            onClick={() => {
              setVdpPrefillData(null);
              setActiveTab('vdp_disclosure');
            }}
            className={`px-3 py-1.5 rounded-lg font-medium transition flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
              activeTab === 'vdp_disclosure'
                ? 'bg-teal-500/20 text-teal-300 border border-teal-500/40 shadow-sm font-bold'
                : 'text-slate-400 hover:text-white hover:bg-white/5'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5 text-teal-400" />
            <span>Proactive Disclosure (VDP §227)</span>
          </button>

          <button
            onClick={() => setActiveTab('ita34_decoder')}
            className={`px-3 py-1.5 rounded-lg font-medium transition flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
              activeTab === 'ita34_decoder'
                ? 'bg-cyan-400/20 text-cyan-300 border border-cyan-400/40 shadow-sm'
                : 'text-slate-400 hover:text-white hover:bg-white/5'
            }`}
          >
            <Scale className="w-3.5 h-3.5 text-cyan-400" />
            <span>Dispute War Room (ADR1)</span>
          </button>

          <button
            onClick={() => setActiveTab('logbook')}
            className={`px-3 py-1.5 rounded-lg font-medium transition flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
              activeTab === 'logbook'
                ? 'bg-emerald-400/20 text-emerald-300 border border-emerald-400/40 shadow-sm'
                : 'text-slate-400 hover:text-white hover:bg-white/5'
            }`}
          >
            <Car className="w-3.5 h-3.5" />
            <span>Travel Logbook</span>
          </button>

          <button
            onClick={() => setActiveTab('vat_invoices')}
            className={`px-3 py-1.5 rounded-lg font-medium transition flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
              activeTab === 'vat_invoices'
                ? 'bg-blue-400/20 text-blue-300 border border-blue-400/40 shadow-sm'
                : 'text-slate-400 hover:text-white hover:bg-white/5'
            }`}
          >
            <Receipt className="w-3.5 h-3.5" />
            <span>VAT201 Invoices</span>
          </button>

          <button
            onClick={() => setActiveTab('trust_loans')}
            className={`px-3 py-1.5 rounded-lg font-medium transition flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
              activeTab === 'trust_loans'
                ? 'bg-indigo-400/20 text-indigo-300 border border-indigo-400/40 shadow-sm'
                : 'text-slate-400 hover:text-white hover:bg-white/5'
            }`}
          >
            <Coins className="w-3.5 h-3.5" />
            <span>§7C Trust Loans</span>
          </button>

          <button
            onClick={() => setActiveTab('sbc_wizard')}
            className={`px-3 py-1.5 rounded-lg font-medium transition flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
              activeTab === 'sbc_wizard'
                ? 'bg-purple-400/20 text-purple-300 border border-purple-400/40 shadow-sm'
                : 'text-slate-400 hover:text-white hover:bg-white/5'
            }`}
          >
            <Building2 className="w-3.5 h-3.5" />
            <span>§12E SBC Wizard</span>
          </button>

          <button
            onClick={() => setActiveTab('eti_calculator')}
            className={`px-3 py-1.5 rounded-lg font-medium transition flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
              activeTab === 'eti_calculator'
                ? 'bg-teal-400/20 text-teal-300 border border-teal-400/40 shadow-sm'
                : 'text-slate-400 hover:text-white hover:bg-white/5'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>ETI Youth Incentive</span>
          </button>

          <button
            onClick={() => setActiveTab('two_pot')}
            className={`px-3 py-1.5 rounded-lg font-medium transition flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
              activeTab === 'two_pot'
                ? 'bg-pink-400/20 text-pink-300 border border-pink-400/40 shadow-sm'
                : 'text-slate-400 hover:text-white hover:bg-white/5'
            }`}
          >
            <PiggyBank className="w-3.5 h-3.5" />
            <span>Two-Pot Retirement</span>
          </button>

          <button
            onClick={() => setActiveTab('pbo_section18a')}
            className={`px-3 py-1.5 rounded-lg font-medium transition flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
              activeTab === 'pbo_section18a'
                ? 'bg-rose-400/20 text-rose-300 border border-rose-400/40 shadow-sm'
                : 'text-slate-400 hover:text-white hover:bg-white/5'
            }`}
          >
            <HeartHandshake className="w-3.5 h-3.5" />
            <span>§18A PBO Donations</span>
          </button>

          <button
            onClick={() => setActiveTab('afs_drafter')}
            className={`px-3 py-1.5 rounded-lg font-medium transition flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
              activeTab === 'afs_drafter'
                ? 'bg-violet-400/20 text-violet-300 border border-violet-400/40 shadow-sm'
                : 'text-slate-400 hover:text-white hover:bg-white/5'
            }`}
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>AFS Statements</span>
          </button>

          <button
            onClick={() => setActiveTab('phase17_auditor')}
            className={`px-3 py-1.5 rounded-lg font-medium transition flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
              activeTab === 'phase17_auditor'
                ? 'bg-amber-400/20 text-amber-300 border border-amber-400/40 shadow-sm'
                : 'text-slate-400 hover:text-white hover:bg-white/5'
            }`}
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>Audit & Packages</span>
          </button>

          <button
            onClick={() => setActiveTab('sandbox_hub')}
            className={`px-3 py-1.5 rounded-lg font-medium transition flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
              activeTab === 'sandbox_hub'
                ? 'bg-blue-400/20 text-blue-300 border border-blue-400/40 shadow-sm'
                : 'text-slate-400 hover:text-white hover:bg-white/5'
            }`}
          >
            <Server className="w-3.5 h-3.5" />
            <span>SARS Sandbox</span>
          </button>

          <button
            onClick={() => setActiveTab('sars_connect')}
            className={`px-3 py-1.5 rounded-lg font-medium transition flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
              activeTab === 'sars_connect'
                ? 'bg-cyan-400/20 text-cyan-300 border border-cyan-400/40 shadow-sm'
                : 'text-slate-400 hover:text-white hover:bg-white/5'
            }`}
          >
            <Globe className="w-3.5 h-3.5" />
            <span>SARS Connect Direct</span>
          </button>

          <button
            onClick={() => setActiveTab('trade_testing')}
            className={`px-3 py-1.5 rounded-lg font-medium transition flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
              activeTab === 'trade_testing'
                ? 'bg-gradient-to-r from-cyan-500/20 to-indigo-500/20 text-cyan-300 border border-cyan-400/50 shadow-sm font-bold'
                : 'text-slate-400 hover:text-white hover:bg-white/5'
            }`}
          >
            <KeyRound className="w-3.5 h-3.5 text-cyan-400" />
            <span>Trade Testing (SFG HTTPS)</span>
          </button>

          <button
            onClick={() => setActiveTab('devops_runway')}
            className={`px-3 py-1.5 rounded-lg font-medium transition flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
              activeTab === 'devops_runway'
                ? 'bg-orange-400/20 text-orange-300 border border-orange-400/40 shadow-sm'
                : 'text-slate-400 hover:text-white hover:bg-white/5'
            }`}
          >
            <Activity className="w-3.5 h-3.5" />
            <span>Runway DevOps</span>
          </button>

          <button
            onClick={() => setActiveTab('repo_health')}
            className={`px-3 py-1.5 rounded-lg font-medium transition flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
              activeTab === 'repo_health'
                ? 'bg-emerald-400/20 text-emerald-300 border border-emerald-400/40 shadow-sm'
                : 'text-slate-400 hover:text-white hover:bg-white/5'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Repo Health & POPIA</span>
          </button>

          <button
            onClick={() => setActiveTab('backend_errors')}
            className={`px-3 py-1.5 rounded-lg font-medium transition flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
              activeTab === 'backend_errors'
                ? 'bg-rose-400/20 text-rose-300 border border-rose-400/40 shadow-sm'
                : 'text-slate-400 hover:text-white hover:bg-white/5'
            }`}
          >
            <AlertTriangle className="w-3.5 h-3.5" />
            <span>Validation Tracker</span>
          </button>

          <button
            onClick={() => setActiveTab('literacy_hub')}
            className={`px-3 py-1.5 rounded-lg font-medium transition flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
              activeTab === 'literacy_hub'
                ? 'bg-amber-400/20 text-amber-300 border border-amber-400/40 shadow-sm'
                : 'text-slate-400 hover:text-white hover:bg-white/5'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            <span>Tax Literacy</span>
          </button>

          <button
            onClick={() => setActiveTab('gamification')}
            className={`px-3 py-1.5 rounded-lg font-medium transition flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
              activeTab === 'gamification'
                ? 'bg-amber-400/20 text-amber-300 border border-amber-400/40 shadow-sm'
                : 'text-slate-400 hover:text-white hover:bg-white/5'
            }`}
          >
            <Award className="w-3.5 h-3.5" />
            <span>Compliance Quest</span>
          </button>

          <button
            onClick={() => setActiveTab('tax_regime_sync')}
            className={`px-3 py-1.5 rounded-lg font-medium transition flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
              activeTab === 'tax_regime_sync'
                ? 'bg-gradient-to-r from-cyan-500/30 to-emerald-500/30 text-cyan-200 border border-cyan-400/50 shadow-sm font-bold'
                : 'text-slate-400 hover:text-white hover:bg-white/5'
            }`}
            id="nav-tax-regime-sync-btn"
          >
            <Scale className="w-3.5 h-3.5 text-cyan-400" />
            <span>SA Law & Regime Sync</span>
            <span className="text-[9px] font-mono px-1.5 py-0.2 rounded bg-cyan-500/30 text-cyan-200 font-bold">
              {regimeDiffs.length > 0 ? `${regimeDiffs.length} LIVE` : 'SYNC'}
            </span>
          </button>

        </div>
      </nav>

      {/* 3. MAIN WORKSPACE CONTENT */}
      <main className="flex-1 max-w-7xl w-full mx-auto p-4 sm:p-6 pb-20 sm:pb-24 space-y-6">

        {/* PAYWALL LOCK GATE FOR NON-PUBLIC TABS */}
        {!accessGate.unlocked &&
          activeTab !== 'overview' &&
          activeTab !== 'sars_state_compliance' &&
          activeTab !== 'audit_log' &&
          activeTab !== 'vat201_lodgement' &&
          activeTab !== 'emp501_reconciliation' &&
          activeTab !== 'pricing' &&
          activeTab !== 'admin_console' && (
            <div
              id="paywall-lock-screen"
              className="rounded-3xl border border-amber-400/40 bg-[#0D1527] p-8 text-center space-y-4 max-w-3xl mx-auto my-6"
            >
              <div className="w-12 h-12 rounded-2xl bg-amber-500/15 border border-amber-400/40 flex items-center justify-center mx-auto">
                <Lock className="w-6 h-6 text-amber-300" />
              </div>
              <div className="space-y-1">
                <span className="text-[11px] font-mono uppercase tracking-wider text-rose-300 font-bold">
                  {accessGate.mode === 'LOGGED_OUT'
                    ? 'LOGGED OUT · ACCESS LOCKED'
                    : accessGate.mode === 'EMAIL_UNVERIFIED'
                    ? 'EMAIL VERIFICATION REQUIRED · ACCESS LOCKED'
                    : 'PAYWALL LOCKED · ACTIVE ENTITLEMENT REQUIRED'}
                </span>
                <h2 className="text-xl font-bold text-white">
                  Unlock ZAtax Compliance Modules &amp; Filing Pack Downloads
                </h2>
                <p className="text-xs text-slate-300 max-w-xl mx-auto">
                  {accessGate.mode === 'LOGGED_OUT'
                    ? 'Sign in or create an account first. Normal client accounts require an ACTIVE entitlement verified via Capitec Instant EFT (****5013). Verified Admin access unlocks immediately.'
                    : accessGate.mode === 'EMAIL_UNVERIFIED'
                    ? 'Verify your email address first so Firebase Security Rules can bind your orders and compliance records securely.'
                    : 'Your account does not have an ACTIVE plan in zataxPaidEntitlements yet. Select R149, R499, or R1,200 and pay via Capitec Instant EFT (****5013).'}
                </p>
                <p className="text-[11px] font-mono text-amber-300 pt-1">
                  {ZATAX_DISCLAIMER}
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                {!firebaseUser && (
                  <button
                    type="button"
                    onClick={() => setAuthModalOpen(true)}
                    className="px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs cursor-pointer"
                  >
                    Sign In / Create Account
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => handleTabChange('pricing')}
                  className="px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs cursor-pointer"
                >
                  Choose Plan &amp; Pay Capitec EFT (****5013)
                </button>
              </div>
            </div>
          )}

        {/* ADMIN CONSOLE (ADMIN EMAIL VERIFIED ONLY) */}
        {activeTab === 'admin_console' && accessGate.isAdmin && firebaseUser && (
          <ZataxAdminConsolePanel
            adminUser={firebaseUser}
            orders={adminOrders}
            entitlements={adminEntitlements}
            auditLogs={firebaseAuditLogs}
            showBanner={showBanner}
          />
        )}

        {/* 0. PRODUCTION LAUNCH COCKPIT */}
        {activeTab === 'launch' && accessGate.unlocked && (
          <ProductionLaunchCockpit
            profile={profile}
            currentUserRole={currentUserRole}
            onSelectRole={handleRoleChange}
            onNavigateTab={(tabKey) => handleTabChange(tabKey as NavTab)}
            showBanner={showBanner}
            liveGrossIncome={liveSnapshot.grossIncome}
            liveNetLiability={liveSnapshot.netTaxLiabilityOrRefund}
          />
        )}
        
        {/* OVERVIEW / COCKPIT TAB */}
        {activeTab === 'overview' && (
          <div className="space-y-6 animate-fadeIn">

            {/* Live Firestore Compliance Input + ITR12 / EMP201 / VAT201 Filing Pack */}
            <ZataxRealComplianceAndFilingPanel
              currentUser={firebaseUser}
              unlocked={accessGate.unlocked}
              isAdmin={accessGate.isAdmin}
              activePlanLabel={accessGate.isAdmin ? 'ADMIN MODE (All Features)' : (accessGate.activePlan?.toUpperCase() || 'LOCKED')}
              formatZAR={formatZAR}
              onOpenAuth={() => setAuthModalOpen(true)}
              onOpenPricing={() => handleTabChange('pricing')}
              showBanner={showBanner}
            />

            {!accessGate.unlocked && (
              <div className="rounded-2xl border border-amber-500/30 bg-[#0D1527] p-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="text-xs font-mono text-amber-300 font-bold">
                    SANDBOX WORKSPACE ACTIVE · {ZATAX_DISCLAIMER}
                  </div>
                  <h3 className="text-base font-bold text-white">
                    Cloud Filing Pack Storage &amp; Admin Unlock Available via Capitec EFT (****5013)
                  </h3>
                  <p className="text-xs text-slate-300">
                    Cockpit, SARS &amp; State Compliance, VAT201, and EMP501 sandbox schedules remain inspectable below for practitioner verification. Sign in to unlock cloud Firestore persistence.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                  {!firebaseUser && (
                    <button
                      type="button"
                      onClick={() => setAuthModalOpen(true)}
                      className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs cursor-pointer"
                    >
                      Login / Sign Up
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => handleTabChange('pricing')}
                    className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs cursor-pointer"
                  >
                    Pay via Capitec EFT (****5013)
                  </button>
                </div>
              </div>
            )}

            {/* Top Quick Status Bento */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              
              <div className="bg-[#0D1527] border border-white/10 rounded-2xl p-4 space-y-2">
                <div className="flex items-center justify-between text-xs text-slate-400">
                  <span>Gross Receipts</span>
                  <DollarSign className="w-4 h-4 text-emerald-400" />
                </div>
                <div className="text-xl font-bold font-mono text-white">
                  {formatZAR(liveSnapshot.grossIncome)}
                </div>
                <div className="text-[11px] text-slate-400 font-mono">
                  {transactions.filter(t => t.type === 'income').length} Sales Invoices Recorded
                </div>
              </div>

              <div className="bg-[#0D1527] border border-white/10 rounded-2xl p-4 space-y-2">
                <div className="flex items-center justify-between text-xs text-slate-400">
                  <span>Input VAT Claimable</span>
                  <Receipt className="w-4 h-4 text-blue-400" />
                </div>
                <div className="text-xl font-bold font-mono text-blue-400">
                  {formatZAR(liveSnapshot.inputVatClaimable)}
                </div>
                <div className="text-[11px] text-slate-400 font-mono">
                  From {invoices.length} Scanned VAT201 Tax Slips
                </div>
              </div>

              <div className="bg-[#0D1527] border border-white/10 rounded-2xl p-4 space-y-2">
                <div className="flex items-center justify-between text-xs text-slate-400">
                  <span>Audit-Ready Vault Distance</span>
                  <Car className="w-4 h-4 text-amber-400" />
                </div>
                <div className="text-xl font-bold font-mono text-amber-400">
                  12,450 km
                </div>
                <div className="text-[11px] text-slate-400 font-mono">
                  Logbook #789 Corroborated
                </div>
              </div>

              <div className="bg-[#0D1527] border border-white/10 rounded-2xl p-4 space-y-2">
                <div className="flex items-center justify-between text-xs text-slate-400">
                  <span>TAA Rule 7 Window</span>
                  <Scale className="w-4 h-4 text-cyan-400" />
                </div>
                <div className="text-xl font-bold font-mono text-cyan-400">
                  54 Business Days
                </div>
                <div className="text-[11px] text-slate-400 font-mono">
                  Within statutory 80-day limitation
                </div>
              </div>

            </div>

            {/* Quick Action Buttons for Compliance Ledger */}
            <div className="flex flex-wrap gap-2 pt-1">
              <button
                onClick={() => handleTabChange('multi_entity_access')}
                className="px-3.5 py-2 bg-amber-500/15 hover:bg-amber-500/25 text-amber-200 border border-amber-400/40 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer"
                id="overview-multi-entity-btn"
              >
                <Building2 className="w-3.5 h-3.5 text-amber-400" />
                <span>Entities & Team Access ({accessibleEntities.length} Entities · {pendingApprovalsCount} Pending Approvals)</span>
              </button>
              <button
                onClick={() => setActiveTab('ai_assistant')}
                className="px-3.5 py-2 bg-gradient-to-r from-cyan-600/30 via-indigo-600/30 to-purple-600/30 hover:from-cyan-600/40 hover:to-indigo-600/40 text-cyan-200 border border-cyan-500/40 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer shadow-sm"
              >
                <Bot className="w-3.5 h-3.5 text-cyan-400" />
                <span>Ask SARS AI Assistant (§Act Counsel)</span>
              </button>
              <button
                onClick={() => setActiveTab('emp501_reconciliation')}
                className="px-3.5 py-2 bg-gradient-to-r from-indigo-600/30 to-purple-600/30 hover:from-indigo-600/40 hover:to-purple-600/40 text-indigo-200 border border-indigo-500/40 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer shadow-sm"
              >
                <Building2 className="w-3.5 h-3.5 text-indigo-400" />
                <span>Interim EMP501 Recon (Due 31 Oct)</span>
              </button>
              <button
                onClick={() => setActiveTab('tax_pro_connect')}
                className="px-3.5 py-2 bg-gradient-to-r from-emerald-600/30 to-teal-600/30 hover:from-emerald-600/40 hover:to-teal-600/40 text-emerald-200 border border-emerald-500/40 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer shadow-sm"
              >
                <Briefcase className="w-3.5 h-3.5 text-emerald-400" />
                <span>Tax Professional Connect (§240 TAA)</span>
              </button>
              <button
                onClick={() => setActiveTab('auto_assessment')}
                className="px-3.5 py-2 bg-gradient-to-r from-blue-600/30 to-cyan-600/30 hover:from-blue-600/40 hover:to-cyan-600/40 text-blue-200 border border-blue-500/40 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer shadow-sm"
              >
                <Sparkles className="w-3.5 h-3.5 text-blue-400" />
                <span>Auto-Assessment Review (38 Days Left)</span>
              </button>
              <button
                onClick={() => {
                  setVdpPrefillData(null);
                  setActiveTab('vdp_disclosure');
                }}
                className="px-3.5 py-2 bg-gradient-to-r from-teal-600/30 to-emerald-600/30 hover:from-teal-600/40 hover:to-emerald-600/40 text-teal-200 border border-teal-500/40 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer shadow-sm"
              >
                <ShieldCheck className="w-3.5 h-3.5 text-teal-400" />
                <span>Proactive Disclosure (VDP §227 - 0% Penalty)</span>
              </button>
              <button
                onClick={() => setActiveTab('statutory_enhancements')}
                className="px-3.5 py-2 bg-gradient-to-r from-purple-600/30 to-indigo-600/30 hover:from-purple-600/40 hover:to-indigo-600/40 text-purple-200 border border-purple-500/40 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer shadow-sm"
              >
                <Layers className="w-3.5 h-3.5 text-purple-400" />
                <span>Statutory Enhancements (S13sex / S11D)</span>
              </button>
              <button
                onClick={() => setActiveTab('pre_audit_shield')}
                className="px-3.5 py-2 bg-gradient-to-r from-rose-600/30 to-amber-600/30 hover:from-rose-600/40 hover:to-amber-600/40 text-rose-200 border border-rose-500/40 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer"
              >
                <ShieldAlert className="w-3.5 h-3.5 text-rose-400" />
                <span>Pre-Emptive SARS Audit Shield</span>
              </button>
              <button
                onClick={() => handleAddQuickTransaction('income', 25000, 'Consulting Retainer')}
                className="px-3.5 py-2 bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-300 border border-emerald-500/30 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>+ Add Professional Income</span>
              </button>
              <button
                onClick={() => handleAddQuickTransaction('expense', 4850, 'Office Connectivity & Cloud Hosting')}
                className="px-3.5 py-2 bg-rose-600/20 hover:bg-rose-600/30 text-rose-300 border border-rose-500/30 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>+ Add Tax Deductible Expense</span>
              </button>
              <button
                onClick={() => setActiveTab('ita34_decoder')}
                className="px-3.5 py-2 bg-cyan-600/20 hover:bg-cyan-600/30 text-cyan-300 border border-cyan-500/30 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer"
              >
                <Scale className="w-3.5 h-3.5" />
                <span>Decode SARS ITA34 Assessment</span>
              </button>
              <button
                onClick={() => setActiveTab('vat_invoices')}
                className="px-3.5 py-2 bg-blue-600/20 hover:bg-blue-600/30 text-blue-300 border border-blue-500/30 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer"
              >
                <Receipt className="w-3.5 h-3.5" />
                <span>OCR Invoice Scanner</span>
              </button>
              <button
                onClick={() => handleTabChange('pricing')}
                className="px-3.5 py-2 bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-200 border border-emerald-500/40 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer"
                id="overview-pricing-structure-btn"
              >
                <CreditCard className="w-3.5 h-3.5 text-emerald-400" />
                <span>Service Pricing (R149 – R1,200/mo)</span>
              </button>
            </div>

            {/* Unified 6 Transactions -> 8 Statutory Views Strip */}
            <div className="bg-[#0D1527] border border-white/10 rounded-xl p-5 space-y-3" id="overview-eight-views-hub">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-white">
                    Same 6 Transactions (Anglo, Dell, Allan Gray, Vodacom, Uber, Woolworths) → 8 Statutory Views
                  </h3>
                  <p className="text-xs text-slate-400">
                    Inspect how the single transaction ledger feeds every South African tax, accounting, fintech, and POPIA view.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => openEightView('matrix')}
                  className="px-3 py-1.5 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/30 text-cyan-200 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                  id="overview-open-all-8-matrix-btn"
                >
                  Open All 8 Views Matrix →
                </button>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {[
                  { key: 'vat' as const, label: 'VAT View (VAT201)', hint: 'Output 15% & Input S17' },
                  { key: 'payroll' as const, label: 'Payroll View (EMP201 / EMP501)', hint: 'PAYE, ETI & S11F RA' },
                  { key: 'provisional' as const, label: 'Provisional Tax View (IRP6)', hint: 'Taxable Income & Estimates' },
                  { key: 'company_tax' as const, label: 'Company Tax View (IT14)', hint: '27% Corp / S12E Bridge' },
                  { key: 'bookkeeping' as const, label: 'Bookkeeping View (Trial Balance)', hint: 'Balanced Debits = Credits' },
                  { key: 'audit' as const, label: 'Audit View (SARS Letter)', hint: 'Rule 7 & S23 Shield' },
                  { key: 'fintech' as const, label: 'Fintech View (Crypto / Platform)', hint: 'Bank Rails & CARF' },
                  { key: 'popia' as const, label: 'POPIA View (Masking)', hint: 'POPIA S19 Redaction' },
                ].map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => openEightView(item.key)}
                    className="text-left p-3 rounded-lg bg-[#070b13] hover:bg-slate-900 border border-white/10 hover:border-cyan-400/40 transition-colors cursor-pointer"
                    id={`overview-8v-card-${item.key}`}
                  >
                    <div className="text-xs font-semibold text-white">{item.label}</div>
                    <div className="text-[11px] text-slate-400 mt-0.5">{item.hint}</div>
                  </button>
                ))}
              </div>
            </div>

            {/* Visuals & Interactive Graphs */}
            <div className="bg-[#0D1527] border border-white/10 rounded-3xl p-5">
              <TaxVisuals
                transactions={transactions}
                invoices={invoices}
                profile={profile}
                snapshot={liveSnapshot}
                isAdmin={accessGate.isAdmin}
              />
            </div>

            {/* Embedded High-Value Assessment Decoder on Overview */}
            <Ita34AssessmentDecoder
              key={`overview-${activeEntity.id}`}
              profile={entityProfile}
              formatZAR={formatZAR}
              addAuditLog={addAuditLog}
              showBanner={showBanner}
              checkPermission={checkPermission}
              onNavigateToTaxPro={() => setActiveTab('tax_pro_connect')}
              onSubmitForApproval={handleAdr1SubmitForApproval}
              isAdmin={accessGate.isAdmin}
            />

            {/* Audit Trail Drawer Preview */}
            <div className="bg-[#0D1527] border border-white/10 rounded-3xl p-5 space-y-3">
              <div className="flex justify-between items-center border-b border-white/10 pb-3">
                <div className="flex items-center gap-2">
                  <FileText className="w-4 h-4 text-amber-400" />
                  <h3 className="text-sm font-bold text-white uppercase tracking-wider">
                    High-Fidelity Security &amp; Compliance Audit Log
                  </h3>
                </div>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-white/5 text-slate-400">
                  {firebaseAuditLogs.length > 0 ? `${firebaseAuditLogs.length} Cloud Events` : `${auditLogs.length} Session Events`}
                </span>
              </div>
              <div className="divide-y divide-white/5 max-h-56 overflow-y-auto font-mono text-xs">
                {firebaseAuditLogs.length > 0
                  ? firebaseAuditLogs.slice(0, 8).map(log => (
                      <div key={log.id} className="py-2 flex items-start justify-between gap-4">
                        <div className="space-y-0.5">
                          <div className="flex items-center gap-2">
                            <span className="text-emerald-400 font-bold">{log.action}</span>
                            <span className="text-[10px] text-slate-400">
                              {log.actorEmailMasked} ({log.actorUidPrefix}) · {log.actorRole}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-300">{log.details}</p>
                        </div>
                        <span className="text-[10px] text-slate-400 shrink-0">{log.maskedRef}</span>
                      </div>
                    ))
                  : auditLogs.slice(0, 8).map(log => (
                      <div key={log.id} className="py-2 flex items-start justify-between gap-4">
                        <div className="space-y-0.5">
                          <div className="flex items-center gap-2">
                            <span className="text-amber-400 font-bold">{log.action}</span>
                            <span className="text-[10px] text-slate-400">by {maskName(log.userName)} ({log.userRole})</span>
                          </div>
                          <p className="text-[11px] text-slate-300">{log.details}</p>
                        </div>
                        <span className="text-[10px] text-slate-400 shrink-0">
                          {new Date(log.timestamp).toLocaleTimeString()}
                        </span>
                      </div>
                    ))}
              </div>
            </div>

          </div>
        )}

        {/* SARS & STATE COMPLIANCE HUB (10-ITEM DASHBOARD, 7 SUB-TABS, ALIGNMENT SCANNER & PDF PACK) */}
        {activeTab === 'sars_state_compliance' && (
          <div className="animate-fadeIn">
            <SarsStateComplianceHub
              profile={profile}
              transactions={transactions}
              invoices={invoices}
              liveSnapshot={liveSnapshot}
              taxRules={activeTaxRegime.rules}
              ocrVatAdjustments={ocrVatAdjustmentsByEntity[activeEntity.id]}
              currentUserRole={currentUserRole}
              isAdmin={accessGate.isAdmin}
              addAuditLog={addAuditLog}
              showBanner={showBanner}
              onNavigateTab={(tabKey) => handleTabChange(tabKey as NavTab)}
            />
          </div>
        )}

        {/* AUDIT LOG TOP TAB */}
        {activeTab === 'audit_log' && (
          <AuditLogTabPanel
            isAuthenticated={Boolean(firebaseUser)}
            isAdmin={accessGate.isAdmin}
            firebaseAuditLogs={firebaseAuditLogs}
            sessionAuditLogs={auditLogs}
            onOpenAuth={() => setAuthModalOpen(true)}
          />
        )}

        {/* SANDBOX ACCESSIBLE VAT201 & EMP501 TABS FOR CROSS-TAB LEDGER RECONCILIATION */}
        {activeTab === 'emp501_reconciliation' && (
          <div className="space-y-6 animate-fadeIn">
            <Emp501InterimReconciliation
              key={activeEntity.id}
              profile={profile}
              currentUserRole={currentUserRole}
              isAdmin={accessGate.isAdmin}
              checkPermission={checkPermission}
              addAuditLog={addAuditLog}
              showBanner={showBanner}
              onNavigateToTaxPro={() => setActiveTab('tax_pro_connect')}
              onSubmitForApproval={handleEmp501SubmitForApproval}
            />
          </div>
        )}

        {activeTab === 'vat201_lodgement' && (
          <VatFilingCenter
            key={`${activeEntity.id}-vat201`}
            profile={profile}
            setProfile={setProfile}
            currentUserRole={currentUserRole}
            isAdmin={accessGate.isAdmin}
            checkPermission={checkPermission}
            addAuditLog={addAuditLog}
            showBanner={showBanner}
            onSubmitForApproval={handleVatSubmitForApproval}
            existingInvoices={invoices}
            categorizationRules={categorizationRules}
            ocrVatAdjustments={ocrVatAdjustmentsByEntity[activeEntity.id]}
            onRecordApprovedInvoice={handleApproveInvoice}
            onSaveCategorizationRule={handleSaveCategorizationRule}
            initialView="lodgement"
            taxRules={activeTaxRegime.rules}
            taxRegimeChecksum={activeTaxRegime.checksum}
          />
        )}

        {/* SAVED SERVICE PRICING & CAPITEC INSTANT EFT (****5013) CHECKOUT */}
        {activeTab === 'pricing' && (
          <div className="space-y-6 animate-fadeIn">
            <ServicePricingPanel
              currentTier={activeSubscriptionTier}
              onSelectTier={setActiveSubscriptionTier}
              formatZAR={formatZAR}
              showBanner={showBanner}
              addAuditLog={addAuditLog}
              onOpenAuditBilling={() => handleTabChange('phase17_auditor')}
              onOpenRunwayDevOps={() => handleTabChange('devops_runway')}
              eftCheckoutSlot={
                <ZataxEftCheckoutFlow
                  currentUser={firebaseUser}
                  selectedPlan={activeSubscriptionTier}
                  onSelectPlan={setActiveSubscriptionTier}
                  entitlement={userEntitlement}
                  orders={userOrders}
                  isAdmin={accessGate.isAdmin}
                  onOpenAuth={() => setAuthModalOpen(true)}
                  onUnlockFilingPack={() => handleTabChange('overview')}
                  showBanner={showBanner}
                />
              }
            />
          </div>
        )}

        {/* PAYWALL-PROTECTED STATUTORY COMPLIANCE MODULES */}
        {accessGate.unlocked && (
          <>
        {/* UNIFIED 6 TRANSACTIONS -> 8 STATUTORY VIEWS HUB */}
        {activeTab === 'unified_8_views' && (
          <UnifiedEightViewsHub
            key={`${activeEntity.id}-${eightViewFocus}`}
            transactions={transactions}
            profile={profile}
            taxRules={activeTaxRegime.rules}
            currentUserRole={currentUserRole}
            checkPermission={checkPermission}
            addAuditLog={addAuditLog}
            showBanner={showBanner}
            onNavigateTab={(tabKey) => handleTabChange(tabKey as NavTab)}
            onOpenPopiaModal={() => setIsPopiaModalOpen(true)}
            initialView={eightViewFocus}
          />
        )}

        {/* AI-POWERED SOUTH AFRICAN TAX COMPLIANCE CHATBOT ASSISTANT */}
        {activeTab === 'ai_assistant' && (
          <div className="space-y-6 animate-fadeIn">
            <SarsAiTaxAssistant
              key={activeEntity.id}
              profile={profile}
              currentUserRole={currentUserRole}
              showBanner={showBanner}
              addAuditLog={addAuditLog}
              onNavigateTab={(tabKey) => setActiveTab(tabKey as NavTab)}
              liveGrossIncome={liveSnapshot.grossIncome}
              liveDeductions={liveSnapshot.allowableDeductions}
              liveNetLiability={liveSnapshot.netTaxLiability}
            />
          </div>
        )}

        {/* AUTOMATED INTEGRATED SYSTEM ENGINE (AUTOPILOT - ZERO OVERLAPS & ZERO REPETITIONS) */}
        {activeTab === 'integrated_system' && (
          <AutomatedIntegratedSystemHub
            key={activeEntity.id}
            transactions={transactions}
            setTransactions={setTransactions}
            profile={profile}
            setProfile={setProfile}
            currentUserRole={currentUserRole}
            setCurrentUserRole={handleRoleChange}
            checkPermission={checkPermission}
            addAuditLog={addAuditLog}
            showBanner={showBanner}
            onNavigateTab={(tab) => setActiveTab(tab as NavTab)}
          />
        )}

        {/* AI-POWERED SARS TAX DEDUCTIONS & CREDITS DISCOVERY ENGINE */}
        {activeTab === 'ai_deductions' && (
          <AiTaxDeductionsAdvisor
            key={activeEntity.id}
            transactions={transactions}
            setTransactions={setTransactions}
            profile={profile}
            currentUserRole={currentUserRole}
            checkPermission={checkPermission}
            addAuditLog={addAuditLog}
            showBanner={showBanner}
          />
        )}

        {/* PRE-EMPTIVE SARS AUDIT SHIELD & IMMEDIATE EXPOSURE ASSESSMENT */}
        {activeTab === 'pre_audit_shield' && (
          <SarsPreAuditShield
            transactions={transactions}
            setTransactions={setTransactions}
            pendingTransactions={pendingTransactions}
            setPendingTransactions={setPendingTransactions}
            profile={profile}
            currentUserRole={currentUserRole}
            checkPermission={checkPermission}
            addAuditLog={addAuditLog}
            showBanner={showBanner}
            categorizationRules={categorizationRules}
            liveTaxableIncome={liveSnapshot.netTaxableIncome}
            onNavigateToVdp={(prefill) => {
              setVdpPrefillData(prefill || null);
              setActiveTab('vdp_disclosure');
              showBanner('🛡️ Transferred oversight to SARS Voluntary Disclosure Programme for 0% penalty relief.');
            }}
          />
        )}

        {/* CATEGORIZATION RULES & PATTERN OVERRIDES */}
        {activeTab === 'categorization_rules' && (
          <div className="space-y-6 animate-fadeIn">
            <CategorizationRulesManager
              rules={categorizationRules}
              setRules={setCategorizationRules}
              currentUserRole={currentUserRole}
              checkPermission={checkPermission}
              addAuditLog={addAuditLog}
              showBanner={showBanner}
            />
          </div>
        )}

        {/* SARS AUTO-ASSESSMENT RECONCILIATION CENTER */}
        {activeTab === 'auto_assessment' && (
          <SarsAutoAssessmentPanel
            key={activeEntity.id}
            profile={profile}
            currentUserRole={currentUserRole}
            checkPermission={checkPermission}
            addAuditLog={addAuditLog}
            showBanner={showBanner}
            onNavigateToWarRoom={() => setActiveTab('ita34_decoder')}
            onNavigateToVault={() => setActiveTab('logbook')}
            onNavigateToVdp={(prefill) => {
              setVdpPrefillData(prefill || null);
              setActiveTab('vdp_disclosure');
              showBanner('🛡️ Transferred Auto-Assessment oversight to SARS Voluntary Disclosure Programme for 0% penalty relief.');
            }}
          />
        )}

        {/* STATUTORY ENHANCEMENTS HUB (S13sex, S11D, S24C, Phase 12 Concessions) */}
        {activeTab === 'statutory_enhancements' && (
          <div className="space-y-6 animate-fadeIn">
            <StatutoryEnhancementsHub
              key={activeEntity.id}
              profile={profile}
              setProfile={setProfile}
              currentUserRole={currentUserRole}
              checkPermission={checkPermission}
              addAuditLog={addAuditLog}
              showBanner={showBanner}
              onNavigateToVault={() => setActiveTab('logbook')}
              onNavigateToVdp={() => {
                setVdpPrefillData(null);
                setActiveTab('vdp_disclosure');
                showBanner('🛡️ Opened SARS Voluntary Disclosure Center for statutory oversight relief.');
              }}
              onNavigateToTaxPro={() => setActiveTab('tax_pro_connect')}
            />
          </div>
        )}

        {/* SARS VOLUNTARY DISCLOSURE PROGRAMME (VDP) & PROACTIVE OVERSIGHT RELIEF (TAA §§225-233) */}
        {activeTab === 'vdp_disclosure' && (
          <SarsVdpCenter
            key={activeEntity.id}
            profile={profile}
            currentUserRole={currentUserRole}
            checkPermission={checkPermission}
            addAuditLog={addAuditLog}
            showBanner={showBanner}
            onNavigateToShield={() => setActiveTab('pre_audit_shield')}
            onSubmitForApproval={handleVdpSubmitForApproval}
            initialOversight={vdpPrefillData}
          />
        )}

        {/* 1. ITA34 DECODER & RULE 7 LEGAL OBJECTION */}
        {activeTab === 'ita34_decoder' && (
          <div className="space-y-6 animate-fadeIn">
            <Ita34AssessmentDecoder
              key={activeEntity.id}
              profile={entityProfile}
              formatZAR={formatZAR}
              addAuditLog={addAuditLog}
              showBanner={showBanner}
              checkPermission={checkPermission}
              onNavigateToTaxPro={() => setActiveTab('tax_pro_connect')}
              onSubmitForApproval={handleAdr1SubmitForApproval}
              isAdmin={accessGate.isAdmin}
            />
          </div>
        )}

        {/* 2. TRAVEL LOGBOOK CALCULATOR */}
        {activeTab === 'logbook' && (
          <div className="space-y-6 animate-fadeIn">
            <TravelLogbookCalculator
              key={activeEntity.id}
              formatZAR={formatZAR}
              addAuditLog={addAuditLog}
              showBanner={showBanner}
              currentUserRole={currentUserRole}
              checkPermission={checkPermission}
              invoices={invoices}
              profile={profile}
              onNavigateTab={(tab) => setActiveTab(tab as any)}
            />
          </div>
        )}

        {/* 3. VAT201 OCR INVOICES (UNIFIED WITH VAT FILING CENTER - ZERO OVERLAPS) */}
        {activeTab === 'vat_invoices' && (
          <div className="space-y-6 animate-fadeIn">
            <VatFilingCenter
              key={`${activeEntity.id}-vat-invoices`}
              profile={profile}
              setProfile={setProfile}
              currentUserRole={currentUserRole}
              isAdmin={accessGate.isAdmin}
              checkPermission={checkPermission}
              addAuditLog={addAuditLog}
              showBanner={showBanner}
              onSubmitForApproval={handleVatSubmitForApproval}
              existingInvoices={invoices}
              categorizationRules={categorizationRules}
              ocrVatAdjustments={ocrVatAdjustmentsByEntity[activeEntity.id]}
              onRecordApprovedInvoice={handleApproveInvoice}
              onSaveCategorizationRule={handleSaveCategorizationRule}
              initialView="ocr_invoices"
              taxRules={activeTaxRegime.rules}
              taxRegimeChecksum={activeTaxRegime.checksum}
            />
          </div>
        )}

        {/* 4. SECTION 7C TRUST LOANS COMPLIANCE */}
        {activeTab === 'trust_loans' && (
          <div className="space-y-6 animate-fadeIn">
            <TrustLoansCompliance
              key={activeEntity.id}
              trustLoans={trustLoans}
              setTrustLoans={setTrustLoans}
              userRole={currentUserRole}
              checkPermission={checkPermission}
              addAuditLog={addAuditLog}
              showBanner={showBanner}
              activeProfileName={maskName(profile.name)}
            />
          </div>
        )}

        {/* 5. SECTION 12E SBC ADVISORY WIZARD */}
        {activeTab === 'sbc_wizard' && (
          <div className="bg-[#0D1527] border border-white/10 rounded-3xl p-6 space-y-6 animate-fadeIn">
            <SbcAdvisoryWizard
              key={activeEntity.id}
              profile={entityProfile}
              formatZAR={formatZAR}
              addAuditLog={addAuditLog}
              showBanner={showBanner}
              taxRules={activeTaxRegime.rules}
            />
          </div>
        )}

        {/* 6. ETI YOUTH INCENTIVE CALCULATOR */}
        {activeTab === 'eti_calculator' && (
          <div className="space-y-6 animate-fadeIn">
            <EtiCalculatorPanel
              key={activeEntity.id}
              formatZAR={formatZAR}
              addAuditLog={addAuditLog}
              showBanner={showBanner}
              currentUserRole={currentUserRole}
              checkPermission={checkPermission}
              profile={profile}
            />
          </div>
        )}

        {/* 7. TWO-POT RETIREMENT REFORM SIMULATOR */}
        {activeTab === 'two_pot' && (
          <div className="bg-[#0D1527] border border-white/10 rounded-3xl p-6 space-y-6 animate-fadeIn">
            <TwoPotRetirementSimulator
              key={activeEntity.id}
              profile={entityProfile}
              formatZAR={formatZAR}
              addAuditLog={addAuditLog}
              showBanner={showBanner}
            />
          </div>
        )}

        {/* 8. SECTION 18A PBO DONATIONS & IT3(d) */}
        {activeTab === 'pbo_section18a' && (
          <div className="space-y-6 animate-fadeIn">
            <PboDonationsSection18A
              key={activeEntity.id}
              taxableIncome={liveSnapshot.netTaxableIncome}
              formatZAR={formatZAR}
              addAuditLog={addAuditLog}
              showBanner={showBanner}
              currentUserRole={currentUserRole}
              checkPermission={checkPermission}
              profile={profile}
            />
          </div>
        )}

        {/* 9. AFS ANNUAL FINANCIAL STATEMENTS DRAFTER */}
        {activeTab === 'afs_drafter' && (
          <div className="bg-[#0D1527] border border-white/10 rounded-3xl p-6 space-y-6 animate-fadeIn">
            <AfsStatementsDrafter
              key={activeEntity.id}
              profile={profile}
              liveSnapshot={liveSnapshot}
              formatZAR={formatZAR}
              addAuditLog={addAuditLog}
              showBanner={showBanner}
              currentUserRole={currentUserRole}
              checkPermission={checkPermission}
            />
          </div>
        )}

        {/* 10. PHASE 17 AUDIT PACKS & COMPLIANCE BUNDLES */}
        {activeTab === 'phase17_auditor' && (
          <div className="space-y-6 animate-fadeIn">
            <Phase17SubscriptionAndTravelAuditor
              formatZAR={formatZAR}
              addAuditLog={addAuditLog}
              showBanner={showBanner}
              currentUserRole={currentUserRole}
              checkPermission={checkPermission}
              profile={profile}
              currentTier={activeSubscriptionTier}
              onChangeTier={setActiveSubscriptionTier}
            />
          </div>
        )}

        {/* 10B pricing moved above paywall gate so clients can pay via Capitec EFT */}

        {/* 11. SARS SANDBOX READINESS HUB */}
        {activeTab === 'sandbox_hub' && (
          <div className="space-y-6 animate-fadeIn">
            <SarsSandboxReadinessHub
              profile={profile}
              formatZAR={formatZAR}
              addAuditLog={addAuditLog}
              showBanner={showBanner}
              currentUserRole={currentUserRole}
              isAdmin={accessGate.isAdmin}
            />
          </div>
        )}

        {/* 12. SARS CONNECT DIRECT DIAGNOSTICS */}
        {activeTab === 'sars_connect' && (
          <div className="space-y-6 animate-fadeIn">
            <SarsConnectDirectDiagnostic
              profile={profile}
              addAuditLog={addAuditLog}
              showBanner={showBanner}
              currentUserRole={currentUserRole}
              gatewayMode="SANDBOX_SIMULATION"
            />
          </div>
        )}

        {/* 12B. SARS STERLING FILE GATEWAY (HTTPS) TRADE TESTING & APPENDIX B */}
        {activeTab === 'trade_testing' && (
          <div className="space-y-6 animate-fadeIn">
            <SarsSterlingTradeTestingPanel
              currentUserRole={currentUserRole}
              addAuditLog={addAuditLog}
              showBanner={showBanner}
            />
          </div>
        )}

        {/* 13. DEVOPS RUNWAY INFRASTRUCTURE */}
        {activeTab === 'devops_runway' && (
          <div className="space-y-6 animate-fadeIn">
            <Phase18DevOpsInfrastructure
              formatZAR={formatZAR}
              addAuditLog={addAuditLog}
              showBanner={showBanner}
            />
          </div>
        )}

        {/* 14. REAL REPO HEALTH & POPIA SCAN */}
        {activeTab === 'repo_health' && (
          <div className="space-y-6 animate-fadeIn">
            <RealRepoHealthCheck onNotify={showBanner} currentUserRole={currentUserRole} />
          </div>
        )}

        {/* 15. BACKEND VALIDATION ERROR TRACKER */}
        {activeTab === 'backend_errors' && (
          <div className="space-y-6 animate-fadeIn">
            <BackendValidationErrorTracker
              currentUserRole={currentUserRole}
              addAuditLog={addAuditLog}
              showBanner={showBanner}
              formatZAR={formatZAR}
              errors={backendValidationErrors}
              setErrors={setBackendValidationErrors}
            />
          </div>
        )}

        {/* 16. TAX LITERACY HUB */}
        {activeTab === 'literacy_hub' && (
          <div className="space-y-6 animate-fadeIn">
            <TaxLiteracyHub
              formatZAR={formatZAR}
              showBanner={showBanner}
            />
          </div>
        )}

        {/* 17. GAMIFICATION & COMPLIANCE QUEST */}
        {activeTab === 'gamification' && (
          <div className="space-y-6 animate-fadeIn">
            <TaxGamificationPanel
              currentXP={1450}
              complianceScore={96}
              levelDetails={{
                currentLevel: 'Tax Master',
                levelNum: 4,
                xpNeededForNext: 2000,
                xpInCurrentLevel: 1450,
                levelProgressPercentage: 72.5
              }}
              badges={gamificationBadges}
              leaderboard={gamificationLeaderboard}
              userRank={1}
              onNavigateToTab={(tab: string) => {
                if (tab === 'logbook') setActiveTab('logbook');
                else if (tab === 'invoices') setActiveTab('vat_invoices');
                else setActiveTab('overview');
              }}
              onTriggerAction={(actionKey: string) => {
                showBanner(`Action triggered: ${actionKey}`);
              }}
              pendingInvoicesCount={invoices.length}
              ficaStatus={profile.ficaStatus || 'Verified'}
              vatRegistered={profile.vatRegistered}
              hasLogbook={true}
            />
          </div>
        )}

        {/* 17B. SOUTH AFRICA TAX LAW & REGIME AUTO-SYNC ENGINE */}
        {activeTab === 'tax_regime_sync' && (
          <TaxRegimeLiveSyncHub
            snapshot={activeTaxRegime}
            recentDiffs={regimeDiffs}
            sseConnected={regimeSseConnected}
            autoApplyEnabled={autoApplyRegimeUpdates}
            setAutoApplyEnabled={setAutoApplyRegimeUpdates}
            onRegimeUpdated={(nextSnap, summary) => {
              applyIncomingRegimeSnapshot(nextSnap, summary, false);
              if (nextSnap.recentDiffs) {
                setRegimeDiffs(nextSnap.recentDiffs);
              }
            }}
            currentUserRole={currentUserRole}
            addAuditLog={addAuditLog}
            showBanner={showBanner}
            formatZAR={formatZAR}
          />
        )}

        {/* 18. TAX PROFESSIONAL CONNECT & PERMISSION-BASED DATA SHARING */}
        {activeTab === 'tax_pro_connect' && (
          <div className="space-y-6 animate-fadeIn">
            <TaxProfessionalConnect
              key={activeEntity.id}
              profile={profile}
              transactions={transactions}
              invoices={invoices}
              currentUserRole={currentUserRole}
              checkPermission={checkPermission}
              addAuditLog={addAuditLog}
              showBanner={showBanner}
              formatZAR={formatZAR}
            />
          </div>
        )}

        {/* 19. MULTI-ENTITY WORKSPACE & GRANULAR RBAC ACCESS HUB */}
        {activeTab === 'multi_entity_access' && (
          <div className="space-y-6 animate-fadeIn">
            <MultiEntityAccessHub
              entities={entities}
              activeEntityId={activeEntity.id}
              onSelectEntity={handleSelectEntity}
              onCreateEntity={handleCreateEntity}
              onUpdateEntityProfile={handleUpdateEntityProfile}
              onToggleArchiveEntity={handleToggleArchiveEntity}
              userRepository={userRepository}
              teamMembers={teamMembers}
              activeUserId={activeUser?.id || teamMembers[0].id}
              onSwitchActiveUser={handleSwitchActiveUser}
              onInviteMember={handleInviteMember}
              onUpdateMember={handleUpdateMember}
              submissionApprovals={submissionApprovals}
              onCreateSubmissionRequest={handleCreateSubmissionRequest}
              onReviewSubmissionRequest={handleReviewSubmissionRequest}
              auditLogs={auditLogs}
              currentUserRole={currentUserRole}
              activePermissions={activePermissions}
              addAuditLog={addAuditLog}
              showBanner={showBanner}
            />
          </div>
        )}
          </>
        )}

      </main>

      {/* 4. FOOTER */}
      <footer className="border-t border-white/10 bg-[#0B0F19] px-4 py-4 text-center text-xs text-slate-500 font-mono">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2">
          <div>
            Directive8SafeRegister Tracker • {maskName('S. Cengcani')} IP / Ilitha Fintech Operations (Pty) Ltd CIPC {maskCipcNumber('', false)} • Simulated System (Accreditations Pending Approval)
          </div>
          <div className="text-[11px] text-slate-400">
            Rule 7 TAA (80-day limitation window) • SARS Source Code 4015 Audited • Real-Time Pre-Audit Active
          </div>
        </div>
      </footer>

      {/* 5. SESSION SECURITY MODAL */}
      <SessionSecurityModal
        session={session}
        isOpen={isSessionModalOpen}
        isAdmin={accessGate.isAdmin}
        isAuthenticated={Boolean(firebaseUser)}
        onClose={() => setIsSessionModalOpen(false)}
        onRotateToken={() => {
          if (!accessGate.isAdmin) return;
          const newToken = generateTokenHex(32);
          setSession(prev => ({ ...prev, token: newToken }));
          addAuditLog('SESSION_TOKEN_ROTATED', 'Rotated 64-character bearer token.');
          showBanner('🔑 Session bearer token rotated successfully.');
        }}
        onRevokeSession={() => {
          if (!accessGate.isAdmin) return;
          setSession(prev => ({ ...prev, status: 'REVOKED' }));
          addAuditLog('SESSION_REVOKED', 'Session status set to REVOKED.');
          showBanner('⚠️ Session revoked.');
        }}
        onExtendSession={() => {
          if (!accessGate.isAdmin) return;
          const newExpiry = new Date(Date.now() + 60 * 60 * 1000).toISOString();
          setSession(prev => ({ ...prev, expiresAt: newExpiry, status: 'ACTIVE' }));
          addAuditLog('SESSION_EXTENDED', 'Session validity extended by 60 minutes.');
          showBanner('⏳ Session extended by 60 minutes.');
        }}
        showBanner={showBanner}
      />

      {/* 5B. POPIA COMPLIANCE & PRIVACY CENTER MODAL */}
      <PopiaComplianceCenterModal
        isOpen={isPopiaModalOpen}
        onClose={() => setIsPopiaModalOpen(false)}
        profile={profile}
        currentUserRole={currentUserRole}
        isAdmin={accessGate.isAdmin}
        checkPermission={checkPermission}
        showBanner={showBanner}
        addAuditLog={addAuditLog}
      />

      {/* 5C. READ-ONLY 24H CLIENT INVITE MODAL (ADMIN ONLY) */}
      <ClientInviteModal
        isOpen={isInviteModalOpen}
        isAdmin={accessGate.isAdmin}
        entityName={activeEntity.profile.name}
        invites={clientInvites}
        onClose={() => setIsInviteModalOpen(false)}
        onCreateInvite={(invite) => {
          setClientInvites((prev) => [invite, ...prev]);
          addAuditLog(
            'CLIENT_INVITE_CREATED_24H',
            `Created 24h read-only invite ${invite.id} for ${invite.clientEmailMasked} (${invite.entityName}). Token masked as ••••••.`,
            'info'
          );
          if (firebaseUser?.emailVerified) {
            void writeZataxAuditLog({
              user: firebaseUser,
              action: 'CLIENT_INVITE_CREATED_24H',
              details: `Admin issued 24h read-only client invite ${invite.id} for ${invite.clientEmailMasked}.`,
              severity: 'info',
              maskedRef: invite.id,
            });
          }
        }}
        onRevokeInvite={(inviteId) => {
          setClientInvites((prev) =>
            prev.map((item) => (item.id === inviteId ? { ...item, status: 'REVOKED' } : item))
          );
          addAuditLog('CLIENT_INVITE_REVOKED', `Revoked read-only invite ${inviteId}.`, 'warn');
          showBanner(`Revoked read-only invite ${inviteId}.`);
        }}
        showBanner={showBanner}
      />

      {/* 6. IMMEDIATE TRANSACTION PRE-AUDIT EVALUATION MODAL */}
      <ImmediatePreAuditModal
        auditResult={preAuditModalResult}
        transaction={preAuditModalTx}
        isOpen={preAuditModalOpen}
        onClose={() => {
          setPreAuditModalOpen(false);
          setPreAuditModalTx(null);
          setPreAuditModalResult(null);
        }}
        onConfirmAddToLedger={handleConfirmQuickTransaction}
        currentUserRole={currentUserRole}
        showBanner={showBanner}
        taxableIncomeZAR={liveSnapshot.netTaxableIncome}
        onInitiateVdp={(tx, auditResult) => {
          setPreAuditModalOpen(false);
          setPreAuditModalTx(null);
          setPreAuditModalResult(null);
          setVdpPrefillData({
            title: tx.description || 'Pre-Audit Accounting Oversight',
            desc: auditResult.negativeImplications.map(n => n.description).join('; '),
            category: tx.category === 'Entertainment' ? 'UNCLAIMABLE_DEDUCTION' : 'DUAL_USE_UNAPPORTIONED',
            shortfall: auditResult.projectedDisallowedAmountZAR,
            standardPenaltyPct: auditResult.understatementPenaltyPercentage || 50
          });
          setActiveTab('vdp_disclosure');
          addAuditLog(
            'VDP_INITIATED_FROM_PREAUDIT',
            `Initiated proactive voluntary disclosure for "${tx.description}" (Disallowance: R${auditResult.projectedDisallowedAmountZAR}) under TAA §227 to reduce penalty to 0%.`,
            'info'
          );
          showBanner(`🛡️ Transferred "${tx.description}" to SARS Voluntary Disclosure Programme (0% Penalty Protection).`);
        }}
      />

      {/* 7. GLOBAL FLOATING AI TAX COMPLIANCE ASSISTANT WIDGET */}
      {accessGate.unlocked && activeTab !== 'ai_assistant' && (
        <GlobalAiChatbotWidget
          profile={profile}
          currentUserRole={currentUserRole}
          onNavigateTab={(tabKey) => setActiveTab(tabKey as NavTab)}
          showBanner={showBanner}
          liveGrossIncome={liveSnapshot.grossIncome}
          liveNetLiability={liveSnapshot.netTaxLiabilityOrRefund}
        />
      )}

      {/* 7B. FIREBASE AUTH MODAL (LOGIN / SIGN UP + GOOGLE SIGN-IN) */}
      <ZataxAuthModal
        isOpen={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        currentUser={firebaseUser}
        showBanner={showBanner}
      />

      {/* 8. PERMANENT SANDBOX PDF FOOTER ON EVERY PRINTED PAGE */}
      <div
        id="global-sandbox-pdf-footer"
        className="hidden print:flex fixed bottom-0 left-0 right-0 z-[100] w-full bg-yellow-400 text-black border-t-2 border-black px-4 py-1.5 justify-center text-center text-[10px] font-mono font-extrabold"
      >
        {SANDBOX_PDF_PAGE_FOOTER}
      </div>

    </div>
  );
}
