import React, { useEffect, useState } from 'react';
import {
  Check,
  Clock,
  Copy,
  Eye,
  EyeOff,
  Lock,
  ShieldCheck,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import { generateTokenHex } from '../utils/sessionSecurity';

export interface ReadOnlyClientInvite {
  id: string;
  inviteCode: string;
  inviteUrl: string;
  clientEmailMasked: string;
  entityName: string;
  createdAt: string;
  expiresAt: string;
  status: 'ACTIVE' | 'REVOKED';
}

interface ClientInviteModalProps {
  isOpen: boolean;
  isAdmin: boolean;
  entityName: string;
  invites: ReadOnlyClientInvite[];
  onClose: () => void;
  onCreateInvite: (invite: ReadOnlyClientInvite) => void;
  onRevokeInvite: (inviteId: string) => void;
  showBanner: (msg: string) => void;
}

function maskEmailAddress(raw: string): string {
  const clean = raw.trim();
  const atIdx = clean.indexOf('@');
  if (atIdx <= 0) return 'c***@client.za';
  return `${clean[0]}***${clean.slice(atIdx)}`;
}

export const ClientInviteModal: React.FC<ClientInviteModalProps> = ({
  isOpen,
  isAdmin,
  entityName,
  invites,
  onClose,
  onCreateInvite,
  onRevokeInvite,
  showBanner,
}) => {
  const [clientEmail, setClientEmail] = useState('');
  const [revealedId, setRevealedId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen || !isAdmin) {
      setRevealedId(null);
      setCopiedId(null);
    }
  }, [isOpen, isAdmin]);

  if (!isOpen) return null;

  if (!isAdmin) {
    return (
      <div
        className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-fadeIn"
        id="client-invite-modal"
      >
        <div className="bg-slate-900 border border-rose-500/30 rounded-3xl p-6 w-full max-w-md space-y-4 shadow-2xl">
          <div className="flex items-center justify-between border-b border-white/10 pb-3">
            <div className="flex items-center gap-2 text-rose-300 font-bold text-sm">
              <Lock className="w-5 h-5" />
              <span>Admin Sign-In Required</span>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="text-white/40 hover:text-white p-1 rounded-lg hover:bg-white/5 cursor-pointer"
              id="close-client-invite-modal-btn"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
          <p className="text-xs text-slate-300 leading-relaxed">
            Generating or viewing 24-hour read-only client invites requires verified Admin authentication.
          </p>
          <div className="flex justify-end">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 bg-white/10 hover:bg-white/20 text-white text-xs font-bold rounded-xl cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    );
  }

  const handleGenerate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin) return;
    const rawCode = generateTokenHex(16);
    const now = Date.now();
    const expires = new Date(now + 24 * 60 * 60 * 1000).toISOString();
    const masked = maskEmailAddress(clientEmail || 'client@zatax.za');
    const id = `INV-${now}`;
    const origin =
      typeof window !== 'undefined' && window.location?.origin
        ? window.location.origin
        : 'https://siseko.vercel.app';
    const invite: ReadOnlyClientInvite = {
      id,
      inviteCode: rawCode,
      inviteUrl: `${origin}/?clientInvite=${rawCode}&mode=readonly`,
      clientEmailMasked: masked,
      entityName,
      createdAt: new Date(now).toISOString(),
      expiresAt: expires,
      status: 'ACTIVE',
    };
    onCreateInvite(invite);
    setClientEmail('');
    setRevealedId(null);
    showBanner(`Read-only 24h client invite created for ${masked} (masked by default).`);
  };

  const handleCopyInvite = (inv: ReadOnlyClientInvite) => {
    if (!isAdmin || revealedId !== inv.id) {
      showBanner('Click the Eye icon to reveal the invite link before copying.');
      return;
    }
    navigator.clipboard.writeText(inv.inviteUrl);
    setCopiedId(inv.id);
    showBanner('Read-only 24h invite URL copied to clipboard.');
    setTimeout(() => setCopiedId(null), 2000);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-fadeIn"
      id="client-invite-modal"
    >
      <div className="bg-slate-900 border border-cyan-500/30 rounded-3xl p-6 w-full max-w-2xl space-y-5 shadow-2xl max-h-[90vh] overflow-y-auto">
        <div className="flex items-start justify-between border-b border-white/10 pb-4">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-cyan-500/15 border border-cyan-500/30 rounded-2xl">
              <UserPlus className="w-5 h-5 text-cyan-300" />
            </div>
            <div>
              <h3 className="text-base font-bold text-white">
                Invite Client (Read-Only, 24h Expiry)
              </h3>
              <p className="text-xs text-slate-400">
                Issues a view-only link for {entityName}. Invite tokens remain masked (`••••••`) until Admin clicks the Eye icon.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-white/40 hover:text-white p-1 rounded-lg hover:bg-white/5 cursor-pointer"
            id="close-client-invite-modal-btn"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleGenerate} className="bg-black/40 border border-white/10 rounded-2xl p-4 space-y-3 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
            <div className="sm:col-span-2">
              <label className="block text-slate-300 font-semibold mb-1">
                Client Email (Masked on Save — POPIA)
              </label>
              <input
                type="email"
                value={clientEmail}
                onChange={(e) => setClientEmail(e.target.value)}
                placeholder="client@company.co.za"
                className="w-full bg-slate-950 border border-white/15 rounded-xl px-3 py-2 text-white font-mono text-xs focus:border-cyan-400 focus:outline-none"
                id="invite-client-email-input"
              />
            </div>
            <button
              type="submit"
              id="generate-client-invite-btn"
              className="px-4 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-xs cursor-pointer flex items-center justify-center gap-1.5"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>Create 24h Invite</span>
            </button>
          </div>
          <div className="flex items-center gap-2 text-[11px] text-slate-400 font-mono">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <span>Scope: READ-ONLY · No Exports · No Ledger Edits · Auto-Expires 24 Hours</span>
          </div>
        </form>

        <div className="space-y-2.5 text-xs">
          <div className="text-[11px] font-mono uppercase text-slate-400 font-bold">
            Active &amp; Recent 24h Invites ({invites.length})
          </div>
          {invites.length === 0 ? (
            <div className="p-4 rounded-xl bg-black/30 border border-white/5 text-slate-400 text-center">
              No read-only client invites issued in this session.
            </div>
          ) : (
            invites.map((inv) => {
              const isRevealed = revealedId === inv.id;
              return (
                <div
                  key={inv.id}
                  className="p-3.5 rounded-xl bg-black/40 border border-white/10 space-y-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 font-mono">
                      <span className="font-bold text-white">{inv.clientEmailMasked}</span>
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          inv.status === 'ACTIVE'
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : 'bg-rose-500/20 text-rose-300'
                        }`}
                      >
                        {inv.status}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 text-[11px] font-mono text-amber-300">
                      <Clock className="w-3.5 h-3.5" />
                      <span>Expires {new Date(inv.expiresAt).toLocaleString()}</span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-950 border border-white/10 rounded-lg px-3 py-2 font-mono text-[11px]">
                    <span className="text-emerald-300 truncate max-w-md">
                      {isRevealed ? inv.inviteUrl : '•••••• •••••• •••••• ••••••'}
                    </span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        id={`toggle-invite-secret-eye-btn-${inv.id}`}
                        onClick={() => setRevealedId(isRevealed ? null : inv.id)}
                        className="px-2 py-1 rounded bg-white/10 hover:bg-white/20 text-cyan-200 flex items-center gap-1 cursor-pointer"
                        title={isRevealed ? 'Hide invite link' : 'Reveal invite link (Admin only)'}
                      >
                        {isRevealed ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                        <span>{isRevealed ? 'Hide' : 'Reveal'}</span>
                      </button>

                      {isRevealed && inv.status === 'ACTIVE' && (
                        <button
                          type="button"
                          onClick={() => handleCopyInvite(inv)}
                          className="px-2 py-1 rounded bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 flex items-center gap-1 cursor-pointer"
                        >
                          {copiedId === inv.id ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                          <span>{copiedId === inv.id ? 'Copied' : 'Copy'}</span>
                        </button>
                      )}

                      {inv.status === 'ACTIVE' && (
                        <button
                          type="button"
                          onClick={() => onRevokeInvite(inv.id)}
                          className="px-2 py-1 rounded bg-rose-500/20 hover:bg-rose-500/30 text-rose-300 flex items-center gap-1 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Revoke</span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
