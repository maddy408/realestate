import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import AppHeader from '../components/AppHeader';
import { CashIcon, EditIcon, PlusIcon, PowerIcon, TrashIcon } from '../components/Icons';
import Pagination, { usePagination } from '../components/Pagination';
import { customersApi } from '../api/customersApi';
import { apiErrorMessage } from '../api/client';
import { useT } from '../support/i18n';

const BLANK = { name: '', mobile: '', alternate_mobile: '', address: '', city: '', notes: '' };

export default function CustomersPage() {
  const t = useT();
  const [customers, setCustomers] = useState([]);
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all'); // 'all' | 'active' | 'inactive'
  const [loading, setLoading] = useState(true);
  const [editingId, setEditingId] = useState(null); // null = new mode
  const [form, setForm] = useState(BLANK);
  const [error, setError] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  function load(q) {
    setLoading(true);
    customersApi
      .search(q)
      .then(setCustomers)
      .catch((err) => setError(apiErrorMessage(err)))
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    load(undefined);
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
      load(query.trim() || undefined);
    }, 300);
    return () => clearTimeout(timer);
  }, [query]);

  const filteredCustomers = customers.filter(
    (c) => statusFilter === 'all' || c.status === statusFilter,
  );
  const paged = usePagination(filteredCustomers, page, pageSize);

  function handleSearch(e) {
    e.preventDefault();
    setPage(1);
    load(query.trim() || undefined);
  }

  function handleClearFilters() {
    if (query !== '') skipNextDebounce.current = true;
    setQuery('');
    setStatusFilter('all');
    setPage(1);
    load(undefined);
  }

  function resetToNew() {
    setEditingId(null);
    setForm(BLANK);
    setError(null);
  }

  function startEdit(customer) {
    setEditingId(customer.id);
    setForm({
      name: customer.name ?? '',
      mobile: customer.mobile ?? '',
      alternate_mobile: customer.alternate_mobile ?? '',
      address: customer.address ?? '',
      city: customer.city ?? '',
      notes: customer.notes ?? '',
    });
    setError(null);
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      if (!editingId) {
        await customersApi.create(form);
      } else {
        await customersApi.update(editingId, form);
      }
      resetToNew();
      load(query || undefined);
    } catch (err) {
      setError(apiErrorMessage(err, 'Could not save the customer.'));
    } finally {
      setSubmitting(false);
    }
  }

  async function toggleStatus(customer) {
    setError(null);
    try {
      await customersApi.setStatus(customer.id, customer.status === 'active' ? 'inactive' : 'active');
      load(query || undefined);
    } catch (err) {
      setError(apiErrorMessage(err));
    }
  }

  async function handleDelete(customer) {
    if (!window.confirm(`Delete customer "${customer.name}"?`)) return;
    setError(null);
    try {
      await customersApi.delete(customer.id);
      if (editingId === customer.id) resetToNew();
      load(query || undefined);
    } catch (err) {
      setError(apiErrorMessage(err, 'Could not delete customer.'));
    }
  }

  const activeCount = customers.filter((c) => c.status === 'active').length;
  const inactiveCount = customers.length - activeCount;

  return (
    <div className="flex min-h-screen flex-col bg-gradient-to-br from-[#F5F3FF] via-[#F8FAFC] to-[#EEF2FF] lg:h-screen lg:overflow-hidden">
      <AppHeader />

      <div className="flex flex-1 flex-col gap-3 p-4 lg:min-h-0 lg:overflow-hidden">
        {/* Summary KPI Strip */}
        <div className="grid shrink-0 grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="rounded-2xl border border-[#EDE9FE] border-t-4 border-t-[#6D28D9] bg-white px-4 py-3.5 shadow-card transition-shadow hover:shadow-card-hover">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">{t('totalCustomers')}</p>
            <p className="mt-1 text-xl font-bold tabular-nums text-[#4C1D95]">{customers.length}</p>
          </div>
          <div className="rounded-2xl border border-[#EDE9FE] border-t-4 border-t-[#059669] bg-white px-4 py-3.5 shadow-card transition-shadow hover:shadow-card-hover">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">{t('active')}</p>
            <p className="mt-1 text-xl font-bold tabular-nums text-[#059669]">{activeCount}</p>
          </div>
          <div className="rounded-2xl border border-[#EDE9FE] border-t-4 border-t-[#D97706] bg-white px-4 py-3.5 shadow-card transition-shadow hover:shadow-card-hover">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">{t('inactive')}</p>
            <p className="mt-1 text-xl font-bold tabular-nums text-[#B45309]">{inactiveCount}</p>
          </div>
        </div>

        <main className="flex flex-1 flex-col gap-4 lg:min-h-0 lg:flex-row lg:overflow-hidden">
          {/* LEFT: Form */}
          <section className="flex w-full shrink-0 flex-col justify-between overflow-hidden rounded-2xl border border-[#EDE9FE] bg-white p-4 shadow-card lg:w-[350px]">
            <div>
              <div className="-mx-4 -mt-4 mb-3 flex items-center justify-between bg-gradient-to-r from-[#5B21B6] via-[#6D28D9] to-[#7C3AED] px-4 py-3 text-white">
                <h1 className="text-sm font-bold">
                  {editingId ? t('editCustomer') : t('addCustomer')}
                </h1>
              {editingId && (
                <button
                  type="button"
                  onClick={resetToNew}
                  title="New Customer"
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-100"
                >
                  <PlusIcon className="h-3 w-3" />
                  New
                </button>
              )}
            </div>

            <form id="customer-form" onSubmit={handleSubmit} className="mt-3 space-y-2.5 text-xs">
              <Field label={`${t('name')} *`} value={form.name} onChange={(v) => setForm((f) => ({ ...f, name: v }))} required />
              <div className="grid grid-cols-2 gap-2.5">
                <Field label={t('mobile')} type="tel" pattern="[6-9][0-9]{9}" maxLength={10} title="Enter valid 10-digit mobile starting with 6, 7, 8, or 9" value={form.mobile} onChange={(v) => setForm((f) => ({ ...f, mobile: v.replace(/\D/g, '').slice(0, 10) }))} />
                <Field label={t('altMobile')} type="tel" pattern="[6-9][0-9]{9}" maxLength={10} title="Enter valid 10-digit mobile starting with 6, 7, 8, or 9" value={form.alternate_mobile} onChange={(v) => setForm((f) => ({ ...f, alternate_mobile: v.replace(/\D/g, '').slice(0, 10) }))} />
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <Field label={t('city')} value={form.city} onChange={(v) => setForm((f) => ({ ...f, city: v }))} />
                <Field label={t('address')} value={form.address} onChange={(v) => setForm((f) => ({ ...f, address: v }))} />
              </div>
              <div>
                <label className="block text-[10px] font-semibold uppercase tracking-wider text-[#64748B]">{t('notes')}</label>
                <input
                  value={form.notes}
                  onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
                  placeholder={t('notes')}
                  className="mt-1 w-full rounded-lg border border-[#EDE9FE] px-2.5 py-1.5 text-xs"
                />
              </div>
            </form>

            {error && <p className="mt-2 rounded-lg bg-rose-50 px-2.5 py-1.5 text-xs text-rose-700">{error}</p>}
          </div>

          <div className="mt-3 flex gap-2">
            <button
              type="submit"
              form="customer-form"
              disabled={submitting}
              className="flex-1 rounded-lg bg-gradient-to-r from-[#6D28D9] to-[#7C3AED] px-4 py-2 text-xs font-semibold text-white shadow-sm hover:from-[#5B21B6] hover:to-[#6D28D9] disabled:opacity-50 transition-colors"
            >
              {submitting ? 'Saving…' : editingId ? 'Update Customer' : 'Save Customer'}
            </button>
            {editingId && (
              <button
                type="button"
                onClick={resetToNew}
                className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100"
              >
                Cancel
              </button>
            )}
          </div>
        </section>

        {/* RIGHT: Search + Table + Pagination */}
        <section className="flex min-w-0 flex-1 flex-col overflow-hidden rounded-2xl border border-[#EDE9FE] bg-white shadow-card">
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-[#EDE9FE] px-4 py-3">
            <h2 className="text-sm font-bold text-[#1E1B4B]">{t('customers')} ({filteredCustomers.length})</h2>
            <form onSubmit={handleSearch} className="flex w-full max-w-md flex-wrap gap-2 sm:flex-nowrap">
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={`${t('search')}…`}
                className="min-w-0 flex-1 rounded-lg border border-[#EDE9FE] px-3 py-1.5 text-xs"
              />
              <select
                value={statusFilter}
                onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }}
                className="rounded-lg border border-[#EDE9FE] px-2.5 py-1.5 text-xs"
              >
                <option value="all">{t('allStatuses')}</option>
                <option value="active">{t('active')}</option>
                <option value="inactive">{t('inactive')}</option>
              </select>
              <button type="submit" className="rounded-lg bg-gradient-to-r from-[#6D28D9] to-[#7C3AED] px-3 py-1.5 text-xs font-semibold text-white hover:from-[#5B21B6] hover:to-[#6D28D9]">
                {t('search')}
              </button>
              {(query !== '' || statusFilter !== 'all') && (
                <button
                  type="button"
                  onClick={handleClearFilters}
                  className="rounded-lg border border-[#EDE9FE] bg-white px-2.5 py-1.5 text-xs font-medium text-[#64748B] hover:bg-gradient-to-br from-[#F5F3FF] via-[#F8FAFC] to-[#EEF2FF]"
                >
                  {t('clear')}
                </button>
              )}
            </form>
          </div>

          <div className="flex-1 overflow-auto">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 z-10 border-b border-[#EDE9FE] bg-[#F5F3FF] text-[11px] font-bold uppercase tracking-wider text-[#1E1B4B]">
                <tr>
                  <th className="px-4 py-2.5">{t('customerCode')}</th>
                  <th className="px-4 py-2.5">{t('name')}</th>
                  <th className="px-4 py-2.5">{t('mobile')}</th>
                  <th className="px-4 py-2.5">{t('city')}</th>
                  <th className="px-4 py-2.5">{t('status')}</th>
                  <th className="px-4 py-2.5 text-right">{t('actions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {loading && (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-[#64748B]">{t('loading')}</td>
                  </tr>
                )}
                {!loading && paged.pageItems.length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-[#64748B]">{t('noRecords')}</td>
                  </tr>
                )}
                {!loading && paged.pageItems.map((c) => (
                  <tr key={c.id} className="transition-colors hover:bg-[#EDE9FE]/50">
                    <td className="px-4 py-2.5 font-mono text-[11px] text-[#64748B]">{c.customer_code}</td>
                    <td className="px-4 py-2.5 font-semibold text-[#1E1B4B]">{c.name}</td>
                    <td className="px-4 py-2.5 text-[#64748B]">{c.mobile || '—'}</td>
                    <td className="px-4 py-2.5 text-[#64748B]">{c.city || '—'}</td>
                    <td className="px-4 py-2.5">
                      <span className={'rounded-md px-2 py-0.5 text-[10px] font-semibold ' + (c.status === 'active' ? 'bg-[#059669]/10 text-[#059669]' : 'bg-slate-100 text-[#64748B]')}>
                        {c.status === 'active' ? t('active') : t('inactive')}
                      </span>
                    </td>
                    <td className="px-4 py-2.5">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => startEdit(c)}
                          title={t('edit')}
                          aria-label={t('edit')}
                          className="rounded-lg border border-[#EDE9FE] p-1.5 text-[#6D28D9] hover:bg-[#EDE9FE]"
                        >
                          <EditIcon className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleStatus(c)}
                          title={c.status === 'active' ? t('inactive') : t('active')}
                          aria-label={c.status === 'active' ? t('inactive') : t('active')}
                          className={'rounded-lg border border-[#EDE9FE] p-1.5 ' + (c.status === 'active' ? 'text-[#E9A23B] hover:bg-[#E9A23B]/10' : 'text-[#059669] hover:bg-[#059669]/10')}
                        >
                          <PowerIcon className="h-3.5 w-3.5" />
                        </button>
                        <Link
                          to={`/finance?customer=${c.id}`}
                          title={t('loans')}
                          aria-label={t('loans')}
                          className="rounded-lg border border-[#EDE9FE] p-1.5 text-[#64748B] hover:bg-[#EDE9FE] hover:text-[#6D28D9]"
                        >
                          <CashIcon className="h-3.5 w-3.5" />
                        </Link>
                        <button
                          type="button"
                          onClick={() => handleDelete(c)}
                          title={t('delete')}
                          aria-label={t('delete')}
                          className="rounded-lg border border-[#EDE9FE] p-1.5 text-[#E11D48] hover:bg-[#E11D48]/10"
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

function Field({ label, value, onChange, required, type = 'text', pattern, maxLength, title }) {
  return (
    <div>
      <label className="block text-[10px] font-semibold uppercase tracking-wider text-[#64748B]">{label}</label>
      <input
        type={type}
        pattern={pattern}
        maxLength={maxLength}
        title={title}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        required={required}
        className="mt-1 w-full rounded-lg border border-[#EDE9FE] px-2.5 py-1.5 text-xs"
      />
    </div>
  );
}
