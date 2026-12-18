import { useState } from 'react';
import { DEFAULT_OFFLINE_API_BASE_URL, useAppStore } from '../store/useAppStore';

export default function SwitchModeDialog({ currentMode, onConfirm, onCancel }) {
  const apiBaseUrl = useAppStore((s) => s.apiBaseUrl);
  const setMode = useAppStore((s) => s.setMode);
  const [selectedMode, setSelectedMode] = useState(currentMode || 'offline');
  const [onlineUrl, setOnlineUrl] = useState(
    currentMode === 'online' && apiBaseUrl ? apiBaseUrl : '',
  );
  const [error, setError] = useState(null);

  function handleApply(e) {
    e.preventDefault();
    if (selectedMode === 'offline') {
      setMode('offline', DEFAULT_OFFLINE_API_BASE_URL);
      onConfirm();
      return;
    }
    const trimmed = onlineUrl.trim();
    if (!/^https?:\/\/.+/.test(trimmed)) {
      setError('Enter a valid URL, e.g. http://192.168.1.50:8098/api');
      return;
    }
    setError(null);
    setMode('online', trimmed.replace(/\/+$/, ''));
    onConfirm();
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 px-4">
      <form onSubmit={handleApply} className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
        <h2 className="text-base font-bold text-slate-900">Connection Mode (Offline / Online)</h2>
        <p className="mt-1 text-xs text-slate-500">
          Switch between local Offline mode and network Online mode seamlessly using the same login.
        </p>

        <div className="mt-4 grid grid-cols-2 gap-2 text-xs">
          <button
            type="button"
            onClick={() => { setSelectedMode('offline'); setError(null); }}
            className={`rounded-xl border px-3 py-2.5 text-left transition-colors ${selectedMode === 'offline' ? 'border-[#7C3AED] bg-[#EDE9FE] text-[#1E1B4B]' : 'border-[#EDE9FE] text-[#64748B] hover:bg-gradient-to-br from-[#F5F3FF] via-[#F8FAFC] to-[#EEF2FF]'}`}
          >
            <div className="font-bold">Offline Mode</div>
            <div className="text-[11px] opacity-75">Local SQLite DB</div>
          </button>
          <button
            type="button"
            onClick={() => { setSelectedMode('online'); setError(null); }}
            className={`rounded-xl border px-3 py-2.5 text-left transition-colors ${selectedMode === 'online' ? 'border-emerald-600 bg-emerald-50 text-emerald-800' : 'border-slate-200 text-slate-600 hover:bg-slate-50'}`}
          >
            <div className="font-bold">Online Mode</div>
            <div className="text-[11px] opacity-75">LAN / Hosted API</div>
          </button>
        </div>

        {selectedMode === 'online' && (
          <div className="mt-4">
            <label className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500">Server API URL</label>
            <input
              type="text"
              placeholder="http://192.168.1.50:8098/api"
              value={onlineUrl}
              onChange={(e) => setOnlineUrl(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
            />
            {error && <p className="mt-1 text-xs text-rose-600">{error}</p>}
          </div>
        )}

        <div className="mt-5 flex justify-end gap-2">
          <button type="button" onClick={onCancel} className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100">
            Cancel
          </button>
          <button
            type="submit"
            className="rounded-lg bg-gradient-to-r from-[#6D28D9] to-[#7C3AED] px-4 py-1.5 text-xs font-semibold text-white hover:from-[#5B21B6] hover:to-[#6D28D9]"
          >
            Apply Mode
          </button>
        </div>
      </form>
    </div>
  );
}
