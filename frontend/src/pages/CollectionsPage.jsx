import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import AppHeader from '../components/AppHeader';
import { CashIcon, EyeIcon, PrinterIcon } from '../components/Icons';
import Pagination, { usePagination } from '../components/Pagination';
import ReceiptModal from '../components/ReceiptModal';
import { banksApi } from '../api/banksApi';
import { apiErrorMessage } from '../api/client';
import { collectionsApi, financeApi } from '../api/financeApi';
import { getLoanDailyDue, getUnpaidInterestForDate } from '../support/loanSchedule';
import { useT } from '../support/i18n';

function money(v) {
  return `₹${Number(v || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`;
}

function computeDailyDue(doc) {
  return getLoanDailyDue(doc);
}

const TODAY = new Date().toISOString().slice(0, 10);

export default function CollectionsPage() {
  const t = useT();
  const [tab, setTab] = useState('loans'); // 'loans' | 'recent'
  const [loans, setLoans] = useState([]);
  const [recent, setRecent] = useState([]);
  const [banks, setBanks] = useState([]);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [selectedLoan, setSelectedLoan] = useState(null);
  const [receipt, setReceipt] = useState(null);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [submitting, setSubmitting] = useState(false);

  const [form, setForm] = useState({
    collection_date: TODAY,
    principal_collected: '',
    profit_collected: '0',
    payment_method: 'cash',
    bank_account_id: '',
    narration: '',
  });

  function loadAll(searchQuery) {
    setLoading(true);
    Promise.all([
      financeApi.search(searchQuery),
      collectionsApi.listRecent(),
      banksApi.listActive(),
    ])
      .then(([loanRows, recentRows, bankRows]) => {
        setLoans(loanRows);
        setRecent(recentRows);
        setBanks(bankRows);
        if (!selectedLoan && loanRows.length > 0) {
          const firstOpen = loanRows.find((l) => Number(l.total_outstanding) > 0) || loanRows[0];
          selectForCollect(firstOpen);
        }
      })
      .catch((err) => setError(apiErrorMessage(err, 'Could not load collections data.')))
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    loadAll(undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const didMountSearch = useRef(false);
  const skipNextDebounce = useRef(false);

  useEffect(() => {
    if (!didMountSearch.current) {
      didMountSearch.current = true;
      return;
    }
    if (skipNextDebounce.current) {
      skipNextDebounce.current = false;
      return;
    }
    const timer = setTimeout(() => {
      setPage(1);
      loadAll(query.trim() || undefined);
    }, 300);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query]);

  function selectForCollect(loan) {
    setSelectedLoan(loan);
    const hasDailyInterest = Number(loan.daily_interest_amount || 0) > 0;
    if (hasDailyInterest) {
      const loanCols = recent.filter((c) => c.finance_document_id === loan.id);
      const unpaidInterest = getUnpaidInterestForDate(loan, loanCols, form.collection_date || TODAY);
      setForm((f) => ({
        ...f,
        principal_collected: '0',
        profit_collected: String(unpaidInterest),
        narration: `Daily interest collection for ${loan.document_number}`,
      }));
      return;
    }

    const daily = computeDailyDue(loan);
    const maxP = Number(loan.principal_outstanding ?? loan.principal_amount ?? 0);
    const suggested = Math.min(maxP, Math.round(daily));
    setForm((f) => ({
      ...f,
      principal_collected: suggested > 0 ? String(suggested) : '',
      profit_collected: '0',
      narration: `Collection for ${loan.document_number}`,
    }));
  }

  const filteredLoans = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return loans;
    return loans.filter((l) =>
      [l.document_number, l.customer_code, l.customer_name, l.customer_mobile]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q)),
    );
  }, [loans, query]);

  const filteredRecent = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return recent;
    return recent.filter((c) =>
      [c.document_number, c.customer_name, c.payment_method, c.narration]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q)),
    );
  }, [recent, query]);

  const activeList = tab === 'loans' ? filteredLoans : filteredRecent;
  const paged = usePagination(activeList, page, pageSize);

  function handleSearch(e) {
    e.preventDefault();
    setPage(1);
    loadAll(query.trim() || undefined);
  }

  function handleClearSearch() {
    if (query !== '') skipNextDebounce.current = true;
    setQuery('');
    setPage(1);
    loadAll(undefined);
  }

  async function handleCollect(e) {
    e.preventDefault();
    if (!selectedLoan) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await collectionsApi.record({
        finance_document_id: selectedLoan.id,
        collection_date: form.collection_date,
        principal_collected: form.principal_collected || '0',
        profit_collected: form.profit_collected || '0',
        payment_method: form.payment_method,
        bank_account_id: form.payment_method === 'bank' ? form.bank_account_id : null,
        narration: form.narration || null,
      });

      const totalAmt = Number(form.principal_collected || 0) + Number(form.profit_collected || 0);
      setReceipt({
        title: 'Collection Receipt',
        rows: [
          ['Receipt ID', res.collection_id?.slice(0, 8).toUpperCase() ?? 'COL'],
          ['Date', form.collection_date],
          ['Loan No', selectedLoan.document_number],
          ['Customer ID', selectedLoan.customer_code ?? '—'],
          ['Customer', selectedLoan.customer_name],
          ['Mobile', selectedLoan.customer_mobile ?? '—'],
          ['Distributed Amt', money(selectedLoan.principal_amount)],
          ['Principal Paid', money(form.principal_collected || 0)],
          ['Profit Paid', money(form.profit_collected || 0)],
          ['Payment Method', form.payment_method.toUpperCase()],
          ['Narration', form.narration || '—'],
        ],
        totalLabel: 'Total Collected',
        total: money(totalAmt),
      });

      loadAll(query.trim() || undefined);
    } catch (err) {
      setError(apiErrorMessage(err, 'Could not record collection.'));
    } finally {
      setSubmitting(false);
    }
  }

  function printRecentCollection(c) {
    setReceipt({
      title: 'Collection Receipt',
      rows: [
        ['Receipt ID', c.id?.slice(0, 8).toUpperCase()],
        ['Date', c.collection_date],
        ['Loan No', c.document_number ?? '—'],
        ['Customer', c.customer_name ?? '—'],
        ['Principal Paid', money(c.principal_collected)],
        ['Profit Paid', money(c.profit_collected)],
        ['Payment Method', (c.payment_method ?? 'cash').toUpperCase()],
        ['Narration', c.narration ?? '—'],
      ],
      totalLabel: 'Total Collected',
      total: money(Number(c.principal_collected || 0) + Number(c.profit_collected || 0)),
    });
  }

  const openLoansCount = loans.filter((l) => l.status !== 'closed' && Number(l.total_outstanding || 0) > 0).length;
  const totalOutstandingAmt = loans.reduce((s, l) => s + Number(l.total_outstanding || 0), 0);
  const recentCollectedAmt = recent.reduce((s, r) => s + Number(r.principal_collected || 0) + Number(r.profit_collected || 0), 0);

  return (
    <div className="flex min-h-screen flex-col bg-gradient-to-br from-[#F5F3FF] via-[#F8FAFC] to-[#EEF2FF] lg:h-screen lg:overflow-hidden">
      <AppHeader />

      <div className="flex flex-1 flex-col gap-3 p-4 lg:min-h-0 lg:overflow-hidden">
        {/* Collections Summary Strip */}
        <div className="grid shrink-0 grid-cols-2 gap-3 lg:grid-cols-4">
          <div className="rounded-2xl border border-[#EDE9FE] border-t-4 border-t-[#6D28D9] bg-white px-4 py-3.5 shadow-card transition-shadow hover:shadow-card-hover">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">{t('loans')}</p>
            <p className="mt-1 text-xl font-bold tabular-nums text-[#4C1D95]">{openLoansCount}</p>
          </div>
          <div className="rounded-2xl border border-[#EDE9FE] border-t-4 border-t-[#E11D48] bg-white px-4 py-3.5 shadow-card transition-shadow hover:shadow-card-hover">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">{t('totalOutstanding')}</p>
            <p className="mt-1 text-xl font-bold tabular-nums text-[#E11D48]">{money(totalOutstandingAmt)}</p>
          </div>
          <div className="rounded-2xl border border-[#EDE9FE] border-t-4 border-t-[#7C3AED] bg-white px-4 py-3.5 shadow-card transition-shadow hover:shadow-card-hover">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">{t('recentReceipts')}</p>
            <p className="mt-1 text-xl font-bold tabular-nums text-[#6D28D9]">{recent.length}</p>
          </div>
          <div className="rounded-2xl border border-[#EDE9FE] border-t-4 border-t-[#059669] bg-white px-4 py-3.5 shadow-card transition-shadow hover:shadow-card-hover">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">{t('totalCollection')}</p>
            <p className="mt-1 text-xl font-bold tabular-nums text-[#059669]">{money(recentCollectedAmt)}</p>
          </div>
        </div>

        <main className="flex flex-1 flex-col gap-4 lg:min-h-0 lg:flex-row lg:overflow-hidden">
          {/* LEFT: Collect Form */}
          <section className="flex w-full shrink-0 flex-col justify-between overflow-hidden rounded-2xl border border-[#EDE9FE] bg-white p-4 shadow-card lg:w-[360px]">
            <div>
              <div className="-mx-4 -mt-4 mb-3 flex items-center justify-between bg-gradient-to-r from-[#5B21B6] via-[#6D28D9] to-[#7C3AED] px-4 py-3 text-white">
                <h1 className="text-sm font-bold">{t('recordCollection')}</h1>
                {selectedLoan && (
                  <span className="rounded-md bg-white/20 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-white">
                    {selectedLoan.document_number}
                  </span>
                )}
              </div>

            {selectedLoan ? (
              <>
                <div className="mt-3 rounded-xl border border-[#EDE9FE] bg-[#EDE9FE]/50 p-3 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-slate-900">{selectedLoan.customer_name}</span>
                    <span className="font-mono text-[11px] text-slate-500">{selectedLoan.customer_code}</span>
                  </div>
                  <p className="text-[11px] text-slate-500">{selectedLoan.customer_mobile || 'No mobile'}</p>
                  <div className="mt-2 grid grid-cols-3 gap-2 border-t border-[#EDE9FE] pt-2 text-[11px]">
                    <div>
                      <p className="text-slate-400">Distributed</p>
                      <p className="font-bold text-slate-800 tabular-nums">{money(selectedLoan.principal_amount)}</p>
                    </div>
                    <div>
                      <p className="text-slate-400">Outstanding</p>
                      <p className="font-bold text-rose-600 tabular-nums">{money(selectedLoan.total_outstanding)}</p>
                    </div>
                    <div>
                      <p className="text-slate-400">Daily Due</p>
                      <p className="font-bold text-amber-700 tabular-nums">{money(computeDailyDue(selectedLoan))}</p>
                    </div>
                  </div>
                </div>

                <form id="collect-form" onSubmit={handleCollect} className="mt-3 space-y-2.5 text-xs">
                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500">Date</label>
                      <input
                        type="date"
                        required
                        value={form.collection_date}
                        onChange={(e) => {
                          const nextDate = e.target.value;
                          setForm((f) => {
                            if (selectedLoan && Number(selectedLoan.daily_interest_amount || 0) > 0) {
                              const loanCols = recent.filter((c) => c.finance_document_id === selectedLoan.id);
                              const unpaid = getUnpaidInterestForDate(selectedLoan, loanCols, nextDate);
                              return { ...f, collection_date: nextDate, profit_collected: String(unpaid) };
                            }
                            return { ...f, collection_date: nextDate };
                          });
                        }}
                        className="mt-1 w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500">Method</label>
                      <select
                        value={form.payment_method}
                        onChange={(e) => setForm((f) => ({ ...f, payment_method: e.target.value }))}
                        className="mt-1 w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
                      >
                        <option value="cash">Cash</option>
                        <option value="bank">Bank</option>
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500">Principal Paid</label>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        required
                        value={form.principal_collected}
                        onChange={(e) => setForm((f) => ({ ...f, principal_collected: e.target.value }))}
                        className="mt-1 w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500">Profit Paid</label>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        value={form.profit_collected}
                        onChange={(e) => setForm((f) => ({ ...f, profit_collected: e.target.value }))}
                        className="mt-1 w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
                      />
                    </div>
                  </div>

                  {form.payment_method === 'bank' && (
                    <div>
                      <label className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500">Bank Account</label>
                      <select
                        required
                        value={form.bank_account_id}
                        onChange={(e) => setForm((f) => ({ ...f, bank_account_id: e.target.value }))}
                        className="mt-1 w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
                      >
                        <option value="">Select bank…</option>
                        {banks.map((b) => (
                          <option key={b.id} value={b.id}>{b.account_name}</option>
                        ))}
                      </select>
                    </div>
                  )}

                  <div>
                    <label className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500">Narration</label>
                    <input
                      type="text"
                      value={form.narration}
                      onChange={(e) => setForm((f) => ({ ...f, narration: e.target.value }))}
                      className="mt-1 w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
                    />
                  </div>
                </form>
              </>
            ) : (
              <p className="mt-6 text-center text-xs text-slate-400">Select a loan from the table to collect payment.</p>
            )}

            {error && <p className="mt-2 rounded-lg bg-rose-50 px-2.5 py-1.5 text-xs text-rose-700">{error}</p>}
          </div>

          {selectedLoan && (
            <button
              type="submit"
              form="collect-form"
              disabled={submitting}
              className="mt-3 w-full rounded-lg bg-gradient-to-r from-[#6D28D9] to-[#7C3AED] px-4 py-2 text-xs font-semibold text-white shadow-sm hover:from-[#5B21B6] hover:to-[#6D28D9] disabled:opacity-50 transition-colors"
            >
              {submitting ? 'Recording…' : 'Collect & Print Receipt'}
            </button>
          )}
        </section>

        {/* RIGHT: Search + Scrollable Table Only + Pagination */}
        <section className="flex min-w-0 flex-1 flex-col overflow-hidden rounded-2xl border border-[#EDE9FE] bg-white shadow-card">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-3 shrink-0">
            <form onSubmit={handleSearch} className="flex flex-1 min-w-[240px] max-w-lg gap-2">
              <input
                type="text"
                placeholder="Search Loan No, Customer ID, Name, or Mobile..."
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setPage(1);
                }}
                className="flex-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs"
              />
              <button
                type="submit"
                className="rounded-lg bg-gradient-to-r from-[#6D28D9] to-[#7C3AED] px-3 py-1.5 text-xs font-semibold text-white hover:from-[#5B21B6] hover:to-[#6D28D9]"
              >
                {t('search')}
              </button>
              {query !== '' && (
                <button
                  type="button"
                  onClick={handleClearSearch}
                  className="rounded-lg border border-[#EDE9FE] bg-white px-2.5 py-1.5 text-xs font-medium text-[#64748B] hover:bg-gradient-to-br from-[#F5F3FF] via-[#F8FAFC] to-[#EEF2FF]"
                >
                  {t('clear')}
                </button>
              )}
            </form>

            <div className="flex rounded-lg bg-gradient-to-br from-[#F5F3FF] via-[#F8FAFC] to-[#EEF2FF] p-0.5 text-xs">
              <button
                type="button"
                onClick={() => { setTab('loans'); setPage(1); }}
                className={`rounded-md px-3 py-1 font-medium transition-colors ${tab === 'loans' ? 'bg-white text-[#6D28D9] shadow-sm' : 'text-[#64748B]'}`}
              >
                {t('loans')} ({filteredLoans.length})
              </button>
              <button
                type="button"
                onClick={() => { setTab('recent'); setPage(1); }}
                className={`rounded-md px-3 py-1 font-medium transition-colors ${tab === 'recent' ? 'bg-white text-[#6D28D9] shadow-sm' : 'text-[#64748B]'}`}
              >
                {t('recentReceipts')} ({filteredRecent.length})
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-auto">
            {loading ? (
              <p className="p-6 text-xs text-slate-400">Loading…</p>
            ) : tab === 'loans' ? (
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 z-10 border-b border-[#EDE9FE] bg-[#F5F3FF] text-[11px] font-bold uppercase tracking-wider text-[#1E1B4B]">
                  <tr>
                    <th className="px-3 py-2.5">Loan No</th>
                    <th className="px-3 py-2.5">Customer</th>
                    <th className="px-3 py-2.5">Mobile</th>
                    <th className="px-3 py-2.5 text-right">Distributed</th>
                    <th className="px-3 py-2.5 text-right">Collected</th>
                    <th className="px-3 py-2.5 text-right">Outstanding</th>
                    <th className="px-3 py-2.5 text-right">Daily Due</th>
                    <th className="px-3 py-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {paged.pageItems.map((l) => {
                    const daily = computeDailyDue(l);
                    const collected = Number(l.principal_collected || 0) + Number(l.profit_collected || 0);
                    const isSelected = selectedLoan?.id === l.id;
                    return (
                      <tr key={l.id} className={`transition-colors hover:bg-[#EDE9FE]/50 ${isSelected ? 'bg-[#EDE9FE]/70' : ''}`}>
                        <td className="px-3 py-2.5 font-mono font-semibold text-[#6D28D9]">{l.document_number}</td>
                        <td className="px-3 py-2.5">
                          <div className="font-semibold text-slate-800">{l.customer_name}</div>
                          <div className="text-[10px] font-mono text-slate-400">{l.customer_code}</div>
                        </td>
                        <td className="px-3 py-2.5 text-slate-600">{l.customer_mobile || '—'}</td>
                        <td className="px-3 py-2.5 text-right font-semibold tabular-nums text-slate-800">{money(l.principal_amount)}</td>
                        <td className="px-3 py-2.5 text-right tabular-nums text-emerald-700">{money(collected)}</td>
                        <td className="px-3 py-2.5 text-right font-semibold tabular-nums text-rose-600">{money(l.total_outstanding)}</td>
                        <td className="px-3 py-2.5 text-right font-semibold tabular-nums text-amber-700">{money(daily)}</td>
                        <td className="px-3 py-2.5">
                          <div className="flex items-center justify-end gap-1">
                            <Link
                              to={`/collections/${l.id}`}
                              title={t('schedule')}
                              className="inline-flex items-center gap-1 rounded-lg bg-gradient-to-r from-[#6D28D9] to-[#7C3AED] px-2.5 py-1 text-[11px] font-semibold text-white hover:from-[#5B21B6] hover:to-[#6D28D9]"
                            >
                              <CashIcon className="h-3.5 w-3.5" />
                              {t('schedule')}
                            </Link>
                            <button
                              type="button"
                              onClick={() => selectForCollect(l)}
                              title={t('collect')}
                              className="inline-flex items-center gap-1 rounded-lg bg-[#059669] px-2 py-1 text-[11px] font-semibold text-white hover:bg-[#138A59]"
                            >
                              <CashIcon className="h-3.5 w-3.5" />
                              {t('collect')}
                            </button>
                            <Link
                              to={`/finance/${l.id}`}
                              title={t('view')}
                              className="rounded-lg border border-[#EDE9FE] p-1.5 text-[#64748B] hover:bg-[#EDE9FE] hover:text-[#6D28D9]"
                            >
                              <EyeIcon className="h-3.5 w-3.5" />
                            </Link>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                  {paged.pageItems.length === 0 && (
                    <tr>
                      <td colSpan={8} className="px-4 py-8 text-center text-slate-400">No matching loans found.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            ) : (
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 z-10 border-b border-[#EDE9FE] bg-[#F5F3FF] text-[11px] font-bold uppercase tracking-wider text-[#1E1B4B]">
                  <tr>
                    <th className="px-3 py-2.5">Date</th>
                    <th className="px-3 py-2.5">Loan No</th>
                    <th className="px-3 py-2.5">Customer</th>
                    <th className="px-3 py-2.5 text-right">Principal</th>
                    <th className="px-3 py-2.5 text-right">Profit</th>
                    <th className="px-3 py-2.5">Method</th>
                    <th className="px-3 py-2.5 text-right">Print</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {paged.pageItems.map((c) => (
                    <tr key={c.id} className="hover:bg-[#EDE9FE]/40 transition-colors">
                      <td className="px-3 py-2.5 text-slate-600">{c.collection_date}</td>
                      <td className="px-3 py-2.5 font-mono font-semibold text-[#6D28D9]">{c.document_number ?? '—'}</td>
                      <td className="px-3 py-2.5 font-medium text-slate-800">{c.customer_name ?? '—'}</td>
                      <td className="px-3 py-2.5 text-right tabular-nums text-emerald-700">{money(c.principal_collected)}</td>
                      <td className="px-3 py-2.5 text-right tabular-nums text-slate-700">{money(c.profit_collected)}</td>
                      <td className="px-3 py-2.5 uppercase text-slate-500">{c.payment_method}</td>
                      <td className="px-3 py-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => printRecentCollection(c)}
                          title="Print Receipt"
                          className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-[#EDE9FE] hover:text-[#6D28D9]"
                        >
                          <PrinterIcon className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                  {paged.pageItems.length === 0 && (
                    <tr>
                      <td colSpan={7} className="px-4 py-8 text-center text-slate-400">No collection receipts found.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            )}
          </div>

          <Pagination
            total={paged.total}
            page={paged.currentPage}
            pageSize={pageSize}
            onPageChange={setPage}
            onPageSizeChange={setPageSize}
          />
        </section>
      </main>
      </div>

      <ReceiptModal receipt={receipt} onClose={() => setReceipt(null)} />
    </div>
  );
}
