/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from 'react';
import { ShieldAlert } from 'lucide-react';
import { ERPProvider, useERP } from './context/ERPContext';
import { AppLayout } from './components/layout/AppLayout';
import { ErrorBoundary } from './components/common/ErrorBoundary';
import { PlatformModuleId, UserRole } from './types/erp';

// All ERP Views
import { DashboardView } from './views/DashboardView';
import { PlatformSysadminView } from './views/PlatformSysadminView';
import { StudentsView } from './views/StudentsView';
import { TeachersView } from './views/TeachersView';
import { StaffView } from './views/StaffView';
import { RegistrationsAdminView } from './views/RegistrationsAdminView';
import { ProgramsView } from './views/ProgramsView';
import { CoursesView } from './views/CoursesView';
import { TimetableView } from './views/TimetableView';
import { AttendanceView } from './views/AttendanceView';
import { AttendanceMarkView } from './views/AttendanceMarkView';
import { QRAttendanceView } from './views/QRAttendanceView';
import { LeavesView } from './views/LeavesView';
import { SubstitutionsView } from './views/SubstitutionsView';
import { CommitteesView } from './views/CommitteesView';
import { ParentMeetingsView } from './views/ParentMeetingsView';
import { AssignmentsView } from './views/AssignmentsView';
import { ReportsView } from './views/ReportsView';
import { SettingsView } from './views/SettingsView';
import { AuditLogsView } from './views/AuditLogsView';
import { PromotionsView } from './views/PromotionsView';
import { ExitRecordsView } from './views/ExitRecordsView';
import { ImportView } from './views/ImportView';
import { ProfileView } from './views/ProfileView';
import { LoginView } from './views/LoginView';
import { NotificationsView } from './views/NotificationsView';
import { SharedFilesView } from './views/SharedFilesView';
import { WarningsView } from './views/WarningsView';
import { FinesView } from './views/FinesView';
import { CollegePortalMatrixView } from './views/CollegePortalMatrixView';
import { DataResetView } from './views/DataResetView';
import { GuestQRScanView } from './views/GuestQRScanView';

export const normalizeRoute = (raw: string): string => {
  if (!raw) return 'dashboard';
  let clean = raw.trim();
  clean = clean.replace(/^[#/]+/, '');
  clean = clean.replace(/^app\/?/, '');
  clean = clean.split('?')[0].split('#')[0];
  return clean || 'dashboard';
};

export interface RouteConfig {
  id: string;
  render: (onNavigate: (route: string) => void) => React.ReactNode;
  allowedRoles?: UserRole[];
  moduleId?: PlatformModuleId;
  aliases?: string[];
}

export const ROUTE_DEFINITIONS: RouteConfig[] = [
  {
    id: 'dashboard',
    render: (onNavigate) => <DashboardView onNavigate={onNavigate} />,
  },
  // Separated SaaS Platform Sysadmin Routes
  {
    id: 'platform-dashboard',
    render: (onNavigate) => <PlatformSysadminView initialSection="overview" onNavigate={onNavigate} />,
    allowedRoles: ['sysadmin'],
  },
  {
    id: 'platform-colleges',
    render: (onNavigate) => <PlatformSysadminView initialSection="colleges" onNavigate={onNavigate} />,
    allowedRoles: ['sysadmin'],
  },
  {
    id: 'platform-plans',
    render: (onNavigate) => <PlatformSysadminView initialSection="plans" onNavigate={onNavigate} />,
    allowedRoles: ['sysadmin'],
  },
  {
    id: 'platform-access',
    render: (onNavigate) => <PlatformSysadminView initialSection="access" onNavigate={onNavigate} />,
    allowedRoles: ['sysadmin'],
  },
  {
    id: 'platform-users',
    render: (onNavigate) => <PlatformSysadminView initialSection="users" onNavigate={onNavigate} />,
    allowedRoles: ['sysadmin'],
  },
  {
    id: 'platform-reset',
    render: (onNavigate) => <PlatformSysadminView initialSection="reset" onNavigate={onNavigate} />,
    allowedRoles: ['sysadmin'],
  },
  // College ERP Routes
  {
    id: 'students',
    moduleId: 'students',
    render: () => <StudentsView />,
    allowedRoles: ['chairman', 'hod', 'deputy_chairman', 'deputy_hod', 'coordinator', 'clerk', 'assistant', 'shop_assistant', 'superintendent', 'ims_incharge', 'teacher'],
  },
  {
    id: 'teachers',
    moduleId: 'teachers',
    render: () => <TeachersView />,
    allowedRoles: ['principal', 'chairman', 'hod', 'deputy_chairman', 'deputy_hod', 'coordinator', 'assistant', 'superintendent', 'ims_incharge'],
  },
  {
    id: 'staff',
    moduleId: 'staff',
    render: () => <StaffView />,
    allowedRoles: ['principal', 'chairman', 'hod'],
  },
  {
    id: 'registrations-admin',
    moduleId: 'registrations',
    aliases: ['registrations'],
    render: () => <RegistrationsAdminView />,
    allowedRoles: ['principal', 'chairman', 'hod'],
  },
  {
    id: 'programs',
    moduleId: 'programs',
    render: () => <ProgramsView />,
    allowedRoles: ['principal'],
  },
  {
    id: 'courses',
    moduleId: 'courses',
    render: () => <CoursesView />,
    allowedRoles: ['chairman', 'hod', 'deputy_chairman', 'deputy_hod', 'clerk', 'assistant', 'shop_assistant', 'ims_incharge', 'teacher'],
  },
  {
    id: 'timetable',
    moduleId: 'timetable',
    aliases: ['my-timetable'],
    render: () => <TimetableView />,
    allowedRoles: ['chairman', 'hod', 'deputy_chairman', 'deputy_hod', 'clerk', 'assistant', 'shop_assistant', 'superintendent', 'ims_incharge', 'teacher', 'student'],
  },
  {
    id: 'assignments',
    moduleId: 'assignments',
    aliases: ['my-assignments'],
    render: () => <AssignmentsView />,
    allowedRoles: ['chairman', 'hod', 'deputy_chairman', 'deputy_hod', 'coordinator', 'teacher', 'clerk', 'shop_assistant', 'student'],
  },
  {
    id: 'shared-files',
    moduleId: 'shared_files',
    render: () => <SharedFilesView />,
  },
  {
    id: 'attendance',
    moduleId: 'attendance_logs',
    aliases: ['academics'],
    render: () => <AttendanceView />,
  },
  {
    id: 'attendance/mark',
    moduleId: 'manual_attendance',
    aliases: ['attendance_mark', 'mark-attendance'],
    render: () => <AttendanceMarkView />,
    allowedRoles: ['chairman', 'hod', 'deputy_chairman', 'deputy_hod', 'teacher', 'clerk', 'ims_incharge'],
  },
  {
    id: 'qr/start',
    moduleId: 'qr_attendance',
    aliases: ['qr_attendance', 'qr-attendance'],
    render: () => <QRAttendanceView mode="start" />,
    allowedRoles: ['teacher'],
  },
  {
    id: 'scan-qr',
    moduleId: 'qr_attendance',
    render: () => <QRAttendanceView mode="scan" />,
    allowedRoles: ['student'],
  },
  {
    id: 'live-monitor',
    moduleId: 'live_monitor',
    aliases: ['late-scan-requests'],
    render: () => <QRAttendanceView mode="monitor" />,
    allowedRoles: ['principal', 'chairman', 'hod', 'deputy_chairman', 'deputy_hod', 'superintendent', 'ims_incharge'],
  },
  {
    id: 'leaves',
    moduleId: 'leaves',
    aliases: ['my-leave'],
    render: () => <LeavesView initialTab="student" />,
  },
  {
    id: 'teacher-leaves',
    moduleId: 'leaves',
    render: () => <LeavesView initialTab="teacher" />,
    allowedRoles: ['principal', 'chairman', 'hod', 'deputy_chairman', 'deputy_hod', 'clerk', 'accountant_morning', 'accountant_2nd_shift', 'hostel_accountant', 'superintendent', 'ims_incharge', 'coordinator', 'assistant', 'shop_assistant', 'teacher'],
  },
  {
    id: 'substitutions',
    moduleId: 'substitutions',
    render: () => <SubstitutionsView />,
    allowedRoles: ['chairman', 'hod', 'deputy_chairman', 'deputy_hod', 'teacher'],
  },
  {
    id: 'committees',
    moduleId: 'committees',
    render: () => <CommitteesView initialTab="committees" />,
    allowedRoles: ['principal', 'chairman', 'hod', 'deputy_chairman', 'deputy_hod', 'coordinator', 'ims_incharge'],
  },
  {
    id: 'parent-meetings',
    moduleId: 'parent_meetings',
    aliases: ['meetings', 'parent_meetings'],
    render: () => <ParentMeetingsView />,
    allowedRoles: ['chairman', 'hod', 'deputy_chairman', 'deputy_hod', 'coordinator', 'teacher', 'parent'],
  },
  {
    id: 'promotions',
    moduleId: 'promotions',
    render: () => <PromotionsView />,
    allowedRoles: ['chairman', 'hod', 'deputy_chairman', 'deputy_hod', 'assistant', 'clerk', 'ims_incharge'],
  },
  {
    id: 'warnings',
    moduleId: 'warnings',
    aliases: ['my-warnings'],
    render: () => <WarningsView />,
    allowedRoles: ['chairman', 'hod', 'deputy_chairman', 'deputy_hod', 'superintendent', 'student'],
  },
  {
    id: 'exit-records',
    moduleId: 'exit_records',
    aliases: ['exit_records'],
    render: () => <ExitRecordsView />,
    allowedRoles: ['chairman', 'deputy_chairman', 'deputy_hod', 'clerk', 'assistant', 'superintendent'],
  },
  {
    id: 'fines',
    moduleId: 'fines',
    aliases: ['absentee-fines'],
    render: () => <FinesView />,
    allowedRoles: ['principal', 'chairman', 'hod', 'deputy_chairman', 'deputy_hod', 'assistant', 'clerk', 'accountant_morning', 'accountant_2nd_shift', 'hostel_accountant', 'superintendent', 'teacher', 'student', 'parent'],
  },
  {
    id: 'import',
    moduleId: 'import',
    render: () => <ImportView />,
    allowedRoles: ['chairman', 'hod', 'assistant', 'clerk', 'ims_incharge'],
  },
  {
    id: 'reports',
    moduleId: 'reports',
    render: () => <ReportsView />,
    allowedRoles: ['principal', 'chairman', 'hod', 'deputy_chairman', 'deputy_hod', 'coordinator', 'clerk', 'accountant_morning', 'accountant_2nd_shift', 'hostel_accountant', 'superintendent', 'ims_incharge', 'assistant', 'shop_assistant', 'teacher'],
  },
  {
    id: 'audit-logs',
    moduleId: 'audit',
    aliases: ['audit', 'audit_logs'],
    render: () => <AuditLogsView />,
    allowedRoles: ['principal', 'chairman', 'ims_incharge'],
  },
  {
    id: 'settings',
    moduleId: 'settings',
    render: () => <SettingsView />,
    allowedRoles: ['principal'],
  },
  {
    id: 'portal-access',
    render: (onNavigate) => <CollegePortalMatrixView onNavigate={onNavigate} />,
    allowedRoles: ['principal'],
  },
  {
    id: 'data-reset',
    render: () => <DataResetView />,
    allowedRoles: ['principal', 'chairman', 'hod'],
  },
  {
    id: 'profile',
    aliases: ['profile-self'],
    render: () => <ProfileView />,
  },
  {
    id: 'notifications',
    render: (onNavigate) => <NotificationsView onNavigate={onNavigate} />,
  },
];

const resolveRoute = (key: string): RouteConfig => {
  const match = ROUTE_DEFINITIONS.find(
    (r) => r.id === key || (r.aliases && r.aliases.includes(key))
  );
  return match || ROUTE_DEFINITIONS[0];
};

const getInitialRoute = (): string => {
  return normalizeRoute(window.location.hash);
};

const MainRouter: React.FC = () => {
  const { session, isModuleEnabled } = useERP();
  const [currentRoute, setCurrentRoute] = useState<string>(getInitialRoute);

  useEffect(() => {
    const handleHashChange = () => {
      const normalized = normalizeRoute(window.location.hash);
      setCurrentRoute(normalized);
    };

    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  const navigateTo = (route: string) => {
    const normalized = normalizeRoute(route);
    window.location.hash = `#/app/${normalized}`;
    setCurrentRoute(normalized);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const normalizedCurrent = normalizeRoute(currentRoute);

  if (!session) {
    if (normalizedCurrent === 'qr-scan') {
      return (
        <ErrorBoundary
          isolateScope
          fallbackTitle="QR Terminal Unavailable"
          fallbackMessage="Unable to load the public QR attendance terminal."
        >
          <GuestQRScanView
            onGoToLogin={() => {
              window.location.hash = '#/app/login';
              setCurrentRoute('login');
            }}
          />
        </ErrorBoundary>
      );
    }

    return (
      <LoginView
        onLoginSuccess={(loggedRole) =>
          navigateTo(loggedRole === 'sysadmin' ? 'platform-dashboard' : 'dashboard')
        }
      />
    );
  }

  const renderView = () => {
    const key = normalizeRoute(currentRoute);

    // Strictly separate Sysadmin into Platform Control Plane
    if (session.role === 'sysadmin') {
      if (key === 'dashboard' || key === 'platform-dashboard') {
        return <PlatformSysadminView initialSection="overview" onNavigate={navigateTo} />;
      }
      if (key === 'platform-colleges') {
        return <PlatformSysadminView initialSection="colleges" onNavigate={navigateTo} />;
      }
      if (key === 'platform-plans') {
        return <PlatformSysadminView initialSection="plans" onNavigate={navigateTo} />;
      }
      if (key === 'platform-access') {
        return <PlatformSysadminView initialSection="access" onNavigate={navigateTo} />;
      }
      if (key === 'platform-users') {
        return <PlatformSysadminView initialSection="users" onNavigate={navigateTo} />;
      }
      if (key === 'platform-reset') {
        return <PlatformSysadminView initialSection="reset" onNavigate={navigateTo} />;
      }
      if (key === 'profile' || key === 'profile-self') {
        return <ProfileView />;
      }
      return <PlatformSysadminView initialSection="overview" onNavigate={navigateTo} />;
    }

    if (key === 'qr-scan') {
      if (session.role === 'student') return <QRAttendanceView mode="scan" />;
      if (session.role === 'teacher') return <QRAttendanceView mode="start" />;
      return <QRAttendanceView mode="monitor" />;
    }

    const route = resolveRoute(key);

    if (route.allowedRoles && !route.allowedRoles.includes(session.role)) {
      return (
        <div className="bg-white rounded-2xl p-10 text-center max-w-md mx-auto my-12 border border-slate-200/80 shadow-sm">
          <div className="w-14 h-14 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center mx-auto mb-4 font-bold">
            <ShieldAlert size={28} />
          </div>
          <h2 className="text-lg font-bold text-slate-800 mb-1">Access Restricted</h2>
          <p className="text-xs text-slate-500 mb-6">
            This module is reserved for authorized institutional roles. Your current role is <strong>{session.role}</strong>.
          </p>
          <button
            type="button"
            onClick={() => navigateTo('dashboard')}
            className="px-5 py-2.5 rounded-xl bg-indigo-600 text-white font-bold text-xs hover:bg-indigo-700 transition-colors shadow-md shadow-indigo-600/20"
          >
            Return to My Dashboard
          </button>
        </div>
      );
    }

    if (route.moduleId && !isModuleEnabled(route.moduleId)) {
      return (
        <div className="bg-white rounded-2xl p-10 text-center max-w-md mx-auto my-12 border border-slate-200/80 shadow-sm">
          <div className="w-14 h-14 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center mx-auto mb-4 font-bold">
            <ShieldAlert size={28} />
          </div>
          <h2 className="text-lg font-bold text-slate-800 mb-1">Module Not Enabled</h2>
          <p className="text-xs text-slate-500 mb-6">
            This feature is currently disabled for your institution subscription plan or <strong>{session.role}</strong> portal configuration. Contact your Platform Administrator.
          </p>
          <button
            type="button"
            onClick={() => navigateTo('dashboard')}
            className="px-5 py-2.5 rounded-xl bg-indigo-600 text-white font-bold text-xs hover:bg-indigo-700 transition-colors shadow-md shadow-indigo-600/20"
          >
            Return to My Dashboard
          </button>
        </div>
      );
    }

    return route.render(navigateTo);
  };

  return (
    <AppLayout currentRoute={currentRoute} onNavigate={navigateTo}>
      <ErrorBoundary
        key={currentRoute}
        isolateScope
        fallbackTitle="Section Unavailable"
        fallbackMessage={`An unexpected issue occurred while loading this section (${currentRoute}). You can retry or return to your dashboard.`}
      >
        {renderView()}
      </ErrorBoundary>
    </AppLayout>
  );
};

export default function App() {
  return (
    <ErrorBoundary
      fallbackTitle="Application Error"
      fallbackMessage="A critical error prevented the college portal from loading. You can recover your session or reload the page."
    >
      <ERPProvider>
        <MainRouter />
      </ERPProvider>
    </ErrorBoundary>
  );
}
