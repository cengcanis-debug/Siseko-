import type { IncomingMessage, ServerResponse } from 'http';
import app from '../server';
import { redactPiiInText } from '../lib/poipaMask';

function normalizeVercelApiUrl(req: IncomingMessage): void {
  const rawUrl = req.url || '/api';
  try {
    const parsed = new URL(rawUrl, 'https://zatax.local');
    const capturedPath = parsed.searchParams.get('__zatax_path');
    parsed.searchParams.delete('__zatax_path');

    if ((parsed.pathname === '/api' || parsed.pathname === '/api/' || parsed.pathname === '/') && capturedPath) {
      const cleanSub = capturedPath.replace(/^\/+/, '');
      parsed.pathname = `/api/${cleanSub}`;
    } else if (!parsed.pathname.startsWith('/api')) {
      parsed.pathname = `/api${parsed.pathname.startsWith('/') ? '' : '/'}${parsed.pathname}`;
    }

    const qs = parsed.searchParams.toString();
    req.url = `${parsed.pathname}${qs ? `?${qs}` : ''}`;
  } catch {
    // Keep existing req.url if URL parsing fails
  }
}

export default function handler(req: IncomingMessage, res: ServerResponse) {
  normalizeVercelApiUrl(req);
  try {
    return (app as any)(req, res);
  } catch (err: any) {
    if (!res.headersSent) {
      res.statusCode = 500;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(JSON.stringify({
        success: false,
        error: redactPiiInText(err?.message) || 'ZAtax backend serverless execution error',
        architectureFlow: 'Client -> ZAtax Live Backend -> Verified Compliance Gateway',
        browserDirectSarsBlocked: true,
        timestamp: new Date().toISOString(),
      }));
    }
  }
}
