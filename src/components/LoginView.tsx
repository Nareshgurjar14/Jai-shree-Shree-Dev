import { useEffect, useState, type FormEvent } from 'react';
import type { ConfirmationResult } from 'firebase/auth';
import {
  CheckCircle2,
  KeyRound,
  Loader2,
  Moon,
  Phone,
  Sun,
  User as UserIcon,
} from 'lucide-react';
import { useTheme } from '../context/ThemeContext';
import { formatReadableError } from '../lib/firebase';
import {
  clearPhoneRecaptcha,
  lookupUserIdDirectory,
  sendManagerPhoneOtp,
  signInWithGoogle,
  signInWithMemberUserId,
} from '../lib/firestoreService';
import {
  normalizePhoneE164,
  type UserIdDirectory,
  type UserMapping,
  type UserRole,
} from '../types/mess';
import { MessLogo } from './GlassUI';

interface LoginViewProps {
  onSuccessMessage: (msg: string) => void;
  onErrorMessage: (msg: string) => void;
  onMemberSessionResolved?: (mapping: UserMapping) => void;
}

const RECAPTCHA_CONTAINER_ID = 'manager-recaptcha-container';
const COUNTRY_CODES = [
  { code: '+91', label: 'IN +91' },
  { code: '+1', label: 'US +1' },
  { code: '+44', label: 'UK +44' },
  { code: '+971', label: 'AE +971' },
];

export function LoginView({
  onSuccessMessage,
  onErrorMessage,
  onMemberSessionResolved,
}: LoginViewProps) {
  const { theme, toggleTheme } = useTheme();
  const [selectedRole, setSelectedRole] = useState<UserRole>('manager');
  const [managerAuthMode, setManagerAuthMode] = useState<'phone' | 'userid'>('phone');

  // Manager mobile OTP state
  const [countryCode, setCountryCode] = useState('+91');
  const [mobileInput, setMobileInput] = useState(() => {
    try {
      return localStorage.getItem('mess_manager_last_mobile') || '';
    } catch {
      return '';
    }
  });
  const [pendingE164, setPendingE164] = useState('');
  const [confirmationResult, setConfirmationResult] = useState<ConfirmationResult | null>(null);
  const [otpInput, setOtpInput] = useState('');
  const [otpBusy, setOtpBusy] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);

  // User ID login state (strictly Consumer & Seller, plus optional Manager fallback)
  const [userId, setUserId] = useState(() => {
    try {
      return localStorage.getItem('mess_manager_last_uid') || '';
    } catch {
      return '';
    }
  });
  const [rememberMe, setRememberMe] = useState(true);
  const [busy, setBusy] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [errorText, setErrorText] = useState('');
  const [verifiedEntry, setVerifiedEntry] = useState<UserIdDirectory | null>(null);

  const isMemberRole = selectedRole === 'consumer' || selectedRole === 'seller';

  useEffect(() => {
    return () => {
      clearPhoneRecaptcha();
    };
  }, []);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = window.setTimeout(() => setResendCooldown((prev) => Math.max(0, prev - 1)), 1000);
    return () => window.clearTimeout(timer);
  }, [resendCooldown]);

  const resetPhoneStep = () => {
    setConfirmationResult(null);
    setOtpInput('');
    setPendingE164('');
    setResendCooldown(0);
    clearPhoneRecaptcha();
  };

  const handleSendManagerOtp = async (e?: FormEvent) => {
    if (e) e.preventDefault();
    setErrorText('');
    const e164 = normalizePhoneE164(mobileInput, countryCode);
    if (!e164) {
      const msg = 'Please enter a valid 10-digit mobile number (or full number with country code).';
      setErrorText(msg);
      onErrorMessage(msg);
      return;
    }

    setOtpBusy(true);
    try {
      const result = await sendManagerPhoneOtp(e164, RECAPTCHA_CONTAINER_ID);
      setConfirmationResult(result);
      setPendingE164(e164);
      setOtpInput('');
      setResendCooldown(30);
      try {
        if (rememberMe) {
          localStorage.setItem('mess_manager_last_mobile', mobileInput.trim());
        } else {
          localStorage.removeItem('mess_manager_last_mobile');
        }
      } catch {
        // ignore storage errors
      }
      onSuccessMessage(`OTP sent to ${e164}. Enter the 6-digit code to sign in.`);
    } catch (err) {
      const msg = formatReadableError(err);
      setErrorText(msg);
      onErrorMessage(msg);
    } finally {
      setOtpBusy(false);
    }
  };

  const handleVerifyManagerOtp = async (e: FormEvent) => {
    e.preventDefault();
    setErrorText('');
    if (!confirmationResult) {
      setErrorText('Please request an OTP first.');
      return;
    }
    const cleanOtp = otpInput.replace(/\D/g, '');
    if (cleanOtp.length !== 6) {
      setErrorText('Please enter the 6-digit OTP code.');
      return;
    }

    setOtpBusy(true);
    try {
      await confirmationResult.confirm(cleanOtp);
      onSuccessMessage('Mobile number verified. Loading your mess data...');
    } catch (err) {
      const msg = formatReadableError(err);
      setErrorText(msg);
      onErrorMessage(msg);
    } finally {
      setOtpBusy(false);
    }
  };

  const handleUserIdLogin = async (e: FormEvent) => {
    e.preventDefault();
    setErrorText('');
    setVerifiedEntry(null);
    const trimmed = userId.trim();
    if (!trimmed) {
      setErrorText('Please enter your User ID.');
      return;
    }

    setBusy(true);
    try {
      const entry = await lookupUserIdDirectory(trimmed);
      if (!entry) {
        const msg =
          selectedRole === 'manager'
            ? 'User ID not found. First-time Food Managers should log in with their mobile number OTP above.'
            : 'User ID not found. Please contact your Food Manager to get your assigned User ID.';
        setErrorText(msg);
        onErrorMessage(msg);
        return;
      }

      if (entry.role !== selectedRole) {
        const roleLabel =
          entry.role === 'consumer'
            ? 'Food Consumer'
            : entry.role === 'seller'
              ? 'Food Seller'
              : 'Food Manager';
        const msg = `This User ID belongs to a ${roleLabel} account. Please switch to the ${
          entry.role === 'consumer' ? 'Consumer' : entry.role === 'seller' ? 'Seller' : 'Manager'
        } tab.`;
        setErrorText(msg);
        onErrorMessage(msg);
        return;
      }

      if (entry.status !== 'active') {
        const msg = 'This account is currently inactive. Please contact your Food Manager.';
        setErrorText(msg);
        onErrorMessage(msg);
        return;
      }

      try {
        if (rememberMe) {
          localStorage.setItem('mess_manager_last_uid', entry.userId);
        } else {
          localStorage.removeItem('mess_manager_last_uid');
        }
      } catch {
        // ignore storage errors
      }

      setVerifiedEntry(entry);

      // Food Consumer & Food Seller: authenticate directly with assigned User ID only (no self-registration)
      if (isMemberRole) {
        const result = await signInWithMemberUserId(entry);
        if (result.status === 'ok') {
          onSuccessMessage(`Welcome Sir — ${entry.name} (${entry.userId})`);
          onMemberSessionResolved?.(result.mapping);
          return;
        }
        if (result.status === 'needs_linked_gmail') {
          const msg =
            'User ID-only sign-in is currently unavailable. Please contact your Food Manager.';
          setErrorText(msg);
          onErrorMessage(msg);
          return;
        }
        if (result.status === 'unavailable') {
          setErrorText(result.reason);
          onErrorMessage(result.reason);
          return;
        }
        return;
      }

      // Food Manager: verify securely with registered mobile number OTP
      setManagerAuthMode('phone');
      onSuccessMessage(
        `Found ${entry.name} (${entry.userId}). Please verify using your registered mobile number OTP.`,
      );
    } catch (err) {
      const msg = formatReadableError(err);
      setErrorText(msg);
      onErrorMessage(msg);
    } finally {
      setBusy(false);
    }
  };

  const handleGoogleLogin = async (loginHint?: string) => {
    setErrorText('');
    setGoogleBusy(true);
    try {
      await signInWithGoogle(loginHint);
      onSuccessMessage('Google sign-in successful. Loading your mess data...');
    } catch (err) {
      const msg = formatReadableError(err);
      setErrorText(msg);
      onErrorMessage(msg);
    } finally {
      setGoogleBusy(false);
    }
  };

  const anyBusy = busy || otpBusy || googleBusy;

  return (
    <div className="mess-canvas flex flex-col items-center justify-center p-4 sm:p-6 min-h-dvh">
      <div className="fixed top-4 right-4 z-20">
        <button
          type="button"
          onClick={toggleTheme}
          className="glass-panel min-w-[44px] min-h-[44px] rounded-2xl flex items-center justify-center text-[var(--text-primary)] hover:bg-white/80 dark:hover:bg-slate-800/80 transition-colors cursor-pointer"
          aria-label="Toggle light and dark mode"
        >
          {theme === 'light' ? <Moon className="w-5 h-5" /> : <Sun className="w-5 h-5" />}
        </button>
      </div>

      <div className="w-full max-w-[420px] relative z-10">
        <div className="glass-panel-strong rounded-[28px] p-6 sm:p-8">
          <div className="flex flex-col items-center text-center mb-6">
            <div className="mb-3">
              <MessLogo className="w-24 h-24 shadow-lg" rounded="rounded-3xl" />
            </div>
            <h1 className="font-display text-3xl font-extrabold tracking-tight text-[var(--text-primary)]">
              Mess Manager
            </h1>
            <p className="text-sm text-[var(--text-secondary)] mt-1">
              Manage daily meals, accounts &amp; ledgers securely
            </p>
          </div>

          {/* Role Switcher */}
          <div
            className="grid grid-cols-3 gap-1 p-1 rounded-2xl glass-panel-subtle mb-5"
            role="tablist"
            aria-label="Select login role"
          >
            {(
              [
                { id: 'consumer', label: 'Consumer' },
                { id: 'seller', label: 'Seller' },
                { id: 'manager', label: 'Manager' },
              ] as { id: UserRole; label: string }[]
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={selectedRole === item.id}
                onClick={() => {
                  setSelectedRole(item.id);
                  setErrorText('');
                  setVerifiedEntry(null);
                  if (item.id !== 'manager') {
                    resetPhoneStep();
                  }
                }}
                className={`py-2 px-2 rounded-xl text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
                  selectedRole === item.id
                    ? 'bg-white dark:bg-sky-500/25 text-sky-700 dark:text-sky-200 shadow-sm'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          {errorText && (
            <div className="mb-4 rounded-xl bg-rose-500/12 border border-rose-500/25 px-3.5 py-2.5 text-xs font-medium text-pay leading-relaxed">
              {errorText}
            </div>
          )}

          {verifiedEntry && (
            <div className="mb-4 rounded-xl bg-emerald-500/12 border border-emerald-500/25 px-3.5 py-2.5 text-xs text-[var(--text-primary)] flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 text-receive shrink-0 mt-0.5" />
              <div className="min-w-0">
                <p className="font-bold truncate">{verifiedEntry.name}</p>
                <p className="text-[var(--text-secondary)] capitalize">
                  Food {verifiedEntry.role} · <span className="font-mono-num">{verifiedEntry.userId}</span>
                </p>
              </div>
            </div>
          )}

          {/* Food Manager: Mobile Number OTP Sign-In (Primary) */}
          {selectedRole === 'manager' && managerAuthMode === 'phone' ? (
            !confirmationResult ? (
              <form onSubmit={handleSendManagerOtp} className="space-y-4">
                <div>
                  <label
                    htmlFor="manager-mobile"
                    className="block text-xs font-semibold text-[var(--text-primary)] mb-1.5"
                  >
                    Manager Mobile Number
                  </label>
                  <div className="flex gap-2">
                    <select
                      aria-label="Country code"
                      value={countryCode}
                      onChange={(e) => setCountryCode(e.target.value)}
                      className="glass-input rounded-xl px-2.5 py-3 text-xs font-semibold font-mono-num shrink-0 cursor-pointer"
                    >
                      {COUNTRY_CODES.map((c) => (
                        <option key={c.code} value={c.code} className="text-slate-900">
                          {c.label}
                        </option>
                      ))}
                    </select>
                    <div className="relative flex-1 min-w-0">
                      <Phone className="w-4 h-4 text-[var(--text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="manager-mobile"
                        type="tel"
                        inputMode="tel"
                        autoComplete="tel"
                        value={mobileInput}
                        onChange={(e) => {
                          setMobileInput(e.target.value);
                          setErrorText('');
                        }}
                        placeholder="Enter 10-digit mobile number"
                        className="glass-input w-full rounded-xl pl-10 pr-4 py-3 text-sm font-mono-num"
                      />
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 text-xs pt-0.5">
                  <label className="flex items-center gap-2 cursor-pointer text-[var(--text-secondary)] select-none">
                    <input
                      type="checkbox"
                      checked={rememberMe}
                      onChange={(e) => setRememberMe(e.target.checked)}
                      className="w-4 h-4 rounded accent-sky-600 cursor-pointer"
                    />
                    Remember my mobile number
                  </label>
                </div>

                <button
                  type="submit"
                  disabled={anyBusy}
                  className="btn-azure w-full py-3 rounded-xl text-sm font-bold flex items-center justify-center gap-2 cursor-pointer min-h-[48px]"
                >
                  {otpBusy && <Loader2 className="w-4 h-4 animate-spin" />}
                  Send OTP &amp; Continue
                </button>
              </form>
            ) : (
              <form onSubmit={handleVerifyManagerOtp} className="space-y-4">
                <div className="rounded-xl bg-sky-500/10 border border-sky-500/20 px-3.5 py-2.5 text-xs text-[var(--text-secondary)] flex items-center justify-between gap-2">
                  <span>
                    OTP sent to{' '}
                    <span className="font-mono-num font-bold text-[var(--text-primary)]">
                      {pendingE164}
                    </span>
                  </span>
                  <button
                    type="button"
                    onClick={resetPhoneStep}
                    disabled={otpBusy}
                    className="text-sky-700 dark:text-sky-300 font-semibold hover:underline cursor-pointer shrink-0"
                  >
                    Change
                  </button>
                </div>

                <div>
                  <label
                    htmlFor="manager-otp"
                    className="block text-xs font-semibold text-[var(--text-primary)] mb-1.5"
                  >
                    6-Digit OTP
                  </label>
                  <div className="relative">
                    <KeyRound className="w-4 h-4 text-[var(--text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="manager-otp"
                      type="text"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      maxLength={6}
                      value={otpInput}
                      onChange={(e) => {
                        setOtpInput(e.target.value.replace(/\D/g, '').slice(0, 6));
                        setErrorText('');
                      }}
                      placeholder="Enter 6-digit OTP"
                      className="glass-input w-full rounded-xl pl-10 pr-4 py-3 text-base font-mono-num tracking-[0.25em]"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={anyBusy}
                  className="btn-azure w-full py-3 rounded-xl text-sm font-bold flex items-center justify-center gap-2 cursor-pointer min-h-[48px]"
                >
                  {otpBusy && <Loader2 className="w-4 h-4 animate-spin" />}
                  Verify OTP &amp; Login
                </button>

                <div className="text-center text-xs text-[var(--text-muted)]">
                  {resendCooldown > 0 ? (
                    <span>Resend OTP in {resendCooldown}s</span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleSendManagerOtp()}
                      disabled={anyBusy}
                      className="text-sky-700 dark:text-sky-300 font-semibold hover:underline cursor-pointer"
                    >
                      Resend OTP
                    </button>
                  )}
                </div>
              </form>
            )
          ) : (
            /* User ID Form (Strictly Consumer/Seller + optional Manager User ID lookup) */
            <form onSubmit={handleUserIdLogin} className="space-y-4">
              <div>
                <label
                  htmlFor="login-userid"
                  className="block text-xs font-semibold text-[var(--text-primary)] mb-1.5"
                >
                  User ID
                </label>
                <div className="relative">
                  <UserIcon className="w-4 h-4 text-[var(--text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="login-userid"
                    type="text"
                    autoComplete="username"
                    value={userId}
                    onChange={(e) => {
                      setUserId(e.target.value);
                      setVerifiedEntry(null);
                    }}
                    placeholder={
                      selectedRole === 'consumer'
                        ? 'Enter Consumer User ID (e.g. CON101)'
                        : selectedRole === 'seller'
                          ? 'Enter Seller User ID (e.g. SEL201)'
                          : 'Enter Manager User ID'
                    }
                    className="glass-input w-full rounded-xl pl-10 pr-4 py-3 text-sm font-mono-num"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 text-xs pt-0.5">
                <label className="flex items-center gap-2 cursor-pointer text-[var(--text-secondary)] select-none">
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                    className="w-4 h-4 rounded accent-sky-600 cursor-pointer"
                  />
                  Remember my User ID
                </label>
              </div>

              <button
                type="submit"
                disabled={anyBusy}
                className="btn-azure w-full py-3 rounded-xl text-sm font-bold flex items-center justify-center gap-2 cursor-pointer min-h-[48px]"
              >
                {busy && <Loader2 className="w-4 h-4 animate-spin" />}
                Login with User ID
              </button>
            </form>
          )}

          {/* Mount point for invisible Firebase reCAPTCHA */}
          <div id={RECAPTCHA_CONTAINER_ID} className="mt-2 flex justify-center" />

          {/* Google login & mode switch (ONLY for Food Managers) */}
          {selectedRole === 'manager' && (
            <>
              <div className="flex items-center gap-3 my-5">
                <div className="h-px flex-1 bg-[var(--glass-hairline)]" />
                <span className="text-[11px] font-medium text-[var(--text-muted)]">
                  or continue with
                </span>
                <div className="h-px flex-1 bg-[var(--glass-hairline)]" />
              </div>

              <button
                type="button"
                onClick={() => handleGoogleLogin(verifiedEntry?.linkedEmail)}
                disabled={anyBusy}
                className="glass-input w-full py-2.5 px-4 rounded-xl text-sm font-semibold flex items-center justify-center gap-2.5 hover:bg-white/90 dark:hover:bg-slate-800/90 transition-colors cursor-pointer min-h-[46px] disabled:opacity-60"
              >
                {googleBusy ? (
                  <Loader2 className="w-4 h-4 animate-spin text-sky-600 shrink-0" />
                ) : (
                  <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      fill="#4285F4"
                      d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                    />
                  </svg>
                )}
                <span>Continue with Google</span>
              </button>

              <div className="mt-3 text-center">
                <button
                  type="button"
                  onClick={() => {
                    setErrorText('');
                    setVerifiedEntry(null);
                    if (managerAuthMode === 'phone') {
                      resetPhoneStep();
                      setManagerAuthMode('userid');
                    } else {
                      setManagerAuthMode('phone');
                    }
                  }}
                  disabled={anyBusy}
                  className="w-full py-1.5 text-xs font-semibold text-sky-700 dark:text-sky-300 hover:underline cursor-pointer"
                >
                  {managerAuthMode === 'phone'
                    ? 'Use Manager User ID instead'
                    : 'Use Mobile Number OTP instead'}
                </button>
              </div>
            </>
          )}

          <p className="text-center text-xs text-[var(--text-muted)] mt-4 leading-relaxed">
            {selectedRole === 'manager'
              ? 'First-time Food Manager? Sign in with your mobile number or Google. Log in with the same account on any device to access all your data.'
              : `Log in only with the User ID created and assigned by your Food Manager. Self-registration is disabled for Food ${
                  selectedRole === 'consumer' ? 'Consumers' : 'Sellers'
                }.`}
          </p>
        </div>
      </div>
    </div>
  );
}
