import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import AppHeader from '../components/AppHeader';
import { CheckIcon, EditIcon, EyeIcon, PowerIcon, TrashIcon } from '../components/Icons';
import Pagination, { usePagination } from '../components/Pagination';
import { landsApi, landSalesApi } from '../api/landsApi';
import { apiErrorMessage } from '../api/client';
import { useT } from '../support/i18n';

const BLANK_LAND = {
  land_name: '', location: '', survey_number: '', patta_number: '', owner_name: '', owner_mobile: '',
  total_cent: '', rate_per_cent: '', notes: '',
};

const BLANK_BUYER = {
  land_id: '', buyer_name: '', contact: '', address: '', desired_cent: '', desired_rate_per_cent: '', advance: '0',
};

const STATUS_STYLES = {
  available: 'bg-emerald-100 text-emerald-700',
  reserved: 'bg-amber-100 text-amber-700',
  under_negotiation: 'bg-sky-100 text-sky-700',
  sold: 'bg-[#EDE9FE] text-[#6D28D9]',
  closed: 'bg-slate-200 text-slate-600',
};

function money(v) {
  return `₹${Number(v || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`;
}

export default function LandsPage() {
  const t = useT();
  const [lands, setLands] = useState([]);
  const [buyers, setBuyers] = useState([]);
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('');
  const [buyerStateFilter, setBuyerStateFilter] = useState('all'); // 'all' | 'waiting' | 'assigned'
  const [editingLandId, setEditingLandId] = useState(null);
  const [editingBuyerId, setEditingBuyerId] = useState(null);
  const [viewingBuyer, setViewingBuyer] = useState(null);
  const [loading, setLoading] = useState(true);
  const [leftTab, setLeftTab] = useState('land'); // 'land' | 'buyer'
  const [rightTab, setRightTab] = useState('lands'); // 'lands' | 'buyers' | 'paired'
  const [landForm, setLandForm] = useState(BLANK_LAND);
  const [buyerForm, setBuyerForm] = useState(BLANK_BUYER);
  const [pairTarget, setPairTarget] = useState(null);
  const [error, setError] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  function loadAll(q, s) {
    setLoading(true);
    Promise.all([
      landsApi.search(q || undefined, s || undefined),
      landsApi.listAllBuyers(),
    ])
      .then(([landRows, buyerRows]) => {
        setLands(landRows);
        setBuyers(buyerRows);
      })
      .catch((err) => setError(apiErrorMessage(err)))
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    loadAll(undefined, undefined);
  }, []);

  const didMountSearch = useRef(false);
  const skipNextDebounce = useRef(false);
  const statusRef = useRef(status);

  useEffect(() => {
    statusRef.current = status;
  }, [status]);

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
      loadAll(query.trim() || undefined, statusRef.current || undefined);
    }, 300);
    return () => clearTimeout(timer);
  }, [query]);

  // Build Matrimony-style Seller (Land) <-> Buyer pairs based on Cent & Rate/Cent
  const pairedMatches = useMemo(() => {
    const openLands = lands.filter((l) => l.status !== 'sold' && l.status !== 'closed');
    const pairs = [];

    for (const land of openLands) {
      const landCent = Number(land.total_cent || 0);
      const landRate = Number(land.rate_per_cent || 0);
      const landTotal = Number(land.total_land_value || 0);

      for (const buyer of buyers) {
        // Skip buyers already assigned to a DIFFERENT land
        if (buyer.land_id && buyer.land_id !== land.id) continue;

        const buyerCent = buyer.desired_cent ? Number(buyer.desired_cent) : landCent;
        const buyerRate = buyer.desired_rate_per_cent
          ? Number(buyer.desired_rate_per_cent)
          : landCent > 0
            ? Number(buyer.offer_amount || 0) / landCent
            : 0;
        const buyerOffer = Number(buyer.offer_amount || 0) || buyerCent * buyerRate;

        const rateRatio = landRate > 0 ? buyerRate / landRate : 0;
        const centDiff = landCent > 0 ? Math.abs(buyerCent - landCent) / landCent : 0;
        const isLinked = buyer.land_id === land.id;

        if (isLinked || (rateRatio >= 0.85 && centDiff <= 0.35)) {
          const matchPct = Math.min(100, Math.round(rateRatio * 100));
          pairs.push({
            id: `${land.id}_${buyer.id}`,
            land,
            buyer,
            buyerCent,
            buyerRate,
            buyerOffer,
            matchPct,
            landTotal,
          });
        }
      }
    }

    return pairs.sort((a, b) => b.matchPct - a.matchPct);
  }, [lands, buyers]);

  const filteredBuyers = useMemo(() => {
    const q = query.trim().toLowerCase();
    return buyers.filter((b) => {
      if (buyerStateFilter === 'waiting' && b.land_id) return false;
      if (buyerStateFilter === 'assigned' && !b.land_id) return false;
      if (!q) return true;
      return [b.buyer_name, b.contact, b.address]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q));
    });
  }, [buyers, query, buyerStateFilter]);

  const activeRows = rightTab === 'lands' ? lands : rightTab === 'buyers' ? filteredBuyers : pairedMatches;
  const paged = usePagination(activeRows, page, pageSize);

  function handleSearch(e) {
    e.preventDefault();
    setPage(1);
    loadAll(query.trim(), status);
  }

  function handleClearFilters() {
    if (query !== '') skipNextDebounce.current = true;
    setQuery('');
    setStatus('');
    setBuyerStateFilter('all');
    setPage(1);
    loadAll(undefined, undefined);
  }

  function startEditLand(land) {
    setLeftTab('land');
    setEditingLandId(land.id);
    setLandForm({
      land_name: land.land_name ?? '',
      location: land.location ?? '',
      survey_number: land.survey_number ?? '',
      patta_number: land.patta_number ?? '',
      owner_name: land.owner_name ?? '',
      owner_mobile: land.owner_mobile ?? '',
      total_cent: land.total_cent ?? '',
      rate_per_cent: land.rate_per_cent ?? '',
      notes: land.notes ?? '',
    });
    setError(null);
  }

  async function handleCreateLand(e) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      if (editingLandId) {
        await landsApi.update(editingLandId, landForm);
        setEditingLandId(null);
      } else {
        await landsApi.create(landForm);
      }
      setLandForm(BLANK_LAND);
      setRightTab('lands');
      loadAll(query, status);
    } catch (err) {
      setError(apiErrorMessage(err, 'Could not save the land record.'));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDeleteLand(land) {
    if (!window.confirm(`Delete land "${land.land_name}"?`)) return;
    try {
      await landsApi.delete(land.id);
      if (editingLandId === land.id) {
        setEditingLandId(null);
        setLandForm(BLANK_LAND);
      }
      loadAll(query, status);
    } catch (err) {
      setError(apiErrorMessage(err, 'Could not delete land.'));
    }
  }

  function startEditBuyer(buyer) {
    setLeftTab('buyer');
    setEditingBuyerId(buyer.id);
    setBuyerForm({
      buyer_name: buyer.buyer_name ?? '',
      contact: buyer.contact ?? '',
      address: buyer.address ?? '',
      desired_cent: buyer.desired_cent ?? '',
      desired_rate_per_cent: buyer.desired_rate_per_cent ?? '',
      advance: buyer.advance ?? '0',
      land_id: buyer.land_id ?? '',
    });
    setError(null);
  }

  function cancelEditBuyer() {
    setEditingBuyerId(null);
    setBuyerForm(BLANK_BUYER);
    setError(null);
  }

  async function handleDeleteBuyer(buyer) {
    if (!window.confirm(`Delete buyer "${buyer.buyer_name}"?`)) return;
    setError(null);
    try {
      await landsApi.deleteBuyer(buyer.id);
      if (editingBuyerId === buyer.id) cancelEditBuyer();
      if (viewingBuyer?.id === buyer.id) setViewingBuyer(null);
      loadAll(query, status);
    } catch (err) {
      setError(apiErrorMessage(err, 'Could not delete buyer.'));
    }
  }

  async function handleCreateBuyer(e) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      if (editingBuyerId) {
        await landsApi.updateBuyer(editingBuyerId, buyerForm);
        setEditingBuyerId(null);
        setBuyerForm(BLANK_BUYER);
        setRightTab('buyers');
        loadAll(query, status);
        return;
      }
      if (buyerForm.land_id) {
        const offerTotal = Number(buyerForm.desired_cent || 0) * Number(buyerForm.desired_rate_per_cent || 0);
        await landsApi.addBuyer(buyerForm.land_id, {
          buyer_name: buyerForm.buyer_name,
          contact: buyerForm.contact,
          address: buyerForm.address,
          offer_amount: String(offerTotal),
          advance: buyerForm.advance || '0',
        });
      } else {
        await landsApi.createBuyer(buyerForm);
      }
      setBuyerForm(BLANK_BUYER);
      setRightTab(buyerForm.land_id ? 'paired' : 'buyers');
      loadAll(query, status);
    } catch (err) {
      setError(apiErrorMessage(err, 'Could not save buyer requirement.'));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleToggleLandStatus(land) {
    setError(null);
    try {
      const nextStatus = land.status === 'closed' ? 'available' : 'closed';
      await landsApi.setStatus(land.id, nextStatus);
      loadAll(query, status);
    } catch (err) {
      setError(apiErrorMessage(err, 'Could not update land status.'));
    }
  }

  async function handleConfirmPair() {
    if (!pairTarget) return;
    setSubmitting(true);
    setError(null);
    try {
      await landSalesApi.confirm(pairTarget.land.id, {
        seller_id: pairTarget.land.seller_id || null,
        buyer_id: pairTarget.buyer.id,
        sale_amount: String(pairTarget.buyerOffer),
        sale_date: new Date().toISOString().slice(0, 10),
        agreement_details: 'Paired via Seller-Buyer match',
      });
      setPairTarget(null);
      setRightTab('lands');
      loadAll(query, status);
    } catch (err) {
      setError(apiErrorMessage(err, 'Could not confirm pairing.'));
    } finally {
      setSubmitting(false);
    }
  }

  const buyerEstimatedBudget = (Number(buyerForm.desired_cent || 0) * Number(buyerForm.desired_rate_per_cent || 0));

  const openLands = useMemo(
    () => lands.filter((l) => l.status !== 'sold' && l.status !== 'closed'),
    [lands],
  );

  const suggestedSellingPlaces = useMemo(() => {
    const reqCent = Number(buyerForm.desired_cent || 0);
    const reqRate = Number(buyerForm.desired_rate_per_cent || 0);
    if (reqCent <= 0 && reqRate <= 0) return [];

    return openLands
      .filter((l) => {
        const lCent = Number(l.total_cent || 0);
        const lRate = Number(l.rate_per_cent || 0);
        const centOk = reqCent <= 0 || (lCent > 0 && Math.abs(lCent - reqCent) / lCent <= 0.35);
        const rateOk = reqRate <= 0 || (lRate > 0 && reqRate / lRate >= 0.85);
        return centOk && rateOk;
      })
      .slice(0, 3);
  }, [openLands, buyerForm.desired_cent, buyerForm.desired_rate_per_cent]);

  const soldCount = lands.filter((l) => l.status === 'sold').length;
  const waitingBuyersCount = buyers.filter((b) => !b.land_id).length;

  return (
    <div className="flex min-h-screen flex-col bg-gradient-to-br from-[#F5F3FF] via-[#F8FAFC] to-[#EEF2FF] lg:h-screen lg:overflow-hidden">
      <AppHeader />

      <div className="flex flex-1 flex-col gap-3 p-4 lg:min-h-0 lg:overflow-hidden">
        {/* Lands Summary Strip */}
        <div className="grid shrink-0 grid-cols-2 gap-3 lg:grid-cols-4">
          <div className="rounded-2xl border border-[#EDE9FE] bg-white px-4 py-3.5 shadow-card transition-shadow hover:shadow-card-hover">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">{t('lands')}</p>
            <p className="mt-1 text-xl font-bold tabular-nums text-[#1E1B4B]">{lands.length}</p>
          </div>
          <div className="rounded-2xl border border-[#EDE9FE] bg-white px-4 py-3.5 shadow-card transition-shadow hover:shadow-card-hover">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">{t('available')}</p>
            <p className="mt-1 text-xl font-bold tabular-nums text-[#059669]">{openLands.length}</p>
          </div>
          <div className="rounded-2xl border border-[#EDE9FE] bg-white px-4 py-3.5 shadow-card transition-shadow hover:shadow-card-hover">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">{t('sold')}</p>
            <p className="mt-1 text-xl font-bold tabular-nums text-[#6D28D9]">{soldCount}</p>
          </div>
          <div className="rounded-2xl border border-[#EDE9FE] bg-white px-4 py-3.5 shadow-card transition-shadow hover:shadow-card-hover">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">{t('waitingMatch')}</p>
            <p className="mt-1 text-xl font-bold tabular-nums text-[#E9A23B]">{waitingBuyersCount}</p>
          </div>
        </div>

        <main className="flex flex-1 flex-col gap-4 lg:min-h-0 lg:flex-row lg:overflow-hidden">
          {/* LEFT: Land (Seller) / Buyer Form */}
          <section className="flex w-full shrink-0 flex-col justify-between rounded-2xl border border-[#EDE9FE] bg-white p-4 shadow-card lg:w-[340px]">
            <div>
              <div className="flex rounded-lg bg-gradient-to-br from-[#F5F3FF] via-[#F8FAFC] to-[#EEF2FF] p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => { setLeftTab('land'); setError(null); }}
                  className={`flex-1 rounded-md py-1.5 font-semibold transition-colors ${leftTab === 'land' ? 'bg-white text-[#6D28D9] shadow-sm' : 'text-[#64748B]'}`}
                >
                  + {t('addLand')}
                </button>
              <button
                type="button"
                onClick={() => { setLeftTab('buyer'); setError(null); }}
                className={`flex-1 rounded-md py-1.5 font-semibold transition-colors ${leftTab === 'buyer' ? 'bg-white text-[#6D28D9] shadow-sm' : 'text-slate-600'}`}
              >
                + Add Buyer
              </button>
            </div>

            {leftTab === 'land' ? (
              <form id="land-form" onSubmit={handleCreateLand} className="mt-3 space-y-2 text-xs">
                <Field label="Land Name *" value={landForm.land_name} onChange={(v) => setLandForm((f) => ({ ...f, land_name: v }))} required />
                <Field label="Place / Location" value={landForm.location} onChange={(v) => setLandForm((f) => ({ ...f, location: v }))} />
                <div className="grid grid-cols-2 gap-2">
                  <Field label="Survey No" value={landForm.survey_number} onChange={(v) => setLandForm((f) => ({ ...f, survey_number: v }))} />
                  <Field label="Patta No" value={landForm.patta_number} onChange={(v) => setLandForm((f) => ({ ...f, patta_number: v }))} />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <Field label="Owner / Seller" value={landForm.owner_name} onChange={(v) => setLandForm((f) => ({ ...f, owner_name: v }))} />
                  <Field label="Owner Mobile" value={landForm.owner_mobile} onChange={(v) => setLandForm((f) => ({ ...f, owner_mobile: v }))} />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <Field label="Total Cent *" type="number" step="0.01" min="0" value={landForm.total_cent} onChange={(v) => setLandForm((f) => ({ ...f, total_cent: v }))} required />
                  <Field label="Rate / Cent *" type="number" step="0.01" min="0" value={landForm.rate_per_cent} onChange={(v) => setLandForm((f) => ({ ...f, rate_per_cent: v }))} required />
                </div>
              </form>
            ) : (
              <form id="buyer-form" onSubmit={handleCreateBuyer} className="mt-3 space-y-2 text-xs">
                <div>
                  <label className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500">Link Selling Place (Optional)</label>
                  <select
                    value={buyerForm.land_id}
                    onChange={(e) => setBuyerForm((b) => ({ ...b, land_id: e.target.value }))}
                    className="mt-1 w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
                  >
                    <option value="">None (General Buyer Interest)</option>
                    {openLands.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.land_name} ({l.total_cent}c @ {money(l.rate_per_cent)})
                      </option>
                    ))}
                  </select>
                </div>
                <Field label="Buyer Name *" value={buyerForm.buyer_name} onChange={(v) => setBuyerForm((b) => ({ ...b, buyer_name: v }))} required />
                <div className="grid grid-cols-2 gap-2">
                  <Field label="Mobile / Contact" value={buyerForm.contact} onChange={(v) => setBuyerForm((b) => ({ ...b, contact: v }))} />
                  <Field label="Preferred Place" value={buyerForm.address} onChange={(v) => setBuyerForm((b) => ({ ...b, address: v }))} />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <Field label="Required Cent *" type="number" step="0.01" min="0" value={buyerForm.desired_cent} onChange={(v) => setBuyerForm((b) => ({ ...b, desired_cent: v }))} required />
                  <Field label="Rate / Cent *" type="number" step="0.01" min="0" value={buyerForm.desired_rate_per_cent} onChange={(v) => setBuyerForm((b) => ({ ...b, desired_rate_per_cent: v }))} required />
                </div>
                <div className="grid grid-cols-2 gap-2 items-end">
                  <Field label="Advance (optional)" type="number" step="0.01" min="0" value={buyerForm.advance} onChange={(v) => setBuyerForm((b) => ({ ...b, advance: v }))} />
                  {buyerEstimatedBudget > 0 && (
                    <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-800 tabular-nums">
                      Total: {money(buyerEstimatedBudget)}
                    </div>
                  )}
                </div>

                {suggestedSellingPlaces.length > 0 && (
                  <div className="rounded-xl border border-[#7C3AED]/30 bg-[#EDE9FE]/70 p-2.5">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-[#6D28D9]">
                      Auto-Suggested Selling Places
                    </p>
                    <div className="mt-1.5 space-y-1">
                      {suggestedSellingPlaces.map((s) => (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => setBuyerForm((b) => ({ ...b, land_id: s.id }))}
                          className={`flex w-full items-center justify-between rounded-lg border px-2 py-1 text-left text-[11px] transition-colors ${buyerForm.land_id === s.id ? 'border-emerald-500 bg-emerald-50 text-emerald-900' : 'border-[#EDE9FE] bg-white hover:bg-[#EDE9FE]'}`}
                        >
                          <span className="font-semibold truncate">{s.land_name} {s.location && `(${s.location})`}</span>
                          <span className="shrink-0 font-mono text-[10px] text-slate-600">{s.total_cent}c @ {money(s.rate_per_cent)}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </form>
            )}

            {error && <p className="mt-2 rounded-lg bg-rose-50 px-2.5 py-1.5 text-xs text-rose-700">{error}</p>}
          </div>

          <div className="mt-3 flex gap-2">
            {((leftTab === 'land' && editingLandId) || (leftTab === 'buyer' && editingBuyerId)) && (
              <button
                type="button"
                onClick={() => {
                  if (leftTab === 'land') {
                    setEditingLandId(null);
                    setLandForm(BLANK_LAND);
                    setError(null);
                  } else {
                    cancelEditBuyer();
                  }
                }}
                className="rounded-lg border border-[#EDE9FE] bg-white px-3 py-2 text-xs font-medium text-[#64748B] hover:bg-gradient-to-br from-[#F5F3FF] via-[#F8FAFC] to-[#EEF2FF]"
              >
                {t('cancel')}
              </button>
            )}
            <button
              type="submit"
              form={leftTab === 'land' ? 'land-form' : 'buyer-form'}
              disabled={submitting}
              className="flex-1 rounded-lg bg-gradient-to-r from-[#6D28D9] to-[#7C3AED] px-4 py-2 text-xs font-semibold text-white shadow-sm transition-colors hover:from-[#5B21B6] hover:to-[#6D28D9] disabled:opacity-50"
            >
              {submitting ? t('saving') : leftTab === 'land' ? t('save') : editingBuyerId ? t('save') : t('addBuyer')}
            </button>
          </div>
        </section>

        {/* RIGHT: 3 Tabs (Lands | Buyers | Paired Matches) + Table + Pagination */}
        <section className="flex min-w-0 flex-1 flex-col overflow-hidden rounded-2xl border border-[#EDE9FE] bg-white shadow-card">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-2.5 shrink-0">
            <div className="flex rounded-lg bg-slate-100 p-0.5 text-xs">
              <button
                type="button"
                onClick={() => { setRightTab('lands'); setPage(1); }}
                className={`rounded-md px-3 py-1 font-semibold transition-colors ${rightTab === 'lands' ? 'bg-white text-[#6D28D9] shadow-sm' : 'text-[#64748B]'}`}
              >
                {t('lands')} ({lands.length})
              </button>
              <button
                type="button"
                onClick={() => { setRightTab('buyers'); setPage(1); }}
                className={`rounded-md px-3 py-1 font-semibold transition-colors ${rightTab === 'buyers' ? 'bg-white text-[#6D28D9] shadow-sm' : 'text-[#64748B]'}`}
              >
                {t('buyers')} ({buyers.length})
              </button>
              <button
                type="button"
                onClick={() => { setRightTab('paired'); setPage(1); }}
                className={`rounded-md px-3 py-1 font-semibold transition-colors ${rightTab === 'paired' ? 'bg-[#059669] text-white shadow-sm' : 'text-[#059669]'}`}
              >
                {t('pairedMatches')} ({pairedMatches.length})
              </button>
            </div>

            <form onSubmit={handleSearch} className="flex flex-wrap gap-2">
              <input
                value={query}
                onChange={(e) => { setQuery(e.target.value); setPage(1); }}
                placeholder="Search land, place, owner, buyer…"
                className="w-52 rounded-lg border border-slate-200 px-3 py-1.5 text-xs"
              />
              {rightTab === 'buyers' && (
                <select
                  value={buyerStateFilter}
                  onChange={(e) => { setBuyerStateFilter(e.target.value); setPage(1); }}
                  className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
                >
                  <option value="all">{t('allStates')}</option>
                  <option value="waiting">{t('waitingMatch')}</option>
                  <option value="assigned">{t('assigned')}</option>
                </select>
              )}
              {rightTab === 'lands' && (
                <select
                  value={status}
                  onChange={(e) => {
                    const nextStatus = e.target.value;
                    setStatus(nextStatus);
                    setPage(1);
                    loadAll(query.trim(), nextStatus);
                  }}
                  className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
                >
                  <option value="">{t('allStatuses')}</option>
                  <option value="available">{t('available')}</option>
                  <option value="reserved">{t('reserved')}</option>
                  <option value="under_negotiation">{t('underNegotiation')}</option>
                  <option value="sold">{t('sold')}</option>
                  <option value="closed">{t('closed')}</option>
                </select>
              )}
              <button type="submit" className="rounded-lg bg-gradient-to-r from-[#6D28D9] to-[#7C3AED] px-3 py-1.5 text-xs font-semibold text-white hover:from-[#5B21B6] hover:to-[#6D28D9]">
                {t('search')}
              </button>
              {(query !== '' || status !== '' || buyerStateFilter !== 'all') && (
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
            {loading ? (
              <p className="p-8 text-center text-xs text-slate-400">Loading…</p>
            ) : rightTab === 'lands' ? (
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 z-10 border-b border-[#EDE9FE] bg-[#F5F3FF] text-[11px] font-bold uppercase tracking-wider text-[#1E1B4B]">
                  <tr>
                    <th className="px-3 py-2.5">Land &amp; Owner</th>
                    <th className="px-3 py-2.5">Place</th>
                    <th className="px-3 py-2.5 text-right">Cent</th>
                    <th className="px-3 py-2.5 text-right">Rate / Cent</th>
                    <th className="px-3 py-2.5 text-right">Total Value</th>
                    <th className="px-3 py-2.5">Status</th>
                    <th className="px-3 py-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {paged.pageItems.length === 0 && <tr><td colSpan={7} className="px-4 py-8 text-center text-slate-400">No lands found.</td></tr>}
                  {paged.pageItems.map((l) => {
                    const isOpen = l.status !== 'sold' && l.status !== 'closed';
                    return (
                      <tr key={l.id} className="hover:bg-[#EDE9FE]/40 transition-colors">
                        <td className="px-3 py-2.5">
                          <div className="font-semibold text-slate-900">{l.land_name}</div>
                          <div className="text-[11px] text-slate-500">Owner: {l.seller_name || l.owner_name || '—'}</div>
                        </td>
                        <td className="px-3 py-2.5 text-slate-600">{l.location || '—'}</td>
                        <td className="px-3 py-2.5 text-right tabular-nums text-slate-700">{l.total_cent}</td>
                        <td className="px-3 py-2.5 text-right tabular-nums text-slate-700">{money(l.rate_per_cent)}</td>
                        <td className="px-3 py-2.5 text-right font-semibold tabular-nums text-slate-900">{money(l.total_land_value)}</td>
                        <td className="px-3 py-2.5">
                          <span className={'rounded-full px-2 py-0.5 text-[10px] font-semibold capitalize ' + (STATUS_STYLES[l.status] ?? 'bg-slate-100 text-slate-700')}>
                            {l.status.replaceAll('_', ' ')}
                          </span>
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="flex items-center justify-end gap-1">
                            {l.status !== 'sold' && (
                              <button
                                type="button"
                                onClick={() => startEditLand(l)}
                                title="Edit Land"
                                aria-label="Edit Land"
                                className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                              >
                                <EditIcon className="h-3.5 w-3.5" />
                              </button>
                            )}
                            {l.status !== 'sold' && (
                              <button
                                type="button"
                                onClick={() => handleToggleLandStatus(l)}
                                title={l.status === 'closed' ? 'Activate Land' : 'Deactivate / Close Land'}
                                aria-label="Toggle Land Status"
                                className={`rounded-lg border border-slate-200 p-1.5 ${l.status === 'closed' ? 'text-emerald-600 hover:bg-emerald-50' : 'text-amber-600 hover:bg-amber-50'}`}
                              >
                                <PowerIcon className="h-3.5 w-3.5" />
                              </button>
                            )}
                            <Link
                              to={`/lands/${l.id}`}
                              title="View / Manage Land"
                              aria-label="View Land"
                              className="inline-flex rounded-lg border border-slate-200 p-1.5 text-[#6D28D9] hover:bg-[#EDE9FE]"
                            >
                              <EyeIcon className="h-3.5 w-3.5" />
                            </Link>
                            {l.status !== 'sold' && (
                              <button
                                type="button"
                                onClick={() => handleDeleteLand(l)}
                                title="Delete Land"
                                aria-label="Delete Land"
                                className="rounded-lg border border-slate-200 p-1.5 text-rose-600 hover:bg-rose-50"
                              >
                                <TrashIcon className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            ) : rightTab === 'buyers' ? (
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 z-10 border-b border-[#EDE9FE] bg-[#F5F3FF] text-[11px] font-bold uppercase tracking-wider text-[#1E1B4B]">
                  <tr>
                    <th className="px-4 py-2.5">Buyer Name</th>
                    <th className="px-4 py-2.5">Contact</th>
                    <th className="px-4 py-2.5">Preferred Place</th>
                    <th className="px-4 py-2.5 text-right">Req. Cent</th>
                    <th className="px-4 py-2.5 text-right">Rate / Cent</th>
                    <th className="px-4 py-2.5 text-right">Budget / Offer</th>
                    <th className="px-4 py-2.5">State</th>
                    <th className="px-4 py-2.5 text-right">{t('actions')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {paged.pageItems.length === 0 && <tr><td colSpan={8} className="px-4 py-8 text-center text-slate-400">No buyers added yet.</td></tr>}
                  {paged.pageItems.map((b) => (
                    <tr key={b.id} className="hover:bg-[#EDE9FE]/40 transition-colors">
                      <td className="px-4 py-2.5 font-semibold text-[#1E1B4B]">{b.buyer_name}</td>
                      <td className="px-4 py-2.5 text-[#64748B]">{b.contact || '—'}</td>
                      <td className="px-4 py-2.5 text-[#64748B]">{b.address || '—'}</td>
                      <td className="px-4 py-2.5 text-right tabular-nums text-[#1E1B4B]">{b.desired_cent ?? '—'}</td>
                      <td className="px-4 py-2.5 text-right tabular-nums text-[#1E1B4B]">{b.desired_rate_per_cent ? money(b.desired_rate_per_cent) : '—'}</td>
                      <td className="px-4 py-2.5 text-right font-semibold tabular-nums text-[#059669]">{money(b.offer_amount)}</td>
                      <td className="px-4 py-2.5">
                        <span className={`rounded-md px-2 py-0.5 text-[10px] font-semibold ${
                          b.is_purchased
                            ? 'bg-[#D1FAE5] text-[#059669]'
                            : b.land_id
                              ? 'bg-[#EDE9FE] text-[#6D28D9]'
                              : 'bg-[#E9A23B]/15 text-[#B7791F]'
                        }`}>
                          {b.is_purchased ? 'Purchased' : b.land_id ? t('assigned') : t('waitingMatch')}
                        </span>
                      </td>
                      <td className="px-4 py-2.5">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => setViewingBuyer(b)}
                            title={t('view')}
                            aria-label={t('view')}
                            className="rounded-lg border border-[#EDE9FE] p-1.5 text-[#6D28D9] hover:bg-[#EDE9FE]"
                          >
                            <EyeIcon className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => startEditBuyer(b)}
                            title={t('edit')}
                            aria-label={t('edit')}
                            className="rounded-lg border border-[#EDE9FE] p-1.5 text-[#1E1B4B] hover:bg-gradient-to-br from-[#F5F3FF] via-[#F8FAFC] to-[#EEF2FF]"
                          >
                            <EditIcon className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteBuyer(b)}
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
            ) : (
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 z-10 border-b border-[#EDE9FE] bg-[#F5F3FF] text-[11px] font-bold uppercase tracking-wider text-[#1E1B4B]">
                  <tr>
                    <th className="px-3 py-2.5">Seller / Land</th>
                    <th className="px-3 py-2.5 text-right">Land Cent &amp; Rate</th>
                    <th className="px-3 py-2.5">Matched Buyer</th>
                    <th className="px-3 py-2.5 text-right">Buyer Cent &amp; Rate</th>
                    <th className="px-3 py-2.5 text-center">Match</th>
                    <th className="px-3 py-2.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {paged.pageItems.length === 0 && (
                    <tr>
                      <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                        No Seller-Buyer cent/rate matches yet. Add a buyer with matching cent &amp; rate!
                      </td>
                    </tr>
                  )}
                  {paged.pageItems.map((p) => (
                    <tr key={p.id} className="hover:bg-emerald-50/40 transition-colors">
                      <td className="px-3 py-2.5">
                        <div className="font-semibold text-slate-900">{p.land.land_name}</div>
                        <div className="text-[11px] text-slate-500">
                          {p.land.owner_name || 'Seller'} {p.land.location && `· ${p.land.location}`}
                        </div>
                      </td>
                      <td className="px-3 py-2.5 text-right tabular-nums">
                        <div className="font-semibold text-slate-900">{p.land.total_cent}c @ {money(p.land.rate_per_cent)}</div>
                        <div className="text-[10px] text-slate-400">{money(p.landTotal)}</div>
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="font-semibold text-emerald-700">{p.buyer.buyer_name}</div>
                        <div className="text-[11px] text-slate-500">{p.buyer.contact || 'No contact'} {p.buyer.address && `· ${p.buyer.address}`}</div>
                      </td>
                      <td className="px-3 py-2.5 text-right tabular-nums">
                        <div className="font-semibold text-emerald-700">{p.buyerCent}c @ {money(p.buyerRate)}</div>
                        <div className="text-[10px] text-slate-400">{money(p.buyerOffer)}</div>
                      </td>
                      <td className="px-3 py-2.5 text-center">
                        <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                          {p.matchPct}% Match
                        </span>
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => setPairTarget(p)}
                          title="Pair Seller & Buyer"
                          className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-700"
                        >
                          <CheckIcon className="h-3.5 w-3.5" />
                          Pair?
                        </button>
                      </td>
                    </tr>
                  ))}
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

      {/* Read-Only Buyer Details Modal */}
      {viewingBuyer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#4C1D95]/50 px-4">
          <div className="w-full max-w-md rounded-xl border border-[#EDE9FE] bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#EDE9FE] pb-3">
              <h2 className="text-base font-bold text-[#1E1B4B]">{viewingBuyer.buyer_name}</h2>
              <span className={`rounded-md px-2 py-0.5 text-[10px] font-semibold ${
                viewingBuyer.is_purchased
                  ? 'bg-[#D1FAE5] text-[#059669]'
                  : viewingBuyer.land_id
                    ? 'bg-[#EDE9FE] text-[#6D28D9]'
                    : 'bg-[#E9A23B]/15 text-[#B7791F]'
              }`}>
                {viewingBuyer.is_purchased ? 'Purchased' : viewingBuyer.land_id ? t('assigned') : t('waitingMatch')}
              </span>
            </div>
            <dl className="mt-4 space-y-2 text-xs">
              <div className="flex justify-between"><dt className="text-[#64748B]">{t('mobile')}</dt><dd className="font-medium text-[#1E1B4B]">{viewingBuyer.contact || '—'}</dd></div>
              <div className="flex justify-between"><dt className="text-[#64748B]">{t('address')}</dt><dd className="font-medium text-[#1E1B4B]">{viewingBuyer.address || '—'}</dd></div>
              <div className="flex justify-between"><dt className="text-[#64748B]">{t('cent')}</dt><dd className="font-medium tabular-nums text-[#1E1B4B]">{viewingBuyer.desired_cent ?? '—'}</dd></div>
              <div className="flex justify-between"><dt className="text-[#64748B]">{t('ratePerCent')}</dt><dd className="font-medium tabular-nums text-[#1E1B4B]">{viewingBuyer.desired_rate_per_cent ? money(viewingBuyer.desired_rate_per_cent) : '—'}</dd></div>
              <div className="flex justify-between"><dt className="text-[#64748B]">{t('totalValue')}</dt><dd className="font-bold tabular-nums text-[#059669]">{money(viewingBuyer.offer_amount)}</dd></div>
              <div className="flex justify-between"><dt className="text-[#64748B]">Advance</dt><dd className="font-medium tabular-nums text-[#1E1B4B]">{money(viewingBuyer.advance)}</dd></div>
              <div className="flex justify-between"><dt className="text-[#64748B]">Balance</dt><dd className="font-medium tabular-nums text-[#1E1B4B]">{money(viewingBuyer.balance)}</dd></div>
            </dl>
            <div className="mt-5 flex justify-end">
              <button
                type="button"
                onClick={() => setViewingBuyer(null)}
                className="rounded-lg bg-gradient-to-r from-[#6D28D9] to-[#7C3AED] px-4 py-1.5 text-xs font-semibold text-white hover:from-[#5B21B6] hover:to-[#6D28D9]"
              >
                {t('close')}
              </button>
            </div>
          </div>
        </div>
      )}

      {pairTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 px-4">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
            <h2 className="text-base font-bold text-slate-900">Do you want to pair Seller &amp; Buyer?</h2>
            <p className="mt-1 text-xs text-slate-500">
              Confirming this pair will link <strong>{pairTarget.land.land_name}</strong> with <strong>{pairTarget.buyer.buyer_name}</strong>. Open Land View to record the one-time full payment and mark the land as sold.
            </p>
            <div className="mt-4 space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-500">Seller / Land</span>
                <span className="font-semibold text-slate-900">{pairTarget.land.land_name} ({pairTarget.land.total_cent}c)</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Buyer</span>
                <span className="font-semibold text-emerald-700">{pairTarget.buyer.buyer_name} ({pairTarget.buyerCent}c)</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Land Asking</span>
                <span className="font-semibold tabular-nums">{money(pairTarget.landTotal)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Paired Sale Amount</span>
                <span className="font-bold text-[#6D28D9] tabular-nums">{money(pairTarget.buyerOffer)}</span>
              </div>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPairTarget(null)}
                className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={handleConfirmPair}
                className="rounded-lg bg-emerald-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                {submitting ? 'Confirming…' : 'Yes, Pair & Confirm'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function Field({ label, value, onChange, required, type = 'text', step, min }) {
  return (
    <div>
      <label className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500">{label}</label>
      <input
        type={type}
        step={step}
        min={min}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        required={required}
        className="mt-1 w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
      />
    </div>
  );
}
