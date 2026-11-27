import React, { useEffect, useRef, useState } from 'react';
import {
  Activity,
  Award,
  Banknote,
  Bell,
  BookOpen,
  Building2,
  ChevronDown,
  ClipboardCheck,
  FolderKanban,
  Globe,
  GraduationCap,
  LayoutDashboard,
  LogOut,
  Menu,
  PanelLeft,
  PanelTop,
  Settings,
  Shield,
  ShieldCheck,
  User,
  Users,
} from 'lucide-react';
import { useERP } from '../../context/ERPContext';
import { formatDateTime, getRoleDefaultDesignation } from '../../services/calculations';
import { useNavLayoutMode } from '../../services/navigationPrefs';
import { useNavigationGroups } from './navigationData';

interface TopBarProps {
  currentRoute: string;
  onOpenMobile: () => void;
  onNavigate: (route: string) => void;
}

function getSectionIcon(title: string): React.ReactNode {
  const lower = title.toLowerCase();
  if (lower.includes('structure') || lower.includes('officer')) return <Building2 size={15} />;
  if (lower.includes('oversight') || lower.includes('campus')) return <Activity size={15} />;
  if (lower.includes('finance') || lower.includes('fines')) return <Banknote size={15} />;
  if (lower.includes('people') || lower.includes('faculty')) return <Users size={15} />;
  if (lower.includes('academic')) return <BookOpen size={15} />;
  if (lower.includes('attendance')) return <ClipboardCheck size={15} />;
  if (lower.includes('leave') || lower.includes('governance')) return <Shield size={15} />;
  if (lower.includes('report') || lower.includes('system') || lower.includes('admin')) {
    return <FolderKanban size={15} />;
  }
  return <Award size={15} />;
}

export const TopBar: React.FC<TopBarProps> = ({
  currentRoute,
  onOpenMobile,
  onNavigate,
}) => {
  const {
    session,
    state,
    platformState,
    activeCollege,
    markNotificationRead,
    markAllNotificationsRead,
    logout,
  } = useERP();
  const [layoutMode, setLayoutMode] = useNavLayoutMode();
  const { navGroups, isPlatformAdmin, isPrincipal, userDept } = useNavigationGroups();

  const [showNotifMenu, setShowNotifMenu] = useState(false);
  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const [openSectionIdx, setOpenSectionIdx] = useState<number | null>(null);

  const notifRef = useRef<HTMLDivElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);
  const navBarRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutsideClick = (event: MouseEvent) => {
      const target = event.target as Node;
      if (notifRef.current && !notifRef.current.contains(target)) {
        setShowNotifMenu(false);
      }
      if (profileRef.current && !profileRef.current.contains(target)) {
        setShowProfileMenu(false);
      }
      if (navBarRef.current && !navBarRef.current.contains(target)) {
        setOpenSectionIdx(null);
      }
    };

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setShowNotifMenu(false);
        setShowProfileMenu(false);
        setOpenSectionIdx(null);
      }
    };

    document.addEventListener('mousedown', handleOutsideClick);
    window.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      window.removeEventListener('keydown', handleEscape);
    };
  }, []);

  if (!session) return null;

  const normalizeNav = (r: string) =>
    r.replace(/^[#/]+/, '').replace(/^app\/?/, '').split('?')[0];
  const normalizedCurrent = normalizeNav(currentRoute);

  const isRouteActive = (route: string) => {
    const normalizedItem = normalizeNav(route);
    return (
      normalizedCurrent === normalizedItem ||
      (isPlatformAdmin &&
        normalizedCurrent === 'dashboard' &&
        normalizedItem === 'platform-dashboard')
    );
  };

  const userNotifs = state.notifications.filter((n) => {
    if (n.recipientRole && n.recipientRole !== session.role && session.role !== 'principal') {
      if (
        !(
          (n.recipientRole === 'chairman' || n.recipientRole === 'hod') &&
          ['chairman', 'hod', 'deputy_chairman', 'deputy_hod'].includes(session.role)
        )
      ) {
        return false;
      }
    }
    if (n.recipientId) {
      if (n.recipientId === session.userId || n.recipientId === session.linkedId) return true;
      if (session.role === 'parent') {
        const parentLink = state.parentLinks.find(
          (l) => l.parentId === session.linkedId && l.verified
        );
        if (parentLink && parentLink.studentId === n.recipientId) return true;
      }
      return false;
    }
    return true;
  });

  const unreadNotifs = userNotifs.filter((n) => !n.read);
  const activePlan = activeCollege
    ? platformState.plans.find((p) => p.id === activeCollege.planId)
    : null;

  const canOpenSettings = navGroups.some((g) =>
    g.items.some((i) => i.route === '#/app/settings')
  );

  const dashboardRoute = isPlatformAdmin ? '#/app/platform-dashboard' : '#/app/dashboard';
  const primaryGroupItems = navGroups[0]?.items || [];
  const dashboardItem = primaryGroupItems[0];
  const broadcastsItem = !isPlatformAdmin ? primaryGroupItems[1] : undefined;

  // Include ALL sidebar items across all remaining groups (including My Profile)
  const platformDirectItems = isPlatformAdmin
    ? navGroups.flatMap((g) => g.items)
    : [];
  const sectionMenus = !isPlatformAdmin ? navGroups.slice(1) : [];

  const isTopBarMode = layoutMode === 'topbar';

  const headerThemeClass = isTopBarMode
    ? isPlatformAdmin
      ? 'bg-gradient-to-r from-slate-950 via-slate-900 to-slate-950 border-slate-800/80 text-white shadow-lg shadow-slate-950/20'
      : isPrincipal
      ? 'bg-gradient-to-r from-[#052924] via-[#07342e] to-[#0b1f29] border-emerald-950/70 text-white shadow-lg shadow-emerald-950/20'
      : 'bg-gradient-to-r from-[#1b1749] via-[#171341] to-[#0f172a] border-indigo-950/60 text-white shadow-lg shadow-indigo-950/20'
    : 'bg-white/95 backdrop-blur-md border-slate-200/80 text-slate-800 shadow-xs';

  return (
    <header className={`sticky top-0 z-30 border-b transition-colors duration-300 ${headerThemeClass}`}>
      {/* Row 1: Brand, Institutional Context, Layout Switcher, Notifications, Profile & Sign Out */}
      <div
        className={`flex items-center justify-between gap-4 px-4 lg:px-8 py-3 ${
          isTopBarMode ? 'max-w-7xl mx-auto' : ''
        }`}
      >
        {/* Left: Mobile Toggle + Brand Lockup + College Title */}
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onOpenMobile}
            className={`lg:hidden p-2 rounded-xl transition-colors ${
              isTopBarMode
                ? 'text-slate-200 hover:bg-white/10'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
            aria-label="Open navigation menu"
          >
            <Menu size={20} />
          </button>

          {isTopBarMode && (
            <button
              type="button"
              onClick={() => onNavigate(dashboardRoute)}
              className="hidden sm:flex items-center gap-2.5 pr-3.5 border-r border-white/15 shrink-0 text-left group cursor-pointer"
              title="Go to Dashboard"
            >
              <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-amber-500 to-amber-300 text-slate-950 flex items-center justify-center font-bold shadow-md shadow-amber-500/20 transition-transform duration-200 group-hover:scale-105">
                {isPlatformAdmin ? <Globe size={18} className="stroke-[2.4]" /> : <GraduationCap size={18} className="stroke-[2.4]" />}
              </div>
              <div className="leading-tight">
                <div className="text-xs font-extrabold text-white tracking-tight whitespace-nowrap">
                  {isPlatformAdmin ? 'COLLEGE ERP' : activeCollege?.code || 'COLLEGE ERP'}
                </div>
                <div className="text-[10px] font-semibold text-amber-300 uppercase tracking-wider whitespace-nowrap">
                  {isPlatformAdmin
                    ? 'SaaS Control'
                    : isPrincipal
                    ? 'Principal Office'
                    : 'Campus Portal'}
                </div>
              </div>
            </button>
          )}

          <div className="min-w-0">
            <h2
              className={`text-sm lg:text-[15px] font-bold tracking-tight font-sans truncate ${
                isTopBarMode ? 'text-white' : 'text-slate-800'
              }`}
            >
              {isPlatformAdmin
                ? 'EduPlatform SaaS — Multi-College Control Plane'
                : activeCollege?.name || state.settings.collegeName}
            </h2>
            {!isPlatformAdmin && (
              <div
                className={`hidden md:flex items-center gap-2 text-[11px] font-medium truncate ${
                  isTopBarMode ? 'text-slate-300/85' : 'text-slate-500'
                }`}
              >
                <span>
                  {state.settings.currentTerm} {state.settings.currentYear}
                </span>
                {activePlan && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="uppercase">{activePlan.code} {activeCollege?.billingCycle}</span>
                  </>
                )}
                {userDept && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className={isTopBarMode ? 'text-amber-300 font-semibold' : 'text-indigo-700 font-semibold'}>
                      {userDept.name}
                    </span>
                  </>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Right: Layout Toggle, Notifications Bell, Integrated Profile & Sign Out */}
        <div className="flex items-center gap-2 shrink-0">
          {/* Quick Layout Switcher */}
          <button
            type="button"
            onClick={() => setLayoutMode(isTopBarMode ? 'sidebar' : 'topbar')}
            className={`hidden md:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-all duration-200 cursor-pointer whitespace-nowrap ${
              isTopBarMode
                ? 'bg-white/10 hover:bg-white/20 text-slate-100 border border-white/15'
                : 'bg-slate-100 hover:bg-indigo-50 text-slate-700 hover:text-indigo-700 border border-slate-200/80'
            }`}
            title={
              isTopBarMode
                ? 'Switch to Left Sidebar layout'
                : 'Switch to Up-Front Top Bar layout'
            }
          >
            {isTopBarMode ? <PanelLeft size={14} /> : <PanelTop size={14} />}
            <span>{isTopBarMode ? 'Left Sidebar' : 'Up-Front Bar'}</span>
          </button>

          {/* Notifications Bell */}
          {!isPlatformAdmin && (
            <div className="relative" ref={notifRef}>
              <button
                type="button"
                onClick={() => {
                  setShowNotifMenu((prev) => !prev);
                  setShowProfileMenu(false);
                  setOpenSectionIdx(null);
                }}
                className={`relative p-2 rounded-xl transition-all duration-200 cursor-pointer ${
                  isTopBarMode
                    ? 'text-slate-200 hover:text-white hover:bg-white/12'
                    : 'text-slate-600 hover:text-indigo-600 hover:bg-indigo-50/80'
                }`}
                title="Notifications"
              >
                <Bell size={19} />
                {unreadNotifs.length > 0 && (
                  <span
                    className={`absolute top-1 right-1 min-w-[17px] h-[17px] px-1 rounded-full bg-rose-500 text-white text-[10px] font-extrabold flex items-center justify-center ring-2 ${
                      isTopBarMode ? 'ring-slate-900' : 'ring-white'
                    }`}
                  >
                    {unreadNotifs.length}
                  </span>
                )}
              </button>

              {showNotifMenu && (
                <div className="erp-dropdown-panel absolute right-0 mt-2.5 w-80 sm:w-96 bg-white text-slate-800 rounded-2xl shadow-2xl border border-slate-200/90 py-3 z-50">
                  <div className="flex items-center justify-between px-4 pb-2 border-b border-slate-100">
                    <div className="flex items-center gap-2">
                      <h3 className="font-bold text-slate-800 text-sm">Notifications</h3>
                      {unreadNotifs.length > 0 && (
                        <span className="px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-700 text-[10px] font-bold">
                          {unreadNotifs.length} new
                        </span>
                      )}
                    </div>
                    {unreadNotifs.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          markAllNotificationsRead();
                          setShowNotifMenu(false);
                        }}
                        className="text-[11px] text-indigo-600 hover:underline font-semibold"
                      >
                        Mark all read
                      </button>
                    )}
                  </div>

                  <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
                    {userNotifs.length === 0 ? (
                      <div className="py-8 text-center text-slate-400 text-xs">
                        No notifications right now.
                      </div>
                    ) : (
                      userNotifs.slice(0, 10).map((n) => (
                        <div
                          key={n.id}
                          onClick={() => {
                            markNotificationRead(n.id);
                            if (n.relatedRoute) {
                              onNavigate(n.relatedRoute);
                              setShowNotifMenu(false);
                            }
                          }}
                          className={`p-3.5 hover:bg-slate-50 cursor-pointer transition-colors ${
                            !n.read ? 'bg-indigo-50/40' : ''
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <span className="text-xs font-semibold text-slate-800 leading-snug">
                              {n.title}
                            </span>
                            <span className="text-[10px] text-slate-400 shrink-0 tabular-nums">
                              {formatDateTime(n.createdAt)}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-600 mt-1 line-clamp-2 leading-relaxed">
                            {n.message}
                          </p>
                        </div>
                      ))
                    )}
                  </div>

                  <div className="pt-2 px-3 border-t border-slate-100 text-center">
                    <button
                      type="button"
                      onClick={() => {
                        onNavigate('#/app/notifications');
                        setShowNotifMenu(false);
                      }}
                      className="w-full py-1.5 rounded-lg text-xs font-bold text-indigo-600 hover:bg-indigo-50 transition-colors"
                    >
                      View All Notifications
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Integrated Profile & Sign Out Menu */}
          <div className="relative" ref={profileRef}>
            <button
              type="button"
              onClick={() => {
                setShowProfileMenu((prev) => !prev);
                setShowNotifMenu(false);
                setOpenSectionIdx(null);
              }}
              className={`flex items-center gap-2.5 pl-2 pr-3 py-1.5 rounded-full transition-all duration-200 border cursor-pointer ${
                isTopBarMode
                  ? showProfileMenu
                    ? 'bg-white/20 border-amber-300/60 text-white'
                    : 'bg-white/10 hover:bg-white/18 border-white/15 text-white'
                  : showProfileMenu
                  ? 'bg-indigo-50 border-indigo-300 text-slate-800'
                  : 'bg-slate-100 hover:bg-slate-200/80 border-slate-200 text-slate-800'
              }`}
            >
              <div className="w-7 h-7 rounded-full bg-gradient-to-tr from-indigo-600 to-indigo-500 text-white font-bold text-xs flex items-center justify-center overflow-hidden shrink-0 ring-1 ring-white/30">
                {session.photoDataUrl ? (
                  <img
                    src={session.photoDataUrl}
                    alt={session.displayName}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <User size={14} />
                )}
              </div>
              <div className="hidden sm:flex flex-col text-left leading-tight">
                <span
                  className={`text-xs font-bold max-w-[120px] truncate ${
                    isTopBarMode ? 'text-white' : 'text-slate-800'
                  }`}
                >
                  {session.displayName.split(' ')[0]}
                </span>
                <span
                  className={`text-[10px] uppercase font-semibold ${
                    isTopBarMode ? 'text-amber-300' : 'text-indigo-600'
                  }`}
                >
                  {session.role}
                </span>
              </div>
              <ChevronDown
                size={14}
                className={`transition-transform duration-200 ${
                  showProfileMenu ? 'rotate-180' : ''
                } ${isTopBarMode ? 'text-slate-300' : 'text-slate-400'}`}
              />
            </button>

            {showProfileMenu && (
              <div className="erp-dropdown-panel absolute right-0 mt-2.5 w-72 bg-white text-slate-800 rounded-2xl shadow-2xl border border-slate-200/90 overflow-hidden z-50">
                {/* Account Header */}
                <div className="p-4 bg-gradient-to-br from-slate-900 to-indigo-950 text-white flex items-center gap-3">
                  <div className="w-11 h-11 rounded-full bg-indigo-500/40 border border-white/20 flex items-center justify-center font-bold text-sm overflow-hidden shrink-0">
                    {session.photoDataUrl ? (
                      <img
                        src={session.photoDataUrl}
                        alt={session.displayName}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      session.displayName.slice(0, 2).toUpperCase()
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-bold truncate">{session.displayName}</div>
                    <div className="text-[11px] text-indigo-200 truncate">{session.email}</div>
                    <div className="mt-1 inline-block px-2 py-0.5 rounded bg-amber-400/20 text-amber-300 text-[10px] font-bold uppercase tracking-wider">
                      {getRoleDefaultDesignation(session.role)}
                      {userDept ? ` · ${userDept.code}` : ''}
                    </div>
                  </div>
                </div>

                <div className="p-2 space-y-1">
                  <button
                    type="button"
                    onClick={() => {
                      onNavigate('#/app/profile-self');
                      setShowProfileMenu(false);
                    }}
                    className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold transition-all duration-150 hover:translate-x-0.5 ${
                      isRouteActive('#/app/profile-self')
                        ? 'bg-indigo-50 text-indigo-700'
                        : 'text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <User size={15} className="text-indigo-600" />
                    <span>My Profile &amp; Photo</span>
                  </button>

                  {canOpenSettings && (
                    <button
                      type="button"
                      onClick={() => {
                        onNavigate('#/app/settings');
                        setShowProfileMenu(false);
                      }}
                      className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold transition-all duration-150 hover:translate-x-0.5 ${
                        isRouteActive('#/app/settings')
                          ? 'bg-indigo-50 text-indigo-700'
                          : 'text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      <Settings size={15} className="text-slate-500" />
                      <span>College Settings</span>
                    </button>
                  )}

                  {/* Navigation Mode Switch */}
                  <div className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-200/80 space-y-1.5">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                      Navigation Layout
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={() => setLayoutMode('topbar')}
                        className={`flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
                          layoutMode === 'topbar'
                            ? 'bg-indigo-600 text-white shadow-xs'
                            : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        <PanelTop size={12} />
                        <span>Top Bar</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setLayoutMode('sidebar')}
                        className={`flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
                          layoutMode === 'sidebar'
                            ? 'bg-indigo-600 text-white shadow-xs'
                            : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        <PanelLeft size={12} />
                        <span>Sidebar</span>
                      </button>
                    </div>
                  </div>
                </div>

                <div className="p-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => {
                      setShowProfileMenu(false);
                      logout();
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-bold text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                  >
                    <LogOut size={15} />
                    <span>Sign Out</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Row 2: Centered, Richly-Styled Up-Front Navigation Bar (Desktop when layoutMode === 'topbar') */}
      {isTopBarMode && (
        <div className="hidden lg:block border-t border-white/10 bg-black/20 backdrop-blur-sm">
          <nav
            ref={navBarRef}
            aria-label="Primary Sections"
            className="max-w-7xl mx-auto px-4 lg:px-8 py-2 flex items-center justify-center gap-1.5 xl:gap-2 flex-wrap"
          >
            {isPlatformAdmin ? (
              platformDirectItems.map((item) => {
                const active = isRouteActive(item.route);
                return (
                  <button
                    key={item.route}
                    type="button"
                    onClick={() => onNavigate(item.route)}
                    className={`relative inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition-all duration-200 whitespace-nowrap shrink-0 cursor-pointer ${
                      active
                        ? 'bg-gradient-to-r from-amber-400 to-amber-300 text-slate-950 font-bold shadow-md shadow-amber-500/20'
                        : 'text-slate-200 hover:text-white hover:bg-white/10 hover:-translate-y-0.5'
                    }`}
                  >
                    <span className={active ? 'text-slate-950' : 'text-amber-300/90'}>
                      {item.icon}
                    </span>
                    <span>{item.label}</span>
                    {item.badge !== undefined && (
                      <span
                        className={`px-1.5 py-0.5 rounded-full text-[10px] font-extrabold leading-none tabular-nums ${
                          active ? 'bg-slate-950 text-amber-300' : 'bg-rose-500 text-white'
                        }`}
                      >
                        {item.badge}
                      </span>
                    )}
                  </button>
                );
              })
            ) : (
              <>
                {/* Primary Overview / Dashboard Tab */}
                {dashboardItem && (
                  <button
                    type="button"
                    onClick={() => {
                      onNavigate(dashboardItem.route);
                      setOpenSectionIdx(null);
                    }}
                    className={`relative inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition-all duration-200 whitespace-nowrap shrink-0 cursor-pointer ${
                      isRouteActive(dashboardItem.route)
                        ? 'bg-gradient-to-r from-amber-400 to-amber-300 text-slate-950 font-bold shadow-md shadow-amber-500/20'
                        : 'text-slate-200 hover:text-white hover:bg-white/10 hover:-translate-y-0.5'
                    }`}
                  >
                    <LayoutDashboard
                      size={15}
                      className={isRouteActive(dashboardItem.route) ? 'text-slate-950' : 'text-amber-300/90'}
                    />
                    <span>{dashboardItem.label}</span>
                    {isRouteActive(dashboardItem.route) && (
                      <span className="erp-active-bar absolute -bottom-2 left-4 right-4 h-0.5 rounded-full bg-amber-300" />
                    )}
                  </button>
                )}

                {/* Broadcasts / Notifications Direct Tab (100% parity with Sidebar) */}
                {broadcastsItem && (
                  <button
                    type="button"
                    onClick={() => {
                      onNavigate(broadcastsItem.route);
                      setOpenSectionIdx(null);
                    }}
                    className={`relative inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold transition-all duration-200 whitespace-nowrap shrink-0 cursor-pointer ${
                      isRouteActive(broadcastsItem.route)
                        ? 'bg-gradient-to-r from-amber-400 to-amber-300 text-slate-950 font-bold shadow-md shadow-amber-500/20'
                        : 'text-slate-200 hover:text-white hover:bg-white/10 hover:-translate-y-0.5'
                    }`}
                  >
                    <Bell
                      size={15}
                      className={isRouteActive(broadcastsItem.route) ? 'text-slate-950' : 'text-amber-300/90'}
                    />
                    <span>{broadcastsItem.label}</span>
                    {broadcastsItem.badge !== undefined && (
                      <span
                        className={`px-1.5 py-0.5 rounded-full text-[10px] font-extrabold leading-none tabular-nums ${
                          isRouteActive(broadcastsItem.route)
                            ? 'bg-slate-950 text-amber-300'
                            : 'bg-rose-500 text-white'
                        }`}
                      >
                        {broadcastsItem.badge}
                      </span>
                    )}
                    {isRouteActive(broadcastsItem.route) && (
                      <span className="erp-active-bar absolute -bottom-2 left-4 right-4 h-0.5 rounded-full bg-amber-300" />
                    )}
                  </button>
                )}

                {/* Functional Section Dropdowns */}
                {sectionMenus.map((group, idx) => {
                  const isOpen = openSectionIdx === idx;
                  const hasActiveChild = group.items.some((i) => isRouteActive(i.route));
                  const groupBadgeTotal = group.items.reduce(
                    (sum, item) => sum + (item.badge || 0),
                    0
                  );

                  return (
                    <div
                      key={group.title}
                      className="relative"
                      onMouseEnter={() => {
                        if (openSectionIdx !== null) setOpenSectionIdx(idx);
                      }}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setOpenSectionIdx(isOpen ? null : idx);
                          setShowNotifMenu(false);
                          setShowProfileMenu(false);
                        }}
                        className={`relative inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold transition-all duration-200 whitespace-nowrap shrink-0 cursor-pointer ${
                          hasActiveChild
                            ? 'bg-gradient-to-r from-amber-400 to-amber-300 text-slate-950 font-bold shadow-md shadow-amber-500/20'
                            : isOpen
                            ? 'bg-white/18 text-white ring-1 ring-white/25'
                            : 'text-slate-200 hover:text-white hover:bg-white/10 hover:-translate-y-0.5'
                        }`}
                      >
                        <span className={hasActiveChild ? 'text-slate-950' : 'text-amber-300/90'}>
                          {getSectionIcon(group.title)}
                        </span>
                        <span>{group.title}</span>
                        {groupBadgeTotal > 0 && (
                          <span
                            className={`px-1.5 py-0.5 rounded-full text-[10px] font-extrabold leading-none tabular-nums ${
                              hasActiveChild
                                ? 'bg-slate-950 text-amber-300'
                                : 'bg-rose-500 text-white'
                            }`}
                          >
                            {groupBadgeTotal}
                          </span>
                        )}
                        <ChevronDown
                          size={14}
                          className={`transition-transform duration-200 ${
                            isOpen ? 'rotate-180' : ''
                          } ${hasActiveChild ? 'text-slate-900' : 'text-slate-300'}`}
                        />
                        {hasActiveChild && (
                          <span className="erp-active-bar absolute -bottom-2 left-4 right-4 h-0.5 rounded-full bg-amber-300" />
                        )}
                      </button>

                      {isOpen && (
                        <div
                          className={`erp-dropdown-panel absolute ${
                            idx === sectionMenus.length - 1 ? 'right-0' : 'left-0'
                          } mt-2.5 w-72 bg-white text-slate-800 rounded-2xl shadow-2xl border border-slate-200/90 overflow-hidden z-50`}
                        >
                          <div className="px-3.5 py-2.5 bg-slate-50 border-b border-slate-100 flex items-center justify-between">
                            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                              {group.title}
                            </span>
                            <span className="text-[10px] font-semibold text-slate-400 tabular-nums">
                              {group.items.length} modules
                            </span>
                          </div>
                          <div className="p-1.5 space-y-0.5">
                            {group.items.map((item, itemIdx) => {
                              const itemActive = isRouteActive(item.route);
                              return (
                                <button
                                  key={item.route}
                                  type="button"
                                  style={{ animationDelay: `${itemIdx * 22}ms` }}
                                  onClick={() => {
                                    onNavigate(item.route);
                                    setOpenSectionIdx(null);
                                  }}
                                  className={`erp-dropdown-item w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-semibold transition-all duration-150 text-left cursor-pointer group ${
                                    itemActive
                                      ? 'bg-indigo-600 text-white shadow-sm shadow-indigo-600/20'
                                      : 'text-slate-700 hover:bg-indigo-50 hover:text-indigo-700 hover:translate-x-1'
                                  }`}
                                >
                                  <span
                                    className={`shrink-0 transition-colors ${
                                      itemActive
                                        ? 'text-white'
                                        : 'text-slate-400 group-hover:text-indigo-600'
                                    }`}
                                  >
                                    {item.icon}
                                  </span>
                                  <span className="flex-1 truncate">{item.label}</span>
                                  {item.badge !== undefined && (
                                    <span
                                      className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold tabular-nums ${
                                        itemActive
                                          ? 'bg-white text-indigo-700'
                                          : 'bg-rose-500 text-white'
                                      }`}
                                    >
                                      {item.badge}
                                    </span>
                                  )}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </>
            )}
          </nav>
        </div>
      )}
    </header>
  );
};
