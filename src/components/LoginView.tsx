import { useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  Loader2,
  Moon,
  Sun,
  User as UserIcon,
} from 'lucide-react';
import { useTheme } from '../context/ThemeContext';
import { formatReadableError } from '../lib/firebase';
import {
  lookupUserIdDirectory,
  signInWithManagerUserId,
  signInWithMemberUserId,
} from '../lib/firestoreService';
import type { UserIdDirectory, UserMapping, UserRole } from '../types/mess';
import { KitchenBackdrop, MessLogo } from './GlassUI';

interface LoginViewProps {
  onSuccessMessage: (msg: string) => void;
  onErrorMessage: (msg: string) => void;
  onMemberSessionResolved?: (mapping: UserMapping) => void;
}

export function LoginView({
  onSuccessMessage,
  onErrorMessage,
  onMemberSessionResolved,
}: LoginViewProps) {
  const { theme, toggleTheme } = useTheme();
  const [selectedRole, setSelectedRole] = useState<UserRole>('manager');
  const [userId, setUserId] = useState(() => {
    try {
      return localStorage.getItem('mess_manager_last_uid') || '';
    } catch {
      return '';
    }
  });
  const [rememberMe, setRememberMe] = useState(true);
  const [busy, setBusy] = useState(false);
  const [errorText, setErrorText] = useState('');
  const [verifiedEntry, setVerifiedEntry] = useState<UserIdDirectory | null>(null);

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
      if (selectedRole === 'manager') {
        const result = await signInWithManagerUserId(trimmed);
        if (result.status === 'ok') {
          try {
            if (rememberMe) {
              localStorage.setItem('mess_manager_last_uid', result.mapping.userId);
            } else {
              localStorage.removeItem('mess_manager_last_uid');
            }
          } catch {
            // ignore storage errors
          }
          onSuccessMessage(`Welcome Sir — ${result.mapping.name} (${result.mapping.userId})`);
          onMemberSessionResolved?.(result.mapping);
          return;
        }
        setErrorText(result.reason);
        onErrorMessage(result.reason);
        return;
      }

      // Food Consumer & Food Seller: authenticate strictly using Manager-assigned User ID only
      const entry = await lookupUserIdDirectory(trimmed);
      if (!entry) {
        const msg = 'User ID not found. Please contact your Food Manager to get your assigned User ID.';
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

      const result = await signInWithMemberUserId(entry);
      if (result.status === 'ok') {
        onSuccessMessage(`Welcome Sir — ${entry.name} (${entry.userId})`);
        onMemberSessionResolved?.(result.mapping);
        return;
      }
      if (result.status === 'unavailable') {
        setErrorText(result.reason);
        onErrorMessage(result.reason);
        return;
      }
      setErrorText('Unable to sign in with this User ID. Please contact your Food Manager.');
    } catch (err) {
      const msg = formatReadableError(err);
      setErrorText(msg);
      onErrorMessage(msg);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mess-canvas flex flex-col items-center justify-center p-4 sm:p-6 min-h-dvh">
      <KitchenBackdrop />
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
        <div className="glass-bronze-card rounded-[28px] p-6 sm:p-8">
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
                }}
                className={`py-2 px-2 rounded-xl text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
                  selectedRole === item.id
                    ? 'bg-white dark:bg-[#2f6185]/35 text-[var(--text-primary)] ring-1 ring-[var(--bronze-ring)] shadow-sm'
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

          {/* User ID ONLY Form for All Roles */}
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
                    setErrorText('');
                    setVerifiedEntry(null);
                  }}
                  placeholder={
                    selectedRole === 'consumer'
                      ? 'Enter Consumer User ID (e.g. CON101)'
                      : selectedRole === 'seller'
                        ? 'Enter Seller User ID (e.g. SEL201)'
                        : 'Enter Manager User ID (first time: Manager)'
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
              disabled={busy}
              className="btn-azure w-full py-3 rounded-xl text-sm font-bold flex items-center justify-center gap-2 cursor-pointer min-h-[48px]"
            >
              {busy && <Loader2 className="w-4 h-4 animate-spin" />}
              Login with User ID
            </button>
          </form>

          <p className="text-center text-xs text-[var(--text-muted)] mt-5 leading-relaxed">
            {selectedRole === 'manager'
              ? 'First-time Food Manager? Enter "Manager" as your User ID to create your account. You can change your User ID anytime inside your profile.'
              : `Log in only with the User ID created and assigned by your Food Manager. Self-registration is disabled for Food ${
                  selectedRole === 'consumer' ? 'Consumers' : 'Sellers'
                }.`}
          </p>
        </div>
      </div>
    </div>
  );
}
