import { useEffect, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { authApi } from '../api/authApi';
import { licenseApi } from '../api/licenseApi';
import { apiErrorMessage } from '../api/client';
import LicenseActivationGate from './LicenseActivationGate';
import { useAppStore } from '../store/useAppStore';
import { useAuthStore } from '../store/useAuthStore';
import { useT } from '../support/i18n';

export default function ModeGate({ children }) {
  const t = useT();
  const mode = useAppStore((s) => s.mode) || 'offline';
  const apiBaseUrl = useAppStore((s) => s.apiBaseUrl);
  const token = useAuthStore((s) => s.token);
  const [status, setStatus] = useState({ loading: true, error: null, needsFirstTimeSetup: null, license: null });

  function check() {
    setStatus((s) => ({ ...s, loading: true }));
    // License activation is checked BEFORE first-run owner setup or login
    // (mirrors the Chit Fund Manager sibling app) - a fresh install must
    // be activated before anything else is reachable at all.
    Promise.all([authApi.status(), licenseApi.publicStatus()])
      .then(([authData, license]) =>
        setStatus({ loading: false, error: null, needsFirstTimeSetup: authData.needs_first_time_setup, license }),
      )
      .catch((error) =>
        setStatus({ loading: false, error: apiErrorMessage(error, 'Could not reach the backend.'), needsFirstTimeSetup: null, license: null }),
      );
  }

  useEffect(check, [mode, apiBaseUrl]);

  if (status.loading) {
    return (
      <div className="flex h-screen items-center justify-center bg-gradient-to-br from-[#F5F3FF] via-[#F8FAFC] to-[#EEF2FF] text-sm text-[#64748B]">
        {t('connectingBackend')}
      </div>
    );
  }

  if (status.error) {
    return (
      <div className="flex h-screen items-center justify-center bg-gradient-to-br from-[#F5F3FF] via-[#F8FAFC] to-[#EEF2FF] px-4">
        <div className="max-w-md rounded-xl border border-[#DC4545]/30 bg-white p-6 text-center shadow-card">
          <p className="font-semibold text-[#E11D48]">{status.error}</p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-4 rounded-lg bg-gradient-to-r from-[#6D28D9] to-[#7C3AED] px-4 py-2 text-xs font-semibold text-white hover:from-[#5B21B6] hover:to-[#6D28D9]"
          >
            {t('retryConnection')}
          </button>
        </div>
      </div>
    );
  }

  if (!status.license?.guard?.valid) {
    return <LicenseActivationGate status={status.license} onActivated={check} />;
  }

  if (status.needsFirstTimeSetup) {
    return <Navigate to="/first-admin" replace />;
  }

  if (!token) {
    return <Navigate to="/login" replace />;
  }

  return children;
}
