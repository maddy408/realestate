import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import AppHeader from '../components/AppHeader';
import { banksApi } from '../api/banksApi';
import { landSalesApi, landsApi } from '../api/landsApi';
import { apiErrorMessage } from '../api/client';
import { useT } from '../support/i18n';

function money(v) {
  return `₹${Number(v || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`;
}

export default function LandDetailPage() {
  const t = useT();
  const navigate = useNavigate();
  const { id } = useParams();
  const [land, setLand] = useState(null);
  const [sale, setSale] = useState(null);
  const [payments, setPayments] = useState([]);
  const [banks, setBanks] = useState([]);
  const [error, setError] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const [paymentForm, setPaymentForm] = useState(() => ({
    amount: '',
    payment_date: new Date().toISOString().slice(0, 10),
    payment_method: 'cash',
    bank_account_id: '',
  }));

  function reload() {
    landsApi.get(id).then(setLand).catch((err) => setError(apiErrorMessage(err)));
    banksApi.listActive().then(setBanks).catch(() => {});
    landSalesApi
      .listForLand(id)
      .then((sales) => {
        const confirmed = sales[0] ?? null;
        setSale(confirmed);
        if (confirmed) {
          setPaymentForm((f) => ({
            ...f,
            amount: f.amount || String(confirmed.sale_amount ?? ''),
          }));
          landSalesApi.listPayments(confirmed.id).then(setPayments).catch(() => {});
        } else {
          setPayments([]);
        }
      })
      .catch((err) => setError(apiErrorMessage(err)));
  }

  useEffect(reload, [id]);

  if (!land) {
    return <div className="p-8 text-[#64748B]">{t('loading')}</div>;
  }

  const isCompleted =
    sale !== null &&
    (sale.status === 'completed' || payments.length > 0 || Number(sale.amount_collected || 0) >= Number(sale.sale_amount || 0));

  async function handleSavePayment(e) {
    e.preventDefault();
    if (!sale || isCompleted) return;
    setError(null);

    const entered = Number(paymentForm.amount);
    const agreed = Number(sale.sale_amount);
    if (!Number.isFinite(entered) || entered <= 0 || Math.abs(entered - agreed) > 0.009) {
      setError(`Partial or advance payments are not allowed. Payment amount must match the full agreed purchase amount (${money(agreed)}).`);
      return;
    }

    setSubmitting(true);
    try {
      await landSalesApi.recordPayment(sale.id, {
        payment_type: 'full',
        amount: String(paymentForm.amount),
        payment_date: paymentForm.payment_date,
        payment_method: paymentForm.payment_method,
        bank_account_id: paymentForm.payment_method === 'cash' ? null : paymentForm.bank_account_id || null,
      });
      reload();
    } catch (err) {
      setError(apiErrorMessage(err, 'Could not save the payment.'));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#F5F3FF] via-[#F8FAFC] to-[#EEF2FF]">
      <AppHeader />
      <main className="mx-auto w-full max-w-5xl space-y-5 px-4 py-6 sm:px-6">
        {/* Top Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-gradient-to-r from-[#4C1D95] via-[#5B21B6] to-[#6D28D9] px-5 py-4 text-white shadow-card">
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => (window.history.length > 1 ? navigate(-1) : navigate('/lands'))}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-white/20"
            >
              &larr; {t('back')}
            </button>
            <div>
              <h1 className="text-lg font-bold text-white">
                {land.land_name} <span className="font-normal text-purple-200">&middot; {land.survey_number || '—'}</span>
              </h1>
              <p className="mt-0.5 text-xs text-purple-200">
                {land.location || '—'} {land.patta_number ? `· Patta: ${land.patta_number}` : ''}
              </p>
            </div>
          </div>
          <span
            className={`rounded-full px-3 py-1 text-xs font-bold uppercase tracking-wide ${
              land.status === 'sold' ? 'bg-[#059669] text-white' : 'bg-white/20 text-white'
            }`}
          >
            {land.status.replaceAll('_', ' ')}
          </span>
        </div>

        {/* Land Summary Strip */}
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <Stat label={t('cent')} value={land.total_cent} accent="border-t-[#6D28D9]" />
          <Stat label={t('ratePerCent')} value={money(land.rate_per_cent)} accent="border-t-[#7C3AED]" />
          <Stat label={t('totalValue')} value={money(land.total_land_value)} accent="border-t-[#059669]" />
          <Stat
            label={t('ownerName')}
            value={`${land.owner_name || '—'}${land.owner_mobile ? ` (${land.owner_mobile})` : ''}`}
            accent="border-t-[#D97706]"
          />
        </div>

        {land.notes && (
          <div className="rounded-2xl border border-[#EDE9FE] bg-white px-5 py-3 text-xs text-[#1E1B4B] shadow-card">
            <span className="font-semibold uppercase tracking-wider text-[#64748B]">{t('notes')}: </span>
            {land.notes}
          </div>
        )}

        {error && (
          <div className="rounded-xl border border-[#E11D48]/30 bg-[#E11D48]/10 px-4 py-3 text-xs font-medium text-[#E11D48]">
            {error}
          </div>
        )}

        {/* Simple One-Time Full Payment Section */}
        <section className="overflow-hidden rounded-2xl border border-[#EDE9FE] bg-white shadow-card">
          <div className="flex flex-wrap items-center justify-between gap-2 bg-gradient-to-r from-[#5B21B6] via-[#6D28D9] to-[#7C3AED] px-5 py-3.5 text-white">
            <h2 className="text-sm font-bold">{t('salePayments')}</h2>
            {sale && (
              <span className="rounded-full bg-white/20 px-3 py-0.5 text-xs font-semibold">
                {sale.buyer_name}
              </span>
            )}
          </div>

          <div className="p-5">
            {!sale ? (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#EDE9FE] bg-[#F5F3FF]/60 p-4 text-xs text-[#1E1B4B]">
                <p>No buyer is paired with this land yet. Pair a buyer on the Lands page to record the full purchase payment.</p>
                <Link
                  to="/lands"
                  className="rounded-xl bg-gradient-to-r from-[#6D28D9] to-[#7C3AED] px-4 py-2 font-semibold text-white shadow-sm hover:from-[#5B21B6] hover:to-[#6D28D9]"
                >
                  {t('lands')}
                </Link>
              </div>
            ) : isCompleted ? (
              <div className="space-y-4">
                <div className="rounded-xl border border-[#059669]/30 bg-[#059669]/10 px-4 py-3 text-sm font-semibold text-[#047857]">
                  This land has been purchased by {sale.buyer_name}. Full payment is completed.
                </div>

                <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                  <Stat label="Buyer" value={sale.buyer_name} accent="border-t-[#6D28D9]" />
                  <Stat label="Purchase Amount" value={money(sale.sale_amount)} accent="border-t-[#059669]" />
                  <Stat label="Payment Date" value={payments[0]?.payment_date || sale.sale_date} accent="border-t-[#7C3AED]" />
                  <Stat label="Payment Method" value={(payments[0]?.payment_method || '—').toUpperCase()} accent="border-t-[#D97706]" />
                </div>
              </div>
            ) : (
              <form onSubmit={handleSavePayment} className="space-y-4 text-xs">
                <div className="grid gap-4 rounded-xl border border-[#EDE9FE] bg-[#F5F3FF]/60 p-4 sm:grid-cols-3">
                  <div>
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-[#64748B]">Paired Buyer</p>
                    <p className="mt-1 text-sm font-bold text-[#1E1B4B]">{sale.buyer_name}</p>
                  </div>
                  <div>
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-[#64748B]">Total Purchase Amount</p>
                    <p className="mt-1 text-sm font-bold tabular-nums text-[#6D28D9]">{money(sale.sale_amount)}</p>
                  </div>
                  <div>
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-[#64748B]">Payment Rule</p>
                    <p className="mt-1 text-xs font-semibold text-[#047857]">One-time full payment only</p>
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-3">
                  <div>
                    <label className="block text-[10px] font-semibold uppercase tracking-wider text-[#5B21B6]">
                      Payment Amount *
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      required
                      value={paymentForm.amount}
                      onChange={(e) => setPaymentForm((f) => ({ ...f, amount: e.target.value }))}
                      className="mt-1 w-full rounded-xl border border-[#DDD6FE] px-3 py-2 text-xs font-semibold tabular-nums"
                    />
                  </div>

                  <div>
                    <label className="block text-[10px] font-semibold uppercase tracking-wider text-[#5B21B6]">
                      Payment Date *
                    </label>
                    <input
                      type="date"
                      required
                      value={paymentForm.payment_date}
                      onChange={(e) => setPaymentForm((f) => ({ ...f, payment_date: e.target.value }))}
                      className="mt-1 w-full rounded-xl border border-[#DDD6FE] px-3 py-2 text-xs"
                    />
                  </div>

                  <div>
                    <label className="block text-[10px] font-semibold uppercase tracking-wider text-[#5B21B6]">
                      Payment Method *
                    </label>
                    <select
                      value={paymentForm.payment_method}
                      onChange={(e) => setPaymentForm((f) => ({ ...f, payment_method: e.target.value }))}
                      className="mt-1 w-full rounded-xl border border-[#DDD6FE] px-3 py-2 text-xs uppercase"
                    >
                      {['cash', 'bank', 'upi', 'cheque'].map((m) => (
                        <option key={m} value={m}>
                          {m.toUpperCase()}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {paymentForm.payment_method !== 'cash' && (
                  <div className="max-w-xs">
                    <label className="block text-[10px] font-semibold uppercase tracking-wider text-[#5B21B6]">
                      Bank Account *
                    </label>
                    <select
                      required
                      value={paymentForm.bank_account_id}
                      onChange={(e) => setPaymentForm((f) => ({ ...f, bank_account_id: e.target.value }))}
                      className="mt-1 w-full rounded-xl border border-[#DDD6FE] px-3 py-2 text-xs"
                    >
                      <option value="" disabled>
                        Select active bank…
                      </option>
                      {banks.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.account_name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div className="flex justify-end pt-2">
                  <button
                    type="submit"
                    disabled={submitting}
                    className="rounded-xl bg-gradient-to-r from-[#059669] to-[#0D9488] px-5 py-2.5 text-xs font-semibold text-white shadow-sm transition-all hover:from-[#047857] hover:to-[#0F766E] disabled:opacity-50"
                  >
                    {submitting ? t('saving') : 'Save Payment'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </section>
      </main>
    </div>
  );
}

function Stat({ label, value, accent = 'border-t-[#6D28D9]' }) {
  return (
    <div className={`rounded-2xl border border-[#EDE9FE] border-t-4 ${accent} bg-white p-4 shadow-card`}>
      <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">{label}</p>
      <p className="mt-1 text-base font-bold tabular-nums text-[#1E1B4B]">{value}</p>
    </div>
  );
}
