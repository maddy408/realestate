import { useEffect, useState } from 'react';
import AppHeader from '../components/AppHeader';
import { networkSettingsApi } from '../api/networkSettingsApi';
import { apiErrorMessage } from '../api/client';
import { useReceiptSettingsStore } from '../store/useReceiptSettingsStore';
import { useT } from '../support/i18n';

export default function SettingsPage() {
  const t = useT();
  const [status, setStatus] = useState(null);
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);

  const rs = useReceiptSettingsStore();
  const [form, setForm] = useState({
    companyName: rs.companyName,
    companyAddress: rs.companyAddress,
    companyPhone: rs.companyPhone,
    footerNote: rs.footerNote,
    invoicePrefix: rs.invoicePrefix,
    voucherPrefix: rs.voucherPrefix,
    paperSize: rs.paperSize,
    printerName: rs.printerName,
    printCopies: rs.printCopies,
    autoPrint: rs.autoPrint,
  });
  const [savedToast, setSavedToast] = useState(false);

  function load() {
    networkSettingsApi.get().then(setStatus).catch((err) => setError(apiErrorMessage(err)));
  }

  useEffect(load, []);

  async function toggle() {
    setSaving(true);
    setError(null);
    try {
      const next = await networkSettingsApi.update(!status.lan_access_enabled);
      setStatus(next);
    } catch (err) {
      setError(apiErrorMessage(err, 'Could not update this setting.'));
    } finally {
      setSaving(false);
    }
  }

  function saveReceiptSettings(e) {
    e.preventDefault();
    rs.updateSettings({
      ...form,
      companyName: form.companyName.trim() || 'Real Estate & Finance Management',
      companyAddress: form.companyAddress.trim(),
      companyPhone: form.companyPhone.trim(),
      footerNote: form.footerNote.trim(),
      invoicePrefix: form.invoicePrefix.trim() || 'INV-',
      voucherPrefix: form.voucherPrefix.trim() || 'VCH-',
      printerName: form.printerName.trim() || 'Default System Printer',
      printCopies: Number(form.printCopies) || 1,
    });
    setSavedToast(true);
    setTimeout(() => setSavedToast(false), 2500);
  }

  return (
    <div className="flex min-h-screen flex-col bg-gradient-to-br from-[#F5F3FF] via-[#F8FAFC] to-[#EEF2FF]">
      <AppHeader />

      <div className="mx-auto w-full max-w-6xl flex-1 space-y-5 px-4 py-5 sm:px-6">
        {/* Page Title Header */}
        <section className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-[#6D28D9] to-[#7C3AED] text-white shadow-md">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-5 w-5">
                <circle cx="12" cy="12" r="3" />
                <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.604.852.997 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z" />
              </svg>
            </span>
            <div>
              <h1 className="text-lg font-bold tracking-tight text-[#1E1B4B] sm:text-xl">{t('settings')}</h1>
              <p className="text-xs text-[#64748B]">{t('receiptPrinterSettings')} &amp; Network Access</p>
            </div>
          </div>
        </section>

        <main className="grid gap-5 lg:grid-cols-12">
          {/* LEFT: Printer, Invoice Prefix & Company Settings */}
          <section className="flex flex-col justify-between overflow-hidden rounded-2xl border border-[#EDE9FE] bg-white shadow-card lg:col-span-7">
            <div>
              <div className="flex items-center justify-between bg-gradient-to-r from-[#5B21B6] via-[#6D28D9] to-[#7C3AED] px-5 py-3.5 text-white">
                <div className="flex items-center gap-2">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-4 w-4">
                    <polyline points="6 9 6 2 18 2 18 9" />
                    <path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" />
                    <rect x="6" y="14" width="12" height="8" />
                  </svg>
                  <h2 className="text-sm font-bold">{t('receiptPrinterSettings')}</h2>
                </div>
                <span className="rounded-full bg-white/20 px-2.5 py-0.5 text-[11px] font-semibold">
                  {form.paperSize}
                </span>
              </div>

              <form id="receipt-settings-form" onSubmit={saveReceiptSettings} className="space-y-5 p-5 text-xs">
                {/* Sub-section 1: Company & Branding */}
                <div className="space-y-3 rounded-xl border border-[#EDE9FE] bg-[#F5F3FF]/40 p-4">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#5B21B6]">Company &amp; Branding</p>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className="block text-[10px] font-semibold uppercase tracking-wider text-[#64748B]">{t('companyName')}</label>
                      <input
                        value={form.companyName}
                        onChange={(e) => setForm((f) => ({ ...f, companyName: e.target.value }))}
                        required
                        className="mt-1 w-full rounded-xl border border-[#DDD6FE] bg-white px-3 py-2 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-semibold uppercase tracking-wider text-[#64748B]">Phone Number</label>
                      <input
                        value={form.companyPhone}
                        onChange={(e) => setForm((f) => ({ ...f, companyPhone: e.target.value }))}
                        placeholder="+91 98765 43210"
                        className="mt-1 w-full rounded-xl border border-[#DDD6FE] bg-white px-3 py-2 text-xs"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-[10px] font-semibold uppercase tracking-wider text-[#64748B]">Office Address</label>
                    <input
                      value={form.companyAddress}
                      onChange={(e) => setForm((f) => ({ ...f, companyAddress: e.target.value }))}
                      className="mt-1 w-full rounded-xl border border-[#DDD6FE] bg-white px-3 py-2 text-xs"
                    />
                  </div>
                </div>

                {/* Sub-section 2: Document Numbering & Footer */}
                <div className="space-y-3 rounded-xl border border-[#EDE9FE] bg-[#F5F3FF]/40 p-4">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#5B21B6]">Invoice &amp; Voucher Prefixes</p>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className="block text-[10px] font-semibold uppercase tracking-wider text-[#64748B]">Invoice / Receipt Prefix</label>
                      <input
                        value={form.invoicePrefix}
                        onChange={(e) => setForm((f) => ({ ...f, invoicePrefix: e.target.value }))}
                        placeholder="INV-"
                        className="mt-1 w-full rounded-xl border border-[#DDD6FE] bg-white px-3 py-2 font-mono text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-semibold uppercase tracking-wider text-[#64748B]">Voucher Prefix</label>
                      <input
                        value={form.voucherPrefix}
                        onChange={(e) => setForm((f) => ({ ...f, voucherPrefix: e.target.value }))}
                        placeholder="VCH-"
                        className="mt-1 w-full rounded-xl border border-[#DDD6FE] bg-white px-3 py-2 font-mono text-xs"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-[10px] font-semibold uppercase tracking-wider text-[#64748B]">Receipt Footer Note</label>
                    <input
                      value={form.footerNote}
                      onChange={(e) => setForm((f) => ({ ...f, footerNote: e.target.value }))}
                      className="mt-1 w-full rounded-xl border border-[#DDD6FE] bg-white px-3 py-2 text-xs"
                    />
                  </div>
                </div>

                {/* Sub-section 3: Printer & Paper */}
                <div className="space-y-3 rounded-xl border border-[#EDE9FE] bg-[#F5F3FF]/40 p-4">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#5B21B6]">Printer &amp; Paper Setup</p>
                  <div className="grid gap-3 sm:grid-cols-3">
                    <div>
                      <label className="block text-[10px] font-semibold uppercase tracking-wider text-[#64748B]">Paper Size</label>
                      <select
                        value={form.paperSize}
                        onChange={(e) => setForm((f) => ({ ...f, paperSize: e.target.value }))}
                        className="mt-1 w-full rounded-xl border border-[#DDD6FE] bg-white px-3 py-2 text-xs"
                      >
                        <option value="58mm">Thermal 58mm</option>
                        <option value="80mm">Thermal 80mm</option>
                        <option value="A5">A5 Half-Page</option>
                        <option value="A4">A4 Full-Page</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[10px] font-semibold uppercase tracking-wider text-[#64748B]">Print Copies</label>
                      <select
                        value={form.printCopies}
                        onChange={(e) => setForm((f) => ({ ...f, printCopies: Number(e.target.value) }))}
                        className="mt-1 w-full rounded-xl border border-[#DDD6FE] bg-white px-3 py-2 text-xs"
                      >
                        <option value={1}>1 Copy</option>
                        <option value={2}>2 Copies</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[10px] font-semibold uppercase tracking-wider text-[#64748B]">Printer Name</label>
                      <input
                        value={form.printerName}
                        onChange={(e) => setForm((f) => ({ ...f, printerName: e.target.value }))}
                        className="mt-1 w-full rounded-xl border border-[#DDD6FE] bg-white px-3 py-2 text-xs"
                      />
                    </div>
                  </div>

                  <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-[#EDE9FE] bg-white px-3.5 py-2.5 text-xs font-medium text-[#1E1B4B]">
                    <input
                      type="checkbox"
                      checked={form.autoPrint}
                      onChange={(e) => setForm((f) => ({ ...f, autoPrint: e.target.checked }))}
                      className="rounded border-[#DDD6FE] text-[#6D28D9] focus:ring-[#7C3AED]"
                    />
                    Automatically open browser print dialog when a receipt is generated
                  </label>
                </div>

                {savedToast && (
                  <p className="rounded-xl border border-[#059669]/30 bg-[#059669]/10 px-4 py-2.5 text-xs font-semibold text-[#047857]">
                    Printer &amp; invoice settings saved!
                  </p>
                )}
              </form>
            </div>

            <div className="flex items-center justify-end border-t border-[#EDE9FE] bg-[#F5F3FF]/50 px-5 py-3.5">
              <button
                type="submit"
                form="receipt-settings-form"
                className="rounded-xl bg-gradient-to-r from-[#6D28D9] to-[#7C3AED] px-6 py-2.5 text-xs font-semibold text-white shadow-sm transition-all hover:from-[#5B21B6] hover:to-[#6D28D9]"
              >
                {t('saveSettings')}
              </button>
            </div>
          </section>

          {/* RIGHT: Network Access Settings */}
          <section className="flex flex-col overflow-hidden rounded-2xl border border-[#EDE9FE] bg-white shadow-card lg:col-span-5">
            <div className="flex items-center justify-between bg-gradient-to-r from-[#4C1D95] to-[#6D28D9] px-5 py-3.5 text-white">
              <div className="flex items-center gap-2">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-4 w-4">
                  <rect x="2" y="2" width="20" height="8" rx="2" />
                  <rect x="2" y="14" width="20" height="8" rx="2" />
                  <line x1="6" y1="6" x2="6.01" y2="6" />
                  <line x1="6" y1="18" x2="6.01" y2="18" />
                </svg>
                <h2 className="text-sm font-bold">Network Access</h2>
              </div>
              {status && (
                <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${status.lan_access_enabled ? 'bg-[#059669] text-white' : 'bg-white/20 text-white'}`}>
                  {status.lan_access_enabled ? 'LAN Enabled' : 'Local Only'}
                </span>
              )}
            </div>

            <div className="flex-1 space-y-4 p-5">
              <p className="text-xs leading-relaxed text-[#64748B]">
                By default this application only answers requests from this same computer. Turn this on so other
                computers on your office network can connect to it too &mdash; reading and writing the SAME local data.
              </p>

              {error && (
                <p className="rounded-xl border border-[#E11D48]/30 bg-[#E11D48]/10 px-3.5 py-2.5 text-xs font-medium text-[#E11D48]">
                  {error}
                </p>
              )}

              {status && (
                <>
                  <div className="flex items-center justify-between gap-4 rounded-xl border border-[#EDE9FE] bg-[#F5F3FF]/60 px-4 py-3.5">
                    <div>
                      <p className="text-xs font-bold text-[#1E1B4B]">Allow other computers on this network to connect</p>
                      <p className="mt-0.5 text-[11px] text-[#64748B]">Takes effect the next time the application is restarted.</p>
                    </div>
                    <button
                      type="button"
                      onClick={toggle}
                      disabled={saving}
                      aria-pressed={status.lan_access_enabled}
                      className={
                        'relative h-6 w-11 shrink-0 rounded-full transition-colors disabled:opacity-50 ' +
                        (status.lan_access_enabled ? 'bg-[#6D28D9]' : 'bg-slate-300')
                      }
                    >
                      <span
                        className={
                          'absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform ' +
                          (status.lan_access_enabled ? 'translate-x-5' : 'translate-x-0.5')
                        }
                      />
                    </button>
                  </div>

                  {status.lan_access_enabled ? (
                    <div className="rounded-xl border border-[#7C3AED]/30 bg-[#EDE9FE]/60 px-4 py-3.5 text-xs text-[#1E1B4B]">
                      <p className="font-bold text-[#4C1D95]">To connect from another computer on this network:</p>
                      <ol className="mt-2 list-decimal space-y-1.5 pl-5">
                        <li>Restart this application (close with <strong>stop.bat</strong>, then run <strong>start.bat</strong>).</li>
                        <li>Run <code className="rounded bg-white px-1.5 py-0.5 font-mono text-[11px]">ipconfig</code> to find this PC&apos;s <strong>IPv4 Address</strong>.</li>
                        <li>On the other PC, choose <strong>Online Mode</strong> and enter <code className="rounded bg-white px-1.5 py-0.5 font-mono text-[11px]">http://&lt;IPv4&gt;:{status.port}/api</code>.</li>
                      </ol>
                    </div>
                  ) : (
                    <div className="rounded-xl border border-[#EDE9FE] bg-[#F8FAFC] px-4 py-3.5 text-xs text-[#64748B]">
                      <p className="font-semibold text-[#1E1B4B]">Local Mode Active</p>
                      <p className="mt-1 text-[11px]">
                        Only this computer can access the application. Enable LAN access above whenever you want team members on the same office Wi-Fi or LAN to connect.
                      </p>
                    </div>
                  )}
                </>
              )}
            </div>
          </section>
        </main>
      </div>
    </div>
  );
}
