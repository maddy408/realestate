import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import AppHeader from '../components/AppHeader';
import { PrinterIcon } from '../components/Icons';
import ReceiptModal from '../components/ReceiptModal';
import { banksApi } from '../api/banksApi';
import { collectionsApi, financeApi } from '../api/financeApi';
import { apiErrorMessage } from '../api/client';
import { useT } from '../support/i18n';

function money(v) {
  return `₹${Number(v).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`;
}

const LOAN_TYPE_LABELS = { document: 'Document', gold: 'Gold Loan', interest: 'Interest Loan' };

export default function FinanceDetailPage() {
  const t = useT();
  const navigate = useNavigate();
  const { id } = useParams();
  const [financeDoc, setDocument] = useState(null);
  const [collections, setCollections] = useState([]);
  const [banks, setBanks] = useState([]);
  const [receipt, setReceipt] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState(() => ({
    collection_date: new Date().toISOString().slice(0, 10), principal_collected: '0', profit_collected: '0',
    payment_method: 'cash', bank_account_id: '', cheque_number: '', cheque_date: '', narration: '',
  }));
  const [error, setError] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  function reload() {
    financeApi.get(id).then(setDocument);
    collectionsApi.listForFinance(id).then(setCollections);
  }

  useEffect(() => {
    reload();
    banksApi.listActive().then(setBanks).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  async function handleRecord(e) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const payload = { ...form, finance_document_id: id, bank_account_id: form.payment_method === 'cash' ? null : form.bank_account_id || null };
      await collectionsApi.record(payload);
      setShowForm(false);
      setForm((f) => ({ ...f, principal_collected: '0', profit_collected: '0', narration: '' }));
      reload();
    } catch (err) {
      setError(apiErrorMessage(err, 'Could not record the collection.'));
    } finally {
      setSubmitting(false);
    }
  }

  if (!financeDoc) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-[#F5F3FF] via-[#F8FAFC] to-[#EEF2FF]">
        <AppHeader />
        <p className="p-8 text-sm text-[#64748B]">{t('loading')}</p>
      </div>
    );
  }

  const principalOutstanding = Number(financeDoc.principal_amount) - Number(financeDoc.principal_collected);
  const profitOutstanding = Number(financeDoc.profit_amount) - Number(financeDoc.profit_collected);

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#F5F3FF] via-[#F8FAFC] to-[#EEF2FF]">
      <AppHeader />
      <main className="mx-auto w-full max-w-6xl space-y-4 px-4 py-6 sm:px-6">
        {/* Top Back Bar + View-Only Loan Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#1B2A4A] bg-[#4C1D95] px-5 py-4 text-white shadow-card">
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => (window.history.length > 1 ? navigate(-1) : navigate('/finance'))}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/20 bg-[#1B2A4A] px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#243761]"
            >
              &larr; {t('back')}
            </button>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="font-mono text-lg font-bold tracking-tight text-white">
                  {financeDoc.document_number}
                </h1>
                <span className="text-sm font-medium text-slate-300">&middot; {financeDoc.customer_name}</span>
              </div>
              <p className="mt-0.5 text-xs text-slate-300">
                {t('startDate')}: {financeDoc.start_date || '—'} &middot; {t('dueDate')}: {financeDoc.due_date || '—'}
                {financeDoc.daily_interest_amount ? ` · Daily Interest: ${money(financeDoc.daily_interest_amount)}` : ''}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-md bg-[#1B2A4A] px-2.5 py-1 text-xs font-semibold text-blue-200">
              {LOAN_TYPE_LABELS[financeDoc.loan_type] || financeDoc.loan_type}
            </span>
            <span className={`rounded-md px-2.5 py-1 text-xs font-semibold uppercase ${financeDoc.status === 'closed' ? 'bg-slate-600 text-white' : 'bg-[#059669] text-white'}`}>
              {financeDoc.status}
            </span>
            {financeDoc.is_overdue && (
              <span className="rounded-md bg-[#E11D48] px-2.5 py-1 text-xs font-semibold text-white">
                Overdue {financeDoc.overdue_days}d
              </span>
            )}
          </div>
        </div>

        {/* Loan Metadata Details (View-Only) */}
        <div className="rounded-xl border border-[#EDE9FE] bg-white p-5 shadow-card">
          <div className="grid grid-cols-2 gap-4 text-xs sm:grid-cols-4">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wider text-[#64748B]">{t('profitType')}</p>
              <p className="mt-1 font-semibold capitalize text-[#1E1B4B]">{financeDoc.profit_type || '—'}</p>
            </div>
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wider text-[#64748B]">{t('paymentMethod')}</p>
              <p className="mt-1 font-semibold uppercase text-[#1E1B4B]">{financeDoc.payment_method || '—'}</p>
            </div>
            {financeDoc.loan_type === 'document' && (
              <>
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-[#64748B]">{t('pattaNo')}</p>
                  <p className="mt-1 font-semibold text-[#1E1B4B]">{financeDoc.patta_number || '—'}</p>
                </div>
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-[#64748B]">{t('surveyNo')}</p>
                  <p className="mt-1 font-semibold text-[#1E1B4B]">{financeDoc.survey_number || '—'}</p>
                </div>
              </>
            )}
            {financeDoc.loan_type === 'gold' && (
              <>
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-[#64748B]">{t('goldItemDesc')}</p>
                  <p className="mt-1 font-semibold text-[#1E1B4B]">{financeDoc.gold_item_description || '—'}</p>
                </div>
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-[#64748B]">{t('goldWeight')} / {t('goldPurity')}</p>
                  <p className="mt-1 font-semibold text-[#1E1B4B]">{financeDoc.gold_weight_grams || '—'}g &middot; {financeDoc.gold_purity || '—'}</p>
                </div>
              </>
            )}
            {(financeDoc.narration || financeDoc.remarks) && (
              <div className="col-span-2 border-t border-[#EDE9FE] pt-3 sm:col-span-4">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-[#64748B]">{t('narration')} / {t('remarks')}</p>
                <p className="mt-1 text-[#1E1B4B]">{[financeDoc.narration, financeDoc.remarks].filter(Boolean).join(' · ')}</p>
              </div>
            )}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <Stat label={t('principal')} value={money(financeDoc.principal_amount)} />
          <Stat label={`${t('principal')} ${t('outstanding')}`} value={money(principalOutstanding)} />
          <Stat label={t('profit')} value={money(financeDoc.profit_amount)} />
          <Stat label={`${t('profit')} ${t('outstanding')}`} value={money(profitOutstanding)} />
        </div>

        <div className="mt-6">
          <button
            onClick={() => setShowForm(true)}
            disabled={principalOutstanding <= 0 && profitOutstanding <= 0}
            className="rounded-lg bg-gradient-to-r from-[#6D28D9] to-[#7C3AED] px-4 py-2 text-sm font-semibold text-white shadow-sm transition-colors hover:from-[#5B21B6] hover:to-[#6D28D9] disabled:opacity-40"
          >
            {t('recordCollection')}
          </button>
          {principalOutstanding <= 0 && profitOutstanding <= 0 && <span className="ml-3 text-sm text-green-700">Fully settled</span>}
        </div>

        {showForm && (
          <form onSubmit={handleRecord} className="mt-4 rounded-2xl border border-slate-200/80 bg-white p-6 shadow-card">
            <h2 className="text-sm font-semibold text-slate-900">Record a collection</h2>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <Field label="Collection date" type="date" value={form.collection_date} onChange={(v) => setForm((f) => ({ ...f, collection_date: v }))} required />
              <Field label="Principal collected" value={form.principal_collected} onChange={(v) => setForm((f) => ({ ...f, principal_collected: v }))} />
              <Field label="Profit collected" value={form.profit_collected} onChange={(v) => setForm((f) => ({ ...f, profit_collected: v }))} />
              <div>
                <label className="block text-xs font-medium uppercase tracking-wide text-slate-400">Payment method</label>
                <select value={form.payment_method} onChange={(e) => setForm((f) => ({ ...f, payment_method: e.target.value }))} className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 text-sm rounded-lg">
                  {['cash', 'bank', 'upi', 'cheque'].map((m) => <option key={m} value={m}>{m}</option>)}
                </select>
              </div>
              {form.payment_method !== 'cash' && (
                <div>
                  <label className="block text-xs font-medium uppercase tracking-wide text-slate-400">Bank account</label>
                  <select value={form.bank_account_id} onChange={(e) => setForm((f) => ({ ...f, bank_account_id: e.target.value }))} required className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 text-sm rounded-lg">
                    <option value="" disabled>Select a bank account…</option>
                    {banks.map((b) => <option key={b.id} value={b.id}>{b.account_name}</option>)}
                  </select>
                </div>
              )}
              <Field label="Narration (optional)" value={form.narration} onChange={(v) => setForm((f) => ({ ...f, narration: v }))} />
            </div>
            {error && <p className="mt-3 text-sm text-red-600">{error}</p>}
            <div className="mt-4 flex gap-2">
              <button type="submit" disabled={submitting} className="rounded-lg bg-gradient-to-r from-[#6D28D9] to-[#7C3AED] px-4 py-2 text-sm font-semibold text-white shadow-sm transition-colors hover:from-[#5B21B6] hover:to-[#6D28D9] disabled:opacity-50">
                {submitting ? t('saving') : t('submit')}
              </button>
              <button type="button" onClick={() => setShowForm(false)} className="rounded-md px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100">Cancel</button>
            </div>
          </form>
        )}

        <div className="mt-6 overflow-x-auto rounded-2xl border border-slate-200/80 bg-white shadow-card">
          <table className="w-full text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-400">
              <tr>
                <th className="px-4 py-2">Date</th>
                <th className="px-4 py-2">Principal</th>
                <th className="px-4 py-2">Profit</th>
                <th className="px-4 py-2">Method</th>
                <th className="px-4 py-2">Narration</th>
                <th className="px-4 py-2 text-right">Print</th>
              </tr>
            </thead>
            <tbody>
              {collections.length === 0 && <tr><td colSpan={6} className="px-4 py-6 text-center text-slate-400">No collections recorded yet.</td></tr>}
              {collections.map((c) => (
                <tr key={c.id} className="border-b border-[#EDE9FE] last:border-0 hover:bg-[#EDE9FE]/40">
                  <td className="px-4 py-2 text-slate-600">{c.collection_date}</td>
                  <td className="px-4 py-2 text-slate-900 tabular-nums">{money(c.principal_collected)}</td>
                  <td className="px-4 py-2 text-slate-900 tabular-nums">{money(c.profit_collected)}</td>
                  <td className="px-4 py-2 capitalize text-slate-600">{c.payment_method}</td>
                  <td className="px-4 py-2 text-slate-500">{c.narration || '—'}</td>
                  <td className="px-4 py-2 text-right">
                    <button
                      type="button"
                      onClick={() =>
                        setReceipt({
                          title: 'Collection Receipt',
                          rows: [
                            ['Receipt ID', c.id?.slice(0, 8).toUpperCase()],
                            ['Date', c.collection_date],
                            ['Loan No', financeDoc.document_number],
                            ['Customer', financeDoc.customer_name],
                            ['Distributed Amt', money(financeDoc.principal_amount)],
                            ['Principal Paid', money(c.principal_collected)],
                            ['Profit Paid', money(c.profit_collected)],
                            ['Method', (c.payment_method ?? 'cash').toUpperCase()],
                            ['Narration', c.narration || '—'],
                          ],
                          totalLabel: 'Total Collected',
                          total: money(Number(c.principal_collected || 0) + Number(c.profit_collected || 0)),
                        })
                      }
                      title="Print Receipt"
                      className="rounded-lg border border-[#EDE9FE] p-1.5 text-[#64748B] hover:bg-[#EDE9FE] hover:text-[#6D28D9]"
                    >
                      <PrinterIcon className="h-3.5 w-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </main>
      <ReceiptModal receipt={receipt} onClose={() => setReceipt(null)} />
    </div>
  );
}

function Stat({ label, value }) {
  return (
    <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-card">
      <p className="text-xs uppercase tracking-wide text-slate-400">{label}</p>
      <p className="mt-1 text-lg font-semibold text-slate-900">{value}</p>
    </div>
  );
}

function Field({ label, value, onChange, required, type = 'text' }) {
  return (
    <div>
      <label className="block text-xs font-medium uppercase tracking-wide text-slate-400">{label}</label>
      <input type={type} value={value} onChange={(e) => onChange(e.target.value)} required={required} className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 text-sm rounded-lg" />
    </div>
  );
}
