import { useEffect, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { authApi } from '../api/authApi';
import { useAppStore } from '../store/useAppStore';
import { useAuthStore } from '../store/useAuthStore';

const SETTINGS_PATHS = ['/settings', '/license', '/reports', '/backup', '/data-transfer', '/ledger'];

export default function AppHeader() {
  const navigate = useNavigate();
  const location = useLocation();
  const language = useAppStore((s) => s.language) || 'en';
  const setLanguage = useAppStore((s) => s.setLanguage);
  const user = useAuthStore((s) => s.user);
  const clearSession = useAuthStore((s) => s.clearSession);
  const [isOnline, setIsOnline] = useState(() => (typeof navigator !== 'undefined' ? navigator.onLine : true));
  const isSettingsGroupActive = SETTINGS_PATHS.some((p) => location.pathname === p || location.pathname.startsWith(`${p}/`));
  const [showSettingsSubnav, setShowSettingsSubnav] = useState(isSettingsGroupActive);

  useEffect(() => {
    setShowSettingsSubnav(isSettingsGroupActive);
  }, [isSettingsGroupActive]);

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  const isAdmin = user?.role_name === 'admin';
  const initial = (user?.full_name || user?.username || 'U').charAt(0).toUpperCase();
  const ta = language === 'ta';

  async function handleLogout() {
    try {
      await authApi.logout();
    } catch {
      // ignore
    }
    clearSession();
    navigate('/login', { replace: true });
  }

  return (
    <header className="sticky top-0 z-40 w-full shrink-0 border-b border-[#4C1D95]/60 bg-gradient-to-r from-[#2E1065] via-[#4C1D95] to-[#5B21B6] text-white shadow-md print:hidden">
      <div className="flex h-14 w-full items-center justify-between gap-2 px-3">
        {/* Left: Brand Only */}
        <div className="flex shrink-0 items-center">
          <Link
            to="/"
            className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#8B5CF6] to-[#6D28D9] text-xs font-bold tracking-tight text-white shadow-md transition-transform hover:scale-105"
            title="Real Estate & Finance Management"
          >
            RF
          </Link>
        </div>

        {/* Center: Evenly Spaced Module Links */}
        <nav aria-label="Primary navigation" className="no-scrollbar flex min-w-0 flex-1 items-center justify-evenly gap-1 overflow-x-auto px-1">
          <NavItem to="/">{ta ? 'முகப்பு' : 'Dashboard'}</NavItem>
          <NavItem to="/customers">{ta ? 'வாடிக்கையாளர்கள்' : 'Customers'}</NavItem>
          <NavItem to="/finance">{ta ? 'கடன்' : 'Finance'}</NavItem>
          <NavItem to="/collections">{ta ? 'வசூல்' : 'Collections'}</NavItem>
          <NavItem to="/pending-dues">{ta ? 'நிலுவை' : 'Pending'}</NavItem>
          <NavItem to="/banks">{ta ? 'வங்கி' : 'Banks'}</NavItem>
          <NavItem to="/cash">{ta ? 'ரொக்கம்' : 'Cash'}</NavItem>
          <NavItem to="/lands">{ta ? 'நிலம்' : 'Lands'}</NavItem>
          <NavItem to="/income">{ta ? 'வரவு' : 'Income'}</NavItem>
          <NavItem to="/expense">{ta ? 'செலவு' : 'Expense'}</NavItem>
          <button
            type="button"
            onClick={() => {
              setShowSettingsSubnav((prev) => !prev);
              if (!isSettingsGroupActive) {
                navigate(isAdmin ? '/settings' : '/reports');
              }
            }}
            className={
              'whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs transition-all duration-150 ' +
              (isSettingsGroupActive || showSettingsSubnav
                ? 'bg-gradient-to-r from-[#7C3AED] to-[#6D28D9] font-semibold text-white shadow-md'
                : 'font-medium text-purple-100 hover:bg-white/10 hover:text-white')
            }
          >
            {ta ? 'அமைப்புகள்' : 'Settings'}
          </button>
        </nav>

        {/* Right: Online Status + Language Toggle + User + Logout */}
        <div className="flex shrink-0 items-center gap-1.5">
          <span
            role="status"
            className={
              'inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-semibold ' +
              (isOnline
                ? 'bg-[#16A36A]/15 text-emerald-200'
                : 'bg-[#E9A23B]/15 text-amber-200')
            }
          >
            <span className={`h-2 w-2 rounded-full ${isOnline ? 'bg-[#16A36A]' : 'bg-[#E9A23B]'}`} aria-hidden="true" />
            <span>{isOnline ? (ta ? 'இணைப்பு' : 'Online') : (ta ? 'ஆஃப்லைன்' : 'Offline')}</span>
          </span>

          <div className="inline-flex items-center rounded-full bg-white/10 p-0.5" role="group" aria-label="Language selector">
            <button
              type="button"
              onClick={() => setLanguage('en')}
              className={
                'rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors ' +
                (language === 'en' ? 'bg-gradient-to-r from-[#7C3AED] to-[#6D28D9] text-white shadow-sm' : 'text-purple-100 hover:text-white')
              }
            >
              EN
            </button>
            <button
              type="button"
              onClick={() => setLanguage('ta')}
              className={
                'rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors ' +
                (language === 'ta' ? 'bg-gradient-to-r from-[#7C3AED] to-[#6D28D9] text-white shadow-sm' : 'text-purple-100 hover:text-white')
              }
            >
              தமிழ்
            </button>
          </div>

          {user && (
            <div className="hidden lg:inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-white/10 px-2.5 py-1 text-purple-100">
              <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-[#7C3AED] text-[10px] font-bold text-white">
                {initial}
              </span>
              <span className="max-w-[110px] truncate text-xs font-medium">{user.full_name}</span>
            </div>
          )}

          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex items-center whitespace-nowrap rounded-xl bg-gradient-to-r from-[#7C3AED] to-[#6D28D9] px-3 py-1.5 text-xs font-semibold text-white shadow-sm transition-all hover:from-[#DC2626] hover:to-[#E11D48]"
          >
            {ta ? 'வெளியேறு' : 'Logout'}
          </button>
        </div>
      </div>

      {(showSettingsSubnav || isSettingsGroupActive) && (
        <div className="border-t border-white/10 bg-[#3B0764]/95 px-3 py-1.5">
          <nav aria-label="Settings sub-navigation" className="mx-auto flex max-w-7xl flex-wrap items-center justify-center gap-2">
            {isAdmin && <SubNavItem to="/settings">{ta ? 'அமைப்புகள்' : 'Settings'}</SubNavItem>}
            <SubNavItem to="/license">{ta ? 'உரிமம்' : 'License'}</SubNavItem>
            <SubNavItem to="/reports">{ta ? 'அறிக்கை' : 'Reports'}</SubNavItem>
            {isAdmin && <SubNavItem to="/backup">{ta ? 'காப்பு' : 'Backup'}</SubNavItem>}
            <SubNavItem to="/data-transfer">{ta ? 'பரிமாற்றம்' : 'Transfer'}</SubNavItem>
            <SubNavItem to="/ledger">{ta ? 'பேரேடு' : 'Ledger'}</SubNavItem>
          </nav>
        </div>
      )}
    </header>
  );
}

function SubNavItem({ to, children }) {
  return (
    <NavLink
      to={to}
      className={({ isActive }) =>
        'whitespace-nowrap rounded-lg px-3.5 py-1.5 text-xs transition-all duration-150 ' +
        (isActive
          ? 'bg-gradient-to-r from-[#7C3AED] to-[#6D28D9] font-semibold text-white shadow-sm'
          : 'bg-white/10 font-medium text-purple-100 hover:bg-white/20 hover:text-white')
      }
    >
      {children}
    </NavLink>
  );
}

function NavItem({ to, children }) {
  return (
    <NavLink
      to={to}
      end={to === '/'}
      className={({ isActive }) =>
        'whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs transition-all duration-150 ' +
        (isActive
          ? 'bg-gradient-to-r from-[#7C3AED] to-[#6D28D9] font-semibold text-white shadow-md'
          : 'font-medium text-purple-100 hover:bg-white/10 hover:text-white')
      }
    >
      {children}
    </NavLink>
  );
}
