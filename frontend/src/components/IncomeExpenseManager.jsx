import { useEffect, useState } from 'react';
import AppHeader from './AppHeader';
import { EditIcon, EyeIcon, PowerIcon, PrinterIcon, TrashIcon } from './Icons';
import Pagination, { usePagination } from './Pagination';
import ReceiptModal from './ReceiptModal';
import { banksApi } from '../api/banksApi';
import { apiErrorMessage } from '../api/client';
import { useT } from '../support/i18n';

function money(v) {
  return `₹${Number(v || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`;
}

const BLANK_ENTRY = {
  category_id: '',
  entry_date: new Date().toISOString().slice(0, 10),
  amount: '',
  payment_method: 'cash',
  bank_account_id: '',
  bill_number: '',
  receipt_number: '',
  narration: '',
};

export default function IncomeExpenseManager({ kind, api, title }) {
  const t = useT();
  const [entries, setEntries] = useState([]);
  const [categories, setCategories] = useState([]);
  const [banks, setBanks] = useState([]);
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [methodFilter, setMethodFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('entry'); // 'entry' | 'category'
  const [entryForm, setEntryForm] = useState(() => ({ ...BLANK_ENTRY }));
  const [editingCategoryId, setEditingCategoryId] = useState(null);
  const [categoryForm, setCategoryForm] = useState({ name: '', status: 'active' });
  const [error, setError] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [receipt, setReceipt] = useState(null);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  function loadCategories() {
    return api.listCategories().then((list) => {
      setCategories(list);
      const firstActive = list.find((c) => c.status !== 'inactive');
      setEntryForm((f) => {
        const currentStillActive = list.some((c) => c.id === f.category_id && c.status !== 'inactive');
        return { ...f, category_id: currentStillActive ? f.category_id : (firstActive?.id || '') };
      });
    });
  }

  function load(from, to, categoryId) {
    setLoading(true);
    api.search(from || undefined, to || undefined, categoryId || undefined)
      .then(setEntries)
      .catch((err) => setError(apiErrorMessage(err)))
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    load(undefined, undefined, undefined);
    loadCategories().catch(() => {});
    banksApi.listActive().then(setBanks).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const activeCategories = categories.filter((c) => c.status !== 'inactive');
  const filteredEntries = entries.filter(
    (e) => !methodFilter || (e.payment_method ?? '').toLowerCase() === methodFilter,
  );
  const paged = usePagination(filteredEntries, page, pageSize);

  function handleFilter(e) {
    e.preventDefault();
    setPage(1);
    load(dateFrom, dateTo, categoryFilter);
  }

  async function handleSaveCategory(e) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      if (editingCategoryId) {
        await api.updateCategory(editingCategoryId, {
          name: categoryForm.name,
          status: categoryForm.status,
        });
      } else {
        await api.createCategory(categoryForm.name, categoryForm.status);
      }
      setEditingCategoryId(null);
      setCategoryForm({ name: '', status: 'active' });
      await loadCategories();
    } catch (err) {
      setError(apiErrorMessage(err, 'Could not save the category.'));
    } finally {
      setSubmitting(false);
    }
  }

  function startEditCategory(cat) {
    setEditingCategoryId(cat.id);
    setCategoryForm({ name: cat.name ?? '', status: cat.status ?? 'active' });
    setError(null);
  }

  function cancelEditCategory() {
    setEditingCategoryId(null);
    setCategoryForm({ name: '', status: 'active' });
    setError(null);
  }

  async function handleToggleCategoryStatus(cat) {
    const nextStatus = cat.status === 'inactive' ? 'active' : 'inactive';
    setError(null);
    try {
      await api.setCategoryStatus(cat.id, nextStatus);
      await loadCategories();
    } catch (err) {
      setError(apiErrorMessage(err, 'Could not update category status.'));
    }
  }

  async function handleDeleteCategory(cat) {
    if (!window.confirm(`Delete category "${cat.name}"?`)) return;
    setError(null);
    try {
      await api.deleteCategory(cat.id);
      if (editingCategoryId === cat.id) cancelEditCategory();
      await loadCategories();
    } catch (err) {
      setError(apiErrorMessage(err, 'Could not delete category.'));
    }
  }

  async function handleCreateEntry(e) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const payload = { ...entryForm, bank_account_id: entryForm.payment_method === 'cash' ? null : entryForm.bank_account_id || null };
      await api.create(payload);
      const catName = categories.find((c) => c.id === entryForm.category_id)?.name ?? '—';
      setReceipt({
        title: kind === 'income' ? 'Income Receipt' : 'Expense Voucher',
        rows: [
          ['Date', entryForm.entry_date],
          ['Category', catName],
          ['Method', entryForm.payment_method.toUpperCase()],
          [kind === 'income' ? 'Receipt No' : 'Bill No', (kind === 'income' ? entryForm.receipt_number : entryForm.bill_number) || '—'],
          ['Narration', entryForm.narration || '—'],
        ],
        totalLabel: 'Amount',
        total: money(entryForm.amount),
      });
      setEntryForm((f) => ({ ...BLANK_ENTRY, category_id: f.category_id }));
      load(dateFrom, dateTo, categoryFilter);
    } catch (err) {
      setError(apiErrorMessage(err, 'Could not record the entry.'));
    } finally {
      setSubmitting(false);
    }
  }

  function printEntry(e) {
    setReceipt({
      title: kind === 'income' ? 'Income Receipt' : 'Expense Voucher',
      rows: [
        ['Voucher ID', e.id?.slice(0, 8).toUpperCase()],
        ['Date', e.entry_date],
        ['Category', e.category_name ?? '—'],
        ['Method', (e.payment_method ?? 'cash').toUpperCase()],
        [kind === 'income' ? 'Receipt No' : 'Bill No', (kind === 'income' ? e.receipt_number : e.bill_number) || '—'],
        ['Narration', e.narration || '—'],
      ],
      totalLabel: 'Amount',
      total: money(e.amount),
    });
  }

  async function handleDeleteEntry(e) {
    if (!window.confirm(`Delete this ${kind} entry?`)) return;
    try {
      await api.delete(e.id);
      load(dateFrom, dateTo, categoryFilter);
    } catch (err) {
      setError(apiErrorMessage(err, 'Could not delete entry.'));
    }
  }

  const total = entries.reduce((sum, e) => sum + Number(e.amount), 0);

  return (
    <div className="flex min-h-screen flex-col bg-gradient-to-br from-[#F5F3FF] via-[#F8FAFC] to-[#EEF2FF] lg:h-screen lg:overflow-hidden">
      <AppHeader />

      <div className="flex flex-1 flex-col gap-3 p-4 lg:min-h-0 lg:overflow-hidden">
        {/* Top Mode Tabs + Summary KPI Strip */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-3">
          <div className="inline-flex rounded-xl border border-[#EDE9FE] bg-white p-1 shadow-sm">
            <button
              type="button"
              onClick={() => { setActiveTab('entry'); setError(null); }}
              className={`rounded-lg px-4 py-1.5 text-xs font-semibold transition-colors ${activeTab === 'entry' ? 'bg-gradient-to-r from-[#6D28D9] to-[#7C3AED] text-white shadow-sm' : 'text-[#64748B] hover:text-[#1E1B4B]'}`}
            >
              {title}
            </button>
            <button
              type="button"
              onClick={() => { setActiveTab('category'); setError(null); }}
              className={`rounded-lg px-4 py-1.5 text-xs font-semibold transition-colors ${activeTab === 'category' ? 'bg-gradient-to-r from-[#6D28D9] to-[#7C3AED] text-white shadow-sm' : 'text-[#64748B] hover:text-[#1E1B4B]'}`}
            >
              {t('categories')}
            </button>
          </div>

          <div className="grid flex-1 grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-2xl border border-[#EDE9FE] border-t-4 border-t-[#6D28D9] bg-white px-4 py-2.5 shadow-card">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">{title}</p>
              <p className="mt-0.5 text-lg font-bold tabular-nums text-[#4C1D95]">{filteredEntries.length}</p>
            </div>
            <div className={`rounded-2xl border border-[#EDE9FE] border-t-4 ${kind === 'income' ? 'border-t-[#059669]' : 'border-t-[#E11D48]'} bg-white px-4 py-2.5 shadow-card`}>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">{t('total')}</p>
              <p className={`mt-0.5 text-lg font-bold tabular-nums ${kind === 'income' ? 'text-[#059669]' : 'text-[#E11D48]'}`}>{money(total)}</p>
            </div>
            <div className="rounded-2xl border border-[#EDE9FE] border-t-4 border-t-[#7C3AED] bg-white px-4 py-2.5 shadow-card">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">{t('categories')}</p>
              <p className="mt-0.5 text-lg font-bold tabular-nums text-[#6D28D9]">{activeCategories.length} / {categories.length}</p>
            </div>
          </div>
        </div>

        {activeTab === 'entry' ? (
        <main className="flex flex-1 flex-col gap-4 lg:min-h-0 lg:flex-row lg:overflow-hidden">
          {/* LEFT: Entry Form ONLY */}
          <section className="flex w-full shrink-0 flex-col justify-between overflow-hidden rounded-2xl border border-[#EDE9FE] bg-white p-4 shadow-card lg:w-[350px]">
            <div>
              <h2 className="-mx-4 -mt-4 mb-3 bg-gradient-to-r from-[#5B21B6] via-[#6D28D9] to-[#7C3AED] px-4 py-3 text-sm font-bold text-white">+ {title}</h2>

              <form id="ie-entry-form" onSubmit={handleCreateEntry} className="mt-3 space-y-2.5 text-xs">
                <div>
                  <label className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500">{t('category')} *</label>
                  <select
                    value={entryForm.category_id}
                    onChange={(e) => setEntryForm((f) => ({ ...f, category_id: e.target.value }))}
                    required
                    className="mt-1 w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
                  >
                    <option value="" disabled>Select category…</option>
                    {activeCategories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <Field label="Date *" type="date" value={entryForm.entry_date} onChange={(v) => setEntryForm((f) => ({ ...f, entry_date: v }))} required />
                  <Field label="Amount *" value={entryForm.amount} onChange={(v) => setEntryForm((f) => ({ ...f, amount: v }))} required />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500">Method</label>
                    <select
                      value={entryForm.payment_method}
                      onChange={(e) => setEntryForm((f) => ({ ...f, payment_method: e.target.value }))}
                      className="mt-1 w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
                    >
                      {['cash', 'bank', 'upi', 'cheque'].map((m) => <option key={m} value={m}>{m}</option>)}
                    </select>
                  </div>
                  <Field
                    label={kind === 'income' ? 'Receipt No' : 'Bill No'}
                    value={kind === 'income' ? entryForm.receipt_number : entryForm.bill_number}
                    onChange={(v) => setEntryForm((f) => ({ ...f, [kind === 'income' ? 'receipt_number' : 'bill_number']: v }))}
                  />
                </div>

                {entryForm.payment_method !== 'cash' && (
                  <div>
                    <label className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500">Bank Account *</label>
                    <select
                      value={entryForm.bank_account_id}
                      onChange={(e) => setEntryForm((f) => ({ ...f, bank_account_id: e.target.value }))}
                      required
                      className="mt-1 w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
                    >
                      <option value="" disabled>Select bank…</option>
                      {banks.map((b) => <option key={b.id} value={b.id}>{b.account_name}</option>)}
                    </select>
                  </div>
                )}

                <Field label="Narration" value={entryForm.narration} onChange={(v) => setEntryForm((f) => ({ ...f, narration: v }))} />
              </form>

              {error && <p className="mt-2 rounded-lg bg-rose-50 px-2.5 py-1.5 text-xs text-rose-700">{error}</p>}
            </div>

            <button
              type="submit"
              form="ie-entry-form"
              disabled={submitting}
              className="mt-3 w-full rounded-lg bg-gradient-to-r from-[#6D28D9] to-[#7C3AED] px-4 py-2 text-xs font-semibold text-white shadow-sm transition-colors hover:from-[#5B21B6] hover:to-[#6D28D9] disabled:opacity-50"
            >
              {submitting ? t('saving') : `${t('save')} & ${t('print')}`}
            </button>
          </section>

        {/* RIGHT: Filter + Scrollable Table + Pagination */}
        <section className="flex min-w-0 flex-1 flex-col overflow-hidden rounded-2xl border border-[#EDE9FE] bg-white shadow-card">
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[#EDE9FE] px-4 py-3">
            <div className="flex items-center gap-3">
              <h1 className="text-sm font-bold text-[#1E1B4B]">{title}</h1>
              <span className="rounded-md bg-[#EDE9FE] px-2.5 py-0.5 text-xs font-bold tabular-nums text-[#6D28D9]">
                {t('total')}: {money(total)}
              </span>
            </div>
            <form onSubmit={handleFilter} className="flex flex-wrap items-center gap-2">
              <input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} className="rounded-lg border border-slate-200 px-2 py-1 text-xs" />
              <input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} className="rounded-lg border border-slate-200 px-2 py-1 text-xs" />
              <select value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)} className="rounded-lg border border-[#EDE9FE] px-2 py-1 text-xs">
                <option value="">{t('allCategories')}</option>
                {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
              <select value={methodFilter} onChange={(e) => { setMethodFilter(e.target.value); setPage(1); }} className="rounded-lg border border-[#EDE9FE] px-2 py-1 text-xs">
                <option value="">{t('allMethods')}</option>
                {['cash', 'bank', 'upi', 'cheque'].map((m) => <option key={m} value={m}>{m.toUpperCase()}</option>)}
              </select>
              <button type="submit" className="rounded-lg bg-gradient-to-r from-[#6D28D9] to-[#7C3AED] px-3 py-1.5 text-xs font-semibold text-white hover:from-[#5B21B6] hover:to-[#6D28D9]">
                {t('filter')}
              </button>
            </form>
          </div>

          <div className="flex-1 overflow-auto">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 z-10 border-b border-[#EDE9FE] bg-[#F5F3FF] text-[11px] font-bold uppercase tracking-wider text-[#1E1B4B]">
                <tr>
                  <th className="px-4 py-2.5">{t('date')}</th>
                  <th className="px-4 py-2.5">{t('category')}</th>
                  <th className="px-4 py-2.5">{t('paymentMethod')}</th>
                  <th className="px-4 py-2.5 text-right">{t('amount')}</th>
                  <th className="px-4 py-2.5">Narration</th>
                  <th className="px-4 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading && <tr><td colSpan={6} className="px-4 py-8 text-center text-slate-400">Loading…</td></tr>}
                {!loading && paged.pageItems.length === 0 && <tr><td colSpan={6} className="px-4 py-8 text-center text-slate-400">No entries found.</td></tr>}
                {!loading && paged.pageItems.map((e) => (
                  <tr key={e.id} className="hover:bg-[#EDE9FE]/40 transition-colors">
                    <td className="px-4 py-2.5 text-slate-600">{e.entry_date}</td>
                    <td className="px-4 py-2.5 font-semibold text-slate-900">{e.category_name}</td>
                    <td className="px-4 py-2.5 uppercase text-slate-500">{e.payment_method}</td>
                    <td className="px-4 py-2.5 text-right font-semibold tabular-nums text-slate-900">{money(e.amount)}</td>
                    <td className="px-4 py-2.5 text-slate-500">{e.narration || '—'}</td>
                    <td className="px-4 py-2.5 text-right">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => printEntry(e)}
                          title="View Voucher"
                          aria-label="View Voucher"
                          className="rounded-lg border border-slate-200 p-1.5 text-[#6D28D9] hover:bg-[#EDE9FE]"
                        >
                          <EyeIcon className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => printEntry(e)}
                          title="Print Voucher"
                          aria-label="Print Voucher"
                          className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-[#EDE9FE] hover:text-[#6D28D9]"
                        >
                          <PrinterIcon className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteEntry(e)}
                          title="Delete Entry"
                          aria-label="Delete Entry"
                          className="rounded-lg border border-slate-200 p-1.5 text-rose-600 hover:bg-rose-50"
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
      ) : (
        <main className="flex flex-1 flex-col gap-4 lg:min-h-0 lg:flex-row lg:overflow-hidden">
          {/* LEFT: Simple Category Form (Name + Active/Inactive ONLY) */}
          <section className="flex w-full shrink-0 flex-col justify-between rounded-2xl border border-[#EDE9FE] bg-white p-4 shadow-card lg:w-[350px]">
            <div>
              <h2 className="border-b border-[#EDE9FE] pb-2 text-sm font-bold text-[#1E1B4B]">
                {editingCategoryId ? `${t('edit')} ${t('category')}` : `+ ${t('category')}`}
              </h2>
              <form id="ie-cat-form" onSubmit={handleSaveCategory} className="mt-3 space-y-3 text-xs">
                <Field
                  label={`${t('category')} ${t('name')} *`}
                  value={categoryForm.name}
                  onChange={(v) => setCategoryForm((f) => ({ ...f, name: v }))}
                  required
                />
                <div>
                  <label className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500">{t('status')}</label>
                  <select
                    value={categoryForm.status}
                    onChange={(e) => setCategoryForm((f) => ({ ...f, status: e.target.value }))}
                    className="mt-1 w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
                  >
                    <option value="active">{t('active')}</option>
                    <option value="inactive">{t('inactive')}</option>
                  </select>
                </div>
              </form>
              {error && <p className="mt-2 rounded-lg bg-rose-50 px-2.5 py-1.5 text-xs text-rose-700">{error}</p>}
            </div>

            <div className="mt-3 flex gap-2">
              {editingCategoryId && (
                <button
                  type="button"
                  onClick={cancelEditCategory}
                  className="rounded-lg border border-[#EDE9FE] px-4 py-2 text-xs font-semibold text-[#64748B] hover:bg-gradient-to-br from-[#F5F3FF] via-[#F8FAFC] to-[#EEF2FF]"
                >
                  {t('cancel')}
                </button>
              )}
              <button
                type="submit"
                form="ie-cat-form"
                disabled={submitting}
                className="flex-1 rounded-lg bg-gradient-to-r from-[#6D28D9] to-[#7C3AED] px-4 py-2 text-xs font-semibold text-white shadow-sm transition-colors hover:from-[#5B21B6] hover:to-[#6D28D9] disabled:opacity-50"
              >
                {submitting ? t('saving') : t('save')}
              </button>
            </div>
          </section>

          {/* RIGHT: Category Management Table */}
          <section className="flex min-w-0 flex-1 flex-col overflow-hidden rounded-2xl border border-[#EDE9FE] bg-white shadow-card">
            <div className="flex shrink-0 items-center justify-between border-b border-[#EDE9FE] px-4 py-3">
              <h1 className="text-sm font-bold text-[#1E1B4B]">{title} — {t('categories')}</h1>
              <span className="rounded-md bg-[#EDE9FE] px-2.5 py-0.5 text-xs font-bold tabular-nums text-[#6D28D9]">
                {activeCategories.length} {t('active')} / {categories.length} {t('total')}
              </span>
            </div>

            <div className="flex-1 overflow-auto">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 z-10 border-b border-[#EDE9FE] bg-[#F5F3FF] text-[11px] font-bold uppercase tracking-wider text-[#1E1B4B]">
                  <tr>
                    <th className="px-4 py-2.5">{t('category')}</th>
                    <th className="px-4 py-2.5">{t('status')}</th>
                    <th className="px-4 py-2.5 text-right">{t('actions')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {categories.length === 0 ? (
                    <tr>
                      <td colSpan={3} className="px-4 py-8 text-center text-slate-400">No categories found.</td>
                    </tr>
                  ) : (
                    categories.map((c) => {
                      const isInactive = c.status === 'inactive';
                      return (
                        <tr key={c.id} className="hover:bg-[#EDE9FE]/40 transition-colors">
                          <td className="px-4 py-2.5 font-semibold text-slate-900">{c.name}</td>
                          <td className="px-4 py-2.5">
                            <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${isInactive ? 'bg-slate-200 text-slate-600' : 'bg-emerald-100 text-emerald-700'}`}>
                              {isInactive ? t('inactive') : t('active')}
                            </span>
                          </td>
                          <td className="px-4 py-2.5 text-right">
                            <div className="flex items-center justify-end gap-1">
                              <button
                                type="button"
                                onClick={() => startEditCategory(c)}
                                title={t('edit')}
                                aria-label={t('edit')}
                                className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                              >
                                <EditIcon className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleToggleCategoryStatus(c)}
                                title={isInactive ? t('activate') : t('deactivate')}
                                aria-label={isInactive ? t('activate') : t('deactivate')}
                                className={`rounded-lg border border-slate-200 p-1.5 ${isInactive ? 'text-emerald-600 hover:bg-emerald-50' : 'text-amber-600 hover:bg-amber-50'}`}
                              >
                                <PowerIcon className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteCategory(c)}
                                title={t('delete')}
                                aria-label={t('delete')}
                                className="rounded-lg border border-slate-200 p-1.5 text-rose-600 hover:bg-rose-50"
                              >
                                <TrashIcon className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </main>
      )}
      </div>

      <ReceiptModal receipt={receipt} onClose={() => setReceipt(null)} />
    </div>
  );
}

function Field({ label, value, onChange, type = 'text', required }) {
  return (
    <div>
      <label className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500">{label}</label>
      <input
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        required={required}
        className="mt-1 w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
      />
    </div>
  );
}
