/**
 * @file systemBridge.ts
 * @description Centralized System Synchronization Bridge & Unified Export Bus
 * Eliminates repetitive boilerplate for file generation, reference generation,
 * cryptographic seals, and cross-module state synchronization across ZAtax.
 */

import {
  SANDBOX_DRAFT_DISCLAIMER,
  SANDBOX_EXPORT_FOOTER,
  SANDBOX_EXPORT_HEADER_LINES,
  SANDBOX_FILE_PREFIX,
  SANDBOX_SIMULATION_BADGE,
  SANDBOX_SYSTEM_SIM_DISCLAIMER,
  isSandboxEnvironment
} from './envConfig';
import { maskCompanyTaxRef, redactSandboxTextIdentifiers } from './popiaMasking';
import { formatSafeLog } from '../lib/poipaMask';

export interface SystemEventPayload {
  sourceModule: string;
  action: string;
  data: Record<string, any>;
  timestamp: string;
}

type SystemEventListener = (event: SystemEventPayload) => void;

class SystemEventBus {
  private listeners: Map<string, Set<SystemEventListener>> = new Map();

  /**
   * Subscribe to a system synchronization topic
   */
  public subscribe(topic: string, listener: SystemEventListener): () => void {
    if (!this.listeners.has(topic)) {
      this.listeners.set(topic, new Set());
    }
    this.listeners.get(topic)!.add(listener);

    return () => {
      this.listeners.get(topic)?.delete(listener);
    };
  }

  /**
   * Publish an event to alight all listening modules
   */
  public publish(topic: string, sourceModule: string, action: string, data: Record<string, any> = {}): void {
    const payload: SystemEventPayload = {
      sourceModule,
      action,
      data,
      timestamp: new Date().toISOString()
    };

    const topicListeners = this.listeners.get(topic);
    if (topicListeners) {
      topicListeners.forEach(listener => {
        try {
          listener(payload);
        } catch (err) {
          const safeLog = formatSafeLog('SYSTEM_BUS_ERROR', `${topic}: ${err instanceof Error ? err.message : 'listener error'}`);
          console.error(safeLog.formatted);
        }
      });
    }

    // Also notify wildcard listeners
    const wildcardListeners = this.listeners.get('*');
    if (wildcardListeners) {
      wildcardListeners.forEach(listener => {
        try {
          listener(payload);
        } catch (err) {
          const safeLog = formatSafeLog('SYSTEM_BUS_WILDCARD_ERR', err instanceof Error ? err.message : 'listener error');
          console.error(safeLog.formatted);
        }
      });
    }
  }
}

export const systemBus = new SystemEventBus();

/**
 * Universal browser file download utility
 * Enforces SANDBOX_ONLY_ prefix and mandatory top/bottom simulation banners on sandbox exports.
 */
export function downloadBlobFile(
  filename: string,
  content: string | Blob,
  mimeType: string = 'text/plain;charset=utf-8'
): void {
  const isSandbox = isSandboxEnvironment();
  let finalFilename = filename;
  let finalContent: string | Blob = content;

  if (isSandbox) {
    if (!finalFilename.startsWith(SANDBOX_FILE_PREFIX)) {
      finalFilename = `${SANDBOX_FILE_PREFIX}${finalFilename}`;
    }

    if (typeof content === 'string') {
      const lowerMime = mimeType.toLowerCase();
      const lowerName = finalFilename.toLowerCase();
      const isExcludedBinaryOrKey =
        lowerName.endsWith('.pem') ||
        lowerName.endsWith('.ts') ||
        lowerName.endsWith('.tsx');
      const isTextCsvOrJson =
        !isExcludedBinaryOrKey &&
        (lowerMime.includes('text/plain') ||
          lowerMime.includes('text/csv') ||
          lowerMime.includes('application/json') ||
          /\.(csv|txt|json|ics)$/i.test(lowerName));

      if (isTextCsvOrJson) {
        let updatedText = redactSandboxTextIdentifiers(content, true);
        const exactHeaderBlock = SANDBOX_EXPORT_HEADER_LINES.join('\n');
        const normalizedStart = updatedText.replace(/\r\n/g, '\n');

        if (!normalizedStart.startsWith(exactHeaderBlock)) {
          const strippedFirstLine = normalizedStart.replace(
            /^#?\s*SANDBOX SIMULATION - NOT LODGED WITH SARS\n?/,
            ''
          );
          updatedText = `${exactHeaderBlock}\n${strippedFirstLine}`;
        }

        if (!updatedText.includes(SANDBOX_EXPORT_FOOTER)) {
          const footerLine = lowerMime.includes('csv')
            ? `# ${SANDBOX_EXPORT_FOOTER}`
            : SANDBOX_EXPORT_FOOTER;
          updatedText = `${updatedText.trimEnd()}\n${footerLine}\n`;
        }
        finalContent = updatedText;
      }
    }
  }

  const blob = finalContent instanceof Blob ? finalContent : new Blob([finalContent], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = finalFilename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

/**
 * Standardized alphanumeric submission reference code generator
 */
export function generateSubmissionRef(prefix: string): string {
  const cleanPrefix = prefix.replace(/[^A-Z0-9_-]/gi, '').toUpperCase();
  const timestampPart = Date.now().toString(36).toUpperCase();
  const randomPart = Math.floor(Math.random() * 46656).toString(36).toUpperCase().padStart(3, '0');
  return `${cleanPrefix}-${timestampPart}-${randomPart}`;
}

/**
 * Standardized formal statutory header formatter for SARS / TAA schedules
 */
export function formatStatutoryDossierHeader(
  actTitle: string,
  scheduleTitle: string,
  refNumber: string,
  entityName: string,
  taxReference: string,
  extraMetadata: Record<string, string | number> = {}
): string[] {
  const isSandbox = isSandboxEnvironment();
  const lines = [
    ...(isSandbox
      ? [
          SANDBOX_SIMULATION_BADGE,
          SANDBOX_DRAFT_DISCLAIMER,
          SANDBOX_SYSTEM_SIM_DISCLAIMER,
        ]
      : []),
    '=========================================================================',
    'REPUBLIC OF SOUTH AFRICA - SOUTH AFRICAN REVENUE SERVICE',
    actTitle.toUpperCase(),
    scheduleTitle.toUpperCase(),
    `REFERENCE NUMBER: ${refNumber}`,
    `TAXPAYER ENTITY: ${entityName}`,
    `SARS TAX NUMBER: ${maskCompanyTaxRef(taxReference, isSandbox)}`,
    `GENERATED AT: ${new Date().toISOString()}`
  ];

  Object.entries(extraMetadata).forEach(([key, val]) => {
    lines.push(`${key.toUpperCase()}: ${val}`);
  });

  lines.push('=========================================================================');
  return lines;
}
