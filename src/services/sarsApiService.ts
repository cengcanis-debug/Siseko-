/**
 * @file sarsApiService.ts
 * @description Dedicated SARS REST Gateway Integration Service.
 * Connects to SARS_API_ENDPOINT using SARS_API_KEY authorization headers
 * to perform mock data validation checks, taxpayer verification, and statutory batch validation.
 */

import {
  loadAppConfig,
  AppEnvConfig,
  CANONICAL_SANDBOX_HOST,
  GOVTECH_ISOLATED_TARGET,
  SANDBOX_SIMULATION_BADGE
} from '../utils/envConfig';

export interface SarsTaxpayerValidationRequest {
  taxNumber: string;
  idNumber: string;
  tradingName?: string;
}

export interface SarsValidationResponse {
  success: boolean;
  statusCode: number;
  environment: string;
  simulation: boolean;
  simulationBadge?: string;
  isolatedTarget?: string;
  govTechIsolationActive?: boolean;
  reference: string;
  verified: boolean;
  details: {
    taxpayerStatus?: 'ACTIVE' | 'DEREGISTERED' | 'NON_COMPLIANT';
    vatStatus?: 'REGISTERED' | 'NOT_REGISTERED';
    complianceScore?: number;
    validationErrors?: string[];
  };
  latencyMs: number;
  timestamp: string;
}

export interface SarsGatewayHealthStatus {
  endpoint: string;
  environment: string;
  simulation: boolean;
  simulationBadge?: string;
  isolatedTarget: string;
  govTechIsolationActive: boolean;
  isReachable: boolean;
  statusCode: number;
  authorized: boolean;
  latencyMs: number;
  timestamp: string;
}

export interface SafeJsonResult<T = any> {
  data: T | null;
  isJson: boolean;
  rawText: string;
  errorMessage?: string;
}

export async function safeParseJsonResponse<T = any>(response: Response): Promise<SafeJsonResult<T>> {
  const rawText = await response.text().catch(() => '');
  const trimmed = rawText.trim();
  if (!trimmed) {
    return {
      data: null,
      isJson: false,
      rawText: '',
      errorMessage: `Empty response body (HTTP ${response.status})`,
    };
  }
  try {
    const parsed = JSON.parse(trimmed) as T;
    return {
      data: parsed,
      isJson: true,
      rawText: trimmed,
    };
  } catch {
    const isHtml = trimmed.startsWith('<');
    return {
      data: null,
      isJson: false,
      rawText: trimmed,
      errorMessage: isHtml
        ? `Backend returned non-JSON HTML payload (HTTP ${response.status}). Check /api/sars-gateway route.`
        : `Non-JSON response received (HTTP ${response.status}): ${trimmed.slice(0, 120)}`,
    };
  }
}

export class SarsApiService {
  private config: AppEnvConfig;

  constructor(customConfig?: AppEnvConfig) {
    this.config = customConfig || loadAppConfig();
  }

  getConfig(): AppEnvConfig {
    return this.config;
  }

  async syncWithServerEnv(): Promise<AppEnvConfig> {
    if (typeof window === 'undefined') return this.config;
    try {
      const res = await fetch('/api/env/status', {
        headers: { 'Accept': 'application/json' },
      });
      const parsed = await safeParseJsonResponse<any>(res);
      const data = parsed.data;
      if (res.ok && parsed.isJson && data?.report) {
        const taxEnv = (data.report.taxEnv || 'sandbox') as AppEnvConfig['taxEnv'];
        const sarsSimulation = Boolean(data.report.sarsSimulation);
        this.config = {
          ...this.config,
          taxEnv,
          sarsSimulation,
          isProduction: taxEnv === 'production' && !sarsSimulation,
          isSimulationPermitted: taxEnv === 'sandbox' || sarsSimulation,
        };
      }
    } catch {
      // Keep local config if backend status probe is temporarily unreachable
    }
    return this.config;
  }

  /**
   * Get common headers including the SARS_API_KEY authorization header
   */
  private getHeaders(): Record<string, string> {
    const apiKey = this.config.sarsApiKey || 'sandbox_isv_key_mock_tok';
    return {
      'Content-Type': 'application/json',
      'Accept': 'application/json',
      'X-SARS-Api-Key': apiKey,
      'Authorization': `Bearer ${apiKey}`,
      'X-Client-Application': 'ZAtax-Compliance-Advisor/2026',
      'X-Tax-Environment': this.config.taxEnv,
      'X-Simulation-Mode': String(this.config.sarsSimulation)
    };
  }

  /**
   * Resolves the target endpoint URL.
   * Browser environments NEVER touch SARS directly — they ALWAYS call ZAtax Backend (/api/sars-gateway/v3/*).
   */
  private getTargetUrl(path: string): string {
    const isBrowser = typeof window !== 'undefined';
    const cleanPath = path.startsWith('/') ? path : `/${path}`;

    if (isBrowser) {
      return `/api/sars-gateway/v3${cleanPath}`;
    }

    const base = this.config.sarsApiEndpoint.replace(/\/+$/, '');
    return `${base}${cleanPath}`;
  }

  /**
   * Performs validation check for taxpayer registration and TCS status.
   * Browser -> ZAtax Backend (/api/sars-gateway/v3/taxpayer/validate) -> Sandbox Mock Gateway.
   */
  async validateTaxpayer(request: SarsTaxpayerValidationRequest): Promise<SarsValidationResponse> {
    const startTime = performance.now();
    const isBrowser = typeof window !== 'undefined';
    const url = this.getTargetUrl('/taxpayer/validate');
    const reference = `SARS-VAL-${Date.now().toString(36).toUpperCase()}`;

    const buildLocalMockValidation = (): SarsValidationResponse => {
      const taxClean = request.taxNumber.trim();
      const idClean = request.idNumber.trim();
      const isTaxNumValid = /^\d{10}$/.test(taxClean) || /^TAX-TOK-\d{4}$/i.test(taxClean);
      const isIdValid = /^\d{13}$/.test(idClean) || /^TOK_RSA_ID_XXXXXX_XXX_\d{3}$/i.test(idClean);
      const errors: string[] = [];
      if (!isTaxNumValid) errors.push('SARS Tax Number must contain 10 numeric digits or TAX-TOK reference.');
      if (!isIdValid) errors.push('South African ID number must contain 13 digits or TOK_RSA_ID token.');
      const isValid = errors.length === 0;
      return {
        success: true,
        statusCode: 200,
        environment: this.config.taxEnv,
        simulation: true,
        simulationBadge: SANDBOX_SIMULATION_BADGE,
        isolatedTarget: GOVTECH_ISOLATED_TARGET,
        govTechIsolationActive: true,
        reference,
        verified: isValid,
        details: {
          taxpayerStatus: isValid ? 'ACTIVE' : 'NON_COMPLIANT',
          vatStatus: 'REGISTERED',
          complianceScore: isValid ? 100 : 0,
          validationErrors: errors
        },
        latencyMs: Math.round(performance.now() - startTime + 18),
        timestamp: new Date().toISOString()
      };
    };

    // Fast deterministic path for headless Node test runners
    if (this.config.sarsSimulation && !isBrowser) {
      return buildLocalMockValidation();
    }

    // Browser calls ZAtax Backend (/api/sars-gateway/v3/taxpayer/validate) -> Sandbox Mock Gateway
    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: this.getHeaders(),
        body: JSON.stringify({
          ...request,
          submissionRef: reference
        })
      });

      const latencyMs = Math.round(performance.now() - startTime);
      const parsed = await safeParseJsonResponse<any>(response);
      const data = parsed.data || {};

      if (!parsed.isJson && this.config.sarsSimulation) {
        return buildLocalMockValidation();
      }

      return {
        success: response.ok && parsed.isJson,
        statusCode: response.status,
        environment: data.environment || this.config.taxEnv,
        simulation: data.simulation ?? this.config.sarsSimulation,
        simulationBadge: data.simulationBadge || (this.config.sarsSimulation ? SANDBOX_SIMULATION_BADGE : undefined),
        isolatedTarget: data.isolatedTarget || GOVTECH_ISOLATED_TARGET,
        govTechIsolationActive: data.govTechIsolationActive ?? true,
        reference: data.reference || reference,
        verified: response.ok && parsed.isJson && (data.verified ?? true),
        details: data.details || (parsed.errorMessage ? { validationErrors: [parsed.errorMessage] } : {}),
        latencyMs,
        timestamp: data.timestamp || new Date().toISOString()
      };
    } catch (err: any) {
      if (this.config.sarsSimulation) {
        return buildLocalMockValidation();
      }
      const latencyMs = Math.round(performance.now() - startTime);
      return {
        success: false,
        statusCode: 503,
        environment: this.config.taxEnv,
        simulation: this.config.sarsSimulation,
        reference,
        verified: false,
        details: {
          validationErrors: [`Backend gateway connection failed: ${err.message}`]
        },
        latencyMs,
        timestamp: new Date().toISOString()
      };
    }
  }

  /**
   * Health probe verifying connectivity via ZAtax Backend -> Sandbox Mock Gateway
   */
  async checkGatewayHealth(): Promise<SarsGatewayHealthStatus> {
    const startTime = performance.now();
    const isBrowser = typeof window !== 'undefined';
    const url = this.getTargetUrl('/health');

    if (this.config.sarsSimulation && !isBrowser) {
      return {
        endpoint: CANONICAL_SANDBOX_HOST,
        environment: this.config.taxEnv,
        simulation: true,
        simulationBadge: SANDBOX_SIMULATION_BADGE,
        isolatedTarget: GOVTECH_ISOLATED_TARGET,
        govTechIsolationActive: true,
        isReachable: true,
        statusCode: 200,
        authorized: true,
        latencyMs: 14,
        timestamp: new Date().toISOString()
      };
    }

    try {
      const res = await fetch(url, {
        method: 'GET',
        headers: this.getHeaders()
      });
      const parsed = await safeParseJsonResponse<any>(res);
      const latencyMs = Math.round(performance.now() - startTime);

      if (!parsed.isJson && this.config.sarsSimulation) {
        return {
          endpoint: CANONICAL_SANDBOX_HOST,
          environment: this.config.taxEnv,
          simulation: true,
          simulationBadge: SANDBOX_SIMULATION_BADGE,
          isolatedTarget: GOVTECH_ISOLATED_TARGET,
          govTechIsolationActive: true,
          isReachable: true,
          statusCode: 200,
          authorized: true,
          latencyMs,
          timestamp: new Date().toISOString()
        };
      }

      const data = parsed.data || {};
      return {
        endpoint: data.endpoint || (isBrowser ? CANONICAL_SANDBOX_HOST : this.config.sarsApiEndpoint),
        environment: data.environment || this.config.taxEnv,
        simulation: data.simulation ?? this.config.sarsSimulation,
        simulationBadge: data.simulationBadge || (this.config.sarsSimulation ? SANDBOX_SIMULATION_BADGE : undefined),
        isolatedTarget: data.isolatedTarget || GOVTECH_ISOLATED_TARGET,
        govTechIsolationActive: data.govTechIsolationActive ?? true,
        isReachable: res.ok && parsed.isJson,
        statusCode: res.status,
        authorized: res.status !== 401 && res.status !== 403,
        latencyMs,
        timestamp: data.timestamp || new Date().toISOString()
      };
    } catch {
      return {
        endpoint: CANONICAL_SANDBOX_HOST,
        environment: this.config.taxEnv,
        simulation: this.config.sarsSimulation,
        simulationBadge: this.config.sarsSimulation ? SANDBOX_SIMULATION_BADGE : undefined,
        isolatedTarget: GOVTECH_ISOLATED_TARGET,
        govTechIsolationActive: true,
        isReachable: this.config.sarsSimulation,
        statusCode: this.config.sarsSimulation ? 200 : 504,
        authorized: this.config.sarsSimulation,
        latencyMs: Math.round(performance.now() - startTime),
        timestamp: new Date().toISOString()
      };
    }
  }
}

// Singleton service export
export const sarsApiService = new SarsApiService();
