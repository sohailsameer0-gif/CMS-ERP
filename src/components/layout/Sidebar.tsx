import React from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Globe,
  GraduationCap,
  LogOut,
  PanelTop,
} from 'lucide-react';
import { useERP } from '../../context/ERPContext';
import { getRoleDefaultDesignation } from '../../services/calculations';
import { useNavLayoutMode } from '../../services/navigationPrefs';
import { useNavigationGroups } from './navigationData';

interface SidebarProps {
  currentRoute: string;
  onNavigate: (route: string) => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  mobileOnly?: boolean;
}

export const Sidebar: React.FC<SidebarProps> = ({
  currentRoute,
  onNavigate,
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
  mobileOnly = false,
}) => {
  const { session, activeCollege, logout } = useERP();
  const { navGroups, isPlatformAdmin, isPrincipal, userDept } = useNavigationGroups();
  const [, setLayoutMode] = useNavLayoutMode();

  if (!session) return null;

  const isCollapsedRail = collapsed && !mobileOnly;

  const normalizeNav = (r: string) =>
    r.replace(/^[#/]+/, '').replace(/^app\/?/, '').split('?')[0];
  const normalizedCurrent = normalizeNav(currentRoute);

  return (
    <>
      {mobileOpen && (
        <div
          className="fixed inset-0 bg-slate-950/60 z-40 lg:hidden backdrop-blur-xs transition-opacity"
          onClick={onCloseMobile}
        />
      )}

      <aside
        className={`fixed top-0 bottom-0 left-0 z-50 flex flex-col ${
          isPlatformAdmin
            ? 'bg-gradient-to-b from-slate-950 via-slate-900 to-slate-950 border-slate-800'
            : isPrincipal
            ? 'bg-gradient-to-b from-[#062b26] via-[#04211e] to-[#0a141c] border-emerald-950/60'
            : 'bg-gradient-to-b from-[#1e1b4b] via-[#15123d] to-[#0f172a] border-indigo-950/50'
        } text-slate-300 transition-all duration-300 shadow-2xl border-r ${
          isCollapsedRail ? 'w-20' : 'w-72'
        } ${
          mobileOnly
            ? `lg:hidden ${mobileOpen ? 'translate-x-0' : '-translate-x-full'}`
            : mobileOpen
            ? 'translate-x-0'
            : '-translate-x-full lg:translate-x-0'
        }`}
      >
        {/* Brand Header */}
        <div
          className={`flex items-center ${
            isCollapsedRail ? 'justify-center px-3' : 'justify-between px-5'
          } py-4 border-b border-white/10`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-amber-500 to-amber-300 flex items-center justify-center font-bold text-slate-950 shadow-lg shadow-amber-500/20 shrink-0">
              {isPlatformAdmin ? (
                <Globe size={21} className="stroke-[2.5]" />
              ) : (
                <GraduationCap size={21} className="stroke-[2.5]" />
              )}
            </div>
            {!isCollapsedRail && (
              <div className="min-w-0 leading-tight">
                <h1 className="font-extrabold text-white text-[14px] tracking-tight truncate font-sans">
                  {isPlatformAdmin ? 'COLLEGE ERP SAAS' : activeCollege?.code || 'COLLEGE ERP'}
                </h1>
                <p className="text-[11px] font-medium text-amber-300/80 tracking-wide uppercase truncate">
                  {isPlatformAdmin
                    ? 'Super-Admin Control'
                    : isPrincipal
                    ? 'Principal Directorate'
                    : 'Department & Staff ERP'}
                </p>
              </div>
            )}
          </div>

          {!mobileOnly && (
            <button
              type="button"
              onClick={onToggleCollapse}
              className="hidden lg:flex p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors"
              title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            >
              {collapsed ? <ChevronRight size={17} /> : <ChevronLeft size={17} />}
            </button>
          )}
        </div>

        {/* User Scope / Role Indicator */}
        {!isCollapsedRail && (
          <div className="mx-4 mt-4 p-3 rounded-xl bg-white/5 border border-white/10 flex items-center gap-3">
            <div className="w-9 h-9 rounded-full bg-indigo-600/60 text-white font-bold flex items-center justify-center text-sm ring-2 ring-white/10 overflow-hidden shrink-0">
              {session.photoDataUrl ? (
                <img src={session.photoDataUrl} alt={session.displayName} className="w-full h-full object-cover" />
              ) : (
                session.displayName.slice(0, 2).toUpperCase()
              )}
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-xs font-semibold text-white truncate">{session.displayName}</div>
              <div className="text-[10px] uppercase font-bold text-amber-400 tracking-wider truncate">
                {getRoleDefaultDesignation(session.role)}
                {userDept ? ` · ${userDept.code}` : ''}
              </div>
            </div>
          </div>
        )}

        {/* Navigation List */}
        <nav className="flex-1 overflow-y-auto erp-no-scrollbar px-3 py-4 space-y-5">
          {navGroups.map((group, gIdx) => (
            <div key={gIdx} className="space-y-1">
              {!isCollapsedRail && (
                <h2 className="px-3 text-[10px] font-bold uppercase tracking-wider text-indigo-300/60">
                  {group.title}
                </h2>
              )}
              {group.items.map((item) => {
                const normalizedItem = normalizeNav(item.route);
                const isActive =
                  normalizedCurrent === normalizedItem ||
                  (isPlatformAdmin &&
                    normalizedCurrent === 'dashboard' &&
                    normalizedItem === 'platform-dashboard');
                return (
                  <button
                    key={item.route}
                    type="button"
                    onClick={() => {
                      onNavigate(item.route);
                      onCloseMobile();
                    }}
                    className={`w-full flex items-center ${
                      isCollapsedRail ? 'justify-center px-2 py-2.5' : 'gap-3 px-3.5 py-2.5'
                    } rounded-xl font-medium text-xs transition-all duration-200 group relative ${
                      isActive
                        ? 'bg-gradient-to-r from-indigo-600 to-indigo-700 text-white shadow-lg shadow-indigo-600/30'
                        : 'text-slate-400 hover:text-white hover:bg-white/5'
                    }`}
                    title={isCollapsedRail ? item.label : undefined}
                  >
                    <span
                      className={`shrink-0 ${
                        isActive ? 'text-white' : 'text-slate-400 group-hover:text-amber-400'
                      }`}
                    >
                      {item.icon}
                    </span>
                    {!isCollapsedRail && <span className="truncate">{item.label}</span>}
                    {item.badge !== undefined && (
                      <span
                        className={
                          isCollapsedRail
                            ? `absolute top-1 right-1.5 min-w-[17px] h-[17px] px-1 rounded-full text-[9px] font-extrabold flex items-center justify-center shadow ring-2 ring-slate-900 ${
                                isActive ? 'bg-white text-indigo-700' : 'bg-rose-500 text-white'
                              }`
                            : `ml-auto text-[10px] font-bold px-2 py-0.5 rounded-full ${
                                isActive ? 'bg-white text-indigo-700' : 'bg-rose-500 text-white'
                              }`
                        }
                      >
                        {item.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          ))}
        </nav>

        {/* Footer / Layout Switch & Logout */}
        <div className="p-3 border-t border-indigo-900/40 bg-slate-950/40 space-y-1.5">
          {!mobileOnly && (
            <button
              type="button"
              onClick={() => setLayoutMode('topbar')}
              className={`w-full flex items-center ${
                isCollapsedRail ? 'justify-center px-2' : 'gap-3 px-3'
              } py-2 rounded-xl text-indigo-200/80 hover:bg-white/10 hover:text-white text-xs font-semibold transition-colors`}
              title="Switch to Up-Front Top Bar Navigation"
            >
              <PanelTop size={17} className="shrink-0" />
              {!isCollapsedRail && <span className="truncate">Use Up-Front Top Bar</span>}
            </button>
          )}
          <button
            type="button"
            onClick={logout}
            className={`w-full flex items-center ${
              isCollapsedRail ? 'justify-center px-2' : 'gap-3 px-3'
            } py-2.5 rounded-xl text-rose-300 hover:bg-rose-500/10 hover:text-rose-200 text-xs font-semibold transition-colors`}
            title="Sign Out"
          >
            <LogOut size={18} className="shrink-0" />
            {!isCollapsedRail && <span>Sign Out</span>}
          </button>
          {!isCollapsedRail && (
            <div className="px-2 pt-1 text-[10px] text-slate-500 text-center truncate">
              Powered by Sohail&apos;s Digital Solution
            </div>
          )}
        </div>
      </aside>
    </>
  );
};
