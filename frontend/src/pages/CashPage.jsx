import { useEffect, useState } from 'react';
import AppHeader from '../components/AppHeader';
import { ArrowDownIcon, ArrowUpIcon, EyeIcon, PrinterIcon, TrashIcon } from '../components/Icons';
import Pagination, { usePagination } from '../components/Pagination';
import ReceiptModal from '../components/ReceiptModal';
import { cashApi } from '../api/cashApi';
import { apiErrorMessage } from '../api/client';
import { useT } from '../support/i18n';

function money(v) {
  return `₹${Number(v || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`;
}

export default function CashPage() {
  const t = useT();
  const [status, setStatus] = useState(null);
  const [mode, setMode] = useState('receipt');
  const [typeFilter, setTypeFilter] = useState('all'); // 'all' | 'receipt' | 'payment'
  const [amount, setAmount] = useState('');
  const [narration, setNarration] = useState('');
  const [error, setError] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [receipt, setReceipt] = useState(null);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  function load() {
    cashApi.status().then(setStatus).catch((err) => setError(apiErrorMessage(err)));
  }

  useEffect(load, []);

  const filteredTransactions = (status?.transactions ?? []).filter(
    (t) => typeFilter === 'all' || t.transaction_type === typeFilter,
  );
  const paged = usePagination(filteredTransactions, page, pageSize);

  async function handleSubmit(e) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      if (mode === 'receipt') {
        await cashApi.receipt(amount, narration || undefined);
      } else {
        await cashApi.payment(amount, narration || undefined);
      }
      setReceipt({
        title: mode === 'receipt' ? 'Cash Receipt Voucher' : 'Cash Payment Voucher',
        rows: [
          ['Date', new Date().toISOString().slice(0, 10)],
          ['Type', mode.toUpperCase()],
          ['Narration', narration || '—'],
        ],
        totalLabel: 'Amount',
        total: money(amount),
      });
      setAmount('');
      setNarration('');
      load();
    } catch (err) {
      setError(apiErrorMessage(err, 'Transaction failed.'));
    } finally {
      setSubmitting(false);
    }
  }

  function printRow(t) {
    setReceipt({
      title: t.transaction_type === 'receipt' ? 'Cash Receipt Voucher' : 'Cash Payment Voucher',
      rows: [
        ['Voucher ID', t.id?.slice(0, 8).toUpperCase()],
        ['Date', t.transaction_date],
        ['Type', (t.transaction_type ?? '').toUpperCase()],
        ['Narration', t.narration || '—'],
      ],
      totalLabel: 'Amount',
      total: money(t.amount),
    });
  }

  async function handleDelete(t) {
    if (!window.confirm('Delete this cash transaction?')) return;
    try {
      await cashApi.delete(t.id);
      load();
    } catch (err) {
      setError(apiErrorMessage(err, 'Could not delete cash transaction.'));
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-gradient-to-br from-[#F5F3FF] via-[#F8FAFC] to-[#EEF2FF] lg:h-screen lg:overflow-hidden">
      <AppHeader />

      <main className="flex flex-1 flex-col gap-4 p-4 lg:min-h-0 lg:flex-row lg:overflow-hidden">
        {/* LEFT: Compact Cash Form */}
        <section className="flex w-full shrink-0 flex-col justify-between rounded-2xl border border-[#EDE9FE] bg-white p-4 shadow-card lg:w-[340px]">
          <div>
            <div className="rounded-xl border border-[#16A36A]/30 bg-[#059669]/10 p-3.5">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#059669]">{t('cashInHand')}</p>
              <p className="mt-1 text-2xl font-bold tabular-nums text-[#1E1B4B]">
                {status ? money(status.balance) : '—'}
              </p>
            </div>

            <form id="cash-form" onSubmit={handleSubmit} className="mt-4 space-y-3 text-xs">
              <div>
                <label className="block text-[10px] font-semibold uppercase tracking-wider text-[#64748B]">{t('transactions')}</label>
                <div className="mt-1 grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setMode('receipt')}
                    className={`inline-flex items-center justify-center gap-1 rounded-lg border py-1.5 font-semibold ${mode === 'receipt' ? 'border-[#16A36A] bg-[#059669] text-white' : 'border-[#EDE9FE] text-[#64748B]'}`}
                  >
                    <ArrowDownIcon className="h-3.5 w-3.5" />
                    {t('receipt')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setMode('payment')}
                    className={`inline-flex items-center justify-center gap-1 rounded-lg border py-1.5 font-semibold ${mode === 'payment' ? 'border-[#E9A23B] bg-[#E9A23B] text-white' : 'border-[#EDE9FE] text-[#64748B]'}`}
                  >
                    <ArrowUpIcon className="h-3.5 w-3.5" />
                    {t('payment')}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500">Amount *</label>
                <input
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  required
                  className="mt-1 w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
                />
              </div>

              <div>
                <label className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500">Narration (optional)</label>
                <input
                  value={narration}
                  onChange={(e) => setNarration(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
                />
              </div>
            </form>

            {error && <p className="mt-2 rounded-lg bg-rose-50 px-2.5 py-1.5 text-xs text-rose-700">{error}</p>}
          </div>

          <button
            type="submit"
            form="cash-form"
            disabled={submitting}
            className="mt-3 w-full rounded-lg bg-gradient-to-r from-[#6D28D9] to-[#7C3AED] px-4 py-2 text-xs font-semibold text-white shadow-sm transition-colors hover:from-[#5B21B6] hover:to-[#6D28D9] disabled:opacity-50"
          >
            {submitting ? t('saving') : `${t('confirm')} & ${t('print')}`}
          </button>
        </section>

        {/* RIGHT: Scrollable Cash Transactions Table + Pagination */}
        <section className="flex min-w-0 flex-1 flex-col overflow-hidden rounded-2xl border border-[#EDE9FE] bg-white shadow-card">
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[#EDE9FE] px-4 py-3">
            <h1 className="text-sm font-bold text-[#1E1B4B]">{t('cashTransactions')} ({paged.total})</h1>
            <select
              value={typeFilter}
              onChange={(e) => { setTypeFilter(e.target.value); setPage(1); }}
              className="rounded-lg border border-[#EDE9FE] px-2.5 py-1 text-xs"
            >
              <option value="all">{t('all')}</option>
              <option value="receipt">{t('receipt')}</option>
              <option value="payment">{t('payment')}</option>
            </select>
          </div>

          <div className="flex-1 overflow-auto">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 z-10 border-b border-[#EDE9FE] bg-[#F5F3FF] text-[11px] font-bold uppercase tracking-wider text-[#1E1B4B]">
                <tr>
                  <th className="px-4 py-2.5">{t('date')}</th>
                  <th className="px-4 py-2.5">{t('status')}</th>
                  <th className="px-4 py-2.5 text-right">{t('amount')}</th>
                  <th className="px-4 py-2.5">{t('narration')}</th>
                  <th className="px-4 py-2.5 text-right">{t('actions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {paged.pageItems.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-[#64748B]">{t('noRecords')}</td>
                  </tr>
                ) : (
                  paged.pageItems.map((row) => (
                    <tr key={row.id} className="transition-colors hover:bg-[#EDE9FE]/50">
                      <td className="px-4 py-2.5 text-[#64748B]">{row.transaction_date}</td>
                      <td className="px-4 py-2.5">
                        <span className={`rounded-md px-2 py-0.5 text-[10px] font-semibold capitalize ${row.transaction_type === 'receipt' ? 'bg-[#059669]/10 text-[#059669]' : 'bg-[#E9A23B]/15 text-[#B7791F]'}`}>
                          {row.transaction_type === 'receipt' ? t('receipt') : t('payment')}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-right font-semibold tabular-nums text-[#1E1B4B]">{money(row.amount)}</td>
                      <td className="px-4 py-2.5 text-[#64748B]">{row.narration || '—'}</td>
                      <td className="px-4 py-2.5 text-right">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => printRow(row)}
                            title={t('view')}
                            aria-label={t('view')}
                            className="rounded-lg border border-[#EDE9FE] p-1.5 text-[#6D28D9] hover:bg-[#EDE9FE]"
                          >
                            <EyeIcon className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => printRow(row)}
                            title={t('print')}
                            aria-label={t('print')}
                            className="rounded-lg border border-[#EDE9FE] p-1.5 text-[#64748B] hover:bg-[#EDE9FE] hover:text-[#6D28D9]"
                          >
                            <PrinterIcon className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(row)}
                            title={t('delete')}
                            aria-label={t('delete')}
                            className="rounded-lg border border-[#EDE9FE] p-1.5 text-[#E11D48] hover:bg-[#E11D48]/10"
                          >
                            <TrashIcon className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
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

      <ReceiptModal receipt={receipt} onClose={() => setReceipt(null)} />
    </div>
  );
}
