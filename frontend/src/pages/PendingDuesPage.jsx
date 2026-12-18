import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import AppHeader from '../components/AppHeader';
import { CashIcon } from '../components/Icons';
import Pagination, { usePagination } from '../components/Pagination';
import { financeApi } from '../api/financeApi';
import { apiErrorMessage } from '../api/client';
import { buildLoanSchedule } from '../support/loanSchedule';
import { useT } from '../support/i18n';

function money(v) {
  return `₹${Number(v || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`;
}

export default function PendingDuesPage() {
  const t = useT();
  const [loans, setLoans] = useState([]);
  const [tab, setTab] = useState('all'); // 'all' | 'overdue'
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  useEffect(() => {
    setLoading(true);
    financeApi
      .search(undefined)
      .then(setLoans)
      .catch((err) => setError(apiErrorMessage(err)))
      .finally(() => setLoading(false));
  }, []);

  const today = new Date().toISOString().slice(0, 10);

  const pendingLoans = useMemo(() => {
    return loans
      .map((l) => {
        let overdueScheduleDue = 0;
        if (Number(l.daily_interest_amount || 0) > 0) {
          const rows = buildLoanSchedule(l, [], today);
          overdueScheduleDue = rows
            .filter((r) => r.dueDate < today && r.balance > 0.01)
            .reduce((s, r) => s + r.balance, 0);
        }
        const isOverdue = (Boolean(l.due_date) && l.due_date < today) || overdueScheduleDue > 0;
        return { ...l, overdueScheduleDue, isOverdue };
      })
      .filter((l) => {
        if (l.status === 'closed') return false;
        const out = Number(l.total_outstanding || 0);
        if (out <= 0) return false;
        if (tab === 'overdue' && !l.isOverdue) return false;
        return true;
      });
  }, [loans, tab, today]);

  const totalPendingAmount = pendingLoans.reduce((s, l) => s + Number(l.total_outstanding || 0), 0);
  const uniqueCustomers = new Set(pendingLoans.map((l) => l.customer_id)).size;
  const paged = usePagination(pendingLoans, page, pageSize);

  return (
    <div className="flex min-h-screen flex-col bg-gradient-to-br from-[#F5F3FF] via-[#F8FAFC] to-[#EEF2FF] lg:h-screen lg:overflow-hidden">
      <AppHeader />
      <main className="flex flex-1 flex-col gap-3 p-4 lg:min-h-0 lg:overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-base font-bold text-[#1E1B4B]">{t('pendingDues')}</h1>
            <div className="ml-2 flex rounded-lg bg-[#E2E8F0]/70 p-0.5 text-xs">
              <button
                type="button"
                onClick={() => { setTab('all'); setPage(1); }}
                className={`rounded-md px-3 py-1 font-semibold ${tab === 'all' ? 'bg-gradient-to-r from-[#6D28D9] to-[#7C3AED] text-white shadow-sm' : 'text-[#64748B]'}`}
              >
                {t('allPending')} ({pendingLoans.length})
              </button>
              <button
                type="button"
                onClick={() => { setTab('overdue'); setPage(1); }}
                className={`rounded-md px-3 py-1 font-semibold ${tab === 'overdue' ? 'bg-[#E11D48] text-white shadow-sm' : 'text-[#64748B]'}`}
              >
                {t('overdueOnly')}
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="rounded-xl border border-[#EDE9FE] bg-white px-3.5 py-1.5 text-xs shadow-sm">
              <span className="text-[#64748B]">{t('customers')}: </span>
              <strong className="text-[#1E1B4B]">{uniqueCustomers}</strong>
            </div>
            <div className="rounded-xl border border-[#DC4545]/30 bg-[#E11D48]/10 px-3.5 py-1.5 text-xs shadow-sm">
              <span className="text-[#E11D48]">{t('total')}: </span>
              <strong className="tabular-nums text-[#E11D48]">{money(totalPendingAmount)}</strong>
            </div>
          </div>
        </div>

        {error && <p className="rounded-xl bg-[#E11D48]/10 px-4 py-2 text-xs text-[#E11D48]">{error}</p>}

        <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-[#EDE9FE] bg-white shadow-card">
          <div className="flex-1 overflow-auto">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 z-10 border-b border-[#EDE9FE] bg-[#F5F3FF] text-[11px] font-bold uppercase tracking-wider text-[#1E1B4B]">
                <tr>
                  <th className="px-4 py-2.5">{t('loanNo')}</th>
                  <th className="px-4 py-2.5">{t('customer')}</th>
                  <th className="px-4 py-2.5">{t('mobile')}</th>
                  <th className="px-4 py-2.5">{t('dueDate')}</th>
                  <th className="px-4 py-2.5 text-right">{t('principal')}</th>
                  <th className="px-4 py-2.5 text-right">{t('outstanding')}</th>
                  <th className="px-4 py-2.5 text-right">{t('actions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {loading && <tr><td colSpan={7} className="px-4 py-8 text-center text-[#64748B]">{t('loading')}</td></tr>}
                {!loading && paged.pageItems.length === 0 && <tr><td colSpan={7} className="px-4 py-8 text-center text-[#64748B]">{t('noRecords')}</td></tr>}
                {!loading && paged.pageItems.map((l) => {
                  const isOverdue = l.isOverdue;
                  return (
                    <tr key={l.id} className="hover:bg-[#EDE9FE]/50">
                      <td className="px-4 py-2.5 font-mono font-semibold text-[#6D28D9]">{l.document_number}</td>
                      <td className="px-4 py-2.5">
                        <div className="font-semibold text-[#1E1B4B]">{l.customer_name}</div>
                        <div className="font-mono text-[10px] text-[#64748B]">{l.customer_code}</div>
                      </td>
                      <td className="px-4 py-2.5 text-[#64748B]">{l.customer_mobile || '—'}</td>
                      <td className="px-4 py-2.5">
                        <span className={isOverdue ? 'font-semibold text-[#E11D48]' : 'text-[#64748B]'}>
                          {l.due_date || '—'} {isOverdue && `(${t('overdueOnly')})`}
                        </span>
                        {l.overdueScheduleDue > 0 && (
                          <div className="text-[10px] font-semibold text-[#E11D48]">
                            Schedule Overdue: {money(l.overdueScheduleDue)}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-2.5 text-right tabular-nums text-[#1E1B4B]">{money(l.principal_amount)}</td>
                      <td className="px-4 py-2.5 text-right font-bold tabular-nums text-[#E11D48]">{money(l.total_outstanding)}</td>
                      <td className="px-4 py-2.5 text-right">
                        <Link
                          to={`/collections/${l.id}`}
                          className="inline-flex items-center gap-1 rounded-lg bg-gradient-to-r from-[#6D28D9] to-[#7C3AED] px-3 py-1 text-[11px] font-semibold text-white hover:from-[#5B21B6] hover:to-[#6D28D9]"
                        >
                          <CashIcon className="h-3.5 w-3.5" />
                          {t('collect')}
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <Pagination total={paged.total} page={paged.currentPage} pageSize={pageSize} onPageChange={setPage} onPageSizeChange={setPageSize} />
        </div>
      </main>
    </div>
  );
}
