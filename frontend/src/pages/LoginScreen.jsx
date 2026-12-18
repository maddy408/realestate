import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { authApi } from '../api/authApi';
import { apiErrorMessage } from '../api/client';
import { EyeIcon, EyeOffIcon } from '../components/Icons';
import { useAppStore } from '../store/useAppStore';
import { useAuthStore } from '../store/useAuthStore';
import { useT } from '../support/i18n';

export default function LoginScreen() {
  const t = useT();
  const navigate = useNavigate();
  const location = useLocation();
  const mode = useAppStore((s) => s.mode);
  const setSession = useAuthStore((s) => s.setSession);

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const { token, user } = await authApi.login(username.trim(), password);
      setSession(token, user);
      navigate('/', { replace: true });
    } catch (err) {
      setError(apiErrorMessage(err, 'Could not log in.'));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-[#2E1065] via-[#4C1D95] to-[#6D28D9] px-4 py-10">
      <form onSubmit={handleSubmit} className="w-full max-w-sm rounded-2xl border border-white/20 bg-white p-8 shadow-2xl">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-gradient-to-r from-[#6D28D9] to-[#7C3AED] text-sm font-bold text-white shadow-sm">
            RF
          </span>
          <div className="min-w-0">
            <h1 className="text-lg font-bold tracking-tight text-[#1E1B4B]">{t('signIn')}</h1>
            <p className="text-xs text-[#64748B]">
              <ModeBadge mode={mode} /> &middot; {t('loginSubtitle')}
            </p>
          </div>
        </div>

        {location.state?.justCompletedSetup && (
          <p className="mt-4 rounded-lg border border-[#16A36A]/30 bg-[#059669]/10 px-3 py-2 text-xs font-medium text-[#059669]">
            {t('createAdmin')} — {t('signIn')}
          </p>
        )}

        <div className="mt-6 space-y-4">
          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">{t('username')}</label>
            <input
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              autoComplete="username"
              required
              autoFocus
              className="mt-1.5 w-full rounded-lg border border-[#EDE9FE] px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">{t('password')}</label>
            <div className="relative mt-1.5">
              <input
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="current-password"
                required
                className="w-full rounded-lg border border-[#EDE9FE] px-3 py-2 pr-9 text-sm"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                tabIndex={-1}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute inset-y-0 right-0 flex items-center px-2.5 text-[#64748B] hover:text-[#1E1B4B]"
              >
                {showPassword ? <EyeOffIcon className="h-4 w-4" /> : <EyeIcon className="h-4 w-4" />}
              </button>
            </div>
          </div>
        </div>

        {error && <p className="mt-4 rounded-lg border border-[#DC4545]/30 bg-[#E11D48]/10 px-3 py-2 text-xs text-[#E11D48]">{error}</p>}

        <button
          type="submit"
          disabled={submitting}
          className="mt-6 w-full rounded-lg bg-gradient-to-r from-[#6D28D9] to-[#7C3AED] px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:from-[#5B21B6] hover:to-[#6D28D9] disabled:opacity-50"
        >
          {submitting ? t('signingIn') : t('signIn')}
        </button>
      </form>
    </div>
  );
}

function ModeBadge({ mode }) {
  if (!mode) return null;
  return <span className="font-medium">{mode === 'offline' ? 'Offline' : 'Online'}</span>;
}
