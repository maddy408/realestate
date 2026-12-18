import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import AppHeader from '../components/AppHeader';
import { EditIcon, EyeIcon, TrashIcon } from '../components/Icons';
import Pagination, { usePagination } from '../components/Pagination';
import { customersApi } from '../api/customersApi';
import { banksApi } from '../api/banksApi';
import { financeApi } from '../api/financeApi';
import { apiErrorMessage } from '../api/client';
import { useT } from '../support/i18n';

const BLANK = {
  customer_id: '', loan_type: 'document', patta_number: '', survey_number: '',
  gold_item_description: '', gold_weight_grams: '', gold_purity: '',
  principal_amount: '', profit_amount: '0', daily_interest_amount: '',
  profit_type: 'daily', start_date: new Date().toISOString().slice(0, 10),
  due_date_mode: 'custom', due_date: '', tenure_days: '',
  payment_method: 'cash', bank_account_id: '', cheque_number: '', cheque_date: '', narration: '', remarks: '',
};

const LOAN_TYPE_LABELS = { document: 'Document', gold: 'Gold Loan', interest: 'Interest Loan' };

function money(v) {
  return `₹${Number(v || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`;
}

function addDays(dateStr, days) {
  const n = Number(days);
  if (!dateStr || !n || n <= 0) return null;
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return null;
  d.setDate(d.getDate() + n);
  return d.toISOString().slice(0, 10);
}

export default function FinancePage() {
  const t = useT();
  const [searchParams] = useSearchParams();
  const [documents, setDocuments] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [banks, setBanks] = useState([]);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [editingId, setEditingId] = useState(null);
  const [editingLockedAmounts, setEditingLockedAmounts] = useState(false);
  const [form, setForm] = useState(BLANK);
  const [error, setError] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  function load(q) {
    setLoading(true);
    financeApi.search(q).then(setDocuments).catch((err) => setError(apiErrorMessage(err))).finally(() => setLoading(false));
  }

  const didMountSearch = useRef(false);
  const skipNextDebounce = useRef(false);

  useEffect(() => {
    const customerId = searchParams.get('customer');
    customersApi.search(undefined).then((list) => {
      const activeList = list.filter((c) => c.status === 'active');
      setCustomers(activeList);
      if (customerId) {
        const match = activeList.find((c) => c.id === customerId);
        if (match) {
          skipNextDebounce.current = true;
          load(match.name);
          setQuery(match.name);
          setForm((f) => ({ ...f, customer_id: customerId }));
          return;
        }
      }
      setForm((f) => ({ ...f, customer_id: f.customer_id || activeList[0]?.id || '' }));
      load(undefined);
    });
    banksApi.listActive().then(setBanks).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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
      load(query.trim() || undefined);
    }, 300);
    return () => clearTimeout(timer);
  }, [query]);

  const paged = usePagination(documents, page, pageSize);

  function startEdit(doc) {
    setEditingId(doc.id);
    const collected = Number(doc.principal_collected || 0) + Number(doc.profit_collected || 0);
    setEditingLockedAmounts(collected > 0);
    setForm({
      ...BLANK,
      customer_id: doc.customer_id ?? '',
      loan_type: doc.loan_type ?? 'document',
      patta_number: doc.patta_number ?? '',
      survey_number: doc.survey_number ?? '',
      gold_item_description: doc.gold_item_description ?? '',
      gold_weight_grams: doc.gold_weight_grams ?? '',
      gold_purity: doc.gold_purity ?? '',
      principal_amount: doc.principal_amount ?? '',
      profit_amount: doc.profit_amount ?? '0',
      daily_interest_amount: doc.daily_interest_amount ?? '',
      profit_type: doc.profit_type ?? 'daily',
      start_date: doc.start_date ?? new Date().toISOString().slice(0, 10),
      due_date_mode: doc.due_date ? 'custom' : 'none',
      due_date: doc.due_date ?? '',
      tenure_days: '',
      payment_method: doc.payment_method ?? 'cash',
      bank_account_id: doc.bank_account_id ?? '',
      narration: doc.narration ?? '',
      remarks: doc.remarks ?? '',
    });
    setError(null);
  }

  function cancelEdit() {
    setEditingId(null);
    setEditingLockedAmounts(false);
    setForm((f) => ({ ...BLANK, customer_id: customers[0]?.id || f.customer_id || '' }));
    setError(null);
  }

  async function handleCreate(e) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const payload = {
        ...form,
        bank_account_id: form.payment_method === 'cash' ? null : form.bank_account_id || null,
        due_date: form.due_date_mode === 'custom' ? form.due_date : null,
        tenure_days: form.due_date_mode === 'auto' ? form.tenure_days : null,
      };
      delete payload.due_date_mode;
      if (editingId) {
        await financeApi.update(editingId, payload);
        setEditingId(null);
      } else {
        await financeApi.create(payload);
      }
      setForm((f) => ({ ...BLANK, customer_id: f.customer_id || customers[0]?.id || '' }));
      load(query || undefined);
    } catch (err) {
      setError(apiErrorMessage(err, 'Could not save the finance document.'));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete(doc) {
    const collected = Number(doc.principal_collected || 0) + Number(doc.profit_collected || 0);
    if (collected > 0) {
      setError('Cannot delete this loan because collection has already started or an amount has already been collected.');
      return;
    }
    if (!window.confirm(`Delete loan ${doc.document_number}?`)) return;
    setError(null);
    try {
      await financeApi.delete(doc.id);
      load(query || undefined);
    } catch (err) {
      setError(apiErrorMessage(err, 'Could not delete loan.'));
    }
  }

  const activeLoans = documents.filter((d) => d.status !== 'closed').length;
  const closedLoans = documents.length - activeLoans;
  const totalOut = documents.reduce((s, d) => s + Number(d.total_outstanding || 0), 0);

  return (
    <div className="flex min-h-screen flex-col bg-gradient-to-br from-[#F5F3FF] via-[#F8FAFC] to-[#EEF2FF] lg:h-screen lg:overflow-hidden">
      <AppHeader />

      <div className="flex flex-1 flex-col gap-3 p-4 lg:min-h-0 lg:overflow-hidden">
        {/* Finance Summary Strip */}
        <div className="grid shrink-0 grid-cols-2 gap-3 lg:grid-cols-4">
          <div className="rounded-2xl border border-[#EDE9FE] border-t-4 border-t-[#6D28D9] bg-white px-4 py-3.5 shadow-card transition-shadow hover:shadow-card-hover">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">{t('financeDocuments')}</p>
            <p className="mt-1 text-xl font-bold tabular-nums text-[#4C1D95]">{documents.length}</p>
          </div>
          <div className="rounded-2xl border border-[#EDE9FE] border-t-4 border-t-[#7C3AED] bg-white px-4 py-3.5 shadow-card transition-shadow hover:shadow-card-hover">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">{t('active')}</p>
            <p className="mt-1 text-xl font-bold tabular-nums text-[#6D28D9]">{activeLoans}</p>
          </div>
          <div className="rounded-2xl border border-[#EDE9FE] border-t-4 border-t-[#059669] bg-white px-4 py-3.5 shadow-card transition-shadow hover:shadow-card-hover">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">{t('closed')}</p>
            <p className="mt-1 text-xl font-bold tabular-nums text-[#059669]">{closedLoans}</p>
          </div>
          <div className="rounded-2xl border border-[#EDE9FE] border-t-4 border-t-[#E11D48] bg-white px-4 py-3.5 shadow-card transition-shadow hover:shadow-card-hover">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">{t('totalOutstanding')}</p>
            <p className="mt-1 text-xl font-bold tabular-nums text-[#E11D48]">{money(totalOut)}</p>
          </div>
        </div>

        <main className="flex flex-1 flex-col gap-4 lg:min-h-0 lg:flex-row lg:overflow-hidden">
          {/* LEFT: Finance Form with internal scroll + pinned Save button */}
          <section className="flex w-full shrink-0 flex-col overflow-hidden rounded-2xl border border-[#EDE9FE] bg-white shadow-card lg:h-full lg:w-[380px]">
            <div className="flex shrink-0 items-center justify-between border-b border-[#EDE9FE] px-4 py-3">
              <h1 className="text-sm font-bold text-[#1E1B4B]">
                {editingId ? t('editFinance') : t('newFinance')}
              </h1>
              {editingId && (
                <button type="button" onClick={cancelEdit} className="text-[11px] font-semibold text-[#6D28D9] hover:underline">
                  + {t('newLoan')}
                </button>
              )}
            </div>

            <div className="flex-1 overflow-y-auto px-4 py-3">
              <form id="finance-form" onSubmit={handleCreate} className="space-y-2.5 text-xs">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500">Customer *</label>
                  <select
                    value={form.customer_id}
                    onChange={(e) => setForm((f) => ({ ...f, customer_id: e.target.value }))}
                    required
                    className="mt-1 w-full rounded-lg border border-slate-200 px-2 py-1.5 text-xs"
                  >
                    <option value="" disabled>Select…</option>
                    {customers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500">Loan Type</label>
                  <select
                    value={form.loan_type}
                    onChange={(e) => setForm((f) => ({ ...f, loan_type: e.target.value }))}
                    className="mt-1 w-full rounded-lg border border-slate-200 px-2 py-1.5 text-xs"
                  >
                    {Object.entries(LOAN_TYPE_LABELS).map(([v, label]) => <option key={v} value={v}>{label}</option>)}
                  </select>
                </div>
              </div>

              {form.loan_type === 'document' && (
                <div className="grid grid-cols-2 gap-2">
                  <Field label="Patta No" value={form.patta_number} onChange={(v) => setForm((f) => ({ ...f, patta_number: v }))} />
                  <Field label="Survey No" value={form.survey_number} onChange={(v) => setForm((f) => ({ ...f, survey_number: v }))} />
                </div>
              )}

              {form.loan_type === 'gold' && (
                <div className="grid grid-cols-3 gap-2">
                  <Field label="Gold Item *" value={form.gold_item_description} onChange={(v) => setForm((f) => ({ ...f, gold_item_description: v }))} required />
                  <Field label="Weight (g) *" type="number" step="0.01" min="0" value={form.gold_weight_grams} onChange={(v) => setForm((f) => ({ ...f, gold_weight_grams: v }))} required />
                  <Field label="Purity (K)" type="number" step="0.01" min="0" value={form.gold_purity} onChange={(v) => setForm((f) => ({ ...f, gold_purity: v }))} />
                </div>
              )}

              <div className="grid grid-cols-2 gap-2">
                <Field label={editingLockedAmounts ? 'Principal (Locked)' : 'Principal *'} type="number" step="0.01" min="0" disabled={editingLockedAmounts} value={form.principal_amount} onChange={(v) => setForm((f) => ({ ...f, principal_amount: v }))} required />
                <Field label={editingLockedAmounts ? 'Profit (Locked)' : 'Profit'} type="number" step="0.01" min="0" disabled={editingLockedAmounts} value={form.profit_amount} onChange={(v) => setForm((f) => ({ ...f, profit_amount: v }))} />
              </div>

              <Field
                label="Daily Interest Amount"
                type="number"
                step="0.01"
                min="0"
                placeholder="300"
                disabled={editingLockedAmounts}
                value={form.daily_interest_amount}
                onChange={(v) => setForm((f) => ({ ...f, daily_interest_amount: v }))}
              />

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500">Profit Type</label>
                  <select
                    value={form.profit_type}
                    onChange={(e) => setForm((f) => ({ ...f, profit_type: e.target.value }))}
                    className="mt-1 w-full rounded-lg border border-slate-200 px-2 py-1.5 text-xs"
                  >
                    {['daily', 'monthly', 'yearly', 'fixed', 'manual'].map((t) => <option key={t} value={t}>{t}</option>)}
                  </select>
                </div>
                <Field label="Start Date *" type="date" value={form.start_date} onChange={(v) => setForm((f) => ({ ...f, start_date: v }))} required />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500">Due Schedule</label>
                  <select
                    value={form.due_date_mode}
                    onChange={(e) => setForm((f) => ({ ...f, due_date_mode: e.target.value }))}
                    className="mt-1 w-full rounded-lg border border-slate-200 px-2 py-1.5 text-xs"
                  >
                    <option value="none">No Due Date</option>
                    <option value="auto">Auto Schedule (Days)</option>
                    <option value="custom">Custom Due Date</option>
                  </select>
                </div>
                {form.due_date_mode === 'auto' ? (
                  <div>
                    <Field label="Tenure Days *" value={form.tenure_days} onChange={(v) => setForm((f) => ({ ...f, tenure_days: v }))} required />
                    {addDays(form.start_date, form.tenure_days) && (
                      <p className="mt-0.5 text-[10px] font-medium text-[#6D28D9]">
                        Auto Due: {addDays(form.start_date, form.tenure_days)}
                      </p>
                    )}
                  </div>
                ) : form.due_date_mode === 'custom' ? (
                  <div>
                    <Field label="Custom Due Date *" type="date" value={form.due_date} onChange={(v) => setForm((f) => ({ ...f, due_date: v }))} required />
                    <p className="mt-0.5 text-[10px] text-slate-400">Assigned custom schedule</p>
                  </div>
                ) : (
                  <div>
                    <label className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500">Method</label>
                    <select
                      value={form.payment_method}
                      onChange={(e) => setForm((f) => ({ ...f, payment_method: e.target.value }))}
                      className="mt-1 w-full rounded-lg border border-slate-200 px-2 py-1.5 text-xs"
                    >
                      {['cash', 'bank', 'cheque', 'upi'].map((m) => <option key={m} value={m}>{m}</option>)}
                    </select>
                  </div>
                )}
              </div>

              {form.due_date_mode !== 'none' && (
                <div>
                  <label className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500">Payment Method</label>
                  <select
                    value={form.payment_method}
                    onChange={(e) => setForm((f) => ({ ...f, payment_method: e.target.value }))}
                    className="mt-1 w-full rounded-lg border border-slate-200 px-2 py-1.5 text-xs"
                  >
                    {['cash', 'bank', 'cheque', 'upi'].map((m) => <option key={m} value={m}>{m}</option>)}
                  </select>
                </div>
              )}

              {form.payment_method !== 'cash' && (
                <div>
                  <label className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500">Bank Account *</label>
                  <select
                    value={form.bank_account_id}
                    onChange={(e) => setForm((f) => ({ ...f, bank_account_id: e.target.value }))}
                    required
                    className="mt-1 w-full rounded-lg border border-slate-200 px-2 py-1.5 text-xs"
                  >
                    <option value="" disabled>Select bank…</option>
                    {banks.map((b) => <option key={b.id} value={b.id}>{b.account_name}</option>)}
                  </select>
                </div>
              )}

              <Field label="Narration" value={form.narration} onChange={(v) => setForm((f) => ({ ...f, narration: v }))} />
              </form>

              {error && <p className="mt-2.5 rounded-lg border border-[#DC4545]/30 bg-[#E11D48]/10 px-2.5 py-1.5 text-xs text-[#E11D48]">{error}</p>}
            </div>

            <div className="shrink-0 border-t border-[#EDE9FE] bg-gradient-to-br from-[#F5F3FF] via-[#F8FAFC] to-[#EEF2FF] px-4 py-3">
              <button
                type="submit"
                form="finance-form"
                disabled={submitting}
                className="w-full rounded-lg bg-gradient-to-r from-[#6D28D9] to-[#7C3AED] px-4 py-2 text-xs font-semibold text-white shadow-sm transition-colors hover:from-[#5B21B6] hover:to-[#6D28D9] disabled:opacity-50"
              >
                {submitting ? t('saving') : editingId ? t('updateCustomer').replace('Customer', 'Loan') : t('save')}
              </button>
            </div>
          </section>

        {/* RIGHT: Scrollable Table + Pagination */}
        <section className="flex min-w-0 flex-1 flex-col overflow-hidden rounded-2xl border border-[#EDE9FE] bg-white shadow-card">
          <div className="flex shrink-0 items-center justify-between gap-3 border-b border-[#EDE9FE] px-4 py-3">
            <h2 className="text-sm font-bold text-[#1E1B4B]">{t('financeDocuments')} ({documents.length})</h2>
          </div>

          <div className="flex-1 overflow-auto">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 z-10 border-b border-[#EDE9FE] bg-[#F5F3FF] text-[11px] font-bold uppercase tracking-wider text-[#1E1B4B]">
                <tr>
                  <th className="px-4 py-2.5">{t('loanNo')}</th>
                  <th className="px-4 py-2.5">{t('customer')}</th>
                  <th className="px-4 py-2.5">{t('loanType')}</th>
                  <th className="px-4 py-2.5 text-right">{t('principal')}</th>
                  <th className="px-4 py-2.5 text-right">{t('profit')}</th>
                  <th className="px-4 py-2.5 text-right">{t('outstanding')}</th>
                  <th className="px-4 py-2.5">{t('dueDate')}</th>
                  <th className="px-4 py-2.5">{t('status')}</th>
                  <th className="px-4 py-2.5 text-right">{t('actions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {loading && <tr><td colSpan={9} className="px-4 py-8 text-center text-[#64748B]">{t('loading')}</td></tr>}
                {!loading && paged.pageItems.length === 0 && <tr><td colSpan={9} className="px-4 py-8 text-center text-[#64748B]">{t('noRecords')}</td></tr>}
                {!loading && paged.pageItems.map((d) => (
                  <tr key={d.id} className="transition-colors hover:bg-[#EDE9FE]/50">
                    <td className="px-4 py-2.5 font-mono font-semibold text-[#6D28D9]">{d.document_number}</td>
                    <td className="px-4 py-2.5 font-semibold text-[#1E1B4B]">{d.customer_name}</td>
                    <td className="px-4 py-2.5">
                      <span className="rounded-md bg-gradient-to-br from-[#F5F3FF] via-[#F8FAFC] to-[#EEF2FF] px-2 py-0.5 text-[10px] font-semibold capitalize text-[#1E1B4B]">
                        {LOAN_TYPE_LABELS[d.loan_type] ?? d.loan_type}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-right tabular-nums text-[#1E1B4B]">{money(d.principal_amount)}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums text-[#059669]">{money(d.profit_amount)}</td>
                    <td className="px-4 py-2.5 text-right font-semibold tabular-nums text-[#E11D48]">{money(d.total_outstanding)}</td>
                    <td className="px-4 py-2.5 text-[#64748B]">{d.due_date || '—'}</td>
                    <td className="px-4 py-2.5">
                      <span className={`rounded-md px-2 py-0.5 text-[10px] font-semibold uppercase ${d.status === 'closed' ? 'bg-slate-200 text-[#1E1B4B]' : Number(d.total_outstanding || 0) <= 0 ? 'bg-[#059669]/10 text-[#059669]' : 'bg-[#EDE9FE] text-[#6D28D9]'}`}>
                        {d.status === 'closed' ? t('closed') : Number(d.total_outstanding || 0) <= 0 ? t('closed') : t('active')}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <div className="flex items-center justify-end gap-1">
                        <Link
                          to={`/finance/${d.id}`}
                          title={t('view')}
                          aria-label={t('view')}
                          className="inline-flex rounded-lg border border-[#EDE9FE] p-1.5 text-[#6D28D9] hover:bg-[#EDE9FE]"
                        >
                          <EyeIcon className="h-3.5 w-3.5" />
                        </Link>
                        <button
                          type="button"
                          onClick={() => startEdit(d)}
                          title={t('edit')}
                          aria-label={t('edit')}
                          className="inline-flex rounded-lg border border-[#EDE9FE] p-1.5 text-[#1E1B4B] hover:bg-gradient-to-br from-[#F5F3FF] via-[#F8FAFC] to-[#EEF2FF]"
                        >
                          <EditIcon className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(d)}
                          title={t('delete')}
                          aria-label={t('delete')}
                          className="inline-flex rounded-lg border border-[#EDE9FE] p-1.5 text-[#E11D48] hover:bg-[#E11D48]/10"
                        >
                          <TrashIcon className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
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
      </div>
    </div>
  );
}

function Field({ label, value, onChange, type = 'text', required, step, min, disabled, placeholder }) {
  return (
    <div>
      <label className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500">{label}</label>
      <input
        type={type}
        step={step}
        min={min}
        disabled={disabled}
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        required={required}
        className="mt-1 w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs disabled:bg-slate-100 disabled:text-slate-500"
      />
    </div>
  );
}
