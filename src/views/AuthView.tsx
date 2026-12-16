import { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  LogOut,
  Mail,
  MailCheck,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import {
  applyEmailVerificationCode,
  checkPasswordResetCode,
  completePasswordReset,
  formatFirebaseAuthError,
  refreshAuthUser,
  requestPasswordReset,
  resendVerificationEmail,
  signInWithEmail,
  signUpWithEmail,
  type AuthUser,
} from '../lib/firebase';
import type { AuthMode, ViewRoute } from '../types/music';

interface AuthViewProps {
  initialMode?: AuthMode;
  oobCode?: string;
  redirectTo?: ViewRoute;
  authUser: AuthUser | null;
  authBusy: boolean;
  redirectChecking?: boolean;
  externalError?: string | null;
  onClearExternalError?: () => void;
  onGoogleSignIn: (preferRedirect?: boolean) => Promise<void>;
  onSignOut: () => Promise<void>;
  onAuthResolved: (user: AuthUser) => Promise<void>;
  onNavigate: (route: ViewRoute) => void;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function AuthView({
  initialMode = 'signin',
  oobCode,
  redirectTo,
  authUser,
  authBusy,
  redirectChecking = false,
  externalError = null,
  onClearExternalError,
  onGoogleSignIn,
  onSignOut,
  onAuthResolved,
  onNavigate,
}: AuthViewProps) {
  const [mode, setMode] = useState<AuthMode>(() => {
    if (authUser && !authUser.emailVerified && initialMode !== 'reset') {
      return 'verify';
    }
    return initialMode;
  });

  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errorSource, setErrorSource] = useState<'form' | 'google' | null>(null);
  const [duplicateEmail, setDuplicateEmail] = useState(false);
  const [success, setSuccess] = useState<string | null>(null);

  // Action link verification state (oobCode for resetPassword / verifyEmail)
  const [codeChecking, setCodeChecking] = useState(false);
  const [resetEmail, setResetEmail] = useState<string | null>(null);
  const [codeVerified, setCodeVerified] = useState(false);

  const switchMode = (nextMode: AuthMode) => {
    setError(null);
    setErrorSource(null);
    setDuplicateEmail(false);
    setSuccess(null);
    onClearExternalError?.();
    setMode(nextMode);
  };

  useEffect(() => {
    if (oobCode && (initialMode === 'reset' || initialMode === 'verify')) {
      setMode(initialMode);
      return;
    }
    if (authUser && !authUser.emailVerified && initialMode === 'verify') {
      setMode('verify');
      return;
    }
    setMode(initialMode);
  }, [initialMode, authUser, oobCode]);

  // Verify resetPassword or apply verifyEmail oobCode when opened via email link
  useEffect(() => {
    if (!oobCode) return;

    let cancelled = false;
    if (initialMode === 'reset') {
      setCodeChecking(true);
      setCodeVerified(false);
      setError(null);
      setErrorSource(null);
      checkPasswordResetCode(oobCode)
        .then((targetEmail) => {
          if (!cancelled) {
            setResetEmail(targetEmail);
            setCodeVerified(true);
          }
        })
        .catch((err) => {
          if (!cancelled) {
            setErrorSource('form');
            setError(formatFirebaseAuthError(err) || 'This password reset link is invalid or expired.');
          }
        })
        .finally(() => {
          if (!cancelled) setCodeChecking(false);
        });
    } else if (initialMode === 'verify') {
      setCodeChecking(true);
      setCodeVerified(false);
      setError(null);
      setErrorSource(null);
      applyEmailVerificationCode(oobCode)
        .then(async (updatedUser) => {
          if (cancelled) return;
          setCodeVerified(true);
          setSuccess('Your email address has been verified.');
          if (updatedUser && updatedUser.emailVerified) {
            await onAuthResolved(updatedUser);
          }
        })
        .catch((err) => {
          if (!cancelled) {
            setErrorSource('form');
            setError(formatFirebaseAuthError(err) || 'This verification link is invalid or expired.');
          }
        })
        .finally(() => {
          if (!cancelled) setCodeChecking(false);
        });
    }

    return () => {
      cancelled = true;
    };
  }, [oobCode, initialMode, onAuthResolved]);

  const busy = submitting || authBusy || codeChecking || redirectChecking;

  const destinationLabel =
    redirectTo?.view === 'library'
      ? 'your Music Library'
      : redirectTo?.view === 'account'
        ? 'your Account Settings'
        : null;

  const handleSignInSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setErrorSource(null);
    setDuplicateEmail(false);
    setSuccess(null);
    onClearExternalError?.();

    const cleanEmail = email.trim();
    if (!EMAIL_RE.test(cleanEmail)) {
      setErrorSource('form');
      setError('Please enter a valid email address.');
      return;
    }
    if (!password) {
      setErrorSource('form');
      setError('Please enter your password.');
      return;
    }

    setSubmitting(true);
    try {
      const user = await signInWithEmail(cleanEmail, password);
      await onAuthResolved(user);
    } catch (err) {
      const msg = formatFirebaseAuthError(err);
      if (msg) {
        setErrorSource('form');
        setError(msg);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleSignUpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setErrorSource(null);
    setDuplicateEmail(false);
    setSuccess(null);
    onClearExternalError?.();

    const cleanName = displayName.trim();
    const cleanEmail = email.trim();

    if (cleanName.length < 2) {
      setErrorSource('form');
      setError('Please enter your name (at least 2 characters).');
      return;
    }
    if (!EMAIL_RE.test(cleanEmail)) {
      setErrorSource('form');
      setError('Please enter a valid email address.');
      return;
    }
    if (password.length < 6) {
      setErrorSource('form');
      setError('Password must be at least 6 characters long.');
      return;
    }
    if (password !== confirmPassword) {
      setErrorSource('form');
      setError('Passwords do not match.');
      return;
    }

    setSubmitting(true);
    try {
      const { user, verificationSent } = await signUpWithEmail(cleanName, cleanEmail, password);
      setPassword('');
      setConfirmPassword('');
      if (verificationSent) {
        setSuccess(
          `Account created! We sent a verification link to ${cleanEmail} for cross-device cloud sync.`
        );
      }
      await onAuthResolved(user);
    } catch (err) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: string }).code || '')
          : '';
      const msg = formatFirebaseAuthError(err);
      if (msg) {
        setErrorSource('form');
        setDuplicateEmail(code === 'auth/email-already-in-use');
        setError(msg);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleForgotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setErrorSource(null);
    setDuplicateEmail(false);
    setSuccess(null);
    onClearExternalError?.();

    const cleanEmail = email.trim();
    if (!EMAIL_RE.test(cleanEmail)) {
      setErrorSource('form');
      setError('Please enter a valid email address.');
      return;
    }

    setSubmitting(true);
    try {
      await requestPasswordReset(cleanEmail);
      setSuccess(
        `Password reset email sent to ${cleanEmail}. Check your inbox (and spam folder) and follow the link to choose a new password.`
      );
    } catch (err) {
      const msg = formatFirebaseAuthError(err);
      if (msg) {
        setErrorSource('form');
        setError(msg);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleResetPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!oobCode) return;
    setError(null);
    setErrorSource(null);
    setDuplicateEmail(false);
    setSuccess(null);

    if (password.length < 6) {
      setErrorSource('form');
      setError('New password must be at least 6 characters long.');
      return;
    }
    if (password !== confirmPassword) {
      setErrorSource('form');
      setError('Passwords do not match.');
      return;
    }

    setSubmitting(true);
    try {
      await completePasswordReset(oobCode, password);
      setPassword('');
      setConfirmPassword('');
      setSuccess('Your password has been updated. You can now sign in with your new password.');
      setMode('signin');
    } catch (err) {
      const msg = formatFirebaseAuthError(err);
      if (msg) {
        setErrorSource('form');
        setError(msg);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleResendVerification = async () => {
    setError(null);
    setErrorSource(null);
    setSuccess(null);
    setSubmitting(true);
    try {
      await resendVerificationEmail();
      setSuccess(
        `Verification email resent to ${authUser?.email || 'your email'}. Please check your inbox and spam folder.`
      );
    } catch (err) {
      const msg = formatFirebaseAuthError(err);
      if (msg) {
        setErrorSource('form');
        setError(msg);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleCheckVerified = async () => {
    setError(null);
    setErrorSource(null);
    setSuccess(null);
    setSubmitting(true);
    try {
      const refreshed = await refreshAuthUser();
      if (refreshed?.emailVerified) {
        await onAuthResolved(refreshed);
      } else {
        setErrorSource('form');
        setError('Your email is not verified yet. Open the link in your inbox, or continue to Meloori Home and verify anytime.');
      }
    } catch (err) {
      const msg = formatFirebaseAuthError(err);
      if (msg) {
        setErrorSource('form');
        setError(msg);
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="py-6 md:py-12 pb-16 flex justify-center">
      <div className="w-full max-w-md space-y-6">
        <div className="rounded-2xl bg-[#141418] border border-white/[0.08] p-6 md:p-8 shadow-2xl space-y-6">
          {/* Header */}
          <div className="space-y-2 text-center">
            <img
              src="/assets/aistudio/IMG-20261215-WA0003_a17a709e.jpg"
              alt="Meloori logo"
              width={56}
              height={38}
              className="w-14 h-9 rounded-lg object-cover mx-auto ring-1 ring-white/10"
            />
            <h1 className="font-display text-2xl font-bold text-white tracking-tight">
              {mode === 'signin' && 'Sign in to Meloori'}
              {mode === 'signup' && 'Create your Meloori account'}
              {mode === 'forgot' && 'Reset your password'}
              {mode === 'reset' && 'Choose a new password'}
              {mode === 'verify' && 'Verify your email'}
            </h1>
            <p className="text-xs text-zinc-400">
              {destinationLabel && (mode === 'signin' || mode === 'signup')
                ? `Sign in to continue to ${destinationLabel}.`
                : 'Every Mood Has a Melody · Save liked songs, playlists, and listening history across devices.'}
            </p>
          </div>

          {redirectChecking && (
            <div
              role="status"
              className="rounded-xl bg-white/[0.04] border border-white/[0.09] p-3.5 flex items-center gap-3 text-xs text-zinc-200"
            >
              <Loader2 className="w-4 h-4 animate-spin text-[#FF4D6D] shrink-0" aria-hidden="true" />
              <span>Completing Google sign-in... Please wait a moment.</span>
            </div>
          )}

          {/* Alerts */}
          {(error || externalError) && (
            <div
              role="alert"
              className="rounded-xl bg-red-500/10 border border-red-500/30 p-3.5 space-y-2.5 text-xs text-red-100"
            >
              <div className="flex items-start gap-2.5">
                <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{error || externalError}</span>
              </div>

              {duplicateEmail && mode === 'signup' && (
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => switchMode('signin')}
                    className="h-8 px-3 rounded-lg bg-white text-black hover:bg-zinc-200 text-xs font-semibold transition-colors cursor-pointer"
                  >
                    Sign in instead
                  </button>
                  <button
                    type="button"
                    onClick={() => switchMode('forgot')}
                    className="h-8 px-3 rounded-lg bg-white/[0.08] hover:bg-white/[0.14] text-white text-xs font-medium transition-colors cursor-pointer"
                  >
                    Reset password
                  </button>
                </div>
              )}

              {(Boolean(externalError) || errorSource === 'google') && (
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      setError(null);
                      setErrorSource('google');
                      onClearExternalError?.();
                      void onGoogleSignIn(false);
                    }}
                    className="flex-1 min-w-[140px] h-9 rounded-lg bg-white text-black hover:bg-zinc-200 text-xs font-semibold transition-colors cursor-pointer"
                  >
                    Retry Google Sign-In
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      setError(null);
                      setErrorSource('google');
                      onClearExternalError?.();
                      void onGoogleSignIn(true);
                    }}
                    className="flex-1 min-w-[140px] h-9 rounded-lg bg-white/[0.08] hover:bg-white/[0.14] text-white text-xs font-medium transition-colors cursor-pointer"
                  >
                    Use Redirect Sign-In
                  </button>
                </div>
              )}
            </div>
          )}

          {success && (
            <div
              role="status"
              className="rounded-xl bg-emerald-500/10 border border-emerald-500/30 p-3.5 flex items-start gap-2.5 text-xs text-emerald-100"
            >
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{success}</span>
            </div>
          )}

          {/* Mode: Sign In / Sign Up Tab Switcher */}
          {(mode === 'signin' || mode === 'signup') && (
            <>
              <div
                role="tablist"
                aria-label="Authentication mode"
                className="grid grid-cols-2 p-1 rounded-lg bg-[#0E0E12] border border-white/[0.08]"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'signin'}
                  onClick={() => switchMode('signin')}
                  className={`py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                    mode === 'signin' ? 'bg-white text-black' : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'signup'}
                  onClick={() => switchMode('signup')}
                  className={`py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                    mode === 'signup' ? 'bg-white text-black' : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  Create Account
                </button>
              </div>

              <div className="space-y-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setError(null);
                    setErrorSource('google');
                    setDuplicateEmail(false);
                    onClearExternalError?.();
                    void onGoogleSignIn(false);
                  }}
                  className="w-full h-10 px-4 rounded-lg bg-[#1C1C24] hover:bg-[#24242F] border border-white/[0.1] text-sm font-medium text-white flex items-center justify-center gap-2.5 disabled:opacity-60 transition-colors cursor-pointer"
                >
                  <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      fill="#EA4335"
                      d="M12 5c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 1.09 14.97 0 12 0 7.31 0 3.26 2.69 1.29 6.61l3.66 2.84C5.81 6.86 8.65 5 12 5z"
                    />
                    <path
                      fill="#4285F4"
                      d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58l3.71 2.88c2.17-2 3.71-4.95 3.71-8.7z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M4.95 14.55A7.1 7.1 0 0 1 4.58 12c0-.89.16-1.75.37-2.55L1.29 6.61A11.98 11.98 0 0 0 0 12c0 1.94.46 3.77 1.29 5.39l3.66-2.84z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.71-2.88c-1.08.72-2.45 1.15-4.22 1.15-3.35 0-6.19-1.86-7.05-4.45l-3.66 2.84C3.26 21.31 7.31 24 12 24z"
                    />
                  </svg>
                  <span>{authBusy || redirectChecking ? 'Connecting to Google...' : 'Continue with Google'}</span>
                </button>

                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setError(null);
                    setErrorSource('google');
                    setDuplicateEmail(false);
                    onClearExternalError?.();
                    void onGoogleSignIn(true);
                  }}
                  className="w-full text-[11px] text-zinc-400 hover:text-zinc-200 py-1 transition-colors cursor-pointer"
                >
                  Trouble with Google popup on mobile? Sign in with page redirect instead
                </button>
              </div>

              <div className="relative flex items-center py-1">
                <div className="flex-1 border-t border-white/[0.08]" />
                <span className="px-3 text-[11px] text-zinc-400 uppercase tracking-wider">or with email</span>
                <div className="flex-1 border-t border-white/[0.08]" />
              </div>
            </>
          )}

          {/* Sign In Form */}
          {mode === 'signin' && (
            <form onSubmit={handleSignInSubmit} className="space-y-4" noValidate>
              <div>
                <label htmlFor="auth-signin-email" className="block text-xs font-medium text-zinc-300 mb-1.5">
                  Email address
                </label>
                <input
                  id="auth-signin-email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full h-10 px-3.5 rounded-lg bg-[#0E0E12] border border-white/[0.1] text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#FF4D6D]"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label htmlFor="auth-signin-password" className="text-xs font-medium text-zinc-300">
                    Password
                  </label>
                  <button
                    type="button"
                    onClick={() => switchMode('forgot')}
                    className="text-xs text-[#FF4D6D] hover:text-[#FF758F] transition-colors cursor-pointer"
                  >
                    Forgot password?
                  </button>
                </div>
                <div className="relative">
                  <input
                    id="auth-signin-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    className="w-full h-10 pl-3.5 pr-10 rounded-lg bg-[#0E0E12] border border-white/[0.1] text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#FF4D6D]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((s) => !s)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-zinc-400 hover:text-white cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={busy}
                className="w-full h-10 rounded-lg bg-[#D81B43] hover:bg-[#BE123C] disabled:opacity-60 text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                {submitting && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
                <span>{submitting ? 'Signing in...' : 'Sign In'}</span>
              </button>
            </form>
          )}

          {/* Sign Up Form */}
          {mode === 'signup' && (
            <form onSubmit={handleSignUpSubmit} className="space-y-4" noValidate>
              <div>
                <label htmlFor="auth-signup-name" className="block text-xs font-medium text-zinc-300 mb-1.5">
                  Full name
                </label>
                <input
                  id="auth-signup-name"
                  type="text"
                  autoComplete="name"
                  required
                  maxLength={120}
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Alex Rivera"
                  className="w-full h-10 px-3.5 rounded-lg bg-[#0E0E12] border border-white/[0.1] text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#FF4D6D]"
                />
              </div>

              <div>
                <label htmlFor="auth-signup-email" className="block text-xs font-medium text-zinc-300 mb-1.5">
                  Email address
                </label>
                <input
                  id="auth-signup-email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full h-10 px-3.5 rounded-lg bg-[#0E0E12] border border-white/[0.1] text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#FF4D6D]"
                />
              </div>

              <div>
                <label htmlFor="auth-signup-password" className="block text-xs font-medium text-zinc-300 mb-1.5">
                  Password (minimum 6 characters)
                </label>
                <div className="relative">
                  <input
                    id="auth-signup-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Create a strong password"
                    className="w-full h-10 pl-3.5 pr-10 rounded-lg bg-[#0E0E12] border border-white/[0.1] text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#FF4D6D]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((s) => !s)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-zinc-400 hover:text-white cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label htmlFor="auth-signup-confirm" className="block text-xs font-medium text-zinc-300 mb-1.5">
                  Confirm password
                </label>
                <div className="relative">
                  <input
                    id="auth-signup-confirm"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    required
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter your password"
                    className="w-full h-10 pl-3.5 pr-10 rounded-lg bg-[#0E0E12] border border-white/[0.1] text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#FF4D6D]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((s) => !s)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-zinc-400 hover:text-white cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={busy}
                className="w-full h-10 rounded-lg bg-[#D81B43] hover:bg-[#BE123C] disabled:opacity-60 text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                {submitting && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
                <span>{submitting ? 'Creating account...' : 'Create Account'}</span>
              </button>
            </form>
          )}

          {/* Forgot Password Form */}
          {mode === 'forgot' && (
            <form onSubmit={handleForgotSubmit} className="space-y-4" noValidate>
              <div>
                <label htmlFor="auth-forgot-email" className="block text-xs font-medium text-zinc-300 mb-1.5">
                  Account email address
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="auth-forgot-email"
                    type="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full h-10 pl-10 pr-3.5 rounded-lg bg-[#0E0E12] border border-white/[0.1] text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#FF4D6D]"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={busy}
                className="w-full h-10 rounded-lg bg-[#D81B43] hover:bg-[#BE123C] disabled:opacity-60 text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                {submitting && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
                <span>{submitting ? 'Sending link...' : 'Send Password Reset Link'}</span>
              </button>

              <button
                type="button"
                onClick={() => switchMode('signin')}
                className="w-full h-9 rounded-lg bg-white/[0.04] hover:bg-white/[0.08] text-xs font-medium text-zinc-300 flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Back to Sign In</span>
              </button>
            </form>
          )}

          {/* Reset Password via oobCode */}
          {mode === 'reset' && (
            <div className="space-y-4">
              {codeChecking ? (
                <div className="py-6 flex flex-col items-center gap-2 text-xs text-zinc-300">
                  <Loader2 className="w-5 h-5 animate-spin text-[#FF4D6D]" />
                  <span>Validating reset link...</span>
                </div>
              ) : codeVerified ? (
                <form onSubmit={handleResetPasswordSubmit} className="space-y-4" noValidate>
                  {resetEmail && (
                    <div className="rounded-lg bg-white/[0.04] border border-white/[0.07] px-3 py-2 text-xs text-zinc-300 flex items-center gap-2">
                      <KeyRound className="w-3.5 h-3.5 text-[#FF4D6D] shrink-0" />
                      <span className="truncate">Resetting password for {resetEmail}</span>
                    </div>
                  )}
                  <div>
                    <label htmlFor="auth-reset-pass" className="block text-xs font-medium text-zinc-300 mb-1.5">
                      New password (minimum 6 characters)
                    </label>
                    <div className="relative">
                      <input
                        id="auth-reset-pass"
                        type={showPassword ? 'text' : 'password'}
                        autoComplete="new-password"
                        required
                        minLength={6}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Enter new password"
                        className="w-full h-10 pl-3.5 pr-10 rounded-lg bg-[#0E0E12] border border-white/[0.1] text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#FF4D6D]"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((s) => !s)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-zinc-400 hover:text-white cursor-pointer"
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                  <div>
                    <label htmlFor="auth-reset-confirm" className="block text-xs font-medium text-zinc-300 mb-1.5">
                      Confirm new password
                    </label>
                    <div className="relative">
                      <input
                        id="auth-reset-confirm"
                        type={showPassword ? 'text' : 'password'}
                        autoComplete="new-password"
                        required
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="Confirm new password"
                        className="w-full h-10 pl-3.5 pr-10 rounded-lg bg-[#0E0E12] border border-white/[0.1] text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#FF4D6D]"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((s) => !s)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-zinc-400 hover:text-white cursor-pointer"
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full h-10 rounded-lg bg-[#D81B43] hover:bg-[#BE123C] disabled:opacity-60 text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
                  >
                    {submitting && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
                    <span>{submitting ? 'Updating password...' : 'Save New Password'}</span>
                  </button>
                </form>
              ) : (
                <button
                  type="button"
                  onClick={() => switchMode('forgot')}
                  className="w-full h-10 rounded-lg bg-[#D81B43] hover:bg-[#BE123C] text-white text-sm font-semibold transition-colors cursor-pointer"
                >
                  Request New Reset Link
                </button>
              )}
            </div>
          )}

          {/* Email Verification Gate & Action Link Handler */}
          {mode === 'verify' && (
            <div className="space-y-4">
              {codeChecking ? (
                <div className="py-6 flex flex-col items-center gap-2 text-xs text-zinc-300">
                  <Loader2 className="w-5 h-5 animate-spin text-[#FF4D6D]" />
                  <span>Verifying your email address...</span>
                </div>
              ) : (
                <>
                  <div className="rounded-xl bg-[#0E0E12] border border-white/[0.08] p-4 space-y-2">
                    <div className="flex items-center gap-2 text-sm font-semibold text-white">
                      {codeVerified ? (
                        <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
                      ) : (
                        <MailCheck className="w-4 h-4 text-[#FF4D6D] shrink-0" />
                      )}
                      <span>
                        {codeVerified ? 'Email verified!' : 'Check your inbox to activate your account'}
                      </span>
                    </div>
                    <p className="text-xs text-zinc-400 leading-relaxed">
                      {authUser?.email
                        ? `Signed in as ${authUser.email}. Verify your email to protect your account and sync playlists, liked songs, and listening history.`
                        : 'Open the verification link sent to your email address, then sign in to access your Music Library and Account Profile.'}
                    </p>
                  </div>

                  {authUser ? (
                    <div className="space-y-2.5">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={handleCheckVerified}
                        className="w-full h-10 rounded-lg bg-[#D81B43] hover:bg-[#BE123C] disabled:opacity-60 text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
                      >
                        {submitting ? (
                          <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                        ) : (
                          <RefreshCw className="w-4 h-4" aria-hidden="true" />
                        )}
                        <span>I&apos;ve Verified — Continue</span>
                      </button>

                      <button
                        type="button"
                        disabled={busy}
                        onClick={handleResendVerification}
                        className="w-full h-10 rounded-lg bg-white/[0.06] hover:bg-white/[0.1] disabled:opacity-60 text-xs font-medium text-zinc-200 transition-colors cursor-pointer"
                      >
                        Resend Verification Email
                      </button>

                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => onNavigate(redirectTo || { view: 'home' })}
                        className="w-full h-10 rounded-lg bg-white text-black hover:bg-zinc-200 disabled:opacity-60 text-xs font-semibold transition-colors cursor-pointer"
                      >
                        Continue to Meloori Home
                      </button>

                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void onSignOut()}
                        className="w-full h-9 rounded-lg text-xs font-medium text-zinc-400 hover:text-white flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Sign out &amp; use a different account</span>
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => switchMode('signin')}
                      className="w-full h-10 rounded-lg bg-[#D81B43] hover:bg-[#BE123C] text-white text-sm font-semibold transition-colors cursor-pointer"
                    >
                      Continue to Sign In
                    </button>
                  )}
                </>
              )}
            </div>
          )}
        </div>

        <div className="text-center">
          <button
            type="button"
            onClick={() => onNavigate({ view: 'home' })}
            className="text-xs text-zinc-400 hover:text-white inline-flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Back to browsing Meloori</span>
          </button>
        </div>
      </div>
    </div>
  );
}
