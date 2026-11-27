import React from 'react';
import {
  Award,
  Banknote,
  Bell,
  BookOpen,
  Building2,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  ClipboardList,
  Clock,
  CreditCard,
  DoorOpen,
  FileSpreadsheet,
  Globe,
  GraduationCap,
  History,
  LayoutDashboard,
  Mail,
  QrCode,
  Repeat,
  RotateCcw,
  Settings,
  Share2,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  UserCheck,
  Users,
} from 'lucide-react';
import { useERP } from '../../context/ERPContext';
import {
  DEPT_HEAD_APPROVABLE_ROLES,
  PRINCIPAL_MANAGED_ROLES,
  PlatformModuleId,
} from '../../types/erp';

export interface NavItem {
  label: string;
  route: string;
  icon: React.ReactNode;
  badge?: number;
  roles?: string[];
  moduleId?: PlatformModuleId;
}

export interface NavGroup {
  title: string;
  items: NavItem[];
}

export function useNavigationGroups() {
  const { session, state, platformState, activeCollege, isModuleEnabled } = useERP();

  if (!session) {
    return {
      navGroups: [] as NavGroup[],
      isPlatformAdmin: false,
      isPrincipal: false,
      unreadNotifs: 0,
      userDept: null,
    };
  }

  const isPlatformAdmin = session.role === 'sysadmin';
  const isPrincipal = session.role === 'principal';

  const isDeptScopedRole = ['chairman', 'hod', 'deputy_chairman', 'deputy_hod', 'teacher'].includes(
    session.role
  );
  const matchesUserDept = (rec: { programId?: string | null; departmentId?: string | null }) => {
    if (session.departmentId && rec.departmentId !== session.departmentId) return false;
    if (session.programId && rec.programId && rec.programId !== session.programId) return false;
    return true;
  };

  const pendingLeaves =
    session.role === 'principal' || session.role === 'ims_incharge'
      ? 0
      : state.leaveApplications.filter((l) => {
          if (isDeptScopedRole && !matchesUserDept(l)) return false;
          return l.status === 'with_chairman' || (session.role === 'teacher' && l.status === 'with_teacher');
        }).length;

  const pendingTeacherLeaves =
    session.role === 'principal'
      ? state.teacherLeaveApplications.filter((l) => l.status === 'with_principal').length
      : session.role === 'ims_incharge'
      ? state.teacherLeaveApplications.filter((l) => l.status === 'with_ims').length
      : ['chairman', 'hod', 'deputy_chairman', 'deputy_hod'].includes(session.role)
      ? state.teacherLeaveApplications.filter((l) => l.status === 'with_chairman' && matchesUserDept(l)).length
      : 0;

  const pendingSubs = state.substitutionRequests.filter(
    (r) =>
      r.status === 'pending' &&
      (session.role !== 'teacher' || (r.candidates || []).includes(session.linkedId || ''))
  ).length;

  const pendingRegs = state.accounts.filter((a) => {
    if (a.status !== 'Pending' || a.role === 'sysadmin' || a.role === 'principal') return false;
    if (session.role === 'principal') {
      return (PRINCIPAL_MANAGED_ROLES as string[]).includes(a.role);
    }
    if (session.role === 'chairman' || session.role === 'hod') {
      if (!(DEPT_HEAD_APPROVABLE_ROLES as string[]).includes(a.role)) return false;
      if (session.departmentId && a.departmentId && a.departmentId !== session.departmentId) {
        return false;
      }
      if (session.programId && a.programId && a.programId !== session.programId) {
        return false;
      }
      return true;
    }
    return false;
  }).length;

  const pendingColleges = platformState.colleges.filter((c) => c.status === 'Pending').length;
  const pendingResetRequests = (platformState.resetRequests || []).filter((r) => r.status === 'Pending').length;
  const pendingDeptResetRequests = (platformState.resetRequests || []).filter(
    (r) =>
      r.collegeId === (session.collegeId || state.settings?.collegeId) &&
      r.scopeLevel === 'department' &&
      r.status === 'Pending'
  ).length;

  const unreadNotifs = state.notifications.filter((n) => {
    if (n.read) return false;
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
  }).length;

  const pendingEarlyOutsForTeacher =
    session.role === 'teacher'
      ? (state.earlyOutRequests || []).filter(
          (r) => r.status === 'with_teacher' && (!session.linkedId || r.teacherId === session.linkedId)
        ).length
      : 0;

  const pendingEarlyOutsForChairman = ['chairman', 'hod', 'deputy_chairman', 'deputy_hod', 'principal'].includes(
    session.role
  )
    ? (state.earlyOutRequests || []).filter((r) => r.status === 'with_chairman').length
    : 0;

  const platformNavGroups: NavGroup[] = [
    {
      title: 'SaaS Control Plane',
      items: [
        {
          label: 'Platform Overview',
          route: '#/app/platform-dashboard',
          icon: <Globe size={18} />,
        },
        {
          label: 'Colleges & Approvals',
          route: '#/app/platform-colleges',
          icon: <Building2 size={18} />,
          badge: pendingColleges > 0 ? pendingColleges : undefined,
        },
        {
          label: 'Subscription Plans',
          route: '#/app/platform-plans',
          icon: <CreditCard size={18} />,
        },
        {
          label: 'Portal Access Matrix',
          route: '#/app/platform-access',
          icon: <Sliders size={18} />,
        },
        {
          label: 'College Principals',
          route: '#/app/platform-users',
          icon: <Users size={18} />,
        },
        {
          label: 'Data Reset & Purge',
          route: '#/app/platform-reset',
          icon: <RotateCcw size={18} />,
          badge: pendingResetRequests > 0 ? pendingResetRequests : undefined,
        },
      ],
    },
    {
      title: 'Account',
      items: [
        {
          label: 'My Profile',
          route: '#/app/profile-self',
          icon: <ShieldCheck size={18} />,
        },
      ],
    },
  ];

  const principalNavGroups: NavGroup[] = [
    {
      title: 'Executive Office',
      items: [
        { label: 'Principal Overview', route: '#/app/dashboard', icon: <LayoutDashboard size={18} /> },
        {
          label: 'College Broadcasts',
          route: '#/app/notifications',
          icon: <Bell size={18} />,
          badge: unreadNotifs > 0 ? unreadNotifs : undefined,
        },
      ],
    },
    {
      title: 'Structure & Officers',
      items: [
        {
          label: 'Programs & Departments',
          route: '#/app/programs',
          icon: <Award size={18} />,
          moduleId: 'programs',
        },
        {
          label: 'College Officers & HODs',
          route: '#/app/staff',
          icon: <Shield size={18} />,
          moduleId: 'staff',
        },
        {
          label: 'Officer Approvals',
          route: '#/app/registrations-admin',
          icon: <UserCheck size={18} />,
          badge: pendingRegs > 0 ? pendingRegs : undefined,
          moduleId: 'registrations',
        },
        {
          label: 'Committees & Governance',
          route: '#/app/committees',
          icon: <Users size={18} />,
          moduleId: 'committees',
        },
      ],
    },
    {
      title: 'Campus Oversight',
      items: [
        {
          label: 'Faculty Roster',
          route: '#/app/teachers',
          icon: <Users size={18} />,
          moduleId: 'teachers',
        },
        {
          label: 'Live Campus Monitor',
          route: '#/app/live-monitor',
          icon: <Clock size={18} />,
          badge: pendingEarlyOutsForChairman > 0 ? pendingEarlyOutsForChairman : undefined,
          moduleId: 'live_monitor',
        },
        {
          label: 'College Attendance Logs',
          route: '#/app/attendance',
          icon: <CheckCircle2 size={18} />,
          moduleId: 'attendance_logs',
        },
      ],
    },
    {
      title: 'Finance & Leaves',
      items: [
        {
          label: 'Absentee Fines Summary',
          route: '#/app/fines',
          icon: <Banknote size={18} />,
          moduleId: 'fines',
        },
        {
          label: 'Staff & Head Leaves',
          route: '#/app/teacher-leaves',
          icon: <Mail size={18} />,
          badge: pendingTeacherLeaves > 0 ? pendingTeacherLeaves : undefined,
          moduleId: 'leaves',
        },
        {
          label: 'Official Circulars & Docs',
          route: '#/app/shared-files',
          icon: <Share2 size={18} />,
          moduleId: 'shared_files',
        },
      ],
    },
    {
      title: 'Reports & Admin',
      items: [
        {
          label: 'Institutional Reports & PDF',
          route: '#/app/reports',
          icon: <FileSpreadsheet size={18} />,
          moduleId: 'reports',
        },
        {
          label: 'System Audit Logs',
          route: '#/app/audit',
          icon: <History size={18} />,
          moduleId: 'audit',
        },
        ...(activeCollege?.principalCanManageMatrix
          ? [
              {
                label: 'User Portal Matrix',
                route: '#/app/portal-access',
                icon: <Sliders size={18} />,
              },
            ]
          : []),
        {
          label: 'College Settings',
          route: '#/app/settings',
          icon: <Settings size={18} />,
          moduleId: 'settings',
        },
        {
          label: 'Data Reset & Requests',
          route: '#/app/data-reset',
          icon: <RotateCcw size={18} />,
          badge: pendingDeptResetRequests > 0 ? pendingDeptResetRequests : undefined,
        },
        {
          label: 'My Profile',
          route: '#/app/profile-self',
          icon: <ShieldCheck size={18} />,
        },
      ],
    },
  ];

  const collegeNavGroups: NavGroup[] = [
    {
      title: 'Main Portal',
      items: [
        { label: 'Dashboard', route: '#/app/dashboard', icon: <LayoutDashboard size={18} /> },
        {
          label: 'Notifications',
          route: '#/app/notifications',
          icon: <Bell size={18} />,
          badge: unreadNotifs > 0 ? unreadNotifs : undefined,
        },
      ],
    },
    {
      title: 'People & Faculty',
      items: [
        {
          label: 'Students Directory',
          route: '#/app/students',
          icon: <GraduationCap size={18} />,
          moduleId: 'students',
          roles: ['chairman', 'hod', 'deputy_chairman', 'deputy_hod', 'coordinator', 'clerk', 'assistant', 'shop_assistant', 'superintendent', 'ims_incharge', 'teacher'],
        },
        {
          label: 'Faculty Members',
          route: '#/app/teachers',
          icon: <Users size={18} />,
          moduleId: 'teachers',
          roles: ['principal', 'chairman', 'hod', 'deputy_chairman', 'deputy_hod', 'coordinator', 'assistant', 'superintendent', 'ims_incharge'],
        },
        {
          label: 'Staff & Roles',
          route: '#/app/staff',
          icon: <Shield size={18} />,
          moduleId: 'staff',
          roles: ['principal', 'chairman', 'hod'],
        },
        {
          label: 'Registrations',
          route: '#/app/registrations-admin',
          icon: <UserCheck size={18} />,
          badge: pendingRegs > 0 ? pendingRegs : undefined,
          moduleId: 'registrations',
          roles: ['principal', 'chairman', 'hod'],
        },
      ],
    },
    {
      title: 'Academics',
      items: [
        {
          label: 'Programs & Depts',
          route: '#/app/programs',
          icon: <Award size={18} />,
          moduleId: 'programs',
          roles: ['principal'],
        },
        {
          label: 'Course Catalog',
          route: '#/app/courses',
          icon: <BookOpen size={18} />,
          moduleId: 'courses',
          roles: ['principal', 'chairman', 'hod', 'deputy_chairman', 'deputy_hod', 'clerk', 'assistant', 'shop_assistant', 'ims_incharge', 'teacher'],
        },
        {
          label: session.role === 'student' ? 'My Class Timetable' : 'College Timetable',
          route: '#/app/timetable',
          icon: <Calendar size={18} />,
          moduleId: 'timetable',
          roles: ['principal', 'chairman', 'hod', 'deputy_chairman', 'deputy_hod', 'clerk', 'assistant', 'shop_assistant', 'superintendent', 'ims_incharge', 'teacher', 'student'],
        },
        {
          label: session.role === 'student' ? 'My Assignments' : 'Course Assignments',
          route: '#/app/assignments',
          icon: <ClipboardList size={18} />,
          moduleId: 'assignments',
          roles: ['principal', 'chairman', 'hod', 'deputy_chairman', 'deputy_hod', 'coordinator', 'teacher', 'clerk', 'shop_assistant', 'student'],
        },
      ],
    },
    {
      title: 'Attendance & Fines',
      items: [
        {
          label: 'Start Class / Live QR',
          route: '#/app/qr/start',
          icon: <QrCode size={18} />,
          badge: pendingEarlyOutsForTeacher > 0 ? pendingEarlyOutsForTeacher : undefined,
          moduleId: 'qr_attendance',
          roles: ['teacher'],
        },
        {
          label: 'Scan QR Code',
          route: '#/app/scan-qr',
          icon: <QrCode size={18} />,
          moduleId: 'qr_attendance',
          roles: ['student'],
        },
        {
          label: 'Live Monitor & Clearances',
          route: '#/app/live-monitor',
          icon: <Clock size={18} />,
          badge: pendingEarlyOutsForChairman > 0 ? pendingEarlyOutsForChairman : undefined,
          moduleId: 'live_monitor',
          roles: ['principal', 'chairman', 'hod', 'deputy_chairman', 'deputy_hod', 'superintendent', 'ims_incharge'],
        },
        {
          label: 'Manual Attendance',
          route: '#/app/attendance/mark',
          icon: <ClipboardCheck size={18} />,
          moduleId: 'manual_attendance',
          roles: ['principal', 'teacher', 'chairman', 'hod', 'deputy_chairman', 'deputy_hod', 'clerk', 'ims_incharge'],
        },
        {
          label: session.role === 'student' || session.role === 'parent' ? 'My Attendance' : 'Attendance Logs',
          route: '#/app/attendance',
          icon: <CheckCircle2 size={18} />,
          moduleId: 'attendance_logs',
          roles: ['principal', 'chairman', 'hod', 'deputy_chairman', 'deputy_hod', 'teacher', 'clerk', 'accountant_morning', 'accountant_2nd_shift', 'hostel_accountant', 'superintendent', 'ims_incharge', 'assistant', 'shop_assistant', 'student', 'parent'],
        },
        {
          label: 'Gate Exit Records',
          route: '#/app/exit-records',
          icon: <DoorOpen size={18} />,
          moduleId: 'exit_records',
          roles: ['principal', 'chairman', 'deputy_chairman', 'deputy_hod', 'clerk', 'assistant', 'superintendent'],
        },
        {
          label:
            session.role === 'student'
              ? 'My Absentee Fines'
              : session.role === 'parent'
                ? 'Ward Absentee Fines'
                : 'Absentee Fines (Rs. 10)',
          route: '#/app/fines',
          icon: <Banknote size={18} />,
          moduleId: 'fines',
          roles: ['principal', 'chairman', 'hod', 'deputy_chairman', 'deputy_hod', 'assistant', 'clerk', 'accountant_morning', 'accountant_2nd_shift', 'hostel_accountant', 'superintendent', 'teacher', 'student', 'parent'],
        },
      ],
    },
    {
      title: 'Leaves & Governance',
      items: [
        {
          label:
            session.role === 'student'
              ? 'My Leave Applications'
              : session.role === 'ims_incharge'
              ? 'IMS Biometric Leave Queue'
              : 'Leave Applications',
          route: session.role === 'ims_incharge' ? '#/app/teacher-leaves' : '#/app/leaves',
          icon: <Mail size={18} />,
          badge:
            session.role === 'student'
              ? undefined
              : session.role === 'ims_incharge'
              ? pendingTeacherLeaves > 0
                ? pendingTeacherLeaves
                : undefined
              : pendingLeaves + pendingTeacherLeaves > 0
              ? pendingLeaves + pendingTeacherLeaves
              : undefined,
          moduleId: 'leaves',
          roles: ['chairman', 'hod', 'deputy_chairman', 'deputy_hod', 'clerk', 'accountant_morning', 'accountant_2nd_shift', 'hostel_accountant', 'superintendent', 'ims_incharge', 'coordinator', 'assistant', 'shop_assistant', 'teacher', 'student'],
        },
        {
          label: 'Substitute Teachers',
          route: '#/app/substitutions',
          icon: <Repeat size={18} />,
          badge: pendingSubs > 0 ? pendingSubs : undefined,
          moduleId: 'substitutions',
          roles: ['principal', 'chairman', 'hod', 'deputy_chairman', 'deputy_hod', 'teacher'],
        },
        {
          label: 'Committees & OBE',
          route: '#/app/committees',
          icon: <Users size={18} />,
          moduleId: 'committees',
          roles: ['principal', 'chairman', 'hod', 'deputy_chairman', 'deputy_hod', 'coordinator', 'ims_incharge'],
        },
        {
          label: 'Parent-Teacher Meets',
          route: '#/app/parent-meetings',
          icon: <Users size={18} />,
          moduleId: 'parent_meetings',
          roles: ['principal', 'chairman', 'hod', 'deputy_chairman', 'deputy_hod', 'coordinator', 'teacher', 'parent'],
        },
        {
          label: 'Shared Documents',
          route: '#/app/shared-files',
          icon: <Share2 size={18} />,
          moduleId: 'shared_files',
        },
        {
          label: session.role === 'student' ? 'Attendance Warnings' : 'Warnings',
          route: '#/app/warnings',
          icon: <ShieldAlert size={18} />,
          moduleId: 'warnings',
          roles: ['principal', 'chairman', 'hod', 'deputy_chairman', 'deputy_hod', 'superintendent', 'student'],
        },
      ],
    },
    {
      title: 'System & Reports',
      items: [
        {
          label: 'Semester Promotions',
          route: '#/app/promotions',
          icon: <History size={18} />,
          moduleId: 'promotions',
          roles: ['principal', 'chairman', 'hod', 'deputy_chairman', 'deputy_hod', 'assistant', 'clerk', 'ims_incharge'],
        },
        {
          label: 'Excel/CSV Import',
          route: '#/app/import',
          icon: <FileSpreadsheet size={18} />,
          moduleId: 'import',
          roles: ['principal', 'chairman', 'hod', 'assistant', 'clerk', 'ims_incharge'],
        },
        {
          label: 'Official Reports & PDF',
          route: '#/app/reports',
          icon: <FileSpreadsheet size={18} />,
          moduleId: 'reports',
          roles: ['principal', 'chairman', 'hod', 'deputy_chairman', 'deputy_hod', 'coordinator', 'clerk', 'accountant_morning', 'accountant_2nd_shift', 'hostel_accountant', 'superintendent', 'ims_incharge', 'assistant', 'shop_assistant', 'teacher'],
        },
        {
          label: 'System Audit Logs',
          route: '#/app/audit',
          icon: <Clock size={18} />,
          moduleId: 'audit',
          roles: ['principal', 'chairman', 'ims_incharge'],
        },
        {
          label: 'College Settings',
          route: '#/app/settings',
          icon: <Settings size={18} />,
          moduleId: 'settings',
          roles: ['principal', 'chairman'],
        },
        {
          label: 'Data Reset & Requests',
          route: '#/app/data-reset',
          icon: <RotateCcw size={18} />,
          roles: ['principal', 'chairman', 'hod'],
        },
        {
          label: 'My Profile',
          route: '#/app/profile-self',
          icon: <ShieldCheck size={18} />,
        },
      ],
    },
  ];

  const rawGroups = isPlatformAdmin
    ? platformNavGroups
    : isPrincipal
    ? principalNavGroups
    : collegeNavGroups;

  const navGroups = rawGroups
    .map((group) => ({
      ...group,
      items: group.items.filter((item) => {
        if (item.roles && !item.roles.includes(session.role)) return false;
        if (!isPlatformAdmin && item.moduleId && !isModuleEnabled(item.moduleId)) return false;
        return true;
      }),
    }))
    .filter((group) => group.items.length > 0);

  const userDept = session.departmentId
    ? state.departments.find((d) => d.id === session.departmentId)
    : null;

  return {
    navGroups,
    isPlatformAdmin,
    isPrincipal,
    unreadNotifs,
    userDept,
  };
}
