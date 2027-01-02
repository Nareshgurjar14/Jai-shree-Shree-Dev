import {
  Calendar,
  ChevronRight,
  ClipboardCheck,
  CookingPot,
  Store,
  UserCheck,
  UserRound,
  Users,
  UtensilsCrossed,
  Wallet,
} from 'lucide-react';
import { formatINR, formatMonthLabel, formatSignedINR, getMonthOptions, getYearOptions } from '../lib/format';
import type {
  AccountLedgerSummary,
  Branch,
  MessAccount,
  RegularDietCalculation,
  TransferRequest,
  UserMapping,
} from '../types/mess';
import { MessLogo } from './GlassUI';

export type AppSection =
  | 'dashboard'
  | 'accounts'
  | 'profile'
  | 'diet'
  | 'transfers'
  | 'reports'
  | 'settings';

interface DashboardViewProps {
  branch: Branch;
  userMapping: UserMapping;
  monthKey: string;
  onMonthChange: (monthKey: string) => void;
  accounts: MessAccount[];
  summaries: Map<string, AccountLedgerSummary>;
  regularCalc: RegularDietCalculation;
  transfers: TransferRequest[];
  pendingManualCount?: number;
  onNavigate: (section: AppSection, accountCategory?: 'consumer' | 'seller' | 'manager') => void;
}

export function DashboardView({
  branch,
  userMapping,
  monthKey,
  onMonthChange,
  accounts,
  summaries,
  regularCalc,
  transfers,
  pendingManualCount = 0,
  onNavigate,
}: DashboardViewProps) {
  const [curYear, curMonth] = monthKey.split('-');
  const monthOptions = getMonthOptions();
  const yearOptions = getYearOptions();

  let totalToPay = 0;
  let totalToReceive = 0;
  let activeRegularConsumers = 0;
  let activeIrregularConsumers = 0;
  let totalConsumers = 0;
  let totalSellers = 0;

  for (const acc of accounts) {
    const s = summaries.get(acc.id);
    if (s) {
      totalToPay += s.toPay;
      totalToReceive += s.toReceive;
    }
    if (acc.accountType === 'consumer') {
      totalConsumers += 1;
      if (acc.status === 'active') {
        if (acc.dietType === 'regular') activeRegularConsumers += 1;
        else activeIrregularConsumers += 1;
      }
    } else if (acc.accountType === 'seller') {
      totalSellers += 1;
    }
  }

  const netBalance = totalToPay - totalToReceive;
  const netFmt = formatSignedINR(netBalance);
  const pendingApprovals = transfers.filter((t) => t.status === 'pending').length + pendingManualCount;

  return (
    <div className="space-y-2.5 sm:space-y-5">
      {/* Header Banner */}
      <div className="flex items-center justify-between gap-2 sm:gap-4">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-[10px] sm:text-xs font-semibold text-bronze leading-tight truncate">
            <span className="hidden sm:inline">Welcome Sir</span>
            <span className="hidden sm:inline" aria-hidden="true">·</span>
            <span className="truncate">{userMapping.name}</span>
            <span aria-hidden="true">·</span>
            <span className="capitalize shrink-0">Food {userMapping.role}</span>
          </div>
          <h2 className="font-display text-lg sm:text-3xl font-extrabold tracking-tight truncate leading-snug">
            {branch.branchName}
          </h2>
        </div>

        {/* Month & Year Selector */}
        <div className="flex items-center shrink-0">
          <div className="glass-panel rounded-xl sm:rounded-2xl px-2 py-1.5 sm:px-3 sm:py-2 flex items-center gap-1 sm:gap-2">
            <Calendar className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-slate-accent shrink-0 hidden sm:block" />
            <select
              aria-label="Select month"
              value={curMonth}
              onChange={(e) => onMonthChange(`${curYear}-${e.target.value}`)}
              className="bg-transparent text-xs sm:text-sm font-semibold text-[var(--text-primary)] outline-none cursor-pointer"
            >
              {monthOptions.map((m) => (
                <option key={m.value} value={m.value} className="text-slate-900">
                  {m.label.slice(0, 3)}
                </option>
              ))}
            </select>
            <select
              aria-label="Select year"
              value={curYear}
              onChange={(e) => onMonthChange(`${e.target.value}-${curMonth}`)}
              className="bg-transparent text-xs sm:text-sm font-semibold text-[var(--text-primary)] outline-none cursor-pointer font-mono-num"
            >
              {yearOptions.map((y) => (
                <option key={y} value={String(y)} className="text-slate-900">
                  {y}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Primary Balance Summary Row (2-col on mobile so both fit side-by-side) */}
      <div className="grid grid-cols-2 gap-2.5 sm:gap-4">
        <div className="glass-bronze-card rounded-2xl sm:rounded-3xl p-3 sm:p-5 flex items-center justify-between gap-2 sm:gap-4 min-w-0">
          <div className="space-y-0.5 sm:space-y-1 min-w-0">
            <p className="text-[11px] sm:text-xs font-semibold text-[var(--text-secondary)] truncate">
              Net Balance
            </p>
            <p
              className={`font-display text-lg sm:text-3xl font-extrabold font-mono-num leading-tight truncate ${
                netFmt.direction === 'pay'
                  ? 'text-pay'
                  : netFmt.direction === 'receive'
                    ? 'text-receive'
                    : 'text-[var(--text-primary)]'
              }`}
            >
              {netFmt.amount}
            </p>
            <p className="text-[10px] sm:text-xs text-[var(--text-muted)] truncate">
              {netFmt.label}
              <span className="hidden sm:inline"> · {formatMonthLabel(monthKey)}</span>
            </p>
          </div>
          <div
            className={`w-8 h-8 sm:w-12 sm:h-12 rounded-xl sm:rounded-2xl flex items-center justify-center shrink-0 ${
              netFmt.direction === 'pay'
                ? 'bg-rose-500/12 border border-rose-500/25 text-pay'
                : netFmt.direction === 'receive'
                  ? 'bg-emerald-500/12 border border-emerald-500/25 text-receive'
                  : 'icon-tile-bronze'
            }`}
          >
            <Wallet className="w-4 h-4 sm:w-6 sm:h-6" />
          </div>
        </div>

        <button
          type="button"
          onClick={() => onNavigate('transfers')}
          className="glass-panel-strong glass-interactive rounded-2xl sm:rounded-3xl p-3 sm:p-5 flex items-center justify-between gap-2 sm:gap-4 text-left cursor-pointer min-w-0"
        >
          <div className="space-y-0.5 sm:space-y-1 min-w-0">
            <p className="text-[11px] sm:text-xs font-semibold text-[var(--text-secondary)] truncate">
              Approvals
              <span className="hidden sm:inline"> Pending</span>
            </p>
            <p className="font-display text-lg sm:text-3xl font-extrabold text-bronze font-mono-num leading-tight">
              {pendingApprovals}
            </p>
            <p className="text-[10px] sm:text-xs text-[var(--text-muted)] truncate">
              {pendingApprovals === 0 ? 'All reviewed' : 'Tap to review'}
            </p>
          </div>
          <div className="icon-tile-bronze w-8 h-8 sm:w-12 sm:h-12 rounded-xl sm:rounded-2xl flex items-center justify-center shrink-0">
            <ClipboardCheck className="w-4 h-4 sm:w-6 sm:h-6" />
          </div>
        </button>
      </div>

      {/* Diet Pricing & Active Diet Accounts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5 sm:gap-5">
        <section className="space-y-1.5 sm:space-y-3">
          <div className="flex items-center justify-between px-0.5">
            <h3 className="font-display text-xs sm:text-base font-bold">
              Diet Pricing ({formatMonthLabel(monthKey).split(' ')[0]})
            </h3>
            <button
              type="button"
              onClick={() => onNavigate('diet')}
              className="text-[11px] sm:text-xs font-semibold text-bronze hover:underline cursor-pointer flex items-center gap-0.5"
            >
              Manage
              <span className="hidden sm:inline"> Pricing</span>
              <ChevronRight className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
            </button>
          </div>
          <div className="grid grid-cols-2 gap-2.5 sm:gap-3.5">
            <button
              type="button"
              onClick={() => onNavigate('diet')}
              className="glass-panel glass-interactive relative overflow-hidden rounded-2xl sm:rounded-3xl p-3 sm:p-5 text-left space-y-1.5 sm:space-y-2.5 cursor-pointer min-w-0"
            >
              <CookingPot
                className="hidden sm:block absolute right-4 bottom-4 w-12 h-12 text-bronze opacity-25 pointer-events-none"
                strokeWidth={1.35}
                aria-hidden="true"
              />
              <div className="flex items-center gap-2 sm:block relative z-10">
                <div className="icon-tile-bronze w-7 h-7 sm:w-10 sm:h-10 rounded-lg sm:rounded-xl flex items-center justify-center shrink-0">
                  <Calendar className="w-3.5 h-3.5 sm:w-5 sm:h-5" />
                </div>
                <p className="text-[11px] sm:text-xs font-medium text-[var(--text-secondary)] truncate sm:mt-2.5">
                  Regular<span className="hidden sm:inline"> Diet Price</span>
                </p>
              </div>
              <div className="relative z-10">
                <p className="font-display text-lg sm:text-2xl font-extrabold font-mono-num leading-tight truncate">
                  {formatINR(regularCalc.perRegularConsumerCost)}
                </p>
                <p className="text-[10px] sm:text-[11px] text-[var(--text-muted)]">Auto / month</p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('diet')}
              className="glass-panel glass-interactive relative overflow-hidden rounded-2xl sm:rounded-3xl p-3 sm:p-5 text-left space-y-1.5 sm:space-y-2.5 cursor-pointer min-w-0"
            >
              <UtensilsCrossed
                className="hidden sm:block absolute right-4 bottom-4 w-12 h-12 text-slate-accent opacity-25 pointer-events-none"
                strokeWidth={1.35}
                aria-hidden="true"
              />
              <div className="flex items-center gap-2 sm:block relative z-10">
                <div className="icon-tile-bronze w-7 h-7 sm:w-10 sm:h-10 rounded-lg sm:rounded-xl flex items-center justify-center shrink-0">
                  <UtensilsCrossed className="w-3.5 h-3.5 sm:w-5 sm:h-5" />
                </div>
                <p className="text-[11px] sm:text-xs font-medium text-[var(--text-secondary)] truncate sm:mt-2.5">
                  Irregular<span className="hidden sm:inline"> Diet Price</span>
                </p>
              </div>
              <div className="relative z-10">
                <p className="font-display text-lg sm:text-2xl font-extrabold font-mono-num leading-tight truncate">
                  {formatINR(branch.currentIrregularPrice)}
                </p>
                <p className="text-[10px] sm:text-[11px] text-[var(--text-muted)]">Per meal</p>
              </div>
            </button>
          </div>
        </section>

        <section className="space-y-1.5 sm:space-y-3">
          <div className="flex items-center justify-between px-0.5">
            <h3 className="font-display text-xs sm:text-base font-bold">Active Diet Accounts</h3>
            <span className="text-[10px] sm:text-xs text-[var(--text-muted)] font-mono-num">
              {totalConsumers}C · {totalSellers}S
            </span>
          </div>
          <div className="grid grid-cols-2 gap-2.5 sm:gap-3.5">
            <button
              type="button"
              onClick={() => onNavigate('accounts', 'consumer')}
              className="glass-panel glass-interactive relative overflow-hidden rounded-2xl sm:rounded-3xl p-3 sm:p-5 text-left space-y-1.5 sm:space-y-2.5 cursor-pointer min-w-0"
            >
              <Users
                className="hidden sm:block absolute right-4 bottom-4 w-12 h-12 text-bronze opacity-25 pointer-events-none"
                strokeWidth={1.35}
                aria-hidden="true"
              />
              <div className="flex items-center gap-2 sm:block relative z-10">
                <div className="icon-tile-bronze w-7 h-7 sm:w-10 sm:h-10 rounded-lg sm:rounded-xl flex items-center justify-center shrink-0">
                  <Users className="w-3.5 h-3.5 sm:w-5 sm:h-5" />
                </div>
                <p className="text-[11px] sm:text-xs font-medium text-[var(--text-secondary)] truncate sm:mt-2.5">
                  <span className="hidden sm:inline">Active </span>Regular
                </p>
              </div>
              <div className="relative z-10">
                <p className="font-display text-lg sm:text-2xl font-extrabold font-mono-num leading-tight">
                  {activeRegularConsumers}
                </p>
                <p className="text-[10px] sm:text-[11px] text-[var(--text-muted)] truncate">Monthly plan</p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('accounts', 'consumer')}
              className="glass-panel glass-interactive relative overflow-hidden rounded-2xl sm:rounded-3xl p-3 sm:p-5 text-left space-y-1.5 sm:space-y-2.5 cursor-pointer min-w-0"
            >
              <UserRound
                className="hidden sm:block absolute right-4 bottom-4 w-12 h-12 text-slate-accent opacity-25 pointer-events-none"
                strokeWidth={1.35}
                aria-hidden="true"
              />
              <div className="flex items-center gap-2 sm:block relative z-10">
                <div className="icon-tile-bronze w-7 h-7 sm:w-10 sm:h-10 rounded-lg sm:rounded-xl flex items-center justify-center shrink-0">
                  <UserCheck className="w-3.5 h-3.5 sm:w-5 sm:h-5" />
                </div>
                <p className="text-[11px] sm:text-xs font-medium text-[var(--text-secondary)] truncate sm:mt-2.5">
                  <span className="hidden sm:inline">Active </span>Irregular
                </p>
              </div>
              <div className="relative z-10">
                <p className="font-display text-lg sm:text-2xl font-extrabold font-mono-num leading-tight">
                  {activeIrregularConsumers}
                </p>
                <p className="text-[10px] sm:text-[11px] text-[var(--text-muted)] truncate">Per-meal basis</p>
              </div>
            </button>
          </div>
        </section>
      </div>

      {/* Accounts Quick Access (3-across compact tiles on mobile, full cards on desktop) */}
      <section className="space-y-1.5 sm:space-y-3">
        <h3 className="font-display text-xs sm:text-base font-bold px-0.5">Accounts</h3>
        <div className="grid grid-cols-3 gap-2 sm:gap-3.5">
          <button
            type="button"
            onClick={() => onNavigate('accounts', 'consumer')}
            className="glass-panel glass-interactive rounded-2xl p-2.5 sm:p-4 flex flex-col sm:flex-row items-center sm:justify-between gap-1.5 sm:gap-3 cursor-pointer min-w-0"
          >
            <div className="flex flex-col sm:flex-row items-center gap-1.5 sm:gap-3 min-w-0">
              <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-[#5c9487]/16 border border-[#5c9487]/25 text-[#2d695c] dark:text-[#7ed1be] flex items-center justify-center shrink-0">
                <Users className="w-4 h-4 sm:w-5 sm:h-5" />
              </div>
              <div className="text-center sm:text-left min-w-0">
                <p className="font-display font-bold text-[11px] sm:text-sm truncate leading-tight">
                  <span className="hidden sm:inline">Food </span>Consumer
                </p>
                <p className="text-[10px] sm:text-xs text-[var(--text-muted)] font-mono-num truncate">
                  {totalConsumers} <span className="hidden sm:inline">Accounts</span>
                </p>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-[var(--text-muted)] shrink-0 hidden sm:block" />
          </button>

          <button
            type="button"
            onClick={() => onNavigate('accounts', 'seller')}
            className="glass-panel glass-interactive rounded-2xl p-2.5 sm:p-4 flex flex-col sm:flex-row items-center sm:justify-between gap-1.5 sm:gap-3 cursor-pointer min-w-0"
          >
            <div className="flex flex-col sm:flex-row items-center gap-1.5 sm:gap-3 min-w-0">
              <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-[#c88a68]/16 border border-[#c88a68]/28 text-[#8f5133] dark:text-[#ebb190] flex items-center justify-center shrink-0">
                <Store className="w-4 h-4 sm:w-5 sm:h-5" />
              </div>
              <div className="text-center sm:text-left min-w-0">
                <p className="font-display font-bold text-[11px] sm:text-sm truncate leading-tight">
                  <span className="hidden sm:inline">Food </span>Seller
                </p>
                <p className="text-[10px] sm:text-xs text-[var(--text-muted)] font-mono-num truncate">
                  {totalSellers} <span className="hidden sm:inline">Accounts</span>
                </p>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-[var(--text-muted)] shrink-0 hidden sm:block" />
          </button>

          <button
            type="button"
            onClick={() => onNavigate('accounts', 'manager')}
            className="glass-panel glass-interactive rounded-2xl p-2.5 sm:p-4 flex flex-col sm:flex-row items-center sm:justify-between gap-1.5 sm:gap-3 cursor-pointer min-w-0"
          >
            <div className="flex flex-col sm:flex-row items-center gap-1.5 sm:gap-3 min-w-0">
              <MessLogo className="w-9 h-9 sm:w-10 sm:h-10" rounded="rounded-xl" />
              <div className="text-center sm:text-left min-w-0">
                <p className="font-display font-bold text-[11px] sm:text-sm truncate leading-tight">
                  <span className="hidden sm:inline">Food </span>Manager
                </p>
                <p className="text-[10px] sm:text-xs text-[var(--text-muted)] truncate">Branch</p>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-[var(--text-muted)] shrink-0 hidden sm:block" />
          </button>
        </div>
      </section>
    </div>
  );
}
