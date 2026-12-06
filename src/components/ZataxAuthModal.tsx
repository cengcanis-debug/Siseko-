import React, { useState } from 'react';
import {
  CheckCircle2,
  KeyRound,
  Lock,
  LogIn,
  Mail,
  RefreshCw,
  ShieldCheck,
  UserPlus,
  X,
} from 'lucide-react';
import {
  auth,
  createUserWithEmailAndPassword,
  googleProvider,
  sendEmailVerification,
  signInWithEmailAndPassword,
  signInWithPopup,
  User,
} from '../firebase';
import { ADMIN_EMAIL, isVerifiedAdminIdentity } from '../services/zataxVaultHelpers';

interface ZataxAuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentUser: User | null;
  onAuthSuccess?: (user: User) => void;
  showBanner: (msg: string) => void;
}

export const ZataxAuthModal: React.FC<ZataxAuthModalProps> = ({
  isOpen,
  onClose,
  currentUser,
  onAuthSuccess,
  showBanner,
}) => {
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  if (!isOpen) return null;

  const formatAuthError = (err: any): string => {
    const code = err?.code || '';
    if (code === 'auth/operation-not-allowed') {
      return 'Email/Password sign-in is not enabled in Firebase Console yet. Enable Email/Password under Authentication -> Sign-in method, or use Continue with Google.';
    }
    if (code === 'auth/email-already-in-use') {
      return 'An account with this email already exists. Switch to Sign In.';
    }
    if (code === 'auth/invalid-credential' || code === 'auth/wrong-password') {
      return 'Invalid email or password.';
    }
    if (code === 'auth/weak-password') {
      return 'Password must be at least 6 characters.';
    }
    if (code === 'auth/popup-closed-by-user') {
      return 'Google sign-in popup was closed before completion.';
    }
    return err?.message || 'Authentication failed.';
  };

  const handleEmailAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfoMsg(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setError('Email and password are required.');
      return;
    }
    if (mode === 'signup' && password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setLoading(true);
    try {
      if (mode === 'signup') {
        const cred = await createUserWithEmailAndPassword(auth, trimmedEmail, password);
        try {
          await sendEmailVerification(cred.user);
          setInfoMsg(
            'Account created. A verification link was sent to your email. Verify your email, then click "I Verified My Email" below.'
          );
        } catch {
          setInfoMsg('Account created. Verify your email in Firebase Auth before submitting orders.');
        }
        onAuthSuccess?.(cred.user);
        showBanner('Account created. Please verify your email to unlock Firestore writes.');
      } else {
        const cred = await signInWithEmailAndPassword(auth, trimmedEmail, password);
        if (!cred.user.emailVerified) {
          setInfoMsg('Your email is not verified yet. Check your inbox or resend verification below.');
        } else {
          const isAdmin = isVerifiedAdminIdentity(cred.user);
          showBanner(
            isAdmin
              ? 'ADMIN MODE active — all ZAtax features unlocked.'
              : 'Signed in cleanly to ZAtax Firestore workspace.'
          );
          onClose();
        }
        onAuthSuccess?.(cred.user);
      }
    } catch (err: any) {
      setError(formatAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleLogin = async () => {
    setError(null);
    setInfoMsg(null);
    setLoading(true);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      const isAdmin = isVerifiedAdminIdentity(cred.user);
      showBanner(
        isAdmin
          ? 'ADMIN MODE active — all ZAtax features unlocked.'
          : 'Signed in via Google Auth.'
      );
      onAuthSuccess?.(cred.user);
      onClose();
    } catch (err: any) {
      setError(formatAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleResendVerification = async () => {
    if (!auth.currentUser) return;
    setLoading(true);
    setError(null);
    try {
      await sendEmailVerification(auth.currentUser);
      setInfoMsg('Verification email resent cleanly.');
    } catch (err: any) {
      setError(formatAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleReloadVerification = async () => {
    if (!auth.currentUser) return;
    setLoading(true);
    setError(null);
    try {
      await auth.currentUser.reload();
      const refreshed = auth.currentUser;
      if (refreshed?.emailVerified) {
        showBanner(
          isVerifiedAdminIdentity(refreshed)
            ? 'Email verified! ADMIN MODE unlocked.'
            : 'Email verified cleanly!'
        );
        onAuthSuccess?.(refreshed);
        onClose();
      } else {
        setError('Email is still unverified. Click the verification link in your inbox first.');
      }
    } catch (err: any) {
      setError(formatAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[90] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
      id="zatax-auth-modal"
    >
      <div className="w-full max-w-md bg-[#0D1527] border border-cyan-500/30 rounded-2xl p-6 space-y-5 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs font-mono text-cyan-300">
              <ShieldCheck className="w-4 h-4 text-emerald-400" />
              <span>ZAtax Firebase Authentication</span>
            </div>
            <h3 className="text-lg font-bold text-white">
              {mode === 'login' ? 'Sign In to ZAtax Compliance' : 'Create ZAtax Client Account'}
            </h3>
            <p className="text-xs text-slate-400">
              Admin ({ADMIN_EMAIL.slice(0, 1)}***@gmail.com) receives automatic bypass. Clients unlock via Capitec EFT verification.
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-slate-300 cursor-pointer"
            aria-label="Close authentication modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Mode toggle */}
        <div className="grid grid-cols-2 gap-1.5 bg-black/40 p-1 rounded-xl border border-white/10 text-xs">
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setError(null);
            }}
            className={`py-2 rounded-lg font-bold transition-colors flex items-center justify-center gap-1.5 cursor-pointer ${
              mode === 'login' ? 'bg-cyan-500 text-slate-950' : 'text-slate-300 hover:text-white'
            }`}
            id="auth-tab-login-btn"
          >
            <LogIn className="w-3.5 h-3.5" />
            <span>Sign In</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('signup');
              setError(null);
            }}
            className={`py-2 rounded-lg font-bold transition-colors flex items-center justify-center gap-1.5 cursor-pointer ${
              mode === 'signup' ? 'bg-emerald-500 text-slate-950' : 'text-slate-300 hover:text-white'
            }`}
            id="auth-tab-signup-btn"
          >
            <UserPlus className="w-3.5 h-3.5" />
            <span>Sign Up</span>
          </button>
        </div>

        {/* Pending Email Verification Box */}
        {currentUser && !currentUser.emailVerified && (
          <div className="p-3.5 rounded-xl bg-amber-950/40 border border-amber-500/40 space-y-2 text-xs">
            <div className="font-bold text-amber-300 flex items-center gap-1.5">
              <Mail className="w-4 h-4" />
              <span>Email Verification Pending</span>
            </div>
            <p className="text-amber-200/80">
              Firestore rules require a verified email before submitting EFT orders or saving compliance inputs.
            </p>
            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                onClick={handleReloadVerification}
                disabled={loading}
                className="px-3 py-1.5 rounded-lg bg-emerald-500 text-slate-950 font-bold cursor-pointer flex items-center gap-1"
              >
                <RefreshCw className="w-3 h-3" />
                <span>I Verified My Email</span>
              </button>
              <button
                type="button"
                onClick={handleResendVerification}
                disabled={loading}
                className="px-3 py-1.5 rounded-lg bg-white/10 text-white font-semibold cursor-pointer"
              >
                Resend Verification
              </button>
            </div>
          </div>
        )}

        {error && (
          <div className="p-3 rounded-xl bg-rose-950/50 border border-rose-500/40 text-xs text-rose-200">
            {error}
          </div>
        )}

        {infoMsg && (
          <div className="p-3 rounded-xl bg-emerald-950/40 border border-emerald-500/40 text-xs text-emerald-200 flex items-start gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
            <span>{infoMsg}</span>
          </div>
        )}

        <form onSubmit={handleEmailAuth} className="space-y-3 text-xs">
          <div>
            <label className="block text-slate-300 font-semibold mb-1">Email Address</label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@company.co.za"
              required
              className="w-full bg-slate-950 border border-white/15 rounded-xl px-3 py-2 text-white focus:border-cyan-400 focus:outline-none"
              id="auth-email-input"
            />
          </div>

          <div>
            <label className="block text-slate-300 font-semibold mb-1">Password</label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Minimum 6 characters"
              required
              className="w-full bg-slate-950 border border-white/15 rounded-xl px-3 py-2 text-white focus:border-cyan-400 focus:outline-none"
              id="auth-password-input"
            />
          </div>

          {mode === 'signup' && (
            <div>
              <label className="block text-slate-300 font-semibold mb-1">Confirm Password</label>
              <input
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Repeat password"
                required
                className="w-full bg-slate-950 border border-white/15 rounded-xl px-3 py-2 text-white focus:border-cyan-400 focus:outline-none"
                id="auth-confirm-password-input"
              />
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold transition-colors cursor-pointer disabled:opacity-50 flex items-center justify-center gap-1.5"
            id="auth-submit-email-btn"
          >
            <KeyRound className="w-4 h-4" />
            <span>
              {loading
                ? 'Authenticating...'
                : mode === 'login'
                ? 'Sign In with Email'
                : 'Create Account with Email'}
            </span>
          </button>
        </form>

        <div className="relative flex items-center py-1">
          <div className="flex-grow border-t border-white/10" />
          <span className="px-3 text-[11px] font-mono text-slate-500">OR</span>
          <div className="flex-grow border-t border-white/10" />
        </div>

        <button
          type="button"
          onClick={handleGoogleLogin}
          disabled={loading}
          className="w-full py-2.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-white font-bold text-xs transition-colors cursor-pointer disabled:opacity-50 flex items-center justify-center gap-2"
          id="auth-google-btn"
        >
          <Lock className="w-3.5 h-3.5 text-emerald-400" />
          <span>Continue with Google (Verified)</span>
        </button>
      </div>
    </div>
  );
};
