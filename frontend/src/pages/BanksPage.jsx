import { useEffect, useState } from 'react';
import AppHeader from '../components/AppHeader';
import { ArrowDownIcon, ArrowUpIcon, EditIcon, EyeIcon, PowerIcon, PrinterIcon, TrashIcon } from '../components/Icons';
import Pagination, { usePagination } from '../components/Pagination';
import ReceiptModal from '../components/ReceiptModal';
import { banksApi } from '../api/banksApi';
import { apiErrorMessage } from '../api/client';
import { useT } from '../support/i18n';

function money(v) {
  return `₹${Number(v || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`;
}

export default function BanksPage() {
  const t = useT();
  const [accounts, setAccounts] = useState([]);
  const [selectedAccountId, setSelectedAccountId] = useState(null);
  const [transactions, setTransactions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [leftTab, setLeftTab] = useState('txn'); // 'txn' | 'new' | 'edit'
  const [editingBankId, setEditingBankId] = useState(null);
  const [createForm, setCreateForm] = useState({ account_name: '', bank_name: '', account_number: '', ifsc_code: '', opening_balance: '0' });
  const [txnType, setTxnType] = useState('deposit');
  const [txnAmount, setTxnAmount] = useState('');
  const [txnNarration, setTxnNarration] = useState('');
  const [error, setError] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [receipt, setReceipt] = useState(null);
  const [editingTxn, setEditingTxn] = useState(null);
  const [txnEditForm, setTxnEditForm] = useState({ transaction_type: 'deposit', amount: '', narration: '', transaction_date: '' });
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  function loadAccounts() {
    setLoading(true);
    banksApi
      .list()
      .then((list) => {
        setAccounts(list);
        if (list.length > 0 && !selectedAccountId) {
          setSelectedAccountId(list[0].id);
        }
      })
      .catch((err) => setError(apiErrorMessage(err)))
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    loadAccounts();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!selectedAccountId) return;
    banksApi
      .listTransactions(selectedAccountId)
      .then(setTransactions)
      .catch((err) => setError(apiErrorMessage(err)));
  }, [selectedAccountId]);

  const selectedAccount = accounts.find((a) => a.id === selectedAccountId) ?? null;
  const paged = usePagination(transactions, page, pageSize);

  async function handleCreate(e) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      if (leftTab === 'edit' && editingBankId) {
        await banksApi.update(editingBankId, createForm);
        setEditingBankId(null);
        setLeftTab('txn');
        loadAccounts();
      } else {
        const created = await banksApi.create(createForm);
        setLeftTab('txn');
        setSelectedAccountId(created.id);
        loadAccounts();
      }
      setCreateForm({ account_name: '', bank_name: '', account_number: '', ifsc_code: '', opening_balance: '0' });
    } catch (err) {
      setError(apiErrorMessage(err, 'Could not save the bank account.'));
    } finally {
      setSubmitting(false);
    }
  }

  function startEditBank(account) {
    setEditingBankId(account.id);
    setCreateForm({
      account_name: account.account_name ?? '',
      bank_name: account.bank_name ?? '',
      account_number: account.account_number ?? '',
      ifsc_code: account.ifsc_code ?? '',
      opening_balance: '0',
    });
    setLeftTab('edit');
    setError(null);
  }

  async function handleToggleBankStatus(account) {
    const nextStatus = account.status === 'active' ? 'inactive' : 'active';
    setError(null);
    try {
      await banksApi.setStatus(account.id, nextStatus);
      loadAccounts();
    } catch (err) {
      setError(apiErrorMessage(err, 'Could not update bank status.'));
    }
  }

  function startEditTxn(txn) {
    setEditingTxn(txn);
    setTxnEditForm({
      transaction_type: txn.transaction_type || 'deposit',
      amount: String(txn.amount ?? ''),
      narration: txn.narration ?? '',
      transaction_date: txn.transaction_date ?? new Date().toISOString().slice(0, 10),
    });
    setError(null);
  }

  async function handleSaveTxnEdit(e) {
    e.preventDefault();
    if (!editingTxn || !selectedAccountId) return;
    setSubmitting(true);
    setError(null);
    try {
      await banksApi.updateTransaction(selectedAccountId, editingTxn.id, txnEditForm);
      setEditingTxn(null);
      loadAccounts();
      const txns = await banksApi.listTransactions(selectedAccountId);
      setTransactions(txns);
    } catch (err) {
      setError(apiErrorMessage(err, 'Could not update transaction.'));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDeleteTxn(txn) {
    if (!selectedAccountId) return;
    if (!window.confirm(`Delete this ${txn.transaction_type} transaction of ${money(txn.amount)}?`)) return;
    setError(null);
    try {
      await banksApi.deleteTransaction(selectedAccountId, txn.id);
      loadAccounts();
      const txns = await banksApi.listTransactions(selectedAccountId);
      setTransactions(txns);
    } catch (err) {
      setError(apiErrorMessage(err, 'Could not delete transaction.'));
    }
  }

  async function handleDeleteBank(account) {
    if (!window.confirm(`Delete bank account "${account.account_name}"?`)) return;
    try {
      await banksApi.delete(account.id);
      if (selectedAccountId === account.id) setSelectedAccountId(null);
      loadAccounts();
    } catch (err) {
      setError(apiErrorMessage(err, 'Could not delete bank account.'));
    }
  }

  async function handleTransaction(e) {
    e.preventDefault();
    if (!selectedAccountId) return;
    setSubmitting(true);
    setError(null);
    try {
      if (txnType === 'deposit') {
        await banksApi.deposit(selectedAccountId, txnAmount, txnNarration || undefined);
      } else {
        await banksApi.withdraw(selectedAccountId, txnAmount, txnNarration || undefined);
      }
      setReceipt({
        title: txnType === 'deposit' ? 'Bank Deposit Slip' : 'Bank Withdrawal Slip',
        rows: [
          ['Date', new Date().toISOString().slice(0, 10)],
          ['Account', selectedAccount?.account_name ?? '—'],
          ['Bank', selectedAccount?.bank_name ?? '—'],
          ['Type', txnType.toUpperCase()],
          ['Narration', txnNarration || '—'],
        ],
        totalLabel: 'Amount',
        total: money(txnAmount),
      });
      setTxnAmount('');
      setTxnNarration('');
      loadAccounts();
      const txns = await banksApi.listTransactions(selectedAccountId);
      setTransactions(txns);
    } catch (err) {
      setError(apiErrorMessage(err, 'Transaction failed.'));
    } finally {
      setSubmitting(false);
    }
  }

  function printTxn(t) {
    setReceipt({
      title: t.transaction_type === 'deposit' ? 'Bank Deposit Slip' : 'Bank Withdrawal Slip',
      rows: [
        ['Receipt ID', t.id?.slice(0, 8).toUpperCase()],
        ['Date', t.transaction_date],
        ['Account', selectedAccount?.account_name ?? '—'],
        ['Bank', selectedAccount?.bank_name ?? '—'],
        ['Type', (t.transaction_type ?? '').toUpperCase()],
        ['Narration', t.narration || '—'],
      ],
      totalLabel: 'Amount',
      total: money(t.amount),
    });
  }

  const activeAccounts = accounts.filter((a) => a.status === 'active');
  const totalBankBal = activeAccounts.reduce((s, a) => s + Number(a.current_balance || 0), 0);
  const selectedIsInactive = selectedAccount && selectedAccount.status !== 'active';

  return (
    <div className="flex min-h-screen flex-col bg-gradient-to-br from-[#F5F3FF] via-[#F8FAFC] to-[#EEF2FF] lg:h-screen lg:overflow-hidden">
      <AppHeader />

      <div className="flex flex-1 flex-col gap-3 p-4 lg:min-h-0 lg:overflow-hidden">
        {/* Bank Summary Strip */}
        <div className="grid shrink-0 grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="rounded-2xl border border-[#EDE9FE] border-t-4 border-t-[#6D28D9] bg-white px-4 py-3.5 shadow-card transition-shadow hover:shadow-card-hover">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">{t('bankAccounts')}</p>
            <p className="mt-1 text-xl font-bold tabular-nums text-[#4C1D95]">{accounts.length}</p>
          </div>
          <div className="rounded-2xl border border-[#EDE9FE] border-t-4 border-t-[#7C3AED] bg-white px-4 py-3.5 shadow-card transition-shadow hover:shadow-card-hover">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">{t('currentBalance')}</p>
            <p className="mt-1 text-xl font-bold tabular-nums text-[#6D28D9]">{money(totalBankBal)}</p>
          </div>
          <div className="rounded-2xl border border-[#EDE9FE] border-t-4 border-t-[#059669] bg-white px-4 py-3.5 shadow-card transition-shadow hover:shadow-card-hover">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">{t('transactions')}</p>
            <p className="mt-1 text-xl font-bold tabular-nums text-[#059669]">{transactions.length}</p>
          </div>
        </div>

        <main className="flex flex-1 flex-col gap-4 lg:min-h-0 lg:flex-row lg:overflow-hidden">
          {/* LEFT: Bank Form */}
          <section className="flex w-full shrink-0 flex-col justify-between rounded-2xl border border-[#EDE9FE] bg-white p-4 shadow-card lg:w-[340px]">
          <div>
            <div className="flex rounded-lg bg-slate-100 p-0.5 text-xs">
              <button
                type="button"
                onClick={() => { setLeftTab('txn'); setError(null); }}
                className={`flex-1 rounded-md py-1.5 font-semibold transition-colors ${leftTab === 'txn' ? 'bg-white text-[#6D28D9] shadow-sm' : 'text-[#64748B]'}`}
              >
                {t('deposit')} / {t('withdraw')}
              </button>
              <button
                type="button"
                onClick={() => { setLeftTab('new'); setError(null); }}
                className={`flex-1 rounded-md py-1.5 font-semibold transition-colors ${leftTab === 'new' ? 'bg-white text-[#6D28D9] shadow-sm' : 'text-[#64748B]'}`}
              >
                + {t('addBankAccount')}
              </button>
            </div>

            {leftTab === 'txn' ? (
              <form id="bank-txn-form" onSubmit={handleTransaction} className="mt-3 space-y-2.5 text-xs">
                <div>
                  <label className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500">Account</label>
                  <select
                    required
                    value={selectedAccount?.status === 'active' ? (selectedAccountId ?? '') : ''}
                    onChange={(e) => { setSelectedAccountId(e.target.value); setPage(1); }}
                    className="mt-1 w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
                  >
                    <option value="" disabled>Select active bank…</option>
                    {activeAccounts.map((a) => (
                      <option key={a.id} value={a.id}>{a.account_name} ({money(a.current_balance)})</option>
                    ))}
                  </select>
                  {selectedIsInactive && (
                    <p className="mt-1 text-[11px] font-medium text-amber-700">
                      This bank account is inactive. Activate it to record new transactions.
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500">Transaction Type</label>
                  <div className="mt-1 grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setTxnType('deposit')}
                      className={`inline-flex items-center justify-center gap-1 rounded-lg border py-1.5 font-semibold ${txnType === 'deposit' ? 'border-[#16A36A] bg-[#059669] text-white' : 'border-[#EDE9FE] text-[#64748B]'}`}
                    >
                      <ArrowDownIcon className="h-3.5 w-3.5" />
                      {t('deposit')}
                    </button>
                    <button
                      type="button"
                      onClick={() => setTxnType('withdraw')}
                      className={`inline-flex items-center justify-center gap-1 rounded-lg border py-1.5 font-semibold ${txnType === 'withdraw' ? 'border-amber-600 bg-amber-600 text-white' : 'border-slate-200 text-slate-600'}`}
                    >
                      <ArrowUpIcon className="h-3.5 w-3.5" />
                      Withdraw
                    </button>
                  </div>
                </div>

                <Field label="Amount *" value={txnAmount} onChange={setTxnAmount} required />
                <Field label="Narration (optional)" value={txnNarration} onChange={setTxnNarration} />
              </form>
            ) : (
              <form id="bank-create-form" onSubmit={handleCreate} className="mt-3 space-y-2.5 text-xs">
                <Field label="Account name *" value={createForm.account_name} onChange={(v) => setCreateForm((f) => ({ ...f, account_name: v }))} required />
                <Field label="Bank name" value={createForm.bank_name} onChange={(v) => setCreateForm((f) => ({ ...f, bank_name: v }))} />
                <div className="grid grid-cols-2 gap-2">
                  <Field label="Account no" value={createForm.account_number} onChange={(v) => setCreateForm((f) => ({ ...f, account_number: v }))} />
                  <Field label="IFSC code" value={createForm.ifsc_code} onChange={(v) => setCreateForm((f) => ({ ...f, ifsc_code: v }))} />
                </div>
                {leftTab !== 'edit' && (
                  <Field label="Opening balance" value={createForm.opening_balance} onChange={(v) => setCreateForm((f) => ({ ...f, opening_balance: v }))} />
                )}
              </form>
            )}

            {error && <p className="mt-2 rounded-lg bg-rose-50 px-2.5 py-1.5 text-xs text-rose-700">{error}</p>}
          </div>

          <button
            type="submit"
            form={leftTab === 'txn' ? 'bank-txn-form' : 'bank-create-form'}
            disabled={submitting || (leftTab === 'txn' && (!selectedAccountId || selectedIsInactive))}
            className="mt-3 w-full rounded-lg bg-gradient-to-r from-[#6D28D9] to-[#7C3AED] px-4 py-2 text-xs font-semibold text-white shadow-sm transition-colors hover:from-[#5B21B6] hover:to-[#6D28D9] disabled:opacity-50"
          >
            {submitting ? t('saving') : leftTab === 'txn' ? `${t('confirm')} & ${t('print')}` : leftTab === 'edit' ? t('editBankAccount') : t('addBankAccount')}
          </button>
        </section>

        {/* RIGHT: Account Cards + Scrollable Transactions Table + Pagination */}
        <section className="flex min-w-0 flex-1 flex-col overflow-hidden rounded-2xl border border-[#EDE9FE] bg-white shadow-card">
          <div className="flex shrink-0 flex-wrap items-center gap-3 border-b border-[#EDE9FE] px-4 py-3">
            {loading ? (
              <p className="text-xs text-[#64748B]">{t('loading')}</p>
            ) : (
              accounts.map((a) => {
                const active = a.id === selectedAccountId;
                return (
                  <div
                    key={a.id}
                    className={`flex items-center gap-3 rounded-xl border px-3.5 py-2 text-left transition-all ${active ? 'border-[#7C3AED] bg-[#EDE9FE]/60 shadow-sm' : 'border-[#EDE9FE] bg-white hover:bg-gradient-to-br from-[#F5F3FF] via-[#F8FAFC] to-[#EEF2FF]'}`}
                  >
                    <button
                      type="button"
                      onClick={() => { setSelectedAccountId(a.id); setPage(1); }}
                      className="flex items-center gap-3 text-left"
                    >
                      <div>
                        <div className="flex items-center gap-1.5">
                          <p className="text-xs font-bold text-[#1E1B4B]">{a.account_name}</p>
                          <span className={`rounded-full px-1.5 py-0.5 text-[9px] font-semibold uppercase ${a.status === 'active' ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-200 text-slate-600'}`}>
                            {a.status === 'active' ? t('active') : t('inactive')}
                          </span>
                        </div>
                        <p className="text-[10px] text-[#64748B]">{a.bank_name} {a.account_number && `· ${a.account_number}`}</p>
                      </div>
                      <span className="text-sm font-bold tabular-nums text-[#6D28D9]">{money(a.current_balance)}</span>
                    </button>
                    <div className="flex items-center gap-1 border-l border-[#EDE9FE] pl-2">
                      <button
                        type="button"
                        onClick={() => handleToggleBankStatus(a)}
                        title={a.status === 'active' ? t('deactivate') : t('activate')}
                        className={`rounded p-1 ${a.status === 'active' ? 'text-amber-600 hover:bg-amber-50' : 'text-emerald-600 hover:bg-emerald-50'}`}
                      >
                        <PowerIcon className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => startEditBank(a)}
                        title={t('edit')}
                        className="rounded p-1 text-[#64748B] hover:bg-[#EDE9FE] hover:text-[#6D28D9]"
                      >
                        <EditIcon className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteBank(a)}
                        title={t('delete')}
                        className="rounded p-1 text-[#E11D48] hover:bg-[#E11D48]/10"
                      >
                        <TrashIcon className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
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
              <tbody className="divide-y divide-slate-100">
                {paged.pageItems.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-slate-400">No transactions yet for this account.</td>
                  </tr>
                ) : (
                  paged.pageItems.map((txn) => {
                    const isManual = !txn.reference_type || txn.reference_type === 'manual';
                    return (
                    <tr key={txn.id} className="hover:bg-[#EDE9FE]/40 transition-colors">
                      <td className="px-4 py-2.5 text-slate-600">{txn.transaction_date}</td>
                      <td className="px-4 py-2.5">
                        <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold capitalize ${txn.transaction_type === 'deposit' ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'}`}>
                          {txn.transaction_type}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-right font-semibold tabular-nums text-slate-900">{money(txn.amount)}</td>
                      <td className="px-4 py-2.5 text-slate-500">{txn.narration || '—'}</td>
                      <td className="px-4 py-2.5 text-right">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => printTxn(txn)}
                            title={t('view')}
                            aria-label={t('view')}
                            className="rounded-lg border border-slate-200 p-1.5 text-[#6D28D9] hover:bg-[#EDE9FE]"
                          >
                            <EyeIcon className="h-3.5 w-3.5" />
                          </button>
                          {isManual && (
                            <>
                              <button
                                type="button"
                                onClick={() => startEditTxn(txn)}
                                title={t('edit')}
                                aria-label={t('edit')}
                                className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                              >
                                <EditIcon className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteTxn(txn)}
                                title={t('delete')}
                                aria-label={t('delete')}
                                className="rounded-lg border border-slate-200 p-1.5 text-rose-600 hover:bg-rose-50"
                              >
                                <TrashIcon className="h-3.5 w-3.5" />
                              </button>
                            </>
                          )}
                          <button
                            type="button"
                            onClick={() => printTxn(txn)}
                            title={t('print')}
                            aria-label={t('print')}
                            className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-[#EDE9FE] hover:text-[#6D28D9]"
                          >
                            <PrinterIcon className="h-3.5 w-3.5" />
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

      {editingTxn && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-2xl border border-[#EDE9FE] bg-white p-5 shadow-xl">
            <h2 className="border-b border-[#EDE9FE] pb-2 text-sm font-bold text-[#1E1B4B]">
              {t('edit')} {t('transactions')}
            </h2>
            <form onSubmit={handleSaveTxnEdit} className="mt-3 space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500">{t('date')}</label>
                  <input
                    type="date"
                    required
                    value={txnEditForm.transaction_date}
                    onChange={(e) => setTxnEditForm((f) => ({ ...f, transaction_date: e.target.value }))}
                    className="mt-1 w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500">Type</label>
                  <select
                    value={txnEditForm.transaction_type}
                    onChange={(e) => setTxnEditForm((f) => ({ ...f, transaction_type: e.target.value }))}
                    className="mt-1 w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
                  >
                    <option value="deposit">{t('deposit')}</option>
                    <option value="withdrawal">{t('withdraw')}</option>
                  </select>
                </div>
              </div>
              <Field
                label={`${t('amount')} *`}
                value={txnEditForm.amount}
                onChange={(v) => setTxnEditForm((f) => ({ ...f, amount: v }))}
                required
              />
              <Field
                label={t('narration')}
                value={txnEditForm.narration}
                onChange={(v) => setTxnEditForm((f) => ({ ...f, narration: v }))}
              />
              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingTxn(null)}
                  className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                >
                  {t('cancel')}
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-lg bg-gradient-to-r from-[#6D28D9] to-[#7C3AED] px-4 py-1.5 text-xs font-semibold text-white hover:from-[#5B21B6] hover:to-[#6D28D9] disabled:opacity-50"
                >
                  {submitting ? t('saving') : t('save')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

function Field({ label, value, onChange, required }) {
  return (
    <div>
      <label className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500">{label}</label>
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        required={required}
        className="mt-1 w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
      />
    </div>
  );
}
