import {
  CollegeTenant,
  DataResetCategory,
  DataResetYearFilter,
  ERPState,
} from '../types/erp';
import { createCollegeInitialState } from './storage';
import { nowIso, uid } from './calculations';

export interface ResetExecutionOptions {
  scopes: DataResetCategory[];
  yearFilter: DataResetYearFilter;
  specificYear?: number;
  scopeLevel: 'college' | 'department';
  targetDepartmentId?: string;
  keepUsersAndRoles?: boolean;
  preservePrincipal?: boolean;
  preserveProgramsAndDepts?: boolean;
  actorEmail?: string;
  reason?: string;
}

export interface ResetImpactPreview {
  students: number;
  attendanceAndLeaves: number;
  fines: number;
  coursesAndTimetable: number;
  imsAndGovernance: number;
  accountsAndUsers: number;
  totalAffectedRecords: number;
}

export const RESET_CATEGORY_META: Array<{
  id: DataResetCategory;
  label: string;
  description: string;
}> = [
  {
    id: 'students',
    label: 'Students & Admissions Data',
    description: 'Student profiles, roll numbers, promotions, semester history & parent links',
  },
  {
    id: 'attendance_fines',
    label: 'Attendance, QR Logs, Leaves & Warnings',
    description: 'QR sessions, punch IN/OUT logs, late scans, exit records, leaves & warnings',
  },
  {
    id: 'academics',
    label: 'Courses, Timetable & Assignments',
    description: 'Course catalog, teacher allocations, timetables, coursework & submissions',
  },
  {
    id: 'accounts_finance',
    label: 'Accounts & Absentee Fines Ledger',
    description: 'Absentee fine ledgers, receipts & shift/hostel finance records',
  },
  {
    id: 'ims_records',
    label: 'IMS, Committees, Circulars & Audit Data',
    description: 'Committees, meetings, PTMs, shared documents, notifications & audit logs',
  },
  {
    id: 'users_roles',
    label: 'Users, Staff & Role Accounts',
    description: 'Department staff, teachers, students, parent logins & directory access',
  },
];

function extractRecordYear(item: any): number | null {
  if (!item || typeof item !== 'object') return null;
  const candidateFields = [
    item.date,
    item.admissionDate,
    item.receivedDate,
    item.issuedAt,
    item.submittedAt,
    item.promotedAt,
    item.formationDate,
    item.sharedAt,
    item.startedAt,
    item.startDate,
    item.timestamp,
    item.createdAt,
  ];
  for (const val of candidateFields) {
    if (typeof val === 'string' && val.length >= 4) {
      const m = val.match(/(20\d{2}|19\d{2})/);
      if (m) return Number(m[1]);
    }
  }
  if (typeof item.batch === 'string') {
    const m = item.batch.match(/(20\d{2})/);
    if (m) return Number(m[1]);
  }
  if (typeof item.academicYear === 'number') return item.academicYear;
  return null;
}

function matchesYearFilter(
  item: any,
  yearFilter: DataResetYearFilter,
  specificYear: number = 2026
): boolean {
  if (yearFilter === 'all_years') return true;
  const year = extractRecordYear(item);
  if (year === null) {
    // If record has no date, only match 'all_years' so we don't accidentally wipe timeless master entries on year-specific cleanup
    return false;
  }
  if (yearFilter === '2026') {
    return year === specificYear;
  }
  // 'before_2026'
  return year < specificYear;
}

function buildDepartmentPredicates(state: ERPState, targetDeptId?: string) {
  if (!targetDeptId) {
    return {
      inDept: () => true,
      studentIds: new Set(state.students.map((s) => s.id)),
      courseIds: new Set(state.courses.map((c) => c.id)),
      teacherIds: new Set(state.teachers.map((t) => t.id)),
      sessionIds: new Set(state.attendanceSessions.map((s) => s.id)),
      assignmentIds: new Set(state.assignments.map((a) => a.id)),
      committeeIds: new Set(state.committees.map((c) => c.id)),
    };
  }
  const studentIds = new Set(
    state.students.filter((s) => s.departmentId === targetDeptId).map((s) => s.id)
  );
  const courseIds = new Set(
    state.courses.filter((c) => c.departmentId === targetDeptId).map((c) => c.id)
  );
  const teacherIds = new Set(
    state.teachers.filter((t) => t.departmentId === targetDeptId).map((t) => t.id)
  );
  const sessionIds = new Set(
    state.attendanceSessions
      .filter((s) => s.departmentId === targetDeptId || courseIds.has(s.courseId))
      .map((s) => s.id)
  );
  const assignmentIds = new Set(
    state.assignments
      .filter((a) => a.departmentId === targetDeptId || courseIds.has(a.courseId))
      .map((a) => a.id)
  );
  const committeeIds = new Set(
    state.committees.filter((c) => c.departmentId === targetDeptId).map((c) => c.id)
  );

  const inDept = (item: any): boolean => {
    if (!item || typeof item !== 'object') return false;
    if (item.departmentId === targetDeptId) return true;
    if (item.studentId && studentIds.has(item.studentId)) return true;
    if (item.courseId && courseIds.has(item.courseId)) return true;
    if (item.teacherId && teacherIds.has(item.teacherId)) return true;
    if (item.sessionId && sessionIds.has(item.sessionId)) return true;
    if (item.assignmentId && assignmentIds.has(item.assignmentId)) return true;
    if (item.committeeId && committeeIds.has(item.committeeId)) return true;
    return false;
  };

  return {
    inDept,
    studentIds,
    courseIds,
    teacherIds,
    sessionIds,
    assignmentIds,
    committeeIds,
  };
}

export function calculateResetImpact(
  state: ERPState,
  opts: ResetExecutionOptions
): ResetImpactPreview {
  const isFactory = opts.scopes.includes('factory_full');
  const effectiveScopes = new Set<DataResetCategory>(
    isFactory
      ? [
          'students',
          'attendance_fines',
          'academics',
          'accounts_finance',
          'ims_records',
          ...(opts.keepUsersAndRoles ? [] : (['users_roles'] as DataResetCategory[])),
        ]
      : opts.scopes
  );

  const targetDeptId =
    opts.scopeLevel === 'department' || opts.scopes.includes('department_only')
      ? opts.targetDepartmentId
      : undefined;
  const { inDept } = buildDepartmentPredicates(state, targetDeptId);
  const year = opts.specificYear || 2026;
  const match = (item: any) => inDept(item) && matchesYearFilter(item, opts.yearFilter, year);

  const students = effectiveScopes.has('students')
    ? state.students.filter(match).length +
      state.promotions.filter(match).length +
      state.semesterHistory.filter(match).length
    : 0;

  const attendanceAndLeaves = effectiveScopes.has('attendance_fines')
    ? state.attendanceSessions.filter(match).length +
      state.attendanceRecords.filter(match).length +
      state.leaveApplications.filter(match).length +
      state.teacherLeaveApplications.filter(match).length +
      state.lateScanRequests.filter(match).length +
      state.substitutionRequests.filter(match).length +
      state.exitRecords.filter(match).length +
      (state.earlyOutRequests || []).filter(match).length +
      state.warnings.filter(match).length
    : 0;

  const fines =
    effectiveScopes.has('accounts_finance') || effectiveScopes.has('attendance_fines')
      ? state.fineRecords.filter(match).length
      : 0;

  const coursesAndTimetable = effectiveScopes.has('academics')
    ? state.courses.filter(match).length +
      state.courseAssignments.filter(match).length +
      state.timetable.filter(match).length +
      state.assignments.filter(match).length +
      state.assignmentSubmissions.filter(match).length
    : 0;

  const imsAndGovernance = effectiveScopes.has('ims_records')
    ? state.committees.filter(match).length +
      state.committeeMembers.filter(match).length +
      state.committeeMeetings.filter(match).length +
      state.parentTeacherMeetings.filter(match).length +
      state.sharedFiles.filter(match).length +
      state.auditLogs.filter(match).length +
      state.notifications.filter(match).length
    : 0;

  const shouldWipeUsers =
    !opts.keepUsersAndRoles && effectiveScopes.has('users_roles');

  const accountsAndUsers = shouldWipeUsers
    ? state.accounts.filter((a) => {
        if (a.role === 'sysadmin') return false;
        if (opts.preservePrincipal !== false && a.role === 'principal') return false;
        if (targetDeptId && a.departmentId !== targetDeptId) return false;
        return matchesYearFilter(a, opts.yearFilter, year);
      }).length +
      state.teachers.filter((t) => {
        if (targetDeptId && t.departmentId !== targetDeptId) return false;
        return matchesYearFilter(t, opts.yearFilter, year);
      }).length
    : 0;

  return {
    students,
    attendanceAndLeaves,
    fines,
    coursesAndTimetable,
    imsAndGovernance,
    accountsAndUsers,
    totalAffectedRecords:
      students +
      attendanceAndLeaves +
      fines +
      coursesAndTimetable +
      imsAndGovernance +
      accountsAndUsers,
  };
}

export function applyCollegeDataReset(
  currentState: ERPState,
  college: CollegeTenant,
  opts: ResetExecutionOptions
): {
  nextState: ERPState;
  removedEmails: string[];
  summary: ResetImpactPreview;
} {
  const summary = calculateResetImpact(currentState, opts);
  const isFactory = opts.scopes.includes('factory_full');
  const year = opts.specificYear || 2026;
  const targetDeptId =
    opts.scopeLevel === 'department' || opts.scopes.includes('department_only')
      ? opts.targetDepartmentId
      : undefined;

  const { inDept } = buildDepartmentPredicates(currentState, targetDeptId);
  const shouldDelete = (item: any) => inDept(item) && matchesYearFilter(item, opts.yearFilter, year);

  // Full College Factory Reset (for all years, college-wide)
  if (isFactory && opts.yearFilter === 'all_years' && !targetDeptId) {
    const fresh = createCollegeInitialState(college);
    const preservedAccounts = opts.keepUsersAndRoles
      ? currentState.accounts
      : opts.preservePrincipal !== false
      ? currentState.accounts.filter((a) => a.role === 'principal' || a.role === 'sysadmin')
      : [];

    const removedEmails = opts.keepUsersAndRoles
      ? []
      : currentState.accounts
          .filter((a) => a.role !== 'sysadmin' && (opts.preservePrincipal === false || a.role !== 'principal'))
          .map((a) => a.email.toLowerCase());

    const nextState: ERPState = {
      ...fresh,
      session: currentState.session,
      settings: opts.preserveProgramsAndDepts !== false
        ? { ...currentState.settings, collegeId: college.id }
        : { ...fresh.settings, collegeId: college.id },
      programs: opts.preserveProgramsAndDepts !== false ? currentState.programs : fresh.programs,
      departments: opts.preserveProgramsAndDepts !== false ? currentState.departments : fresh.departments,
      semesters: opts.preserveProgramsAndDepts !== false ? currentState.semesters : fresh.semesters,
      sections: opts.preserveProgramsAndDepts !== false ? currentState.sections : fresh.sections,
      accounts: preservedAccounts.length > 0 ? preservedAccounts : fresh.accounts,
      teachers: opts.keepUsersAndRoles ? currentState.teachers : [],
      notifications: [
        {
          id: uid('ntf'),
          recipientRole: 'principal',
          title: 'Factory Reset Completed',
          message: `College data factory reset was executed (${opts.reason || 'Administrative reset'}) by ${opts.actorEmail || 'Sysadmin'}.`,
          type: 'warn',
          read: false,
          createdAt: nowIso(),
        },
      ],
      auditLogs: [
        {
          id: uid('audit'),
          userId: opts.actorEmail || 'sysadmin',
          role: 'sysadmin',
          action: 'college.factory_reset',
          module: 'system',
          after: {
            yearFilter: opts.yearFilter,
            keepUsersAndRoles: Boolean(opts.keepUsersAndRoles),
            reason: opts.reason,
          },
          timestamp: nowIso(),
        },
      ],
    };

    return { nextState, removedEmails, summary };
  }

  const effectiveScopes = new Set<DataResetCategory>(
    isFactory
      ? [
          'students',
          'attendance_fines',
          'academics',
          'accounts_finance',
          'ims_records',
          ...(opts.keepUsersAndRoles ? [] : (['users_roles'] as DataResetCategory[])),
        ]
      : opts.scopes
  );

  let next: ERPState = { ...currentState };
  const removedEmails: string[] = [];

  if (effectiveScopes.has('students')) {
    const removedStudentIds = new Set(
      next.students.filter(shouldDelete).map((s) => s.id)
    );
    next.students = next.students.filter((s) => !shouldDelete(s));
    next.promotions = next.promotions.filter((p) => !shouldDelete(p) && !removedStudentIds.has(p.studentId));
    next.semesterHistory = next.semesterHistory.filter(
      (h) => !shouldDelete(h) && !removedStudentIds.has(h.studentId)
    );
    next.parentLinks = next.parentLinks.filter((l) => !removedStudentIds.has(l.studentId));
    const survivingParentIds = new Set(next.parentLinks.map((l) => l.parentId));
    if (removedStudentIds.size > 0 && !targetDeptId && opts.yearFilter === 'all_years') {
      next.parents = [];
    } else if (removedStudentIds.size > 0) {
      next.parents = next.parents.filter((p) => survivingParentIds.has(p.id));
    }
  }

  if (effectiveScopes.has('attendance_fines')) {
    next.attendanceSessions = next.attendanceSessions.filter((s) => !shouldDelete(s));
    next.attendanceRecords = next.attendanceRecords.filter((r) => !shouldDelete(r));
    next.leaveApplications = next.leaveApplications.filter((l) => !shouldDelete(l));
    next.teacherLeaveApplications = next.teacherLeaveApplications.filter((l) => !shouldDelete(l));
    next.lateScanRequests = next.lateScanRequests.filter((r) => !shouldDelete(r));
    next.substitutionRequests = next.substitutionRequests.filter((r) => !shouldDelete(r));
    next.exitRecords = next.exitRecords.filter((e) => !shouldDelete(e));
    next.earlyOutRequests = (next.earlyOutRequests || []).filter((e) => !shouldDelete(e));
    next.warnings = next.warnings.filter((w) => !shouldDelete(w));
    next.fineRecords = next.fineRecords.filter((f) => !shouldDelete(f));
  }

  if (effectiveScopes.has('academics')) {
    next.courses = next.courses.filter((c) => !shouldDelete(c));
    next.courseAssignments = next.courseAssignments.filter((ca) => !shouldDelete(ca));
    next.timetable = next.timetable.filter((t) => !shouldDelete(t));
    next.assignments = next.assignments.filter((a) => !shouldDelete(a));
    next.assignmentSubmissions = next.assignmentSubmissions.filter((s) => !shouldDelete(s));
  }

  if (effectiveScopes.has('accounts_finance')) {
    next.fineRecords = next.fineRecords.filter((f) => !shouldDelete(f));
    if (!opts.keepUsersAndRoles && effectiveScopes.has('users_roles')) {
      const financeRoles = new Set(['accountant_morning', 'accountant_2nd_shift', 'hostel_accountant']);
      next.accounts = next.accounts.filter((a) => {
        if (!financeRoles.has(a.role)) return true;
        if (targetDeptId && a.departmentId !== targetDeptId) return true;
        if (matchesYearFilter(a, opts.yearFilter, year)) {
          removedEmails.push(a.email.toLowerCase());
          return false;
        }
        return true;
      });
    }
  }

  if (effectiveScopes.has('ims_records')) {
    next.committees = next.committees.filter((c) => !shouldDelete(c));
    next.committeeMembers = next.committeeMembers.filter((m) => !shouldDelete(m));
    next.committeeMeetings = next.committeeMeetings.filter((m) => !shouldDelete(m));
    next.parentTeacherMeetings = next.parentTeacherMeetings.filter((m) => !shouldDelete(m));
    next.sharedFiles = next.sharedFiles.filter((f) => !shouldDelete(f));
    next.auditLogs = next.auditLogs.filter((l) => !shouldDelete(l));
    next.notifications = next.notifications.filter((n) => !shouldDelete(n));
  }

  if (!opts.keepUsersAndRoles && effectiveScopes.has('users_roles')) {
    next.accounts = next.accounts.filter((a) => {
      if (a.role === 'sysadmin') return true;
      if (opts.preservePrincipal !== false && a.role === 'principal') return true;
      if (targetDeptId && a.departmentId !== targetDeptId) return true;
      if (matchesYearFilter(a, opts.yearFilter, year)) {
        removedEmails.push(a.email.toLowerCase());
        return false;
      }
      return true;
    });
    next.teachers = next.teachers.filter((t) => {
      if (targetDeptId && t.departmentId !== targetDeptId) return true;
      return !matchesYearFilter(t, opts.yearFilter, year);
    });
  }

  // Record audit trail & notification for the college
  const scopeDesc = Array.from(effectiveScopes).join(', ');
  next.auditLogs = [
    ...next.auditLogs,
    {
      id: uid('audit'),
      userId: opts.actorEmail || 'sysadmin',
      role: 'sysadmin',
      action: targetDeptId ? 'department.data_reset' : 'college.data_reset',
      module: 'data_reset',
      departmentId: targetDeptId || null,
      after: {
        scopes: scopeDesc,
        yearFilter: opts.yearFilter,
        keepUsersAndRoles: Boolean(opts.keepUsersAndRoles),
        reason: opts.reason,
        removedCount: summary.totalAffectedRecords,
      },
      timestamp: nowIso(),
    },
  ];

  next.notifications = [
    {
      id: uid('ntf'),
      recipientRole: targetDeptId ? 'chairman' : 'principal',
      departmentId: targetDeptId || null,
      title: targetDeptId ? 'Department Data Reset Executed' : 'College Data Reset Executed',
      message: `Data reset completed (${scopeDesc}) · Year: ${
        opts.yearFilter === 'all_years'
          ? 'All Years'
          : opts.yearFilter === 'before_2026'
          ? `Before ${year}`
          : year
      } · Reason: ${opts.reason || 'Administrative purge'}.`,
      type: 'warn',
      read: false,
      createdAt: nowIso(),
    },
    ...next.notifications,
  ];

  return { nextState: next, removedEmails: Array.from(new Set(removedEmails)), summary };
}
