import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import AppHeader from '../components/AppHeader';
import { CashIcon, PlusIcon } from '../components/Icons';
import { customersApi } from '../api/customersApi';
import { dashboardApi } from '../api/dashboardApi';
import { apiErrorMessage } from '../api/client';
import { useAuthStore } from '../store/useAuthStore';
import BarChart from '../components/charts/BarChart';
import GroupedBarChart from '../components/charts/GroupedBarChart';
import { presetToRange } from '../support/dateRangePresets';
import { useT } from '../support/i18n';

function money(v) {
  return `₹${Number(v || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`;
}

function shortDate(d) {
  const [, m, day] = d.split('-');
  return `${day}/${m}`;
}

function shortMonth(m) {
  const [, mm] = m.split('-');
  return ['', 'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][Number(mm)];
}

function pct(part, total) {
  const t = Number(total || 0);
  if (t <= 0) return 0;
  return Math.min(100, Math.round((Number(part || 0) / t) * 100));
}

export default function DashboardScreen() {
  const t = useT();
  const user = useAuthStore((s) => s.user);
  const [summary, setSummary] = useState(null);
  const [customerCount, setCustomerCount] = useState(null);
  const [error, setError] = useState(null);
  const [preset, setPreset] = useState('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [chartTab, setChartTab] = useState('daily'); // 'daily' | 'monthly' | 'income' | 'profit'

  useEffect(() => {
    dashboardApi
      .summary(dateFrom, dateTo)
      .then((data) => {
        setSummary(data);
        if (data?.total_customers === undefined) {
          customersApi
            .search(undefined)
            .then((rows) => setCustomerCount(Array.isArray(rows) ? rows.length : 0))
            .catch(() => {});
        }
      })
      .catch((err) => setError(apiErrorMessage(err)));
  }, [dateFrom, dateTo]);

  function handlePreset(val) {
    setPreset(val);
    if (val !== 'custom') {
      const r = presetToRange(val);
      setDateFrom(r.from);
      setDateTo(r.to);
    }
  }

  const totalBankBalance = (summary?.banks ?? []).reduce((s, b) => s + Number(b.balance || 0), 0);
  const totalLiquidity = Number(summary?.cash_in_hand || 0) + totalBankBalance;
  const collectionPct = pct(summary?.total_collection, summary?.total_distributed);
  const profitPct = pct(summary?.profit_collected, summary?.total_profit_billed);
  const netIncomeExpense = Number(summary?.total_income || 0) - Number(summary?.total_expense || 0);
  const displayedCustomers = summary?.total_customers ?? customerCount ?? '—';

  return (
    <div className="flex min-h-screen flex-col bg-gradient-to-br from-[#F5F3FF] via-[#F8FAFC] to-[#EEF2FF]">
      <AppHeader />

      <main className="mx-auto w-full max-w-[1440px] flex-1 space-y-3 px-4 py-3 sm:px-6">
        {/* Top Page Title Row (Bala Chit Purple style) */}
        <section className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#6D28D9] to-[#7C3AED] text-white shadow-md">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" className="h-4 w-4">
                <path d="M18 20V10" />
                <path d="M12 20V4" />
                <path d="M6 20v-6" />
              </svg>
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-lg font-bold capitalize tracking-tight text-[#1E1B4B] sm:text-xl">{t('dashboard')}</h1>
              <span className="rounded-full bg-[#EDE9FE] px-2.5 py-0.5 text-[11px] font-semibold text-[#6D28D9]">
                {t('welcome')}, {user?.full_name}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Link
              to="/collections"
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#059669] to-[#0D9488] px-3.5 py-2 text-xs font-semibold text-white shadow-sm transition-all hover:from-[#047857] hover:to-[#0F766E]"
            >
              <CashIcon className="h-3.5 w-3.5" />
              {t('collectDue')}
            </Link>
            <Link
              to="/finance"
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#6D28D9] to-[#7C3AED] px-3.5 py-2 text-xs font-semibold text-white shadow-sm transition-all hover:from-[#5B21B6] hover:to-[#6D28D9]"
            >
              <PlusIcon className="h-3.5 w-3.5" />
              {t('newLoan')}
            </Link>
            <Link
              to="/lands"
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#DDD6FE] bg-white px-3.5 py-2 text-xs font-semibold text-[#5B21B6] shadow-sm transition-colors hover:bg-[#F5F3FF]"
            >
              {t('lands')}
            </Link>
          </div>
        </section>

        {error && (
          <p className="rounded-xl border border-[#DC4545]/30 bg-[#DC4545]/10 px-4 py-3 text-sm text-[#DC4545]">{error}</p>
        )}

        {summary && (
          <>
            {/* Row 1: 4 Solid Gradient Hero KPI Cards */}
            <section className="grid gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
              <HeroCard
                to="/finance"
                bg="bg-gradient-to-r from-[#6D28D9] to-[#7C3AED]"
                label={t('totalAmountDistributed')}
                value={money(summary.total_distributed)}
                sub={t('distributedSub')}
                icon={<DistributedBadgeIcon />}
              />
              <HeroCard
                to="/reports"
                bg="bg-gradient-to-r from-[#3B0764] to-[#4C1D95]"
                label={t('totalProfit')}
                value={money(summary.total_profit)}
                sub={`${profitPct}% · ${t('profitSub')}`}
                icon={<ProfitBadgeIcon />}
              />
              <HeroCard
                to="/collections"
                bg="bg-gradient-to-r from-[#047857] to-[#0D9488]"
                label={t('totalAmountReceived')}
                value={money(summary.total_collection)}
                sub={`${t('today')}: ${money(summary.todays_collection)}`}
                icon={<ReceivedBadgeIcon />}
              />
              <HeroCard
                to="/pending-dues"
                bg="bg-gradient-to-r from-[#C2410C] to-[#D97706]"
                label={t('pendingCollection')}
                value={money(summary.pending_collection)}
                sub={t('pendingSub')}
                icon={<PendingBadgeIcon />}
              />
            </section>

            {/* Row 2: Collection Summary Featured White Card */}
            <section className="rounded-2xl border border-[#EDE9FE] border-l-4 border-l-[#7C3AED] bg-white p-3.5 shadow-card sm:p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#EDE9FE] text-sm font-bold text-[#6D28D9]">
                    ₹
                  </span>
                  <div>
                    <span className="text-sm font-bold text-[#1E1B4B]">{t('collections')}</span>
                    <span className="ml-2 text-xs text-[#64748B]">· {t('executiveOverview')}</span>
                  </div>
                </div>

                {/* Segmented Date Filter */}
                <div className="flex flex-wrap items-center gap-2">
                  <div className="inline-flex flex-wrap items-center gap-1 rounded-xl border border-[#E2E8F0] bg-[#F5F7FB] p-1 text-xs">
                    {[
                      { id: 'all', label: t('allTime') },
                      { id: 'today', label: t('today') },
                      { id: 'yesterday', label: t('yesterday') },
                      { id: 'this_week', label: t('oneWeek') },
                      { id: 'this_month', label: t('oneMonth') },
                      { id: 'custom', label: t('customRange') },
                    ].map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => handlePreset(p.id)}
                        className={`rounded-lg px-2.5 py-1 font-semibold transition-colors ${
                          preset === p.id
                            ? 'bg-white text-[#14213D] shadow-sm'
                            : 'text-[#718096] hover:text-[#14213D]'
                        }`}
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>

                  {preset === 'custom' && (
                    <div className="flex flex-wrap items-center gap-1.5 text-xs">
                      <input
                        type="date"
                        value={dateFrom}
                        onChange={(e) => setDateFrom(e.target.value)}
                        className="rounded-lg border border-[#E2E8F0] px-2.5 py-1 text-xs"
                      />
                      <span className="text-[#718096]">{t('to')}</span>
                      <input
                        type="date"
                        value={dateTo}
                        onChange={(e) => setDateTo(e.target.value)}
                        className="rounded-lg border border-[#E2E8F0] px-2.5 py-1 text-xs"
                      />
                    </div>
                  )}
                </div>
              </div>

              {/* 3 Inner Sub-Cards */}
              <div className="mt-4 grid gap-3 md:grid-cols-3">
                <Link
                  to="/collections"
                  className="group rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 transition-colors hover:border-[#3157D5]/40 hover:bg-[#EAF0FF]/40"
                >
                  <div className="flex items-center justify-between text-xs font-medium text-[#718096]">
                    <span>{t('totalAmountReceived')} ({collectionPct}%)</span>
                    <span className="text-slate-400 group-hover:text-[#3157D5]">&rsaquo;</span>
                  </div>
                  <p className="mt-1.5 text-xl font-bold tabular-nums text-[#14213D]">
                    {money(summary.total_collection)}
                  </p>
                </Link>

                <Link
                  to="/pending-dues"
                  className="group rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 transition-colors hover:border-[#E9A23B]/50 hover:bg-[#E9A23B]/5"
                >
                  <div className="flex items-center justify-between text-xs font-medium text-[#718096]">
                    <span>{t('pendingCollection')}</span>
                    <span className="text-slate-400 group-hover:text-[#B7791F]">&rsaquo;</span>
                  </div>
                  <p className="mt-1.5 text-xl font-bold tabular-nums text-[#B7791F]">
                    {money(summary.pending_collection)}
                  </p>
                </Link>

                <Link
                  to="/finance"
                  className="group rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 transition-colors hover:border-[#3157D5]/40 hover:bg-[#EAF0FF]/40"
                >
                  <div className="flex items-center justify-between text-xs font-medium text-[#718096]">
                    <span>{t('totalOutstanding')}</span>
                    <span className="text-slate-400 group-hover:text-[#3157D5]">&rsaquo;</span>
                  </div>
                  <p className="mt-1.5 text-xl font-bold tabular-nums text-[#3157D5]">
                    {money(summary.total_outstanding)}
                  </p>
                </Link>
              </div>

              <div className="mt-3 flex justify-end">
                <Link to="/ledger" className="text-xs font-semibold text-[#6D28D9] hover:underline">
                  {t('ledger')} &rsaquo;
                </Link>
              </div>
            </section>

            {/* Row 3: 3 Clean White Entity Metric Cards */}
            <section className="grid gap-3.5 md:grid-cols-3">
              <Link
                to="/customers"
                className="relative overflow-hidden rounded-2xl border border-[#EDE9FE] bg-white p-4 shadow-card transition-shadow hover:shadow-card-hover"
              >
                <div className="flex items-center gap-3.5">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#EDE9FE] text-[#6D28D9]">
                    <CustomersBadgeIcon />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1 text-xs font-medium text-[#64748B]">
                      <span>{t('totalCustomers')}</span>
                      <span>&rsaquo;</span>
                    </div>
                    <p className="mt-0.5 text-2xl font-bold tabular-nums text-[#1E1B4B]">{displayedCustomers}</p>
                    <span className="mt-1 inline-block rounded-full bg-[#EDE9FE] px-2.5 py-0.5 text-[10px] font-semibold text-[#6D28D9]">
                      {t('totalCustomersSub')}
                    </span>
                  </div>
                </div>
                <span className="pointer-events-none absolute -bottom-4 -right-4 h-16 w-16 rounded-full bg-[#EDE9FE]/70" />
              </Link>

              <Link
                to="/lands"
                className="relative overflow-hidden rounded-2xl border border-[#EDE9FE] bg-white p-4 shadow-card transition-shadow hover:shadow-card-hover"
              >
                <div className="flex items-center gap-3.5">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#D1FAE5] text-[#059669]">
                    <LandBadgeIcon />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1 text-xs font-medium text-[#64748B]">
                      <span>{t('landPortfolio')}</span>
                      <span>&rsaquo;</span>
                    </div>
                    <p className="mt-0.5 text-2xl font-bold tabular-nums text-[#1E1B4B]">
                      {Number(summary.available_lands || 0) + Number(summary.sold_lands || 0)}
                    </p>
                    <span className="mt-1 inline-block rounded-full bg-[#D1FAE5] px-2.5 py-0.5 text-[10px] font-semibold text-[#059669]">
                      {summary.available_lands} {t('available')} · {summary.sold_lands} {t('sold')}
                    </span>
                  </div>
                </div>
                <span className="pointer-events-none absolute -bottom-4 -right-4 h-16 w-16 rounded-full bg-[#D1FAE5]/60" />
              </Link>

              <Link
                to="/banks"
                className="relative overflow-hidden rounded-2xl border border-[#EDE9FE] bg-white p-4 shadow-card transition-shadow hover:shadow-card-hover"
              >
                <div className="flex items-center gap-3.5">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#FEF3C7] text-[#D97706]">
                    <WalletBadgeIcon />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1 text-xs font-medium text-[#64748B]">
                      <span>{t('totalLiquidFunds')}</span>
                      <span>&rsaquo;</span>
                    </div>
                    <p className="mt-0.5 text-2xl font-bold tabular-nums text-[#1E1B4B]">{money(totalLiquidity)}</p>
                    <span className="mt-1 inline-block rounded-full bg-[#FEF3C7] px-2.5 py-0.5 text-[10px] font-semibold text-[#B45309]">
                      {t('cash')} + {summary.banks.length} {t('bank')}
                    </span>
                  </div>
                </div>
                <span className="pointer-events-none absolute -bottom-4 -right-4 h-16 w-16 rounded-full bg-[#FEF3C7]/70" />
              </Link>
            </section>

            {/* Row 4: Two Purple Gradient Header Panels */}
            <section className="grid gap-4 lg:grid-cols-2">
              {/* Left Panel: Activity & Balances Table */}
              <div className="overflow-hidden rounded-2xl border border-[#EDE9FE] bg-white shadow-card">
                <div className="flex items-center justify-between bg-gradient-to-r from-[#5B21B6] via-[#6D28D9] to-[#7C3AED] px-5 py-3 text-white">
                  <h2 className="text-xs font-bold tracking-wide">{t('todaysCollection')} &amp; {t('totalLiquidFunds')}</h2>
                  <Link
                    to="/ledger"
                    className="rounded-lg bg-white/15 px-3 py-1 text-[11px] font-semibold text-white transition-colors hover:bg-white/25"
                  >
                    {t('view')} &rsaquo;
                  </Link>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-[#EDE9FE] bg-[#F5F3FF] text-[11px] font-bold uppercase tracking-wider text-[#4C1D95]">
                      <tr>
                        <th className="px-4 py-2">{t('description')}</th>
                        <th className="px-4 py-2 text-right">{t('amount')}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EDE9FE]/70">
                      <tr className="hover:bg-[#F5F3FF]/60">
                        <td className="px-4 py-2 font-medium text-[#1E1B4B]">{t('todaysCollection')}</td>
                        <td className="px-4 py-2 text-right font-bold tabular-nums text-[#6D28D9]">{money(summary.todays_collection)}</td>
                      </tr>
                      <tr className="hover:bg-[#F5F3FF]/60">
                        <td className="px-4 py-2 font-medium text-[#1E1B4B]">{t('todaysDistribution')}</td>
                        <td className="px-4 py-2 text-right font-bold tabular-nums text-[#4C1D95]">{money(summary.todays_distribution)}</td>
                      </tr>
                      <tr className="hover:bg-[#F5F3FF]/60">
                        <td className="px-4 py-2 font-medium text-[#1E1B4B]">{t('todaysProfit')}</td>
                        <td className="px-4 py-2 text-right font-bold tabular-nums text-[#059669]">{money(summary.todays_profit)}</td>
                      </tr>
                      <tr className="hover:bg-[#F5F3FF]/60">
                        <td className="px-4 py-2 font-medium text-[#1E1B4B]">{t('monthlyCollection')}</td>
                        <td className="px-4 py-2 text-right font-bold tabular-nums text-[#6D28D9]">{money(summary.monthly_collection)}</td>
                      </tr>
                      <tr className="hover:bg-[#F5F3FF]/60">
                        <td className="px-4 py-2 font-medium text-[#1E1B4B]">{t('incomeVsExpense')}</td>
                        <td className={`px-4 py-2 text-right font-bold tabular-nums ${netIncomeExpense >= 0 ? 'text-[#059669]' : 'text-[#E11D48]'}`}>
                          {money(netIncomeExpense)}
                        </td>
                      </tr>
                      <tr className="hover:bg-[#F5F3FF]/60">
                        <td className="px-4 py-2 font-medium text-[#1E1B4B]">{t('cashInHand')}</td>
                        <td className="px-4 py-2 text-right font-bold tabular-nums text-[#059669]">{money(summary.cash_in_hand)}</td>
                      </tr>
                      {summary.banks.map((b) => (
                        <tr key={b.name} className="hover:bg-[#F5F3FF]/60">
                          <td className="px-4 py-2 font-medium text-[#64748B]">{b.name}</td>
                          <td className="px-4 py-2 text-right font-semibold tabular-nums text-[#6D28D9]">{money(b.balance)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Right Panel: Charts with Purple Gradient Header & Switcher */}
              <div className="overflow-hidden rounded-2xl border border-[#EDE9FE] bg-white shadow-card">
                <div className="flex flex-wrap items-center justify-between gap-2 bg-gradient-to-r from-[#4C1D95] via-[#5B21B6] to-[#6D28D9] px-5 py-3 text-white">
                  <h2 className="text-xs font-bold tracking-wide">{t('reports')}</h2>
                  <div className="flex flex-wrap items-center gap-1">
                    {[
                      { id: 'daily', label: t('daily') },
                      { id: 'monthly', label: t('monthly') },
                      { id: 'income', label: t('incomeVsExpense') },
                      { id: 'profit', label: t('profit') },
                    ].map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setChartTab(tab.id)}
                        className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                          chartTab === tab.id ? 'bg-white text-[#5B21B6] shadow-sm' : 'bg-white/15 text-purple-100 hover:bg-white/25'
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="p-4">
                  {chartTab === 'daily' && (
                    <div>
                      <p className="mb-2 text-xs font-bold text-[#4C1D95]">{t('dailyCollectionChart')}</p>
                      <BarChart data={summary.charts.daily_collection} labelFormatter={shortDate} height={130} color="bg-[#7C3AED]" />
                    </div>
                  )}
                  {chartTab === 'monthly' && (
                    <div>
                      <p className="mb-2 text-xs font-bold text-[#4C1D95]">{t('monthlyCollectionChart')}</p>
                      <BarChart data={summary.charts.monthly_collection} labelFormatter={shortMonth} height={130} color="bg-[#4C1D95]" />
                    </div>
                  )}
                  {chartTab === 'income' && (
                    <div>
                      <p className="mb-2 text-xs font-bold text-[#4C1D95]">{t('incomeVsExpenseChart')}</p>
                      <GroupedBarChart
                        data={summary.charts.income_vs_expense}
                        seriesA={{ key: 'income', label: t('income') }}
                        seriesB={{ key: 'expense', label: t('expense') }}
                        labelFormatter={shortMonth}
                        height={130}
                      />
                    </div>
                  )}
                  {chartTab === 'profit' && (
                    <div className="grid gap-4 sm:grid-cols-2">
                      <div>
                        <p className="mb-2 text-xs font-bold text-[#4C1D95]">{t('profitSummaryChart')}</p>
                        <BarChart data={summary.charts.profit_summary} height={130} color="bg-[#059669]" />
                      </div>
                      <div>
                        <p className="mb-2 text-xs font-bold text-[#4C1D95]">{t('outstandingSummaryChart')}</p>
                        <BarChart data={summary.charts.outstanding_summary} height={130} color="bg-[#D97706]" />
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </section>
          </>
        )}
      </main>
    </div>
  );
}

function HeroCard({ to, bg, label, value, sub, icon }) {
  return (
    <Link
      to={to}
      className={`group relative flex items-center gap-3.5 rounded-2xl ${bg} px-4 py-3.5 text-white shadow-card transition-transform duration-150 hover:-translate-y-0.5 hover:shadow-card-hover`}
    >
      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/15 text-white">
        {icon}
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-2">
          <p className="truncate text-xs font-medium text-white/85">{label}</p>
          <span className="text-white/75 transition-transform group-hover:translate-x-0.5">&rsaquo;</span>
        </div>
        <p className="mt-0.5 truncate text-xl font-bold tracking-tight tabular-nums sm:text-2xl">{value}</p>
        <p className="mt-0.5 truncate text-[11px] text-white/80">{sub}</p>
      </div>
    </Link>
  );
}

function CustomersBadgeIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-5 w-5">
      <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
      <path d="M16 3.13a4 4 0 0 1 0 7.75" />
    </svg>
  );
}

function DistributedBadgeIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-5 w-5">
      <path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" />
    </svg>
  );
}

function ReceivedBadgeIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-5 w-5">
      <rect x="2" y="5" width="20" height="14" rx="2" />
      <path d="M2 10h20" />
    </svg>
  );
}

function ProfitBadgeIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-5 w-5">
      <polyline points="23 6 13.5 15.5 8.5 10.5 1 18" />
      <polyline points="17 6 23 6 23 12" />
    </svg>
  );
}

function PendingBadgeIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-5 w-5">
      <circle cx="12" cy="12" r="10" />
      <polyline points="12 6 12 12 16 14" />
    </svg>
  );
}

function LandBadgeIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-5 w-5">
      <path d="M3 21h18M5 21V7l7-4 7 4v14" />
    </svg>
  );
}

function WalletBadgeIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-5 w-5">
      <path d="M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1" />
      <path d="M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4" />
    </svg>
  );
}
