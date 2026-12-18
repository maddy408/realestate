import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { authApi } from '../api/authApi';
import { apiErrorMessage } from '../api/client';
import { useAppStore } from '../store/useAppStore';
import { useT } from '../support/i18n';

export default function FirstAdminScreen() {
  const t = useT();
  const navigate = useNavigate();
  const mode = useAppStore((s) => s.mode);
  const [form, setForm] = useState({ fullName: '', username: '', password: '', confirm: '' });
  const [error, setError] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  function update(field) {
    return (e) => setForm((f) => ({ ...f, [field]: e.target.value }));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError(null);

    if (form.password !== form.confirm) {
      setError('Passwords do not match.');
      return;
    }

    setSubmitting(true);
    try {
      await authApi.setup(form.username.trim(), form.password, form.fullName.trim());
      navigate('/login', { replace: true, state: { justCompletedSetup: true } });
    } catch (err) {
      setError(apiErrorMessage(err, 'Could not create the admin account.'));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#4C1D95] px-4 py-10">
      <form onSubmit={handleSubmit} className="w-full max-w-md rounded-xl border border-[#EDE9FE] bg-white p-8 shadow-2xl">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-gradient-to-r from-[#6D28D9] to-[#7C3AED] text-sm font-bold text-white shadow-sm">
            RF
          </span>
          <div className="min-w-0">
            <h1 className="text-lg font-bold tracking-tight text-[#1E1B4B]">{t('createAdmin')}</h1>
            <p className="text-xs text-[#64748B]">{t('firstTimeSetup')} ({mode === 'offline' ? 'SQLite' : 'MySQL'})</p>
          </div>
        </div>
        <p className="mt-3 text-xs text-[#64748B]">
          {t('firstAdminDesc')}
        </p>

        <div className="mt-5 space-y-4">
          <Field label={t('fullName')} value={form.fullName} onChange={update('fullName')} autoComplete="name" />
          <Field label={t('username')} value={form.username} onChange={update('username')} autoComplete="username" />
          <Field label={t('password')} type="password" value={form.password} onChange={update('password')} autoComplete="new-password" />
          <Field label={`${t('confirm')} ${t('password')}`} type="password" value={form.confirm} onChange={update('confirm')} autoComplete="new-password" />
        </div>

        {error && <p className="mt-4 rounded-lg border border-[#DC4545]/30 bg-[#E11D48]/10 px-3 py-2 text-xs text-[#E11D48]">{error}</p>}

        <button
          type="submit"
          disabled={submitting}
          className="mt-6 w-full rounded-lg bg-gradient-to-r from-[#6D28D9] to-[#7C3AED] px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:from-[#5B21B6] hover:to-[#6D28D9] disabled:opacity-50"
        >
          {submitting ? t('creatingAccount') : t('createAdmin')}
        </button>
      </form>
    </div>
  );
}

function Field({ label, value, onChange, type = 'text', autoComplete }) {
  return (
    <div>
      <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500">{label}</label>
      <input
        type={type}
        value={value}
        onChange={onChange}
        autoComplete={autoComplete}
        required
        className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
      />
    </div>
  );
}
