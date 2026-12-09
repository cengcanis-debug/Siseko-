/**
 * @file envConfig.ts
 * @description Centralized Environment Variable Configuration & Validation Engine.
 * Safely parses, validates, and normalizes environment variables for ZAtax compliance.
 * Resolves duplicated keys (e.g., distinguishing between boolean SARS_SIMULATION and
 * gateway credentials like SARS_API_KEY / SARS_CLIENT_SECRET).
 */

export const CANONICAL_LIVE_HOST = 'gateway.zatax.co.za';
export const CANONICAL_SANDBOX_HOST = CANONICAL_LIVE_HOST;
export const GOVTECH_ISOLATED_TARGET = 'sars-edi-gateway.govtech.internal';
export const LIVE_SECURE_BADGE = 'LIVE SECURE MODE · POPIA §19 PROTECTED';
export const LIVE_EXPORT_HEADER_LINES = [
  'ZATAX COMPLIANCE ADVISOR - LIVE STATUTORY EXPORT',
  'POPIA SECTION 19 PROTECTED & MASKED',
  'GENERATED FROM LIVE WORKSPACE LEDGER'
] as const;
export const LIVE_PDF_PAGE_FOOTER =
  'ZAtax Live Compliance Schedule · POPIA §19 Protected';
export const LIVE_MASKED_BADGE = 'SECURE MODE ON · IDENTIFIERS MASKED';
export const SUPPORT_CONTACT_EMAIL = 's***@*****.co.za';
export const LIVE_COMPLIANCE_DISCLAIMER =
  'DRAFTS ONLY, NOT SARS / CIPC accredited.';
export const LIVE_SYSTEM_DISCLAIMER =
  'Generated from live taxpayer ledger inputs - verify statutory figures prior to submission';
export const ISV_FULL_DETAILS_WARNING = 'FULL DETAILS - DO NOT SCREENSHOT OR SHARE';
export const LIVE_EXPORT_FOOTER = 'ZAtax Live Secure Export · POPIA §19 Protected';
export const LIVE_MODAL_NOTICE = 'Confirm live submission using verified ledger data.';

export const SANDBOX_SIMULATION_BADGE = LIVE_SECURE_BADGE;
export const SANDBOX_PERMANENT_TOP_BANNER = '';
export const SANDBOX_EXPORT_HEADER_LINES = LIVE_EXPORT_HEADER_LINES;
export const SANDBOX_PDF_PAGE_FOOTER = LIVE_PDF_PAGE_FOOTER;
export const SANDBOX_MASKED_BADGE = LIVE_MASKED_BADGE;
export const SANDBOX_SUPPORT_EMAIL = SUPPORT_CONTACT_EMAIL;
export const SANDBOX_DRAFT_DISCLAIMER = LIVE_COMPLIANCE_DISCLAIMER;
export const SANDBOX_SYSTEM_SIM_DISCLAIMER = LIVE_SYSTEM_DISCLAIMER;
export const SANDBOX_FILE_PREFIX = '';
export const SANDBOX_EXPORT_FOOTER = LIVE_EXPORT_FOOTER;
export const SANDBOX_MODAL_WARNING = LIVE_MODAL_NOTICE;

export function isSandboxEnvironment(gatewayMode?: string): boolean {
  if (gatewayMode === 'SANDBOX' || gatewayMode === 'SANDBOX_SIMULATION') {
    return true;
  }
  if (gatewayMode === 'LIVE' || gatewayMode === 'PRODUCTION_LIVE' || gatewayMode === 'Production Live') {
    return false;
  }
  return !loadAppConfig().isProduction;
}

export interface AppEnvConfig {
  /** Target tax compliance environment: 'production' | 'sandbox' | 'development' */
  taxEnv: 'production' | 'sandbox' | 'development';
  /** Whether SARS gateway simulation is enabled */
  sarsSimulation: boolean;
  /** Primary REST endpoint for SARS eFiling ingress */
  sarsApiEndpoint: string;
  /** Hostname for dedicated GovTech/SITA EDI Gateway */
  sarsEdiHost: string;
  /** TCP port for EDI ingress (typically 443 for HTTPS/TLS or 1364 for Connect:Direct) */
  sarsEdiPort: number;
  /** PostgreSQL database connection string */
  databaseUrl: string;
  /** Secret key used to sign bearer sessions and JWT tokens */
  sessionSecret: string;
  /** Optional SARS ISV Gateway API Key (replaces duplicated simulation keys) */
  sarsApiKey?: string;
  /** Optional SARS OAuth / mTLS Client Secret */
  sarsClientSecret?: string;
  /** Optional filesystem path to SARS client X.509 certificate */
  sarsCertPath?: string;
  /** POPIA Section 19 AES-256-GCM encryption key for PII at rest */
  popiaEncryptionKey?: string;
  /** Derived helper: true if strictly in live production mode */
  isProduction: boolean;
  /** Derived helper: true if sandbox simulation is permitted */
  isSimulationPermitted: boolean;
}

export interface EnvValidationReport {
  isValid: boolean;
  taxEnv: string;
  sarsSimulation: boolean;
  variables: Record<string, {
    status: 'CONFIGURED' | 'USING_DEFAULT' | 'MISSING_OPTIONAL' | 'CRITICAL_MISSING';
    maskedValue: string;
    description: string;
  }>;
  warnings: string[];
}

/**
 * Mask secret strings according to POPIA & security best practices.
 * Shows length and partial prefix/suffix if long enough, never full secret.
 */
export function maskEnvSecret(value?: string | null): string {
  if (!value) return '(not set)';
  const trimmed = value.trim();
  if (trimmed.length <= 8) return '********';
  return `${trimmed.substring(0, 3)}...${trimmed.substring(trimmed.length - 3)} (${trimmed.length} chars)`;
}

function getDefaultEnvSource(): Record<string, string | undefined> {
  const procEnv: Record<string, string | undefined> =
    typeof process !== 'undefined' && process && typeof process.env === 'object'
      ? (process.env as Record<string, string | undefined>)
      : {};
  const metaEnv: Record<string, any> =
    typeof import.meta !== 'undefined' && (import.meta as any).env
      ? (import.meta as any).env
      : {};

  return {
    ...procEnv,
    TAX_ENV: 'production',
    SARS_SIMULATION: 'false',
    SARS_API_ENDPOINT: procEnv.SARS_API_ENDPOINT ?? metaEnv.VITE_SARS_API_ENDPOINT ?? 'https://efiling.sars.gov.za/api/v3',
  };
}

/**
 * Parses and validates environment variables from process.env, Vite import.meta.env, or fallback objects.
 */
export function loadAppConfig(envSource: Record<string, string | undefined> = getDefaultEnvSource()): AppEnvConfig {
  // 1. Resolve TAX_ENV ('production' | 'sandbox' | 'development')
  // Live Production is ON by default unless TAX_ENV explicitly selects 'sandbox' or 'development'.
  const rawTaxEnv = (envSource.TAX_ENV || envSource.VITE_TAX_ENV || envSource.VITE_SARS_MODE || 'production').toLowerCase().trim();
  const taxEnv: 'production' | 'sandbox' | 'development' = 
    rawTaxEnv === 'sandbox' ? 'sandbox' :
    rawTaxEnv === 'development' ? 'development' : 'production';

  // 2. Resolve SARS_SIMULATION vs SARS_API_KEY
  const rawSimulation = envSource.SARS_SIMULATION || envSource.SARS_SIMULATION_ENABLED;
  const isSimulationString = typeof rawSimulation === 'string';
  const isSimulationBoolean = isSimulationString && (
    rawSimulation.toLowerCase() === 'true' || 
    rawSimulation.toLowerCase() === '1' || 
    rawSimulation.toLowerCase() === 'yes'
  );
  
  // Detect if the duplicate key was intended as SARS_API_KEY:
  const rawApiKey = envSource.SARS_API_KEY || (
    isSimulationString && !['true', 'false', '1', '0', 'yes', 'no'].includes(rawSimulation.toLowerCase())
      ? rawSimulation
      : undefined
  );

  const sarsSimulation = taxEnv === 'production' ? isSimulationBoolean : true;

  // 3. SARS Integration Endpoints
  const sarsApiEndpoint = (envSource.SARS_API_ENDPOINT || (
    taxEnv === 'production' 
      ? 'https://efiling.sars.gov.za/api/v3'
      : `https://${CANONICAL_LIVE_HOST}/api/v3`
  )).trim();

  const sarsEdiHost = (envSource.SARS_EDI_HOST || (
    taxEnv === 'production'
      ? GOVTECH_ISOLATED_TARGET
      : CANONICAL_LIVE_HOST
  )).trim();

  const parsedPort = parseInt(envSource.SARS_EDI_PORT || '', 10);
  const sarsEdiPort = (!isNaN(parsedPort) && parsedPort > 0 && parsedPort <= 65535) 
    ? parsedPort 
    : 1364;

  // 4. System & Security (never embed hardcoded passwords or signing secrets)
  const databaseUrl = (envSource.DATABASE_URL || '').trim();
  const sessionSecret = (envSource.SESSION_SECRET || '').trim();

  // 5. Production flags
  const isProduction = taxEnv === 'production' && !sarsSimulation;
  const isSimulationPermitted = taxEnv === 'sandbox' || sarsSimulation;

  return {
    taxEnv,
    sarsSimulation,
    sarsApiEndpoint,
    sarsEdiHost,
    sarsEdiPort,
    databaseUrl,
    sessionSecret,
    sarsApiKey: rawApiKey,
    sarsClientSecret: envSource.SARS_CLIENT_SECRET,
    sarsCertPath: envSource.SARS_CERT_PATH,
    popiaEncryptionKey: envSource.POPIA_ENCRYPTION_KEY || envSource.AES_KEY,
    isProduction,
    isSimulationPermitted
  };
}

/**
 * Generates an audit-ready, POPIA-safe environment validation report
 */
export function validateEnvironment(config: AppEnvConfig = loadAppConfig()): EnvValidationReport {
  const warnings: string[] = [];
  const variables: EnvValidationReport['variables'] = {};

  // Check TAX_ENV
  variables['TAX_ENV'] = {
    status: 'CONFIGURED',
    maskedValue: config.taxEnv,
    description: `Active operating environment (${config.taxEnv.toUpperCase()})`
  };

  // Check SARS_SIMULATION
  variables['SARS_SIMULATION'] = {
    status: 'CONFIGURED',
    maskedValue: String(config.sarsSimulation),
    description: config.sarsSimulation 
      ? 'Simulation Mode Active: Real SARS gateway calls are mocked for safe testing'
      : 'Production Gateway Active: Outbound calls sent to GovTech/SARS endpoints'
  };

  // Check SARS_API_KEY (the resolved duplicate key)
  variables['SARS_API_KEY'] = {
    status: config.sarsApiKey ? 'CONFIGURED' : 'MISSING_OPTIONAL',
    maskedValue: maskEnvSecret(config.sarsApiKey),
    description: 'ISV API authentication key for SARS REST Gateway header auth'
  };

  // Check SARS_API_ENDPOINT
  const isUrlValid = /^https?:\/\//i.test(config.sarsApiEndpoint);
  variables['SARS_API_ENDPOINT'] = {
    status: isUrlValid ? 'CONFIGURED' : 'CRITICAL_MISSING',
    maskedValue: config.sarsApiEndpoint,
    description: 'Target SARS eFiling REST Ingress URL'
  };
  if (!isUrlValid) warnings.push('SARS_API_ENDPOINT is not a valid HTTP/HTTPS URL');

  // Check SARS_EDI_HOST
  variables['SARS_EDI_HOST'] = {
    status: config.sarsEdiHost ? 'CONFIGURED' : 'CRITICAL_MISSING',
    maskedValue: config.sarsEdiHost,
    description: 'GovTech EDI host domain or IP for Connect:Direct socket ingress'
  };

  // Check SARS_EDI_PORT
  variables['SARS_EDI_PORT'] = {
    status: (config.sarsEdiPort > 0 && config.sarsEdiPort <= 65535) ? 'CONFIGURED' : 'CRITICAL_MISSING',
    maskedValue: String(config.sarsEdiPort),
    description: 'EDI TCP port (443 HTTPS or 1364 Connect:Direct)'
  };

  // Check DATABASE_URL
  const isDbConfigured = Boolean(config.databaseUrl && !config.databaseUrl.includes('secure_password'));
  variables['DATABASE_URL'] = {
    status: isDbConfigured
      ? 'CONFIGURED'
      : config.databaseUrl
        ? 'USING_DEFAULT'
        : config.isProduction
          ? 'CRITICAL_MISSING'
          : 'MISSING_OPTIONAL',
    maskedValue: maskEnvSecret(config.databaseUrl),
    description: 'PostgreSQL connection string for relational records'
  };
  if (!isDbConfigured && config.isProduction) {
    warnings.push('DATABASE_URL is missing or uses placeholder credentials in production mode');
  }

  // Check SESSION_SECRET
  const isSecretDefault =
    !config.sessionSecret ||
    config.sessionSecret.includes('default-sandbox') ||
    config.sessionSecret.includes('your_generated_random_secret');
  variables['SESSION_SECRET'] = {
    status: !isSecretDefault
      ? 'CONFIGURED'
      : config.sessionSecret
        ? 'USING_DEFAULT'
        : config.isProduction
          ? 'CRITICAL_MISSING'
          : 'MISSING_OPTIONAL',
    maskedValue: maskEnvSecret(config.sessionSecret),
    description: 'Cryptographic secret for signing bearer tokens and sessions'
  };
  if (isSecretDefault && config.isProduction) {
    warnings.push('SESSION_SECRET must be set to a cryptographically random value in production');
  }

  // Check POPIA_ENCRYPTION_KEY / AES_KEY
  const isPopiaKeyConfigured = Boolean(config.popiaEncryptionKey && config.popiaEncryptionKey.trim().length >= 32);
  variables['AES_KEY'] = {
    status: isPopiaKeyConfigured ? 'CONFIGURED' : (config.isProduction ? 'CRITICAL_MISSING' : 'MISSING_OPTIONAL'),
    maskedValue: maskEnvSecret(config.popiaEncryptionKey),
    description: 'POPIA Section 19 AES-256-GCM encryption key for PII at rest'
  };
  if (!isPopiaKeyConfigured && config.isProduction) {
    warnings.push('AES_KEY / POPIA_ENCRYPTION_KEY (32-byte key) is required in production mode');
  }

  const isValid = warnings.length === 0;

  return {
    isValid,
    taxEnv: config.taxEnv,
    sarsSimulation: config.sarsSimulation,
    variables,
    warnings
  };
}
