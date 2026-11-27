import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  auth,
  BOOTSTRAP_OWNER_EMAIL,
  db,
  emailToDirKey,
  googleProvider,
  handleFirestoreError,
  OperationType,
  stripUndefinedDeep,
  testConnection,
} from '../firebase';
import {
  calculateAttendanceSummary,
  cleanMobile,
  formatTime,
  getDeviceFingerprint,
  getDayOfWeek,
  getRoleDefaultDesignation,
  getUserDesignation,
  nowIso,
  secureToken,
  timeToMinutes,
  todayIso,
  uid,
} from '../services/calculations';
import { playNotificationTone } from '../services/sound';
import {
  ALL_TOGGLEABLE_MODULE_IDS,
  createCollegeInitialState,
  DEFAULT_ACCOUNTS,
  DEFAULT_COLLEGE_ID,
  DEFAULT_ROLE_MODULES,
  DEMO_RESTORE_FLAG_V2,
  getCollegeStorageKey,
  loadERPState,
  loadPlatformState,
  mergeDemoSeedIntoState,
  REMEMBER_KEY,
  saveERPState,
  savePlatformState,
} from '../services/storage';
import {
  Account,
  Assignment,
  AttendanceRecord,
  AttendanceSession,
  AttendanceStatus,
  BillingCycle,
  CollegeRole,
  CollegeTenant,
  Committee,
  CommitteeMeeting,
  CommitteeMember,
  Course,
  DataResetCategory,
  DataResetMode,
  DataResetRequest,
  DataResetYearFilter,
  Department,
  DEPT_HEAD_APPROVABLE_ROLES,
  DEPT_HEAD_STAFF_ROLES,
  EarlyOutRequest,
  ERPState,
  FineRecord,
  LateScanRequest,
  LeaveApplication,
  Notification,
  ParentTeacherMeeting,
  PlatformModuleId,
  PlatformState,
  PlatformUserEntry,
  PRINCIPAL_MANAGED_ROLES,
  Program,
  Section,
  Semester,
  SharedFile,
  Student,
  SubscriptionPlan,
  SubstitutionRequest,
  Teacher,
  TeacherLeaveApplication,
  TimetableSlot,
  UserRole,
  UserSession,
  Warning,
} from '../types/erp';
import { applyCollegeDataReset, ResetImpactPreview } from '../services/resetEngine';
import { isHttpImageUrl } from '../services/imageUpload';
import { buildStudentLookupKey, normalizePersonName, parseQrScanInput } from '../services/qrService';

export interface ToastItem {
  id: string;
  type: 'success' | 'error' | 'warn' | 'info';
  title?: string;
  message: string;
}

export interface Scope {
  unrestricted: boolean;
  programIds: string[];
  departmentIds: string[];
  role: UserRole | null;
}

export interface PendingGoogleRegistration {
  uid: string;
  email: string;
  displayName: string;
  photoUrl?: string;
}

export interface AuthStatusNotice {
  status: 'Pending' | 'Rejected' | 'Suspended';
  title: string;
  message: string;
  email?: string;
  collegeName?: string;
}

interface ERPContextValue {
  state: ERPState;
  platformState: PlatformState;
  activeCollege: CollegeTenant | null;
  session: UserSession | null;
  user: UserSession | null;
  firebaseUser: User | null;
  authLoading: boolean;
  pendingGoogleUser: PendingGoogleRegistration | null;
  authStatusNotice: AuthStatusNotice | null;
  clearAuthNotices: () => void;
  setUser: (user: UserSession | null) => void;
  toasts: ToastItem[];
  addToast: (message: string, type?: ToastItem['type'], title?: string) => void;
  removeToast: (id: string) => void;
  login: (emailOrCnic: string, password: string, rememberMe?: boolean) => UserSession;
  loginWithGoogle: () => Promise<void>;
  submitGoogleRegistration: (params: {
    mode: 'join_college' | 'new_college';
    collegeId?: string;
    role?: UserRole;
    programId?: string;
    departmentId?: string;
    cnic?: string;
    collegeName?: string;
    collegeCode?: string;
    city?: string;
    affiliation?: string;
    phone?: string;
    planId?: string;
    billingCycle?: BillingCycle;
  }) => Promise<void>;
  logout: () => void;
  updateProfile: (patch: Partial<UserSession>) => void;
  changePassword: (oldPwd: string, newPwd: string) => void;
  updateSettings: (patch: Partial<ERPState['settings']>) => void;
  getScope: () => Scope;
  can: (permission: string) => boolean;
  isModuleEnabled: (moduleId: PlatformModuleId) => boolean;
  pushNotification: (data: Omit<Notification, 'id' | 'createdAt' | 'read'>) => void;
  markNotificationRead: (id: string) => void;
  markAllNotificationsRead: () => void;
  // Platform Sysadmin Actions
  createPlan: (plan: Omit<SubscriptionPlan, 'id' | 'createdAt'>) => SubscriptionPlan;
  updatePlan: (id: string, patch: Partial<SubscriptionPlan>) => void;
  deletePlan: (id: string) => void;
  createCollege: (college: Omit<CollegeTenant, 'id' | 'createdAt'>) => CollegeTenant;
  updateCollege: (id: string, patch: Partial<CollegeTenant>) => void;
  approveCollege: (id: string) => void;
  suspendCollege: (id: string) => void;
  rejectCollege: (id: string) => void;
  assignCollegePlan: (collegeId: string, planId: string, billingCycle: BillingCycle) => void;
  toggleCollegeModule: (collegeId: string, moduleId: PlatformModuleId) => void;
  setPrincipalMatrixAccess: (collegeId: string, allowed: boolean) => void;
  updateCollegeRoleModules: (collegeId: string, role: CollegeRole, modules: PlatformModuleId[]) => void;
  updateDefaultRoleModules: (role: CollegeRole, modules: PlatformModuleId[]) => void;
  upsertPlatformUser: (entry: Omit<PlatformUserEntry, 'id' | 'createdAt'> & { id?: string }) => PlatformUserEntry;
  removePlatformUser: (emailKey: string) => void;
  // Data Reset & Factory Purge (Sysadmin / Principal / Dept Head)
  loadCollegeStateForReset: (collegeId: string) => Promise<ERPState>;
  submitDataResetRequest: (params: {
    scopeLevel: 'college' | 'department';
    targetDepartmentId?: string;
    targetDepartmentName?: string;
    resetMode: DataResetMode;
    selectedScopes: DataResetCategory[];
    yearFilter: DataResetYearFilter;
    specificYear?: number;
    reason: string;
    message?: string;
  }) => Promise<DataResetRequest>;
  executeCollegeDataReset: (params: {
    collegeId: string;
    scopes: DataResetCategory[];
    yearFilter: DataResetYearFilter;
    specificYear?: number;
    scopeLevel: 'college' | 'department';
    targetDepartmentId?: string;
    keepUsersAndRoles?: boolean;
    preservePrincipal?: boolean;
    preserveProgramsAndDepts?: boolean;
    reason: string;
    requestId?: string;
    sysadminNotes?: string;
  }) => Promise<ResetImpactPreview>;
  rejectDataResetRequest: (requestId: string, sysadminNotes: string) => Promise<void>;
  restoreDemoData: (targetCollegeId?: string) => Promise<void>;
  syncCollegeToFirebaseNow: (direction: 'push' | 'pull', targetCollegeId?: string) => Promise<void>;
  // Students
  createStudent: (data: Omit<Student, 'id' | 'createdAt'>) => Student;
  updateStudent: (id: string, data: Partial<Student>) => void;
  deleteStudent: (id: string) => void;
  promoteStudent: (
    studentId: string,
    toSemesterId: string,
    toSectionId: string,
    remarks?: string
  ) => void;
  strikeOffStudent: (studentId: string, reason: string) => void;
  reinstateStudent: (studentId: string, remarks?: string) => void;
  cancelStudentAdmission: (studentId: string, reason: string) => void;
  requestAdmissionCancellation: (studentId: string, reason: string) => void;
  // Teachers & Staff
  createTeacher: (data: Omit<Teacher, 'id' | 'createdAt'>) => Teacher;
  updateTeacher: (id: string, data: Partial<Teacher>) => void;
  deleteTeacher: (id: string) => void;
  createStaffAccount: (data: Partial<Account>) => Account;
  updateStaffAccount: (id: string, patch: Partial<Account>) => void;
  deleteStaffAccount: (id: string) => void;
  deactivateStaffAccount: (id: string) => void;
  approveRegistration: (accountId: string, linkedIdOverride?: string) => void;
  rejectRegistration: (accountId: string, reason?: string) => void;
  registerAccount: (data: Partial<Account>) => Account;
  // Programs & Courses
  createProgram: (data: Omit<Program, 'id' | 'createdAt'>) => Program;
  updateProgram: (id: string, data: Partial<Program>) => void;
  deleteProgram: (id: string) => void;
  createDepartment: (data: Omit<Department, 'id' | 'createdAt'>) => Department;
  updateDepartment: (id: string, data: Partial<Department>) => void;
  deleteDepartment: (id: string) => void;
  createCourse: (data: Omit<Course, 'id' | 'createdAt'>) => Course;
  updateCourse: (id: string, data: Partial<Course>) => void;
  deleteCourse: (id: string) => void;
  // Timetable
  createSlot: (data: Omit<TimetableSlot, 'id' | 'createdAt'>) => TimetableSlot;
  updateSlot: (id: string, data: Partial<TimetableSlot>) => void;
  deleteSlot: (id: string) => void;
  // Attendance
  startClassSession: (timetableId: string, actualStartIso?: string, sectionIdOverride?: string) => AttendanceSession;
  closeClassSession: (sessionId: string, autoPunchOutRemaining?: boolean) => void;
  rotateQrToken: (sessionId: string, silent?: boolean) => void;
  scanQr: (
    token: string,
    studentId: string,
    options?: { deviceFingerprint?: string; allowCrossDevice?: boolean }
  ) => AttendanceRecord;
  punchOutQr: (
    studentId: string,
    reason?: string,
    sessionId?: string,
    options?: { deviceFingerprint?: string; isGuestScan?: boolean }
  ) => void;
  decideEarlyOutRequest: (
    requestId: string,
    actor: 'teacher' | 'chairman',
    decision: 'approve' | 'reject',
    remarks?: string
  ) => void;
  markManualAttendance: (data: {
    studentId: string;
    courseId: string;
    teacherId: string;
    date: string;
    status: AttendanceStatus;
    lateMinutes?: number;
    remarks?: string;
    correct?: boolean;
  }) => void;
  requestLateScan: (reason: string) => LateScanRequest;
  decideLateScan: (requestId: string, decision: 'approved' | 'rejected', remarks?: string) => void;
  // Absentee Fines
  collectAbsenteeFine: (params: {
    studentId: string;
    teacherId: string;
    teacherName?: string;
    semesterId?: string;
    absenteeDates: string[];
    absentRecordIds: string[];
    totalAmount?: number;
    receivedDate?: string;
    remarks?: string;
  }) => FineRecord;
  updateFineRecord: (id: string, patch: Partial<FineRecord>) => void;
  deleteFineRecord: (id: string) => void;
  // Leaves
  submitStudentLeave: (data: {
    leaveType: string;
    startDate: string;
    endDate: string;
    reason: string;
    description?: string;
  }) => LeaveApplication;
  forwardStudentLeave: (leaveId: string, remarks?: string) => void;
  decideStudentLeave: (leaveId: string, decision: 'approve' | 'reject', remarks: string) => void;
  submitTeacherLeave: (data: {
    leaveType: string;
    startDate: string;
    endDate: string;
    reason: string;
    description?: string;
  }) => TeacherLeaveApplication;
  decideTeacherLeave: (leaveId: string, decision: 'approve' | 'reject', remarks: string) => void;
  // Substitutions
  createSubstitutionRequest: (timetableId: string, date: string, reason: string, targetTeacherId?: string) => SubstitutionRequest;
  acceptSubstitution: (id: string) => void;
  declineSubstitution: (id: string, reason?: string) => void;
  assignSubstitute: (id: string, teacherId: string) => void;
  // Committees
  createCommittee: (data: Partial<Committee>) => Committee;
  updateCommittee: (id: string, data: Partial<Committee>) => void;
  deleteCommittee: (id: string) => void;
  addCommitteeMember: (data: Partial<CommitteeMember>) => CommitteeMember;
  removeCommitteeMember: (memberId: string) => void;
  scheduleMeeting: (data: Partial<CommitteeMeeting>) => CommitteeMeeting;
  approveMeeting: (meetingId: string) => void;
  // PTM
  createPTM: (data: Partial<ParentTeacherMeeting>) => ParentTeacherMeeting;
  approvePTM: (id: string) => void;
  // Assignments
  createAssignment: (data: Partial<Assignment>) => Assignment;
  submitAssignment: (assignmentId: string, notes?: string, fileDataUrl?: string, fileName?: string) => void;
  gradeAssignment: (submissionId: string, grade: string | number, feedback?: string) => void;
  // File sharing
  shareFile: (data: Omit<SharedFile, 'id' | 'sharedAt' | 'sharedBy' | 'sharedByName'>) => SharedFile;
  deleteSharedFile: (id: string) => void;
  // Warnings & Import
  issueWarning: (studentId: string, severity: Warning['severity'], reason: string) => Warning;
  importStudents: (students: Partial<Student>[]) => { imported: number; errors: string[] };
}

const ERPContext = createContext<ERPContextValue | null>(null);

export const ERPProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [platformState, setPlatformState] = useState<PlatformState>(() => loadPlatformState());

  const [state, setState] = useState<ERPState>(() => {
    let savedSession: UserSession | null = null;
    try {
      const activeRaw = localStorage.getItem('gct_active_user') || localStorage.getItem(REMEMBER_KEY);
      if (activeRaw) {
        const parsed = JSON.parse(activeRaw);
        if (parsed && (parsed.userId || parsed.email)) {
          savedSession = parsed;
        }
      }
    } catch (e) {
      console.warn('Error reading active session from storage:', e);
    }
    const targetCollegeId = savedSession?.collegeId || DEFAULT_COLLEGE_ID;
    const loaded = loadERPState(targetCollegeId);
    if (savedSession) loaded.session = savedSession;
    return loaded;
  });

  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState<boolean>(false);
  const [pendingGoogleUser, setPendingGoogleUser] = useState<PendingGoogleRegistration | null>(null);
  const [authStatusNotice, setAuthStatusNotice] = useState<AuthStatusNotice | null>(null);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const isApplyingRemoteERPRef = useRef(false);
  const collegeSyncTimerRef = useRef<number | null>(null);
  const stateRef = useRef(state);
  useEffect(() => {
    stateRef.current = state;
  }, [state]);
  const processedPunchNotifRef = useRef<Set<string>>(new Set());

  // Persist college state to per-college localStorage
  useEffect(() => {
    const cId = state.session?.collegeId || state.settings?.collegeId || DEFAULT_COLLEGE_ID;
    saveERPState(state, cId);
  }, [state]);

  // Cross-tab real-time sync so Guest QR punches (#/qr-scan) immediately reflect in Teacher/Chairman/Parent tabs
  useEffect(() => {
    const activeCollegeId = state.session?.collegeId || state.settings?.collegeId || DEFAULT_COLLEGE_ID;
    const expectedKey = getCollegeStorageKey(activeCollegeId);
    const handleStorageSync = (evt: StorageEvent) => {
      if (evt.key !== expectedKey || !evt.newValue) return;
      try {
        const parsed = JSON.parse(evt.newValue) as ERPState;
        if (!parsed || !Array.isArray(parsed.students)) return;
        setState((prev) => ({
          ...parsed,
          session: prev.session,
          earlyOutRequests: Array.isArray(parsed.earlyOutRequests) ? parsed.earlyOutRequests : prev.earlyOutRequests || [],
        }));
      } catch {}
    };
    window.addEventListener('storage', handleStorageSync);
    return () => window.removeEventListener('storage', handleStorageSync);
  }, [state.session?.collegeId, state.settings?.collegeId]);

  // Helper: sync non-PII exact-lookup keys for a registered student so unauthenticated QR scanners can verify enrollment
  const syncStudentIndexToFirestore = async (
    collegeId: string,
    stu: Student,
    erpSnap: ERPState,
    overrideStatus?: Student['status']
  ) => {
    if (!collegeId || !stu?.id || !stu.admissionNumber) return;
    const rawKeys = [stu.admissionNumber, stu.classNumber, stu.registrationNumber]
      .map((k) => buildStudentLookupKey(k || ''))
      .filter(Boolean);
    const uniqueKeys = Array.from(new Set(rawKeys));
    if (uniqueKeys.length === 0) return;

    const dept = erpSnap.departments.find((d) => d.id === stu.departmentId);
    const sem = erpSnap.semesters.find((s) => s.id === stu.currentSemesterId);
    const sec = erpSnap.sections.find((s) => s.id === stu.currentSectionId);

    const allowedStatuses = ['Active', 'Cancelled', 'StruckOff', 'Graduated'] as const;
    const rawStatus = overrideStatus || stu.status;
    const finalStatus = (allowedStatuses as readonly string[]).includes(rawStatus)
      ? rawStatus
      : 'Cancelled';

    for (const lookupId of uniqueKeys) {
      const indexPayload: Record<string, unknown> = {
        id: lookupId,
        collegeId: collegeId.slice(0, 64),
        studentId: stu.id.slice(0, 64),
        admissionNumber: stu.admissionNumber.trim().slice(0, 64),
        nameNormalized: (normalizePersonName(stu.name) || 'student').slice(0, 120),
        studentDisplayName: (stu.name.trim() || 'Student').slice(0, 120),
        status: finalStatus,
        updatedAt: serverTimestamp(),
      };
      if (stu.classNumber?.trim()) indexPayload.classNumber = stu.classNumber.trim().slice(0, 64);
      if (stu.fatherName?.trim()) {
        indexPayload.fatherNormalized = normalizePersonName(stu.fatherName).slice(0, 120);
      }
      if (stu.programId) indexPayload.programId = stu.programId.slice(0, 64);
      if (stu.departmentId) indexPayload.departmentId = stu.departmentId.slice(0, 64);
      if (dept?.name) indexPayload.departmentName = dept.name.slice(0, 120);
      if (stu.currentSemesterId) indexPayload.semesterId = stu.currentSemesterId.slice(0, 64);
      if (sem?.name) indexPayload.semesterName = sem.name.slice(0, 64);
      if (stu.currentSectionId) indexPayload.sectionId = stu.currentSectionId.slice(0, 64);
      if (sec?.name) indexPayload.sectionName = sec.name.slice(0, 40);

      try {
        await setDoc(doc(db, 'colleges', collegeId, 'qr_student_index', lookupId), indexPayload);
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `colleges/${collegeId}/qr_student_index/${lookupId}`);
      }
    }
  };

  // Helper: sync live QR session & short token lookup to Firestore for cross-device without-login scans
  const syncQrSessionToFirestore = async (
    sess: AttendanceSession,
    collegeId: string,
    erpSnap: ERPState
  ) => {
    if (!collegeId || !sess.id) return;
    const course = erpSnap.courses.find((c) => c.id === sess.courseId);
    const teacher = erpSnap.teachers.find((t) => t.id === sess.teacherId);
    const sec = erpSnap.sections.find((s) => s.id === sess.sectionId);
    const prog = erpSnap.programs.find((p) => p.id === (sess.programId || course?.programId));
    const dept = erpSnap.departments.find((d) => d.id === (sess.departmentId || course?.departmentId));
    const sem = erpSnap.semesters.find((s) => s.id === (sess.semesterId || course?.semesterId));

    const safeSessionPayload: Record<string, unknown> = {
      id: sess.id,
      collegeId: collegeId.slice(0, 64),
      courseId: (sess.courseId || 'course_default').slice(0, 64),
      courseCode: (course?.code || 'CLASS').slice(0, 32),
      courseName: (course?.name || 'Live Class Lecture').slice(0, 120),
      teacherId: (sess.teacherId || 'teacher').slice(0, 64),
      teacherName: (
        teacher?.name ||
        (erpSnap.session?.role === 'teacher' ? erpSnap.session.displayName : '') ||
        'Class Instructor'
      ).slice(0, 120),
      date: (sess.date || todayIso()).slice(0, 20),
      scheduledStart: (sess.scheduledStart || '08:30').slice(0, 16),
      scheduledEnd: (sess.scheduledEnd || '09:30').slice(0, 16),
      actualStartTime: (sess.actualStartTime || formatTime(sess.actualStart) || '08:30').slice(0, 16),
      gracePeriodMinutes: Math.min(180, Math.max(0, Number(sess.gracePeriodMinutes || 15))),
      qrToken: sess.qrToken.trim().toUpperCase().slice(0, 24),
      qrExpiresAt: (sess.qrExpiresAt || new Date(Date.now() + 90000).toISOString()).slice(0, 40),
      status: sess.status === 'closed' ? 'closed' : 'open',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (sess.semesterId) safeSessionPayload.semesterId = sess.semesterId.slice(0, 64);
    if (sem?.name) safeSessionPayload.semesterName = sem.name.slice(0, 64);
    if (sess.sectionId) safeSessionPayload.sectionId = sess.sectionId.slice(0, 64);
    if (sec?.name) safeSessionPayload.sectionName = sec.name.slice(0, 40);
    if (sess.className) safeSessionPayload.className = sess.className.slice(0, 80);
    if (sess.programId) safeSessionPayload.programId = sess.programId.slice(0, 64);
    if (prog?.name) safeSessionPayload.programName = prog.name.slice(0, 120);
    if (sess.departmentId) safeSessionPayload.departmentId = sess.departmentId.slice(0, 64);
    if (dept?.name) safeSessionPayload.departmentName = dept.name.slice(0, 120);
    if (sess.actualStart) safeSessionPayload.actualStart = sess.actualStart.slice(0, 40);

    try {
      await setDoc(doc(db, 'colleges', collegeId, 'qr_sessions', sess.id), safeSessionPayload);
      const tokenId = sess.qrToken.trim().toUpperCase().replace(/[^a-zA-Z0-9_-]/g, '');
      if (tokenId) {
        await setDoc(doc(db, 'colleges', collegeId, 'qr_tokens', tokenId), {
          id: tokenId,
          collegeId: collegeId.slice(0, 64),
          sessionId: sess.id,
          status: sess.status === 'closed' ? 'closed' : 'open',
          updatedAt: serverTimestamp(),
        });
      }
      // Best-effort sync of enrolled/active students into qr_student_index so scanning from any device verifies real DB records
      const targetStudents = erpSnap.students.slice(0, 400);
      Promise.all(
        targetStudents.map((stu) => syncStudentIndexToFirestore(collegeId, stu, erpSnap))
      ).catch(() => {});
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `colleges/${collegeId}/qr_sessions/${sess.id}`);
    }
  };

  const updateQrTokenInFirestore = async (
    collegeId: string,
    sess: AttendanceSession,
    newToken: string,
    expiresAt: string
  ) => {
    const cleanToken = newToken.trim().toUpperCase().replace(/[^a-zA-Z0-9_-]/g, '');
    try {
      const ref = doc(db, 'colleges', collegeId, 'qr_sessions', sess.id);
      const existingSnap = await getDoc(ref).catch(() => null);
      if (!existingSnap || !existingSnap.exists()) {
        await syncQrSessionToFirestore(
          { ...sess, qrToken: cleanToken, qrExpiresAt: expiresAt },
          collegeId,
          stateRef.current
        );
        return;
      }
      await updateDoc(ref, {
        qrToken: cleanToken.slice(0, 24),
        qrExpiresAt: expiresAt.slice(0, 40),
        updatedAt: serverTimestamp(),
      });
      if (cleanToken) {
        await setDoc(doc(db, 'colleges', collegeId, 'qr_tokens', cleanToken), {
          id: cleanToken,
          collegeId: collegeId.slice(0, 64),
          sessionId: sess.id,
          status: 'open',
          updatedAt: serverTimestamp(),
        });
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `colleges/${collegeId}/qr_sessions/${sess.id}`);
    }
  };

  const closeQrSessionInFirestore = async (collegeId: string, sess: AttendanceSession) => {
    try {
      const ref = doc(db, 'colleges', collegeId, 'qr_sessions', sess.id);
      const existingSnap = await getDoc(ref).catch(() => null);
      if (existingSnap && existingSnap.exists()) {
        await updateDoc(ref, {
          status: 'closed',
          updatedAt: serverTimestamp(),
        });
      }
      const tokenId = sess.qrToken.trim().toUpperCase().replace(/[^a-zA-Z0-9_-]/g, '');
      if (tokenId) {
        await setDoc(doc(db, 'colleges', collegeId, 'qr_tokens', tokenId), {
          id: tokenId,
          collegeId: collegeId.slice(0, 64),
          sessionId: sess.id,
          status: 'closed',
          updatedAt: serverTimestamp(),
        });
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `colleges/${collegeId}/qr_sessions/${sess.id}`);
    }
  };

  // Real-time Firestore listener for student QR punches (works across devices & without-login scans!)
  const activeQrCollegeId = state.session?.collegeId || state.settings?.collegeId || DEFAULT_COLLEGE_ID;
  const todaySessionKeyString = state.attendanceSessions
    .filter((s) => s.date === todayIso())
    .map((s) => `${s.id}:${s.status}`)
    .join('|');

  useEffect(() => {
    const snapState = stateRef.current;
    const todaySessions = snapState.attendanceSessions.filter((s) => s.date === todayIso());
    if (todaySessions.length === 0) return;

    // Ensure open sessions exist in Firestore in case teacher reloaded or started earlier
    todaySessions.forEach((sess) => {
      if (sess.status === 'open') {
        getDoc(doc(db, 'colleges', activeQrCollegeId, 'qr_sessions', sess.id))
          .then((dSnap) => {
            if (!dSnap.exists()) {
              syncQrSessionToFirestore(sess, activeQrCollegeId, stateRef.current);
            }
          })
          .catch(() => {});
      }
    });

    const unsubs = todaySessions.map((sess) => {
      const punchesQuery = query(
        collection(db, 'colleges', activeQrCollegeId, 'qr_sessions', sess.id, 'punches'),
        where('collegeId', '==', activeQrCollegeId),
        where('sessionId', '==', sess.id)
      );

      return onSnapshot(
        punchesQuery,
        (snap) => {
          if (snap.empty) return;
          const incomingPunches = snap.docs.map((d) => ({ id: d.id, ...(d.data() as any) }));
          const pendingToasts: { message: string; type: ToastItem['type']; sound: 'success' | 'warning' | 'info' }[] = [];

          setState((prev) => {
            let changed = false;
            const nextRecords = [...prev.attendanceRecords];
            const nextEarlyOuts = [...(prev.earlyOutRequests || [])];
            const nextExitRecords = [...prev.exitRecords];
            const nextNotifs = [...prev.notifications];

            const course = prev.courses.find((c) => c.id === sess.courseId);
            const teacher = prev.teachers.find((t) => t.id === sess.teacherId);
            const courseLabel = course ? `${course.code} — ${course.name}` : 'Live Class Lecture';
            const courseCode = course?.code || 'QR CLASS';

            incomingPunches.forEach((p) => {
              const cleanAdm = String(p.admissionNumber || '').trim();
              const cleanName = String(p.studentName || 'Student').trim();
              const matchedStu = prev.students.find(
                (st) =>
                  st.id === p.studentId ||
                  (cleanAdm &&
                    (st.admissionNumber.trim().toLowerCase() === cleanAdm.toLowerCase() ||
                      st.classNumber.trim().toLowerCase() === cleanAdm.toLowerCase() ||
                      (st.registrationNumber || '').trim().toLowerCase() === cleanAdm.toLowerCase()))
              );
              // Strict registered-student & department/class verification: NEVER accept unregistered or mismatched students
              if (!matchedStu || matchedStu.status !== 'Active') {
                return;
              }
              if (sess.departmentId && matchedStu.departmentId && matchedStu.departmentId !== sess.departmentId) {
                return;
              }
              if (sess.programId && matchedStu.programId && matchedStu.programId !== sess.programId) {
                return;
              }
              if (sess.semesterId && matchedStu.currentSemesterId && matchedStu.currentSemesterId !== sess.semesterId) {
                return;
              }
              if (sess.sectionId && matchedStu.currentSectionId && matchedStu.currentSectionId !== sess.sectionId) {
                return;
              }

              const resolvedStuId = matchedStu.id;

              const recIdx = nextRecords.findIndex(
                (r) =>
                  r.sessionId === sess.id &&
                  (r.id === p.id ||
                    r.studentId === resolvedStuId ||
                    (cleanAdm && r.guestAdmissionNumber?.toLowerCase() === cleanAdm.toLowerCase()))
              );

              const existingRec = recIdx >= 0 ? nextRecords[recIdx] : null;
              const incomingEarlyStatus =
                p.earlyOutStatus && p.earlyOutStatus !== 'none'
                  ? (p.earlyOutStatus as AttendanceRecord['earlyOutStatus'])
                  : undefined;

              const updatedRec: AttendanceRecord = {
                id: existingRec?.id || p.id,
                sessionId: sess.id,
                studentId: resolvedStuId,
                courseId: sess.courseId,
                teacherId: sess.teacherId,
                semesterId: matchedStu?.currentSemesterId || sess.semesterId,
                sectionId: matchedStu?.currentSectionId || sess.sectionId,
                date: sess.date,
                scheduledStart: sess.scheduledStart,
                scheduledEnd: sess.scheduledEnd,
                actualStart: sess.actualStart,
                actualStartTime: sess.actualStartTime || formatTime(sess.actualStart),
                arrivalTime: p.arrivalTime || existingRec?.arrivalTime || '—',
                exitTime: p.exitTime || existingRec?.exitTime || undefined,
                isEarlyOut: Boolean(p.isEarlyOut || existingRec?.isEarlyOut),
                earlyOutReason: p.earlyOutReason || existingRec?.earlyOutReason,
                earlyOutStatus: incomingEarlyStatus || existingRec?.earlyOutStatus,
                deviceFingerprint: p.deviceFingerprint || existingRec?.deviceFingerprint,
                outDeviceFingerprint: p.outDeviceFingerprint || existingRec?.outDeviceFingerprint,
                guestName: matchedStu?.name || cleanName,
                guestAdmissionNumber: matchedStu?.admissionNumber || cleanAdm,
                status: p.status === 'late' ? 'late' : 'present',
                lateMinutes: Number(p.lateMinutes || 0),
                markedBy: existingRec?.markedBy || 'guest_qr_device',
                markedAt: existingRec?.markedAt || nowIso(),
                gracePeriodUsed: sess.gracePeriodMinutes || 15,
                programId: matchedStu?.programId || sess.programId,
                departmentId: matchedStu?.departmentId || sess.departmentId || undefined,
                remarks: p.isEarlyOut
                  ? `Early OUT: ${p.earlyOutReason || ''}`
                  : p.exitTime
                    ? 'Class completed — Standard punch-out'
                    : existingRec?.remarks,
              };

              const wasNewPunchIn = !existingRec;
              const wasNewPunchOut = Boolean(p.exitTime && (!existingRec || !existingRec.exitTime));

              if (recIdx >= 0) {
                if (
                  existingRec?.exitTime !== updatedRec.exitTime ||
                  existingRec?.isEarlyOut !== updatedRec.isEarlyOut ||
                  existingRec?.earlyOutReason !== updatedRec.earlyOutReason ||
                  existingRec?.earlyOutStatus !== updatedRec.earlyOutStatus
                ) {
                  nextRecords[recIdx] = updatedRec;
                  changed = true;
                }
              } else {
                nextRecords.push(updatedRec);
                changed = true;
              }

              // Dispatch unread Notification on new Punch-IN
              const inNotifKey = `qr_in_${p.id}`;
              if (!processedPunchNotifRef.current.has(inNotifKey)) {
                processedPunchNotifRef.current.add(inNotifKey);
                const alreadyLoggedNotif = nextNotifs.some((n) => n.relatedRecordId === inNotifKey);
                if (!alreadyLoggedNotif && wasNewPunchIn) {
                  nextNotifs.unshift({
                    id: uid('ntf'),
                    recipientId: sess.teacherId || undefined,
                    recipientRole: 'teacher',
                    title: `QR Punch-IN: ${matchedStu?.name || cleanName} (${updatedRec.status.toUpperCase()})`,
                    message: `${matchedStu?.name || cleanName} (${matchedStu?.admissionNumber || cleanAdm}) punched IN at ${updatedRec.arrivalTime} for ${courseCode}.`,
                    type: updatedRec.status === 'late' ? 'warn' : 'success',
                    relatedRoute: '#/app/qr/start',
                    relatedRecordId: inNotifKey,
                    programId: updatedRec.programId,
                    departmentId: updatedRec.departmentId,
                    read: false,
                    createdAt: nowIso(),
                  });
                  nextNotifs.unshift({
                    id: uid('ntf'),
                    recipientId: resolvedStuId,
                    recipientRole: 'parent',
                    title: `Ward Punch-In (QR): ${matchedStu?.name || cleanName} (${updatedRec.status.toUpperCase()})`,
                    message: `${matchedStu?.name || cleanName} punched IN at ${updatedRec.arrivalTime} for ${courseLabel}.`,
                    type: updatedRec.status === 'late' ? 'warn' : 'success',
                    relatedRoute: '#/app/attendance',
                    relatedRecordId: `par_${inNotifKey}`,
                    programId: updatedRec.programId,
                    departmentId: updatedRec.departmentId,
                    read: false,
                    createdAt: nowIso(),
                  });
                  changed = true;
                  if (
                    prev.session?.role === 'teacher' ||
                    prev.session?.role === 'chairman' ||
                    prev.session?.role === 'hod'
                  ) {
                    pendingToasts.push({
                      message: `${matchedStu?.name || cleanName} (${cleanAdm}) punched IN at ${updatedRec.arrivalTime}`,
                      type: updatedRec.status === 'late' ? 'warn' : 'success',
                      sound: updatedRec.status === 'late' ? 'warning' : 'success',
                    });
                  }
                }
              }

              // Handle Punch-OUT / Early-OUT Reason Message
              if (p.exitTime) {
                const eorId = `eor_${p.id}`;
                if (p.isEarlyOut && p.earlyOutReason) {
                  const eorIdx = nextEarlyOuts.findIndex(
                    (e) =>
                      e.id === eorId ||
                      (e.sessionId === sess.id &&
                        (e.attendanceRecordId === updatedRec.id || e.studentId === resolvedStuId))
                  );
                  const nextEorObj: EarlyOutRequest = {
                    id: eorIdx >= 0 ? nextEarlyOuts[eorIdx].id : eorId,
                    attendanceRecordId: updatedRec.id,
                    sessionId: sess.id,
                    studentId: resolvedStuId,
                    studentName: matchedStu?.name || cleanName,
                    admissionNumber: matchedStu?.admissionNumber || cleanAdm,
                    classNumber: matchedStu?.classNumber,
                    courseId: sess.courseId,
                    courseName: courseLabel,
                    teacherId: sess.teacherId,
                    teacherName: teacher?.name || 'Class Instructor',
                    date: sess.date,
                    arrivalTime: updatedRec.arrivalTime || undefined,
                    exitTime: p.exitTime,
                    scheduledEnd: sess.scheduledEnd || undefined,
                    reason: p.earlyOutReason,
                    status: incomingEarlyStatus || 'with_teacher',
                    teacherRemarks: p.teacherRemarks || (eorIdx >= 0 ? nextEarlyOuts[eorIdx].teacherRemarks : undefined),
                    chairmanRemarks: p.chairmanRemarks || (eorIdx >= 0 ? nextEarlyOuts[eorIdx].chairmanRemarks : undefined),
                    programId: updatedRec.programId,
                    departmentId: updatedRec.departmentId || null,
                    requestedAt: eorIdx >= 0 ? nextEarlyOuts[eorIdx].requestedAt : nowIso(),
                  };
                  if (eorIdx >= 0) {
                    if (
                      nextEarlyOuts[eorIdx].status !== nextEorObj.status ||
                      nextEarlyOuts[eorIdx].reason !== nextEorObj.reason
                    ) {
                      nextEarlyOuts[eorIdx] = nextEorObj;
                      changed = true;
                    }
                  } else {
                    nextEarlyOuts.unshift(nextEorObj);
                    changed = true;
                  }
                }

                const hasExitRow = nextExitRecords.some(
                  (ex) => ex.id === `ex_${p.id}` || (ex.studentId === resolvedStuId && ex.date === sess.date && ex.exitTime === p.exitTime)
                );
                if (!hasExitRow) {
                  nextExitRecords.push({
                    id: `ex_${p.id}`,
                    studentId: resolvedStuId,
                    courseId: sess.courseId,
                    date: sess.date,
                    entryTime: updatedRec.arrivalTime || '',
                    exitTime: p.exitTime,
                    scheduledEnd: sess.scheduledEnd || undefined,
                    isEarlyOut: Boolean(p.isEarlyOut),
                    earlyOutStatus: incomingEarlyStatus,
                    reason: p.isEarlyOut
                      ? `Early OUT (${p.earlyOutReason || 'No reason'})`
                      : 'Class completed — Standard same-device punch-out',
                    recordedBy: 'guest_qr_device',
                    auto: true,
                  });
                  changed = true;
                }

                const outNotifKey = `qr_out_${p.id}`;
                if (!processedPunchNotifRef.current.has(outNotifKey)) {
                  processedPunchNotifRef.current.add(outNotifKey);
                  const alreadyLoggedOut = nextNotifs.some((n) => n.relatedRecordId === outNotifKey);
                  if (!alreadyLoggedOut && (wasNewPunchOut || (p.isEarlyOut && p.earlyOutStatus === 'with_teacher'))) {
                    if (p.isEarlyOut && p.earlyOutReason) {
                      nextNotifs.unshift({
                        id: uid('ntf'),
                        recipientId: sess.teacherId || undefined,
                        recipientRole: 'teacher',
                        title: `Early Out Message: ${matchedStu?.name || cleanName} (${courseCode})`,
                        message: `${matchedStu?.name || cleanName} (${matchedStu?.admissionNumber || cleanAdm}) punched OUT early at ${p.exitTime} (IN: ${updatedRec.arrivalTime}). Message: "${p.earlyOutReason}".`,
                        type: 'warn',
                        relatedRoute: '#/app/qr/start',
                        relatedRecordId: outNotifKey,
                        programId: updatedRec.programId,
                        departmentId: updatedRec.departmentId,
                        read: false,
                        createdAt: nowIso(),
                      });
                      nextNotifs.unshift({
                        id: uid('ntf'),
                        recipientId: resolvedStuId,
                        recipientRole: 'parent',
                        title: `EARLY OUT SUBMITTED: ${matchedStu?.name || cleanName}`,
                        message: `${matchedStu?.name || cleanName} requested Early OUT at ${p.exitTime} (IN: ${updatedRec.arrivalTime}). Reason: "${p.earlyOutReason}".`,
                        type: 'warn',
                        relatedRoute: '#/app/attendance',
                        relatedRecordId: `par_${outNotifKey}`,
                        programId: updatedRec.programId,
                        departmentId: updatedRec.departmentId,
                        read: false,
                        createdAt: nowIso(),
                      });
                      changed = true;
                      if (
                        prev.session?.role === 'teacher' ||
                        prev.session?.role === 'chairman' ||
                        prev.session?.role === 'hod'
                      ) {
                        pendingToasts.push({
                          message: `Early Out Message from ${matchedStu?.name || cleanName}: "${p.earlyOutReason}"`,
                          type: 'warn',
                          sound: 'warning',
                        });
                      }
                    } else if (wasNewPunchOut) {
                      nextNotifs.unshift({
                        id: uid('ntf'),
                        recipientId: resolvedStuId,
                        recipientRole: 'parent',
                        title: `Ward Punch-Out: ${matchedStu?.name || cleanName}`,
                        message: `${matchedStu?.name || cleanName} punched OUT at ${p.exitTime} (IN: ${updatedRec.arrivalTime}) after ${courseCode}.`,
                        type: 'info',
                        relatedRoute: '#/app/attendance',
                        relatedRecordId: `par_${outNotifKey}`,
                        programId: updatedRec.programId,
                        departmentId: updatedRec.departmentId,
                        read: false,
                        createdAt: nowIso(),
                      });
                      changed = true;
                    }
                  }
                }
              }
            });

            if (!changed) return prev;
            return {
              ...prev,
              attendanceRecords: nextRecords,
              earlyOutRequests: nextEarlyOuts,
              exitRecords: nextExitRecords,
              notifications: nextNotifs,
            };
          });

          if (pendingToasts.length > 0) {
            const latestToast = pendingToasts[pendingToasts.length - 1];
            addToast(latestToast.message, latestToast.type);
            playNotificationTone(latestToast.sound);
          }
        },
        (err) => {
          handleFirestoreError(err, OperationType.LIST, `colleges/${activeQrCollegeId}/qr_sessions/${sess.id}/punches`);
        }
      );
    });

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [activeQrCollegeId, todaySessionKeyString]);

  // Persist platform state
  useEffect(() => {
    savePlatformState(platformState);
  }, [platformState]);

  // Test Firestore connectivity once on boot
  useEffect(() => {
    testConnection().catch(() => {});
  }, []);

  // Compute active college tenant for non-sysadmin sessions
  const activeCollege: CollegeTenant | null = React.useMemo(() => {
    if (state.session?.role === 'sysadmin') return null;
    const cId = state.session?.collegeId || state.settings?.collegeId || DEFAULT_COLLEGE_ID;
    return (
      platformState.colleges.find((c) => c.id === cId) ||
      platformState.colleges.find((c) => c.id === DEFAULT_COLLEGE_ID) ||
      null
    );
  }, [platformState.colleges, state.session?.collegeId, state.session?.role, state.settings?.collegeId]);

  const setUser = (user: UserSession | null) => {
    if (user) {
      try {
        localStorage.setItem('gct_active_user', JSON.stringify(user));
        localStorage.setItem(REMEMBER_KEY, JSON.stringify(user));
      } catch (e) {}
      setState((prev) => {
        const next = { ...prev, session: user };
        saveERPState(next, user.collegeId || prev.settings?.collegeId || DEFAULT_COLLEGE_ID);
        return next;
      });
    } else {
      try {
        localStorage.removeItem('gct_active_user');
        localStorage.removeItem(REMEMBER_KEY);
      } catch (e) {}
      setState((prev) => {
        const next = { ...prev, session: null };
        saveERPState(next, prev.settings?.collegeId || DEFAULT_COLLEGE_ID);
        return next;
      });
    }
  };

  const addToast = (message: string, type: ToastItem['type'] = 'info', title?: string) => {
    const id = uid('toast');
    setToasts((prev) => [...prev, { id, message, type, title }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4000);
  };

  const removeToast = (id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  const clearAuthNotices = () => {
    setPendingGoogleUser(null);
    setAuthStatusNotice(null);
  };

  // Helper: sync a single directory entry to Firestore if Firebase signed in & authorized
  const syncDirectoryEntryToFirestore = async (entry: PlatformUserEntry) => {
    const fbUser = auth.currentUser;
    if (!fbUser || !fbUser.emailVerified) return;
    const isOwnerSysadmin = (fbUser.email || '').toLowerCase() === BOOTSTRAP_OWNER_EMAIL.toLowerCase();
    if (!isOwnerSysadmin && (entry.role === 'sysadmin' || entry.role === 'principal')) {
      return;
    }

    const emailKey = emailToDirKey(entry.email);
    const path = `email_directory/${emailKey}`;
    try {
      const existingSnap = await getDoc(doc(db, 'email_directory', emailKey));
      const payload: Record<string, unknown> = {
        id: emailKey,
        email: entry.email.trim().toLowerCase(),
        displayName: entry.displayName.slice(0, 120),
        role: entry.role,
        collegeId: entry.collegeId || '',
        status: entry.status === 'Rejected' || entry.status === 'Suspended' || entry.status === 'Pending' ? entry.status : 'Approved',
        createdByUid: existingSnap.exists() ? (existingSnap.data().createdByUid || fbUser.uid) : fbUser.uid,
        updatedAt: serverTimestamp(),
      };
      if (entry.programId) payload.programId = entry.programId;
      if (entry.departmentId) payload.departmentId = entry.departmentId;
      if (entry.linkedId) payload.linkedId = entry.linkedId;
      if (entry.designation) payload.designation = entry.designation.slice(0, 100);
      if (existingSnap.exists()) {
        payload.createdAt = existingSnap.data().createdAt;
      } else {
        payload.createdAt = serverTimestamp();
      }
      await setDoc(doc(db, 'email_directory', emailKey), payload);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, path);
    }
  };

  // Helper: sync a plan document to Firestore
  const syncPlanToFirestore = async (plan: SubscriptionPlan) => {
    const fbUser = auth.currentUser;
    if (!fbUser || !fbUser.emailVerified) return;
    const path = `plans/${plan.id}`;
    try {
      const ref = doc(db, 'plans', plan.id);
      const existingSnap = await getDoc(ref);
      const safeModules = (plan.enabledModules || []).slice(0, 25);
      if (safeModules.length === 0) safeModules.push('students');
      const payload: Record<string, unknown> = {
        id: plan.id,
        code: plan.code.slice(0, 32),
        name: plan.name.slice(0, 80),
        monthlyPricePkr: Number(plan.monthlyPricePkr) || 0,
        yearlyPricePkr: Number(plan.yearlyPricePkr) || 0,
        maxStudents: Number(plan.maxStudents) || 0,
        maxTeachers: Number(plan.maxTeachers) || 0,
        enabledModules: safeModules,
        active: Boolean(plan.active),
        updatedAt: serverTimestamp(),
        createdAt: existingSnap.exists() ? existingSnap.data().createdAt : serverTimestamp(),
      };
      if (plan.description) payload.description = plan.description.slice(0, 300);
      if (plan.maxDepartments !== undefined) payload.maxDepartments = Number(plan.maxDepartments) || 0;
      await setDoc(ref, payload);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, path);
    }
  };

  // Helper: sync a college document to Firestore
  const syncCollegeToFirestore = async (college: CollegeTenant) => {
    const fbUser = auth.currentUser;
    if (!fbUser || !fbUser.emailVerified) return;
    const path = `colleges/${college.id}`;
    try {
      const ref = doc(db, 'colleges', college.id);
      const existingSnap = await getDoc(ref);
      const safeModules = (college.enabledModules || []).slice(0, 25);
      if (safeModules.length === 0) safeModules.push('students');
      const payload: Record<string, unknown> = {
        id: college.id,
        code: college.code.slice(0, 32),
        name: college.name.slice(0, 160),
        status: college.status,
        planId: college.planId,
        billingCycle: college.billingCycle,
        principalName: college.principalName.slice(0, 120),
        principalEmail: college.principalEmail.trim().toLowerCase().slice(0, 160),
        enabledModules: safeModules,
        updatedAt: serverTimestamp(),
        createdAt: existingSnap.exists() ? existingSnap.data().createdAt : serverTimestamp(),
      };
      if (college.city) payload.city = college.city.slice(0, 80);
      if (college.affiliation) payload.affiliation = college.affiliation.slice(0, 160);
      if (college.email) payload.email = college.email.slice(0, 160);
      if (college.phone) payload.phone = college.phone.slice(0, 40);
      if (college.subscriptionStartsAt) payload.subscriptionStartsAt = college.subscriptionStartsAt;
      if (college.subscriptionEndsAt) payload.subscriptionEndsAt = college.subscriptionEndsAt;
      if (college.roleModules) payload.roleModules = stripUndefinedDeep(college.roleModules);
      payload.principalCanManageMatrix = Boolean(college.principalCanManageMatrix);
      await setDoc(ref, payload);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, path);
    }
  };

  const syncCollegeRoleModulesAsPrincipal = async (
    collegeId: string,
    roleModules: CollegeTenant['roleModules']
  ) => {
    const fbUser = auth.currentUser;
    if (!fbUser || !fbUser.emailVerified) return;
    const path = `colleges/${collegeId}`;
    try {
      await updateDoc(doc(db, 'colleges', collegeId), {
        roleModules: stripUndefinedDeep(roleModules || {}),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, path);
    }
  };

  // Bootstrap or load platform Firestore collections when signed in as Sysadmin
  const syncPlatformFromFirestore = async (fbUser: User, localPlat: PlatformState) => {
    try {
      const [plansSnap, collegesSnap, dirSnap] = await Promise.all([
        getDocs(collection(db, 'plans')).catch(() => null),
        getDocs(collection(db, 'colleges')).catch(() => null),
        getDocs(collection(db, 'email_directory')).catch(() => null),
      ]);

      const isOwner = (fbUser.email || '').toLowerCase() === BOOTSTRAP_OWNER_EMAIL.toLowerCase();
      let nextPlans = [...localPlat.plans];
      let nextColleges = [...localPlat.colleges];
      let nextDirectory = [...localPlat.directory];

      if (plansSnap) {
        const remotePlanIds = new Set(plansSnap.docs.map((d) => d.id));
        const map = new Map<string, SubscriptionPlan>();
        localPlat.plans.forEach((p) => map.set(p.id, p));
        plansSnap.forEach((d) => {
          const data = d.data();
          map.set(d.id, {
            ...(map.get(d.id) || {}),
            ...(data as any),
            id: d.id,
            createdAt: typeof data.createdAt === 'string' ? data.createdAt : nowIso(),
          });
        });
        if (isOwner) {
          for (const p of localPlat.plans) {
            if (!remotePlanIds.has(p.id)) await syncPlanToFirestore(p);
          }
        }
        nextPlans = Array.from(map.values());
      }

      if (collegesSnap) {
        const remoteColIds = new Set(collegesSnap.docs.map((d) => d.id));
        const map = new Map<string, CollegeTenant>();
        localPlat.colleges.forEach((c) => map.set(c.id, c));
        collegesSnap.forEach((d) => {
          const data = d.data();
          map.set(d.id, {
            ...(map.get(d.id) || {}),
            ...(data as any),
            id: d.id,
            createdAt: typeof data.createdAt === 'string' ? data.createdAt : nowIso(),
          });
        });
        if (isOwner) {
          for (const c of localPlat.colleges) {
            if (!remoteColIds.has(c.id)) await syncCollegeToFirestore(c);
          }
        }
        nextColleges = Array.from(map.values());
      }

      if (dirSnap) {
        const remoteDirKeys = new Set(dirSnap.docs.map((d) => d.id));
        const map = new Map<string, PlatformUserEntry>();
        localPlat.directory.forEach((u) => {
          const clean = u.email.toLowerCase();
          if (u.role === 'sysadmin' && clean !== BOOTSTRAP_OWNER_EMAIL.toLowerCase()) return;
          map.set(clean, u);
        });
        for (const d of dirSnap.docs) {
          const data = d.data();
          const email = String(data.email || d.id).toLowerCase();
          if (data.role === 'sysadmin' && email !== BOOTSTRAP_OWNER_EMAIL.toLowerCase()) {
            if (isOwner) {
              deleteDoc(doc(db, 'email_directory', d.id)).catch(() => {});
            }
            continue;
          }
          map.set(email, {
            ...(map.get(email) || {}),
            ...(data as any),
            id: d.id,
            email,
            createdAt: typeof data.createdAt === 'string' ? data.createdAt : nowIso(),
          });
        }
        if (isOwner) {
          for (const entry of localPlat.directory) {
            const key = emailToDirKey(entry.email);
            if (!remoteDirKeys.has(key)) {
              await syncDirectoryEntryToFirestore(entry);
            }
          }
        }
        nextDirectory = Array.from(map.values());
      }

      if (isOwner) {
        // Ensure default college ERP state & QR student index exist in Firestore for instant testing
        const defStateSnap = await getDoc(doc(db, 'colleges', DEFAULT_COLLEGE_ID, 'erp_data', 'state')).catch(
          () => null
        );
        const localDefState = loadERPState(DEFAULT_COLLEGE_ID);
        if (!defStateSnap || !defStateSnap.exists()) {
          const { session: _omitSession, ...restDef } = localDefState;
          const sanitized = stripUndefinedDeep(restDef);
          if (JSON.stringify(sanitized).length <= 950000) {
            await setDoc(doc(db, 'colleges', DEFAULT_COLLEGE_ID, 'erp_data', 'state'), {
              collegeId: DEFAULT_COLLEGE_ID,
              data: sanitized,
              updatedByUid: fbUser.uid,
              updatedAt: serverTimestamp(),
            }).catch(() => {});
          }
          Promise.all(
            (localDefState.students || [])
              .slice(0, 100)
              .map((stu) => syncStudentIndexToFirestore(DEFAULT_COLLEGE_ID, stu, localDefState))
          ).catch(() => {});
        }
      }

      const resetReqSnap = await getDocs(collection(db, 'reset_requests')).catch(() => null);
      let nextResetRequests = [...(localPlat.resetRequests || [])];
      if (resetReqSnap) {
        const reqMap = new Map<string, DataResetRequest>();
        nextResetRequests.forEach((r) => reqMap.set(r.id, r));
        resetReqSnap.forEach((d) => {
          const data = d.data();
          reqMap.set(d.id, {
            ...(reqMap.get(d.id) || {}),
            ...(data as any),
            id: d.id,
            createdAt: typeof data.createdAt === 'string' ? data.createdAt : nowIso(),
          });
        });
        nextResetRequests = Array.from(reqMap.values()).sort((a, b) =>
          (b.createdAt || '').localeCompare(a.createdAt || '')
        );
      }

      setPlatformState((prev) => ({
        ...prev,
        plans: nextPlans,
        colleges: nextColleges,
        directory: nextDirectory,
        resetRequests: nextResetRequests,
      }));
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'platform');
    }
  };

  // Resolve Firebase authenticated Google User -> Platform Sysadmin OR College Role OR Onboarding
  const resolveFirebaseGoogleUser = async (fbUser: User) => {
    const cleanEmail = (fbUser.email || '').trim().toLowerCase();
    if (!cleanEmail) return;

    setAuthLoading(true);
    setAuthStatusNotice(null);
    setPendingGoogleUser(null);

    try {
      const isBootstrapOwner = cleanEmail === BOOTSTRAP_OWNER_EMAIL.toLowerCase();
      let resolvedProfile: {
        role: UserRole;
        collegeId: string;
        programId?: string | null;
        departmentId?: string | null;
        linkedId?: string | null;
        designation?: string;
        displayName: string;
        photoUrl?: string;
        status: 'Pending' | 'Approved' | 'Rejected' | 'Suspended';
      } | null = null;

      // 1. Bootstrap Platform Owner Auto-Recognition
      if (isBootstrapOwner) {
        const adminRef = doc(db, 'platform_admins', fbUser.uid);
        const adminSnap = await getDoc(adminRef).catch(() => null);
        if (!adminSnap || !adminSnap.exists()) {
          await setDoc(adminRef, {
            uid: fbUser.uid,
            email: cleanEmail,
            displayName: (fbUser.displayName || 'Platform Owner').slice(0, 120),
            createdAt: serverTimestamp(),
          });
        }
        const userRef = doc(db, 'users', fbUser.uid);
        const userSnap = await getDoc(userRef).catch(() => null);
        if (!userSnap || !userSnap.exists()) {
          await setDoc(userRef, {
            uid: fbUser.uid,
            email: cleanEmail,
            displayName: (fbUser.displayName || 'Platform Owner').slice(0, 120),
            role: 'sysadmin',
            collegeId: '',
            designation: 'Platform Super Administrator',
            status: 'Approved',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        resolvedProfile = {
          role: 'sysadmin',
          collegeId: '',
          designation: 'Platform Super Administrator',
          displayName: (userSnap && userSnap.exists() ? userSnap.data()?.displayName : undefined) || fbUser.displayName || 'Platform Super Admin',
          photoUrl: (userSnap && userSnap.exists() ? userSnap.data()?.photoUrl : undefined) || undefined,
          status: 'Approved',
        };
      }

      // 2. Existing Firestore /users/{uid} check
      if (!resolvedProfile) {
        const userSnap = await getDoc(doc(db, 'users', fbUser.uid)).catch(() => null);
        if (userSnap && userSnap.exists()) {
          const d = userSnap.data();
          if (d.role !== 'sysadmin' || isBootstrapOwner) {
            resolvedProfile = {
              role: d.role as UserRole,
              collegeId: d.collegeId || '',
              programId: d.programId || null,
              departmentId: d.departmentId || null,
              linkedId: d.linkedId || null,
              designation: d.designation || undefined,
              displayName: d.displayName || fbUser.displayName || cleanEmail,
              photoUrl: d.photoUrl || undefined,
              status: d.status || 'Pending',
            };
          }
        }
      }

      // 3. Firestore /email_directory/{emailKey} check -> auto-provision /users/{uid}
      if (!resolvedProfile) {
        const emailKey = emailToDirKey(cleanEmail);
        const dirSnap = await getDoc(doc(db, 'email_directory', emailKey)).catch(() => null);
        if (dirSnap && dirSnap.exists()) {
          const d = dirSnap.data();
          if (d.role !== 'sysadmin' || isBootstrapOwner) {
            resolvedProfile = {
              role: d.role as UserRole,
              collegeId: d.collegeId || '',
              programId: d.programId || null,
              departmentId: d.departmentId || null,
              linkedId: d.linkedId || null,
              designation: d.designation || undefined,
              displayName: d.displayName || fbUser.displayName || cleanEmail,
              status: d.status || 'Pending',
            };
            if (resolvedProfile.status === 'Approved') {
              const newUserPayload: Record<string, unknown> = {
                uid: fbUser.uid,
                email: cleanEmail,
                displayName: (resolvedProfile.displayName || cleanEmail).slice(0, 120),
                role: resolvedProfile.role,
                collegeId: resolvedProfile.collegeId,
                status: 'Approved',
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              };
              if (fbUser.photoURL) newUserPayload.photoUrl = fbUser.photoURL.slice(0, 500);
              if (resolvedProfile.programId) newUserPayload.programId = resolvedProfile.programId;
              if (resolvedProfile.departmentId) newUserPayload.departmentId = resolvedProfile.departmentId;
              if (resolvedProfile.linkedId) newUserPayload.linkedId = resolvedProfile.linkedId;
              if (resolvedProfile.designation) newUserPayload.designation = resolvedProfile.designation;
              await setDoc(doc(db, 'users', fbUser.uid), newUserPayload).catch((err) =>
                handleFirestoreError(err, OperationType.CREATE, `users/${fbUser.uid}`)
              );
            }
          }
        }
      }

      // 4. Local directory / local college records fallback (for pre-seeded or locally created staff/students/teachers/parents)
      if (!resolvedProfile) {
        const localDir = platformState.directory.find(
          (u) => u.email.toLowerCase() === cleanEmail && (u.role !== 'sysadmin' || isBootstrapOwner)
        );
        if (localDir) {
          resolvedProfile = {
            role: localDir.role,
            collegeId: localDir.collegeId,
            programId: localDir.programId || null,
            departmentId: localDir.departmentId || null,
            linkedId: localDir.linkedId || null,
            designation: localDir.designation,
            displayName: localDir.displayName || fbUser.displayName || cleanEmail,
            status: localDir.status,
          };
        } else {
          // Search across approved colleges' local ERP data
          for (const col of platformState.colleges) {
            const colState = loadERPState(col.id);
            const acc = colState.accounts.find(
              (a) => a.email.toLowerCase() === cleanEmail && (a.role !== 'sysadmin' || isBootstrapOwner)
            );
            if (acc) {
              resolvedProfile = {
                role: acc.role,
                collegeId: acc.role === 'sysadmin' ? '' : acc.collegeId || col.id,
                programId: acc.programId || null,
                departmentId: acc.departmentId || null,
                linkedId: acc.linkedId || null,
                designation: acc.designation,
                displayName: acc.displayName,
                photoUrl: acc.photoDataUrl || undefined,
                status: acc.status === 'Inactive' ? 'Suspended' : (acc.status as any),
              };
              break;
            }
            const stu = colState.students.find((s) => s.email.toLowerCase() === cleanEmail);
            if (stu) {
              resolvedProfile = {
                role: 'student',
                collegeId: col.id,
                programId: stu.programId,
                departmentId: stu.departmentId,
                linkedId: stu.id,
                designation: 'Student',
                displayName: stu.name,
                photoUrl: stu.photoDataUrl || undefined,
                status: stu.status === 'Active' ? 'Approved' : 'Suspended',
              };
              break;
            }
            const tch = colState.teachers.find((t) => t.email.toLowerCase() === cleanEmail);
            if (tch) {
              resolvedProfile = {
                role: 'teacher',
                collegeId: col.id,
                programId: tch.programId || null,
                departmentId: tch.departmentId || null,
                linkedId: tch.id,
                designation: tch.designation,
                displayName: tch.name,
                status: tch.active ? 'Approved' : 'Suspended',
              };
              break;
            }
            const par = colState.parents.find((p) => p.email.toLowerCase() === cleanEmail);
            if (par) {
              const link = colState.parentLinks.find((l) => l.parentId === par.id);
              const ward = link ? colState.students.find((s) => s.id === link.studentId) : null;
              resolvedProfile = {
                role: 'parent',
                collegeId: col.id,
                programId: ward?.programId || null,
                departmentId: ward?.departmentId || null,
                linkedId: par.id,
                designation: 'Parent / Guardian',
                displayName: par.name,
                status: 'Approved',
              };
              break;
            }
          }
        }
      }

      // 5. Completely unrecognized Google account -> show onboarding form
      if (!resolvedProfile) {
        // Fetch active plans & approved colleges from Firestore for onboarding dropdowns
        const [plansSnap, colsSnap] = await Promise.all([
          getDocs(collection(db, 'plans')).catch(() => null),
          getDocs(collection(db, 'colleges')).catch(() => null),
        ]);
        if (plansSnap && !plansSnap.empty) {
          const map = new Map<string, SubscriptionPlan>();
          platformState.plans.forEach((p) => map.set(p.id, p));
          plansSnap.forEach((d) => map.set(d.id, { ...(d.data() as any), id: d.id }));
          setPlatformState((prev) => ({ ...prev, plans: Array.from(map.values()) }));
        }
        if (colsSnap && !colsSnap.empty) {
          const map = new Map<string, CollegeTenant>();
          platformState.colleges.forEach((c) => map.set(c.id, c));
          colsSnap.forEach((d) => map.set(d.id, { ...(d.data() as any), id: d.id }));
          setPlatformState((prev) => ({ ...prev, colleges: Array.from(map.values()) }));
        }

        setPendingGoogleUser({
          uid: fbUser.uid,
          email: cleanEmail,
          displayName: fbUser.displayName || cleanEmail.split('@')[0],
          photoUrl: fbUser.photoURL || undefined,
        });
        return;
      }

      // 6. Status gate for user account
      if (resolvedProfile.status === 'Pending') {
        setAuthStatusNotice({
          status: 'Pending',
          title: 'Account Verification Pending',
          message: 'Your Google account registration is awaiting approval by your College Principal / Chairman or Platform Sysadmin.',
          email: cleanEmail,
        });
        return;
      }
      if (resolvedProfile.status === 'Rejected' || resolvedProfile.status === 'Suspended') {
        setAuthStatusNotice({
          status: resolvedProfile.status,
          title: `Account ${resolvedProfile.status}`,
          message: `Access for ${cleanEmail} is currently ${resolvedProfile.status.toLowerCase()}. Please contact your institution administrator.`,
          email: cleanEmail,
        });
        return;
      }

      // 7. If Sysadmin -> open isolated Platform Control Portal
      if (resolvedProfile.role === 'sysadmin') {
        const sysSession: UserSession = {
          userId: fbUser.uid,
          email: cleanEmail,
          role: 'sysadmin',
          displayName: resolvedProfile.displayName,
          photoDataUrl: resolvedProfile.photoUrl || fbUser.photoURL || undefined,
          designation: resolvedProfile.designation || 'Platform Super Administrator',
          loggedInAt: nowIso(),
          deviceFingerprint: getDeviceFingerprint(),
          authProvider: 'google',
        };
        setUser(sysSession);
        await syncPlatformFromFirestore(fbUser, platformState);
        addToast(`Signed in to Platform Control Plane as ${sysSession.displayName}`, 'success');
        return;
      }

      // 8. Non-sysadmin -> verify College Tenant status and load College ERP State
      const collegeId = resolvedProfile.collegeId || DEFAULT_COLLEGE_ID;
      let targetCollege = platformState.colleges.find((c) => c.id === collegeId) || null;
      const remoteColSnap = await getDoc(doc(db, 'colleges', collegeId)).catch(() => null);
      if (remoteColSnap && remoteColSnap.exists()) {
        targetCollege = { ...(targetCollege || {}), ...(remoteColSnap.data() as any), id: collegeId };
        setPlatformState((prev) => ({
          ...prev,
          colleges: prev.colleges.some((c) => c.id === collegeId)
            ? prev.colleges.map((c) => (c.id === collegeId ? targetCollege! : c))
            : [...prev.colleges, targetCollege!],
        }));
      }

      if (targetCollege && targetCollege.status !== 'Approved') {
        setAuthStatusNotice({
          status: targetCollege.status === 'Pending' ? 'Pending' : 'Suspended',
          title:
            targetCollege.status === 'Pending'
              ? 'College Approval Pending'
              : `College Portal ${targetCollege.status}`,
          message:
            targetCollege.status === 'Pending'
              ? `${targetCollege.name} is awaiting Platform Super Admin approval and plan activation.`
              : `${targetCollege.name} is currently ${targetCollege.status}. Contact Platform Sysadmin for subscription reactivation.`,
          email: cleanEmail,
          collegeName: targetCollege.name,
        });
        return;
      }

      // Load college local state + check Firestore /colleges/{collegeId}/erp_data/state
      let collegeState = loadERPState(collegeId);
      const remoteErpSnap = await getDoc(doc(db, 'colleges', collegeId, 'erp_data', 'state')).catch(() => null);
      if (remoteErpSnap && remoteErpSnap.exists()) {
        const remotePayload = remoteErpSnap.data()?.data;
        if (remotePayload && typeof remotePayload === 'object') {
          isApplyingRemoteERPRef.current = true;
          collegeState = {
            ...collegeState,
            ...remotePayload,
            settings: { ...collegeState.settings, ...(remotePayload.settings || {}), collegeId },
          };
          const restoreKey = `${DEMO_RESTORE_FLAG_V2}_remote_${collegeId}`;
          if (
            collegeId === DEFAULT_COLLEGE_ID &&
            localStorage.getItem(restoreKey) !== '1' &&
            (collegeState.teachers || []).length === 0 &&
            (collegeState.students || []).length === 0 &&
            (collegeState.courses || []).length === 0
          ) {
            collegeState = mergeDemoSeedIntoState(collegeState);
            localStorage.setItem(restoreKey, '1');
            saveERPState(collegeState, collegeId);
          }
        }
      }

      const newSession: UserSession = {
        userId: fbUser.uid,
        email: cleanEmail,
        role: resolvedProfile.role,
        displayName: resolvedProfile.displayName,
        collegeId,
        collegeName: targetCollege?.name || collegeState.settings.collegeName,
        linkedId: resolvedProfile.linkedId || null,
        photoDataUrl: resolvedProfile.photoUrl || fbUser.photoURL || undefined,
        programId: resolvedProfile.programId || null,
        departmentId: resolvedProfile.departmentId || null,
        designation: resolvedProfile.designation || getRoleDefaultDesignation(resolvedProfile.role),
        loggedInAt: nowIso(),
        deviceFingerprint: getDeviceFingerprint(),
        authProvider: 'google',
      };

      try {
        localStorage.setItem('gct_active_user', JSON.stringify(newSession));
        localStorage.setItem(REMEMBER_KEY, JSON.stringify(newSession));
      } catch (e) {}

      setState({ ...collegeState, session: newSession });
      setTimeout(() => {
        isApplyingRemoteERPRef.current = false;
      }, 200);
      addToast(
        `Welcome ${newSession.displayName} (${getRoleDefaultDesignation(newSession.role)})`,
        'success'
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, 'auth/resolve');
      addToast('Could not complete Google account verification. Please try again.', 'error');
    } finally {
      setAuthLoading(false);
    }
  };

  // Listen to Firebase Auth state changes (only auto-restore if current session is empty or google-backed)
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (fbUser) => {
      setFirebaseUser(fbUser);
      if (fbUser && !state.session) {
        resolveFirebaseGoogleUser(fbUser);
      }
    });
    return () => unsub();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Debounced Firestore sync for approved college members or Bootstrap Owner testing roles
  useEffect(() => {
    const fbUser = auth.currentUser;
    const sess = state.session;
    const isFirebaseTester = (fbUser?.email || '').toLowerCase() === BOOTSTRAP_OWNER_EMAIL.toLowerCase();
    if (
      !fbUser ||
      !fbUser.emailVerified ||
      !sess ||
      sess.role === 'sysadmin' ||
      (sess.authProvider !== 'google' && !isFirebaseTester)
    ) {
      return;
    }
    if (isApplyingRemoteERPRef.current) return;
    const collegeId = sess.collegeId || state.settings?.collegeId;
    if (!collegeId) return;

    if (collegeSyncTimerRef.current) {
      window.clearTimeout(collegeSyncTimerRef.current);
    }

    collegeSyncTimerRef.current = window.setTimeout(async () => {
      try {
        const { session: _omitSession, ...restState } = state;
        // Strip heavy photo/dataUrl blobs if serialized size approaches 900KB
        let sanitized = stripUndefinedDeep(restState);
        let serialized = JSON.stringify(sanitized);
        if (serialized.length > 850000) {
          sanitized = {
            ...sanitized,
            sharedFiles: (sanitized.sharedFiles || []).map((f) => ({ ...f, dataUrl: '' })),
            assignmentSubmissions: (sanitized.assignmentSubmissions || []).map((s) => ({
              ...s,
              fileDataUrl: null,
            })),
          };
          serialized = JSON.stringify(sanitized);
        }
        if (serialized.length <= 950000) {
          await setDoc(doc(db, 'colleges', collegeId, 'erp_data', 'state'), {
            collegeId,
            data: sanitized,
            updatedByUid: fbUser.uid,
            updatedAt: serverTimestamp(),
          });
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `colleges/${collegeId}/erp_data/state`);
      }
    }, 1500);

    return () => {
      if (collegeSyncTimerRef.current) window.clearTimeout(collegeSyncTimerRef.current);
    };
  }, [state]);

  // Real-time Firestore listener for active college ERP state when signed in via Google or Bootstrap Owner testing
  useEffect(() => {
    const fbUser = auth.currentUser;
    const sess = state.session;
    const isFirebaseTester = (fbUser?.email || '').toLowerCase() === BOOTSTRAP_OWNER_EMAIL.toLowerCase();
    if (
      !fbUser ||
      !fbUser.emailVerified ||
      !sess ||
      sess.role === 'sysadmin' ||
      (sess.authProvider !== 'google' && !isFirebaseTester)
    ) {
      return;
    }
    const collegeId = sess.collegeId || DEFAULT_COLLEGE_ID;
    const unsub = onSnapshot(
      doc(db, 'colleges', collegeId, 'erp_data', 'state'),
      (snap) => {
        if (!snap.exists()) return;
        const payload = snap.data();
        if (!payload || payload.updatedByUid === fbUser.uid || !payload.data) return;
        isApplyingRemoteERPRef.current = true;
        setState((prev) => ({
          ...prev,
          ...payload.data,
          session: prev.session,
          settings: { ...prev.settings, ...(payload.data.settings || {}), collegeId },
        }));
        setTimeout(() => {
          isApplyingRemoteERPRef.current = false;
        }, 250);
      },
      (err) => {
        // Non-fatal if doc doesn't exist yet or user isn't approved in Firestore rules yet
        console.warn('College snapshot listener skipped:', err.message);
      }
    );
    const unsubTenant = onSnapshot(
      doc(db, 'colleges', collegeId),
      (snap) => {
        if (!snap.exists()) return;
        const data = snap.data();
        setPlatformState((prev) => ({
          ...prev,
          colleges: prev.colleges.some((c) => c.id === collegeId)
            ? prev.colleges.map((c) =>
                c.id === collegeId
                  ? {
                      ...c,
                      ...(data as any),
                      id: collegeId,
                      createdAt: typeof data.createdAt === 'string' ? data.createdAt : c.createdAt,
                    }
                  : c
              )
            : [
                ...prev.colleges,
                {
                  ...(data as any),
                  id: collegeId,
                  createdAt: typeof data.createdAt === 'string' ? data.createdAt : nowIso(),
                },
              ],
        }));
      },
      (err) => {
        console.warn('College tenant listener skipped:', err.message);
      }
    );
    const role = sess.role;
    let unsubResetReq: (() => void) | null = null;
    if (role === 'principal' || role === 'chairman' || role === 'hod') {
      const reqQuery =
        role === 'principal'
          ? query(collection(db, 'reset_requests'), where('collegeId', '==', collegeId))
          : query(collection(db, 'reset_requests'), where('requestedByUid', '==', fbUser.uid));
      unsubResetReq = onSnapshot(
        reqQuery,
        (snap) => {
          setPlatformState((prev) => {
            const reqMap = new Map<string, DataResetRequest>();
            (prev.resetRequests || []).forEach((r) => reqMap.set(r.id, r));
            snap.forEach((d) => {
              const data = d.data();
              reqMap.set(d.id, {
                ...(reqMap.get(d.id) || {}),
                ...(data as any),
                id: d.id,
                createdAt: typeof data.createdAt === 'string' ? data.createdAt : nowIso(),
              });
            });
            return {
              ...prev,
              resetRequests: Array.from(reqMap.values()).sort((a, b) =>
                (b.createdAt || '').localeCompare(a.createdAt || '')
              ),
            };
          });
        },
        (err) => {
          console.warn('Reset request snapshot listener skipped:', err.message);
        }
      );
    }

    return () => {
      unsub();
      unsubTenant();
      if (unsubResetReq) unsubResetReq();
    };
  }, [state.session?.userId, state.session?.collegeId, state.session?.authProvider, state.session?.role]);

  // Real-time listener for incoming Reset Requests when signed in as Sysadmin
  useEffect(() => {
    const fbUser = auth.currentUser;
    const sess = state.session;
    if (!fbUser || !fbUser.emailVerified || !sess || sess.role !== 'sysadmin' || sess.authProvider !== 'google') {
      return;
    }
    const unsub = onSnapshot(
      collection(db, 'reset_requests'),
      (snap) => {
        setPlatformState((prev) => {
          const reqMap = new Map<string, DataResetRequest>();
          (prev.resetRequests || []).forEach((r) => reqMap.set(r.id, r));
          snap.forEach((d) => {
            const data = d.data();
            reqMap.set(d.id, {
              ...(reqMap.get(d.id) || {}),
              ...(data as any),
              id: d.id,
              createdAt: typeof data.createdAt === 'string' ? data.createdAt : nowIso(),
            });
          });
          return {
            ...prev,
            resetRequests: Array.from(reqMap.values()).sort((a, b) =>
              (b.createdAt || '').localeCompare(a.createdAt || '')
            ),
          };
        });
      },
      (err) => {
        console.warn('Sysadmin reset request listener skipped:', err.message);
      }
    );
    return () => unsub();
  }, [state.session?.userId, state.session?.role, state.session?.authProvider]);

  const loginWithGoogle = async () => {
    setAuthLoading(true);
    setAuthStatusNotice(null);
    setPendingGoogleUser(null);
    try {
      const result = await signInWithPopup(auth, googleProvider);
      if (result.user) {
        await resolveFirebaseGoogleUser(result.user);
      }
    } catch (err: any) {
      const msg = err?.message || 'Google sign-in was cancelled or blocked.';
      addToast(msg, 'error');
    } finally {
      setAuthLoading(false);
    }
  };

  const submitGoogleRegistration: ERPContextValue['submitGoogleRegistration'] = async (params) => {
    const fbUser = auth.currentUser;
    if (!fbUser || !pendingGoogleUser) {
      throw new Error('Google session expired. Please click Continue with Google again.');
    }
    setAuthLoading(true);
    try {
      const cleanEmail = pendingGoogleUser.email.toLowerCase();
      if (params.mode === 'new_college') {
        const collegeName = (params.collegeName || '').trim();
        const collegeCode = (params.collegeCode || '').trim().toUpperCase();
        if (!collegeName || !collegeCode) {
          throw new Error('College Name and Code are required.');
        }
        const plan =
          platformState.plans.find((p) => p.id === params.planId) || platformState.plans[1] || platformState.plans[0];
        const newCollegeId = uid('col');
        const billingCycle: BillingCycle = params.billingCycle || 'monthly';
        const now = nowIso();
        const newCollege: CollegeTenant = {
          id: newCollegeId,
          code: collegeCode,
          name: collegeName,
          city: params.city || '',
          affiliation: params.affiliation || 'KP-TEVTA',
          email: cleanEmail,
          phone: params.phone || '',
          status: 'Pending',
          planId: plan.id,
          billingCycle,
          principalName: pendingGoogleUser.displayName,
          principalEmail: cleanEmail,
          enabledModules: [...plan.enabledModules].slice(0, 25),
          roleModules: { ...DEFAULT_ROLE_MODULES },
          createdAt: now,
        };

        await syncCollegeToFirestore(newCollege);

        const userPayload: Record<string, unknown> = {
          uid: fbUser.uid,
          email: cleanEmail,
          displayName: pendingGoogleUser.displayName.slice(0, 120),
          role: 'principal',
          collegeId: newCollegeId,
          designation: 'College Principal',
          status: 'Pending',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        if (pendingGoogleUser.photoUrl) userPayload.photoUrl = pendingGoogleUser.photoUrl.slice(0, 500);
        if (params.cnic) userPayload.cnic = params.cnic.replace(/\D/g, '').slice(0, 30);

        await setDoc(doc(db, 'users', fbUser.uid), userPayload);

        setPlatformState((prev) => ({
          ...prev,
          colleges: [newCollege, ...prev.colleges],
          directory: [
            {
              id: emailToDirKey(cleanEmail),
              uid: fbUser.uid,
              email: cleanEmail,
              displayName: pendingGoogleUser.displayName,
              role: 'principal',
              collegeId: newCollegeId,
              designation: 'College Principal',
              status: 'Pending',
              createdAt: now,
            },
            ...prev.directory.filter((d) => d.email.toLowerCase() !== cleanEmail),
          ],
          platformAuditLogs: [
            {
              id: uid('paudit'),
              action: 'college.application_submitted',
              actorEmail: cleanEmail,
              targetId: newCollegeId,
              details: `New college application: ${collegeName} (${collegeCode}) · Plan: ${plan.name} (${billingCycle})`,
              timestamp: now,
            },
            ...prev.platformAuditLogs,
          ],
        }));

        setPendingGoogleUser(null);
        setAuthStatusNotice({
          status: 'Pending',
          title: 'College Application Submitted',
          message: `Your application for ${collegeName} (${plan.name} · ${billingCycle}) has been submitted to the Platform Super Admin for approval.`,
          email: cleanEmail,
          collegeName,
        });
        addToast('College registration submitted for Platform Sysadmin approval!', 'success');
      } else {
        const collegeId = params.collegeId || DEFAULT_COLLEGE_ID;
        const role: UserRole =
          params.role && params.role !== 'sysadmin' ? params.role : 'student';
        const targetCol = platformState.colleges.find((c) => c.id === collegeId);

        const userPayload: Record<string, unknown> = {
          uid: fbUser.uid,
          email: cleanEmail,
          displayName: pendingGoogleUser.displayName.slice(0, 120),
          role,
          collegeId,
          designation: getRoleDefaultDesignation(role),
          status: 'Pending',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        if (pendingGoogleUser.photoUrl) userPayload.photoUrl = pendingGoogleUser.photoUrl.slice(0, 500);
        if (params.programId) userPayload.programId = params.programId;
        if (params.departmentId) userPayload.departmentId = params.departmentId;
        if (params.cnic) userPayload.cnic = params.cnic.replace(/\D/g, '').slice(0, 30);

        await setDoc(doc(db, 'users', fbUser.uid), userPayload);

        // Also record in the target college's local queue
        const colErp = loadERPState(collegeId);
        const newAcc: Account = {
          id: fbUser.uid,
          email: cleanEmail,
          password: 'google_oauth_user',
          role,
          collegeId,
          displayName: pendingGoogleUser.displayName,
          designation: getRoleDefaultDesignation(role),
          status: 'Pending',
          cnic: params.cnic ? params.cnic.replace(/\D/g, '') : null,
          programId: params.programId || null,
          departmentId: params.departmentId || null,
          photoDataUrl: pendingGoogleUser.photoUrl,
          createdAt: nowIso(),
        };
        colErp.accounts = [newAcc, ...colErp.accounts.filter((a) => a.email.toLowerCase() !== cleanEmail)];
        colErp.notifications = [
          {
            id: uid('ntf'),
            recipientRole: role === 'principal' ? 'sysadmin' : 'principal',
            title: `New Google Portal Request (${role.toUpperCase()})`,
            message: `${pendingGoogleUser.displayName} (${cleanEmail}) signed in with Google and requested ${role} access.`,
            type: 'warn',
            relatedRoute: '#/app/registrations-admin',
            programId: params.programId || null,
            departmentId: params.departmentId || null,
            read: false,
            createdAt: nowIso(),
          },
          ...colErp.notifications,
        ];
        saveERPState(colErp, collegeId);
        if ((state.settings.collegeId || DEFAULT_COLLEGE_ID) === collegeId) {
          setState((prev) => ({
            ...prev,
            accounts: colErp.accounts,
            notifications: colErp.notifications,
          }));
        }

        setPlatformState((prev) => ({
          ...prev,
          directory: [
            {
              id: emailToDirKey(cleanEmail),
              uid: fbUser.uid,
              email: cleanEmail,
              displayName: pendingGoogleUser.displayName,
              role,
              collegeId,
              programId: params.programId || null,
              departmentId: params.departmentId || null,
              designation: getRoleDefaultDesignation(role),
              status: 'Pending',
              createdAt: nowIso(),
            },
            ...prev.directory.filter((d) => d.email.toLowerCase() !== cleanEmail),
          ],
        }));

        setPendingGoogleUser(null);
        setAuthStatusNotice({
          status: 'Pending',
          title: 'Account Approval Requested',
          message: `Your Google account (${cleanEmail}) has been queued for ${targetCol?.name || collegeId} as ${getRoleDefaultDesignation(role)}. Once approved, sign in again to open your portal automatically.`,
          email: cleanEmail,
          collegeName: targetCol?.name,
        });
        addToast('Access request submitted for approval!', 'success');
      }
    } catch (err: any) {
      handleFirestoreError(err, OperationType.WRITE, 'google_onboarding');
      addToast(err?.message || 'Could not submit onboarding request', 'error');
      throw err;
    } finally {
      setAuthLoading(false);
    }
  };

  // Platform Sysadmin CRUD operations
  const createPlan = (plan: Omit<SubscriptionPlan, 'id' | 'createdAt'>): SubscriptionPlan => {
    const newPlan: SubscriptionPlan = {
      ...plan,
      id: uid('plan'),
      enabledModules: (plan.enabledModules || []).slice(0, 25),
      createdAt: nowIso(),
      updatedAt: nowIso(),
    };
    setPlatformState((prev) => ({
      ...prev,
      plans: [...prev.plans, newPlan],
      platformAuditLogs: [
        {
          id: uid('paudit'),
          action: 'plan.create',
          actorEmail: state.session?.email || 'sysadmin',
          targetId: newPlan.id,
          details: `Created subscription plan ${newPlan.name} (PKR ${newPlan.monthlyPricePkr}/mo · PKR ${newPlan.yearlyPricePkr}/yr)`,
          timestamp: nowIso(),
        },
        ...prev.platformAuditLogs,
      ],
    }));
    syncPlanToFirestore(newPlan);
    addToast(`Subscription plan "${newPlan.name}" created`, 'success');
    return newPlan;
  };

  const updatePlan = (id: string, patch: Partial<SubscriptionPlan>) => {
    let updated: SubscriptionPlan | null = null;
    setPlatformState((prev) => ({
      ...prev,
      plans: prev.plans.map((p) => {
        if (p.id !== id) return p;
        updated = {
          ...p,
          ...patch,
          enabledModules: (patch.enabledModules || p.enabledModules).slice(0, 25),
          updatedAt: nowIso(),
        };
        return updated;
      }),
      platformAuditLogs: [
        {
          id: uid('paudit'),
          action: 'plan.update',
          actorEmail: state.session?.email || 'sysadmin',
          targetId: id,
          details: `Updated subscription plan ${patch.name || id}`,
          timestamp: nowIso(),
        },
        ...prev.platformAuditLogs,
      ],
    }));
    if (updated) syncPlanToFirestore(updated);
    addToast('Subscription plan updated', 'success');
  };

  const deletePlan = (id: string) => {
    setPlatformState((prev) => ({
      ...prev,
      plans: prev.plans.filter((p) => p.id !== id),
    }));
    if (auth.currentUser) {
      deleteDoc(doc(db, 'plans', id)).catch(() => {});
    }
    addToast('Subscription plan removed', 'info');
  };

  const createCollege = (college: Omit<CollegeTenant, 'id' | 'createdAt'>): CollegeTenant => {
    const newCollege: CollegeTenant = {
      ...college,
      id: uid('col'),
      enabledModules: (college.enabledModules || ALL_TOGGLEABLE_MODULE_IDS).slice(0, 25),
      roleModules: college.roleModules || { ...platformState.defaultRoleModules },
      createdAt: nowIso(),
      updatedAt: nowIso(),
    };

    // Provision blank initial ERP state for this college + register its Principal in directory
    const colState = createCollegeInitialState(newCollege);
    saveERPState(colState, newCollege.id);

    const principalEntry: PlatformUserEntry = {
      id: emailToDirKey(newCollege.principalEmail),
      email: newCollege.principalEmail.trim().toLowerCase(),
      displayName: newCollege.principalName,
      role: 'principal',
      collegeId: newCollege.id,
      designation: 'College Principal',
      status: newCollege.status === 'Approved' ? 'Approved' : 'Pending',
      createdAt: nowIso(),
    };

    setPlatformState((prev) => ({
      ...prev,
      colleges: [newCollege, ...prev.colleges],
      directory: [
        principalEntry,
        ...prev.directory.filter((d) => d.email.toLowerCase() !== principalEntry.email),
      ],
      platformAuditLogs: [
        {
          id: uid('paudit'),
          action: 'college.create',
          actorEmail: state.session?.email || 'sysadmin',
          targetId: newCollege.id,
          details: `Provisioned college ${newCollege.name} (${newCollege.code}) · Status: ${newCollege.status}`,
          timestamp: nowIso(),
        },
        ...prev.platformAuditLogs,
      ],
    }));

    syncCollegeToFirestore(newCollege);
    syncDirectoryEntryToFirestore(principalEntry);
    addToast(`College "${newCollege.name}" provisioned`, 'success');
    return newCollege;
  };

  const updateCollege = (id: string, patch: Partial<CollegeTenant>) => {
    let updated: CollegeTenant | null = null;
    setPlatformState((prev) => ({
      ...prev,
      colleges: prev.colleges.map((c) => {
        if (c.id !== id) return c;
        updated = {
          ...c,
          ...patch,
          enabledModules: (patch.enabledModules || c.enabledModules).slice(0, 25),
          updatedAt: nowIso(),
        };
        return updated;
      }),
    }));
    if (updated) syncCollegeToFirestore(updated);
    addToast('College configuration updated', 'success');
  };

  const approveCollege = (id: string) => {
    let approvedCollege: CollegeTenant | null = null;
    const startDate = todayIso();
    let endDate = startDate;
    setPlatformState((prev) => {
      const col = prev.colleges.find((c) => c.id === id);
      const endObj = new Date();
      if (col?.billingCycle === 'yearly') endObj.setFullYear(endObj.getFullYear() + 1);
      else endObj.setMonth(endObj.getMonth() + 1);
      endDate = endObj.toISOString().slice(0, 10);

      const nextColleges = prev.colleges.map((c) => {
        if (c.id !== id) return c;
        approvedCollege = {
          ...c,
          status: 'Approved',
          subscriptionStartsAt: startDate,
          subscriptionEndsAt: endDate,
          updatedAt: nowIso(),
        };
        return approvedCollege;
      });

      const principalEmail = approvedCollege?.principalEmail?.toLowerCase();
      const nextDirectory = prev.directory.map((d) =>
        d.collegeId === id && d.role === 'principal' ? { ...d, status: 'Approved' as const, updatedAt: nowIso() } : d
      );

      // Ensure college initial ERP data exists
      if (approvedCollege) {
        const existing = loadERPState(approvedCollege.id);
        saveERPState(existing, approvedCollege.id);
      }

      return {
        ...prev,
        colleges: nextColleges,
        directory: nextDirectory,
        platformAuditLogs: [
          {
            id: uid('paudit'),
            action: 'college.approve',
            actorEmail: state.session?.email || 'sysadmin',
            targetId: id,
            details: `Approved ${approvedCollege?.name || id} (${approvedCollege?.billingCycle || 'monthly'} subscription through ${endDate})`,
            timestamp: nowIso(),
          },
          ...prev.platformAuditLogs,
        ],
      };
    });

    if (approvedCollege) {
      syncCollegeToFirestore(approvedCollege);
      const dirPrincipal = platformState.directory.find(
        (d) => d.collegeId === id && d.role === 'principal'
      );
      if (dirPrincipal) {
        syncDirectoryEntryToFirestore({ ...dirPrincipal, status: 'Approved' });
        if (dirPrincipal.uid && auth.currentUser) {
          updateDoc(doc(db, 'users', dirPrincipal.uid), {
            status: 'Approved',
            updatedAt: serverTimestamp(),
          }).catch(() => {});
        }
      }
    }
    addToast('College approved & subscription activated!', 'success');
  };

  const suspendCollege = (id: string) => {
    let target: CollegeTenant | null = null;
    setPlatformState((prev) => ({
      ...prev,
      colleges: prev.colleges.map((c) => {
        if (c.id !== id) return c;
        target = { ...c, status: 'Suspended', updatedAt: nowIso() };
        return target;
      }),
      platformAuditLogs: [
        {
          id: uid('paudit'),
          action: 'college.suspend',
          actorEmail: state.session?.email || 'sysadmin',
          targetId: id,
          details: `Suspended college ${id}`,
          timestamp: nowIso(),
        },
        ...prev.platformAuditLogs,
      ],
    }));
    if (target) syncCollegeToFirestore(target);
    addToast('College access suspended', 'warn');
  };

  const rejectCollege = (id: string) => {
    let target: CollegeTenant | null = null;
    setPlatformState((prev) => ({
      ...prev,
      colleges: prev.colleges.map((c) => {
        if (c.id !== id) return c;
        target = { ...c, status: 'Rejected', updatedAt: nowIso() };
        return target;
      }),
      platformAuditLogs: [
        {
          id: uid('paudit'),
          action: 'college.reject',
          actorEmail: state.session?.email || 'sysadmin',
          targetId: id,
          details: `Rejected college application ${id}`,
          timestamp: nowIso(),
        },
        ...prev.platformAuditLogs,
      ],
    }));
    if (target) syncCollegeToFirestore(target);
    addToast('College application rejected', 'info');
  };

  const assignCollegePlan = (collegeId: string, planId: string, billingCycle: BillingCycle) => {
    const plan = platformState.plans.find((p) => p.id === planId);
    if (!plan) return;
    const endObj = new Date();
    if (billingCycle === 'yearly') endObj.setFullYear(endObj.getFullYear() + 1);
    else endObj.setMonth(endObj.getMonth() + 1);

    let updated: CollegeTenant | null = null;
    setPlatformState((prev) => ({
      ...prev,
      colleges: prev.colleges.map((c) => {
        if (c.id !== collegeId) return c;
        updated = {
          ...c,
          planId,
          billingCycle,
          enabledModules: [...plan.enabledModules].slice(0, 25),
          subscriptionStartsAt: todayIso(),
          subscriptionEndsAt: endObj.toISOString().slice(0, 10),
          updatedAt: nowIso(),
        };
        return updated;
      }),
      platformAuditLogs: [
        {
          id: uid('paudit'),
          action: 'college.plan_changed',
          actorEmail: state.session?.email || 'sysadmin',
          targetId: collegeId,
          details: `Assigned ${plan.name} (${billingCycle}) to ${collegeId}`,
          timestamp: nowIso(),
        },
        ...prev.platformAuditLogs,
      ],
    }));
    if (updated) syncCollegeToFirestore(updated);
    addToast(`Plan switched to ${plan.name} (${billingCycle})`, 'success');
  };

  const toggleCollegeModule = (collegeId: string, moduleId: PlatformModuleId) => {
    let updated: CollegeTenant | null = null;
    setPlatformState((prev) => ({
      ...prev,
      colleges: prev.colleges.map((c) => {
        if (c.id !== collegeId) return c;
        const exists = c.enabledModules.includes(moduleId);
        const nextMods = exists
          ? c.enabledModules.filter((m) => m !== moduleId)
          : [...c.enabledModules, moduleId];
        if (nextMods.length === 0) return c; // Rule requires >= 1 enabledModule
        updated = { ...c, enabledModules: nextMods.slice(0, 25), updatedAt: nowIso() };
        return updated;
      }),
    }));
    if (updated) syncCollegeToFirestore(updated);
  };

  const setPrincipalMatrixAccess = (collegeId: string, allowed: boolean) => {
    if (state.session?.role !== 'sysadmin') {
      addToast('Only Platform Super Admin can change Principal matrix permissions', 'error');
      return;
    }
    let updated: CollegeTenant | null = null;
    let targetName = collegeId;
    setPlatformState((prev) => ({
      ...prev,
      colleges: prev.colleges.map((c) => {
        if (c.id !== collegeId) return c;
        targetName = c.name;
        updated = { ...c, principalCanManageMatrix: allowed, updatedAt: nowIso() };
        return updated;
      }),
      platformAuditLogs: [
        {
          id: uid('paudit'),
          action: allowed ? 'college.principal_matrix_granted' : 'college.principal_matrix_revoked',
          actorEmail: state.session?.email || 'sysadmin',
          targetId: collegeId,
          details: `${allowed ? 'Granted' : 'Revoked'} User Portal Feature & Module Matrix control for Principal of ${targetName}`,
          timestamp: nowIso(),
        },
        ...prev.platformAuditLogs,
      ],
    }));
    if (updated) syncCollegeToFirestore(updated);
    addToast(
      allowed
        ? `Granted User Portal Matrix access to ${targetName} Principal`
        : `Revoked User Portal Matrix access from ${targetName} Principal`,
      allowed ? 'success' : 'info'
    );
  };

  const updateCollegeRoleModules = (
    collegeId: string,
    role: CollegeRole,
    modules: PlatformModuleId[]
  ) => {
    const actorRole = state.session?.role;
    const isPrincipalActor = actorRole === 'principal';

    if (actorRole !== 'sysadmin') {
      if (
        !isPrincipalActor ||
        !activeCollege ||
        activeCollege.id !== collegeId ||
        !activeCollege.principalCanManageMatrix
      ) {
        addToast('Only Sysadmin (or an authorized Principal) can update User Portal Matrix', 'error');
        return;
      }
      if (role === 'principal') {
        addToast('Principal portal permissions are controlled exclusively by Platform Sysadmin', 'error');
        return;
      }
    }

    let updated: CollegeTenant | null = null;
    setPlatformState((prev) => ({
      ...prev,
      colleges: prev.colleges.map((c) => {
        if (c.id !== collegeId) return c;
        const clampedModules = isPrincipalActor
          ? modules.filter((m) => c.enabledModules.includes(m))
          : modules;
        updated = {
          ...c,
          roleModules: {
            ...(c.roleModules || prev.defaultRoleModules),
            [role]: clampedModules,
          },
          updatedAt: nowIso(),
        };
        return updated;
      }),
    }));
    if (updated) {
      const col = updated as CollegeTenant;
      if (isPrincipalActor) {
        syncCollegeRoleModulesAsPrincipal(col.id, col.roleModules);
      } else {
        syncCollegeToFirestore(col);
      }
    }
    addToast(`Updated ${getRoleDefaultDesignation(role)} portal permissions`, 'success');
  };

  const updateDefaultRoleModules = (role: CollegeRole, modules: PlatformModuleId[]) => {
    setPlatformState((prev) => ({
      ...prev,
      defaultRoleModules: {
        ...prev.defaultRoleModules,
        [role]: modules,
      },
    }));
    addToast(`Updated global template for ${role} portal`, 'success');
  };

  const upsertPlatformUser = (
    entry: Omit<PlatformUserEntry, 'id' | 'createdAt'> & { id?: string }
  ): PlatformUserEntry => {
    const cleanEmail = entry.email.trim().toLowerCase();
    if (entry.role === 'sysadmin' && cleanEmail !== BOOTSTRAP_OWNER_EMAIL.toLowerCase()) {
      throw new Error(`Only ${BOOTSTRAP_OWNER_EMAIL} is authorized as Platform Super Admin.`);
    }
    const key = emailToDirKey(cleanEmail);
    const existing = platformState.directory.find((d) => d.id === key || d.email.toLowerCase() === cleanEmail);

    const record: PlatformUserEntry = {
      ...existing,
      ...entry,
      id: key,
      email: cleanEmail,
      collegeId: entry.role === 'sysadmin' ? '' : entry.collegeId || DEFAULT_COLLEGE_ID,
      designation: entry.designation || getRoleDefaultDesignation(entry.role),
      createdAt: existing?.createdAt || nowIso(),
      updatedAt: nowIso(),
    };

    let updatedPrincipalCollege: CollegeTenant | null = null;
    setPlatformState((prev) => {
      const nextColleges =
        record.role === 'principal' && record.collegeId
          ? prev.colleges.map((c) => {
              if (c.id !== record.collegeId) return c;
              updatedPrincipalCollege = {
                ...c,
                principalName: record.displayName,
                principalEmail: cleanEmail,
                updatedAt: nowIso(),
              };
              return updatedPrincipalCollege;
            })
          : prev.colleges;

      return {
        ...prev,
        colleges: nextColleges,
        directory: [record, ...prev.directory.filter((d) => d.id !== key && d.email.toLowerCase() !== cleanEmail)],
        platformAuditLogs: [
          {
            id: uid('paudit'),
            action: 'directory.upsert',
            actorEmail: state.session?.email || BOOTSTRAP_OWNER_EMAIL,
            targetId: key,
            details: `${record.email} mapped to ${record.role}${record.collegeId ? ` @ ${record.collegeId}` : ''}${record.departmentId ? ` (${record.departmentId})` : ''} [${record.status}]`,
            timestamp: nowIso(),
          },
          ...prev.platformAuditLogs,
        ],
      };
    });

    if (updatedPrincipalCollege) {
      syncCollegeToFirestore(updatedPrincipalCollege);
    }

    // Also mirror into target college's local account list so local email sign-in works too
    if (record.collegeId) {
      const colErp = loadERPState(record.collegeId);
      const idx = colErp.accounts.findIndex((a) => a.email.toLowerCase() === cleanEmail);
      const mirrored: Account = {
        id: idx >= 0 ? colErp.accounts[idx].id : uid('acc'),
        email: cleanEmail,
        password: idx >= 0 ? colErp.accounts[idx].password : 'password',
        role: record.role,
        collegeId: record.collegeId,
        displayName: record.displayName,
        designation: record.designation,
        programId: record.programId || null,
        departmentId: record.departmentId || null,
        linkedId: record.linkedId || null,
        status: record.status,
        createdAt: idx >= 0 ? colErp.accounts[idx].createdAt : nowIso(),
      };
      colErp.accounts =
        idx >= 0
          ? colErp.accounts.map((a, i) => (i === idx ? mirrored : a))
          : [mirrored, ...colErp.accounts];
      if (record.role === 'principal') {
        colErp.settings = {
          ...colErp.settings,
          principalName: record.displayName,
        };
      }
      saveERPState(colErp, record.collegeId);
      if ((state.settings.collegeId || DEFAULT_COLLEGE_ID) === record.collegeId) {
        setState((prev) => ({
          ...prev,
          accounts: colErp.accounts,
          settings: record.role === 'principal' ? { ...prev.settings, principalName: record.displayName } : prev.settings,
        }));
      }
    }

    syncDirectoryEntryToFirestore(record);
    if (record.uid && auth.currentUser) {
      const patch: Record<string, unknown> = {
        role: record.role,
        collegeId: record.collegeId,
        status: record.status,
        designation: record.designation || getRoleDefaultDesignation(record.role),
        updatedAt: serverTimestamp(),
      };
      if (record.programId) patch.programId = record.programId;
      if (record.departmentId) patch.departmentId = record.departmentId;
      if (record.linkedId) patch.linkedId = record.linkedId;
      updateDoc(doc(db, 'users', record.uid), patch).catch(() => {});
    }

    addToast(`User ${record.email} assigned as ${getRoleDefaultDesignation(record.role)}`, 'success');
    return record;
  };

  const removePlatformUser = (emailKey: string) => {
    setPlatformState((prev) => ({
      ...prev,
      directory: prev.directory.filter((d) => d.id !== emailKey),
    }));
    if (auth.currentUser) {
      deleteDoc(doc(db, 'email_directory', emailKey)).catch(() => {});
    }
    addToast('Directory entry removed', 'info');
  };

  const loadCollegeStateForReset = async (collegeId: string): Promise<ERPState> => {
    const activeId = state.settings?.collegeId || DEFAULT_COLLEGE_ID;
    let baseState = activeId === collegeId ? state : loadERPState(collegeId);
    const fbUser = auth.currentUser;
    if (fbUser && fbUser.emailVerified) {
      const snap = await getDoc(doc(db, 'colleges', collegeId, 'erp_data', 'state')).catch(() => null);
      if (snap && snap.exists()) {
        const remote = snap.data()?.data;
        if (remote && typeof remote === 'object') {
          baseState = {
            ...baseState,
            ...remote,
            settings: { ...baseState.settings, ...(remote.settings || {}), collegeId },
          };
        }
      }
    }
    return baseState;
  };

  const submitDataResetRequest: ERPContextValue['submitDataResetRequest'] = async (params) => {
    const sess = state.session;
    if (!sess || (sess.role !== 'principal' && sess.role !== 'chairman' && sess.role !== 'hod')) {
      throw new Error('Only College Principals or Department Heads (Chairman/HOD) can submit reset requests.');
    }
    const collegeId = sess.collegeId || state.settings?.collegeId || DEFAULT_COLLEGE_ID;
    const col = platformState.colleges.find((c) => c.id === collegeId);
    const requestId = uid('rst');
    const now = nowIso();
    const fbUser = auth.currentUser;
    const requesterUid = fbUser?.uid || sess.userId || uid('uid');

    const reqRecord: DataResetRequest = {
      id: requestId,
      collegeId,
      collegeCode: col?.code || collegeId.toUpperCase(),
      collegeName: col?.name || state.settings?.collegeName || 'College',
      requestedByUid: requesterUid,
      requestedByEmail: (sess.email || '').toLowerCase(),
      requestedByName: sess.displayName,
      requestedByRole: sess.role as 'principal' | 'chairman' | 'hod',
      scopeLevel: params.scopeLevel,
      targetDepartmentId: params.targetDepartmentId || undefined,
      targetDepartmentName: params.targetDepartmentName || undefined,
      resetMode: params.resetMode,
      selectedScopes: params.selectedScopes.length > 0 ? params.selectedScopes : ['students'],
      yearFilter: params.yearFilter,
      specificYear: params.specificYear,
      reason: params.reason.trim().slice(0, 300),
      message: (params.message || '').trim().slice(0, 1000) || undefined,
      status: 'Pending',
      createdAt: now,
      updatedAt: now,
    };

    if (fbUser && fbUser.emailVerified) {
      const path = `reset_requests/${requestId}`;
      try {
        const payload: Record<string, unknown> = {
          id: reqRecord.id,
          collegeId: reqRecord.collegeId,
          collegeCode: reqRecord.collegeCode.slice(0, 32),
          collegeName: reqRecord.collegeName.slice(0, 160),
          requestedByUid: fbUser.uid,
          requestedByEmail: reqRecord.requestedByEmail.slice(0, 160),
          requestedByName: reqRecord.requestedByName.slice(0, 120),
          requestedByRole: reqRecord.requestedByRole,
          scopeLevel: reqRecord.scopeLevel,
          resetMode: reqRecord.resetMode,
          selectedScopes: reqRecord.selectedScopes.slice(0, 10),
          yearFilter: reqRecord.yearFilter,
          reason: reqRecord.reason,
          status: 'Pending',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        if (reqRecord.targetDepartmentId) payload.targetDepartmentId = reqRecord.targetDepartmentId.slice(0, 64);
        if (reqRecord.targetDepartmentName) payload.targetDepartmentName = reqRecord.targetDepartmentName.slice(0, 120);
        if (reqRecord.specificYear) payload.specificYear = Number(reqRecord.specificYear);
        if (reqRecord.message) payload.message = reqRecord.message;

        await setDoc(doc(db, 'reset_requests', requestId), payload);
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, path);
      }
    }

    setPlatformState((prev) => ({
      ...prev,
      resetRequests: [reqRecord, ...(prev.resetRequests || [])],
      platformAuditLogs: [
        {
          id: uid('paudit'),
          action: 'college.reset_requested',
          actorEmail: reqRecord.requestedByEmail,
          targetId: reqRecord.collegeId,
          details: `${reqRecord.requestedByRole.toUpperCase()} requested ${reqRecord.resetMode} (${reqRecord.selectedScopes.join(', ')}) · Year: ${reqRecord.yearFilter} · Reason: ${reqRecord.reason}`,
          timestamp: now,
        },
        ...prev.platformAuditLogs,
      ],
    }));

    // Also push an in-college notification to Principal when submitted by Chairman/HOD, or confirmation for Principal
    pushNotification({
      recipientRole: params.scopeLevel === 'department' ? 'principal' : 'sysadmin',
      title:
        params.scopeLevel === 'department'
          ? `Department Reset Request (${reqRecord.targetDepartmentName || 'Department'})`
          : `Data Reset Request Submitted to Sysadmin`,
      message: `${reqRecord.requestedByName} requested [${reqRecord.selectedScopes.join(', ')}] reset (${reqRecord.yearFilter}) · Reason: ${reqRecord.reason}`,
      type: 'warn',
      senderId: reqRecord.requestedByUid,
      senderRole: reqRecord.requestedByRole,
      relatedRecordId: reqRecord.id,
      relatedModule: 'data_reset',
      relatedRoute: '#/app/data-reset',
      departmentId: reqRecord.targetDepartmentId || null,
    });

    addToast(
      params.scopeLevel === 'department'
        ? 'Department reset request sent to College Principal & Platform Sysadmin'
        : 'Data reset request & message sent to Platform Sysadmin',
      'success'
    );
    return reqRecord;
  };

  const executeCollegeDataReset: ERPContextValue['executeCollegeDataReset'] = async (params) => {
    const sess = state.session;
    if (!sess) throw new Error('Unauthorized');
    const isSys = sess.role === 'sysadmin';
    const isPrin = sess.role === 'principal';
    const isDeptHead = sess.role === 'chairman' || sess.role === 'hod';

    if (!isSys && !isPrin && !isDeptHead) {
      throw new Error('Only Platform Sysadmin, College Principal, or Department Head can execute data resets.');
    }
    if (!isSys && params.collegeId !== (sess.collegeId || state.settings?.collegeId)) {
      throw new Error('Cannot reset data for another college.');
    }
    if (isDeptHead) {
      if (params.scopeLevel !== 'department' || !sess.departmentId || params.targetDepartmentId !== sess.departmentId) {
        throw new Error('Chairman/HOD can only reset data belonging to their assigned department.');
      }
      if (params.scopes.includes('factory_full')) {
        throw new Error('Full college factory reset requires Platform Sysadmin authorization.');
      }
    }

    const col = platformState.colleges.find((c) => c.id === params.collegeId) || {
      id: params.collegeId,
      code: params.collegeId.toUpperCase(),
      name: state.settings?.collegeName || 'College',
      status: 'Approved' as const,
      planId: 'plan_standard',
      billingCycle: 'monthly' as const,
      principalName: state.settings?.principalName || 'Principal',
      principalEmail: state.settings?.email || 'principal@college.edu.pk',
      enabledModules: [...ALL_TOGGLEABLE_MODULE_IDS],
      createdAt: nowIso(),
    };

    const currentCollegeState = await loadCollegeStateForReset(params.collegeId);
    const { nextState, removedEmails, summary } = applyCollegeDataReset(currentCollegeState, col, {
      scopes: params.scopes,
      yearFilter: params.yearFilter,
      specificYear: params.specificYear,
      scopeLevel: params.scopeLevel,
      targetDepartmentId: params.targetDepartmentId,
      keepUsersAndRoles: params.keepUsersAndRoles,
      preservePrincipal: params.preservePrincipal,
      preserveProgramsAndDepts: params.preserveProgramsAndDepts,
      actorEmail: sess.email,
      reason: params.reason,
    });

    // Save locally
    saveERPState(nextState, params.collegeId);
    if ((state.settings?.collegeId || DEFAULT_COLLEGE_ID) === params.collegeId) {
      setState((prev) => ({
        ...nextState,
        session: prev.session,
      }));
    }

    // Sync reset state & removed user directory entries to Firestore
    const fbUser = auth.currentUser;
    if (fbUser && fbUser.emailVerified) {
      const { session: _omitSession, ...restState } = nextState;
      const sanitized = stripUndefinedDeep(restState);
      await setDoc(doc(db, 'colleges', params.collegeId, 'erp_data', 'state'), {
        collegeId: params.collegeId,
        data: sanitized,
        updatedByUid: fbUser.uid,
        updatedAt: serverTimestamp(),
      }).catch((err) =>
        handleFirestoreError(err, OperationType.WRITE, `colleges/${params.collegeId}/erp_data/state`)
      );

      if (removedEmails.length > 0 && (isSys || isPrin)) {
        for (const em of removedEmails) {
          const key = emailToDirKey(em);
          deleteDoc(doc(db, 'email_directory', key)).catch(() => {});
        }
      }

      if (params.requestId) {
        const reqUpdate: Record<string, unknown> = {
          status: 'Completed',
          resolvedByEmail: (sess.email || '').toLowerCase(),
          resolvedAt: nowIso(),
          updatedAt: serverTimestamp(),
        };
        if (params.sysadminNotes?.trim()) {
          reqUpdate.sysadminNotes = params.sysadminNotes.trim().slice(0, 500);
        }
        await updateDoc(doc(db, 'reset_requests', params.requestId), reqUpdate).catch((err) =>
          handleFirestoreError(err, OperationType.UPDATE, `reset_requests/${params.requestId}`)
        );
      }
    }

    const removedSet = new Set(removedEmails.map((e) => e.toLowerCase()));
    const now = nowIso();
    setPlatformState((prev) => ({
      ...prev,
      directory:
        removedSet.size > 0
          ? prev.directory.filter(
              (d) => !(d.collegeId === params.collegeId && removedSet.has(d.email.toLowerCase()))
            )
          : prev.directory,
      resetRequests: params.requestId
        ? (prev.resetRequests || []).map((r) =>
            r.id === params.requestId
              ? {
                  ...r,
                  status: 'Completed',
                  sysadminNotes: params.sysadminNotes?.trim() || r.sysadminNotes,
                  resolvedByEmail: sess.email,
                  resolvedAt: now,
                  updatedAt: now,
                }
              : r
          )
        : prev.resetRequests || [],
      platformAuditLogs: [
        {
          id: uid('paudit'),
          action: params.scopes.includes('factory_full')
            ? 'college.factory_reset_executed'
            : 'college.data_reset_executed',
          actorEmail: sess.email || 'sysadmin',
          targetId: params.collegeId,
          details: `Executed reset on ${col.name} (${col.code}) · Scopes: [${params.scopes.join(', ')}] · Year: ${params.yearFilter} · Removed ${summary.totalAffectedRecords} records · Reason: ${params.reason}`,
          timestamp: now,
        },
        ...prev.platformAuditLogs,
      ],
    }));

    addToast(
      `Reset executed for ${col.name}: ${summary.totalAffectedRecords} record(s) purged.`,
      'success'
    );
    return summary;
  };

  const rejectDataResetRequest = async (requestId: string, sysadminNotes: string) => {
    const sess = state.session;
    if (!sess || (sess.role !== 'sysadmin' && sess.role !== 'principal')) {
      throw new Error('Unauthorized');
    }
    const now = nowIso();
    const fbUser = auth.currentUser;
    if (fbUser && fbUser.emailVerified) {
      await updateDoc(doc(db, 'reset_requests', requestId), {
        status: 'Rejected',
        sysadminNotes: sysadminNotes.trim().slice(0, 500) || 'Request declined after review.',
        resolvedByEmail: (sess.email || '').toLowerCase(),
        resolvedAt: now,
        updatedAt: serverTimestamp(),
      }).catch((err) =>
        handleFirestoreError(err, OperationType.UPDATE, `reset_requests/${requestId}`)
      );
    }
    setPlatformState((prev) => ({
      ...prev,
      resetRequests: (prev.resetRequests || []).map((r) =>
        r.id === requestId
          ? {
              ...r,
              status: 'Rejected',
              sysadminNotes: sysadminNotes.trim() || 'Request declined after review.',
              resolvedByEmail: sess.email,
              resolvedAt: now,
              updatedAt: now,
            }
          : r
      ),
      platformAuditLogs: [
        {
          id: uid('paudit'),
          action: 'college.reset_rejected',
          actorEmail: sess.email || 'sysadmin',
          targetId: requestId,
          details: `Rejected reset request ${requestId}: ${sysadminNotes}`,
          timestamp: now,
        },
        ...prev.platformAuditLogs,
      ],
    }));
    addToast('Data reset request declined', 'info');
  };

  const audit = (action: string, module: string, recordId?: string | null, before?: any, after?: any) => {
    const entry = {
      id: uid('log'),
      userId: state.session?.userId || 'system',
      role: state.session?.role || 'system',
      action,
      module,
      recordId: recordId || null,
      before: before || null,
      after: after || null,
      programId: state.session?.programId || null,
      departmentId: state.session?.departmentId || null,
      timestamp: nowIso(),
    };
    setState((prev) => ({
      ...prev,
      auditLogs: [...prev.auditLogs, entry],
    }));
  };

  const pushNotification = (data: Omit<Notification, 'id' | 'createdAt' | 'read'>) => {
    const notif: Notification = {
      ...data,
      id: uid('ntf'),
      read: false,
      createdAt: nowIso(),
    };
    setState((prev) => ({
      ...prev,
      notifications: [notif, ...prev.notifications],
    }));
    playNotificationTone(data.type === 'error' || data.type === 'warn' ? 'warning' : 'info');
  };

  const markNotificationRead = (id: string) => {
    setState((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) => (n.id === id ? { ...n, read: true } : n)),
    }));
  };

  const markAllNotificationsRead = () => {
    setState((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) => ({ ...n, read: true })),
    }));
    addToast('All notifications marked as read', 'success');
  };

  const getScope = (): Scope => {
    const s = state.session;
    if (!s) return { unrestricted: false, programIds: [], departmentIds: [], role: null };
    if (s.role === 'sysadmin') return { unrestricted: true, programIds: [], departmentIds: [], role: 'sysadmin' };
    if (s.role === 'principal') return { unrestricted: true, programIds: [], departmentIds: [], role: 'principal' };
    if (s.role === 'chairman' || s.role === 'deputy_chairman') {
      return {
        unrestricted: !s.programId && !s.departmentId,
        programIds: s.programId ? [s.programId] : [],
        departmentIds: s.departmentId ? [s.departmentId] : [],
        role: s.role,
      };
    }
    if (s.role === 'hod' || s.role === 'deputy_hod') {
      return {
        unrestricted: !s.programId && !s.departmentId,
        programIds: s.programId ? [s.programId] : [],
        departmentIds: s.departmentId ? [s.departmentId] : [],
        role: s.role,
      };
    }
    if (
      s.role === 'accountant_morning' ||
      s.role === 'accountant_2nd_shift' ||
      s.role === 'hostel_accountant' ||
      s.role === 'superintendent' ||
      s.role === 'ims_incharge'
    ) {
      return {
        unrestricted: false,
        programIds: s.programId ? [s.programId] : [],
        departmentIds: s.departmentId ? [s.departmentId] : [],
        role: s.role,
      };
    }
    if (
      s.role === 'coordinator' ||
      s.role === 'clerk' ||
      s.role === 'assistant' ||
      s.role === 'shop_assistant' ||
      s.role === 'teacher'
    ) {
      return {
        unrestricted: false,
        programIds: s.programId ? [s.programId] : [],
        departmentIds: s.departmentId ? [s.departmentId] : [],
        role: s.role,
      };
    }
    if (s.role === 'student' || s.role === 'parent') {
      let stu: Student | undefined;
      if (s.role === 'student') {
        stu = state.students.find((x) => x.id === s.linkedId);
      } else {
        const link = state.parentLinks.find((l) => l.parentId === s.linkedId && l.verified);
        stu = link ? state.students.find((x) => x.id === link.studentId) : undefined;
      }
      return {
        unrestricted: false,
        programIds: stu?.programId ? [stu.programId] : [],
        departmentIds: stu?.departmentId ? [stu.departmentId] : [],
        role: s.role,
      };
    }
    return { unrestricted: false, programIds: [], departmentIds: [], role: s.role };
  };

  const isModuleEnabled = (moduleId: PlatformModuleId): boolean => {
    if (moduleId === 'dashboard') return true;
    const s = state.session;
    if (!s) return false;
    if (s.role === 'sysadmin') return true;
    if (s.role === 'principal' && moduleId === 'students') return false;
    const col = activeCollege;
    if (!col) return true;
    if (Array.isArray(col.enabledModules) && !col.enabledModules.includes(moduleId)) {
      return false;
    }
    const roleList =
      col.roleModules?.[s.role as CollegeRole] || platformState.defaultRoleModules[s.role as CollegeRole];
    if (Array.isArray(roleList)) {
      return roleList.includes(moduleId);
    }
    return true;
  };

  const can = (permission: string): boolean => {
    const s = state.session;
    if (!s) return false;
    if (s.role === 'sysadmin') return true;
    if (s.role === 'principal') {
      if (permission.startsWith('students') || permission === 'admissions.manage') return false;
      return true;
    }
    if (s.role === 'chairman') return true;
    if (Array.isArray(s.permissions) && s.permissions.includes('*')) return true;
    if (Array.isArray(s.permissions) && s.permissions.includes(permission)) return true;

    const DEFAULT_PERMS: Record<UserRole, string[]> = {
      sysadmin: ['*'],
      principal: ['*'],
      chairman: ['*'],
      hod: [
        'dashboard.view', 'students.view', 'students.create', 'students.update',
        'teachers.view', 'teachers.manage',
        'courses.view', 'courses.create', 'timetable.view', 'timetable.manage',
        'attendance.view', 'attendance.manual', 'attendance.correct',
        'leaves.review', 'leaves.forward', 'leaves.decide', 'leaves.view',
        'my-leave.submit', 'my-leave.view',
        'reports.view', 'reports.print', 'notifications.view', 'ptm.view',
        'meetings.manage', 'committees.view', 'committees.manage', 'audit.view',
        'warnings.manage', 'promotions.manage', 'profile.change', 'password.change',
      ],
      deputy_chairman: [
        'dashboard.view', 'students.view', 'teachers.view', 'courses.view',
        'timetable.view', 'timetable.manage', 'attendance.view', 'attendance.manual',
        'leaves.review', 'leaves.forward', 'leaves.view', 'my-leave.submit', 'my-leave.view',
        'reports.view', 'reports.print', 'notifications.view', 'ptm.view', 'committees.view',
        'warnings.manage', 'promotions.manage', 'fines.view', 'profile.change', 'password.change',
      ],
      deputy_hod: [
        'dashboard.view', 'students.view', 'teachers.view', 'courses.view',
        'timetable.view', 'timetable.manage', 'attendance.view', 'attendance.manual',
        'leaves.review', 'leaves.forward', 'leaves.view', 'my-leave.submit', 'my-leave.view',
        'reports.view', 'reports.print', 'notifications.view', 'ptm.view', 'committees.view',
        'warnings.manage', 'promotions.manage', 'fines.view', 'profile.change', 'password.change',
      ],
      accountant_morning: [
        'dashboard.view', 'fines.view', 'fines.collect', 'fines.manage',
        'leaves.view', 'my-leave.submit', 'my-leave.view',
        'reports.view', 'reports.print', 'attendance.view', 'notifications.view',
        'sharedfiles.view', 'profile.change', 'password.change',
      ],
      accountant_2nd_shift: [
        'dashboard.view', 'fines.view', 'fines.collect', 'fines.manage',
        'leaves.view', 'my-leave.submit', 'my-leave.view',
        'reports.view', 'reports.print', 'attendance.view', 'notifications.view',
        'sharedfiles.view', 'profile.change', 'password.change',
      ],
      hostel_accountant: [
        'dashboard.view', 'fines.view', 'fines.collect', 'fines.manage',
        'leaves.view', 'my-leave.submit', 'my-leave.view',
        'reports.view', 'reports.print', 'attendance.view', 'notifications.view',
        'sharedfiles.view', 'profile.change', 'password.change',
      ],
      superintendent: [
        'dashboard.view', 'students.view', 'teachers.view', 'timetable.view',
        'attendance.view', 'leaves.view', 'leaves.review', 'my-leave.submit', 'my-leave.view',
        'exit-records.manage', 'fines.view', 'warnings.manage', 'reports.view', 'reports.print',
        'notifications.view', 'sharedfiles.view', 'profile.change', 'password.change',
      ],
      ims_incharge: [
        'dashboard.view', 'students.view', 'teachers.view', 'courses.view',
        'timetable.view', 'attendance.view', 'attendance.manual', 'committees.view',
        'leaves.view', 'leaves.review', 'leaves.decide', 'my-leave.submit', 'my-leave.view',
        'promotions.manage', 'import.manage', 'reports.view', 'reports.print',
        'audit.view', 'notifications.view', 'sharedfiles.view', 'profile.change', 'password.change',
      ],
      teacher: [
        'dashboard.view', 'my-classes.view', 'my-timetable.view', 'attendance.mark',
        'attendance.view', 'attendance.manual', 'attendance.correct', 'qr.start',
        'leaves.review', 'leaves.forward', 'leaves.view', 'my-leave.submit',
        'my-leave.view', 'students.view.assigned', 'academics.manage.assigned',
        'notifications.view', 'profile.change', 'password.change', 'courses.create',
        'ptm.view', 'assignments.manage', 'assignments.view', 'substitution.request',
        'substitution.respond',
      ],
      coordinator: [
        'dashboard.view', 'committees.manage', 'committees.view', 'committees.print',
        'meetings.manage', 'parent-meetings.manage', 'notifications.view',
        'leaves.view', 'my-leave.submit', 'my-leave.view',
        'profile.change', 'password.change', 'ptm.view', 'assignments.view', 'sharedfiles.view',
      ],
      clerk: [
        'dashboard.view', 'students.view', 'students.create', 'students.update',
        'students.delete', 'admissions.manage', 'registrations.manage',
        'promotions.manage', 'timetable.view', 'timetable.manage', 'attendance.view',
        'attendance.manual', 'reports.view', 'reports.print', 'import.manage',
        'leaves.view', 'my-leave.submit', 'my-leave.view',
        'notifications.view', 'exit-records.manage', 'courses.create', 'profile.change',
        'password.change', 'assignments.view', 'sharedfiles.view',
      ],
      assistant: [
        'dashboard.view', 'students.view', 'students.create', 'students.update',
        'promotions.manage', 'import.manage', 'admissions.manage', 'registrations.manage',
        'courses.view', 'timetable.view', 'attendance.view', 'notifications.view',
        'leaves.view', 'my-leave.submit', 'my-leave.view',
        'reports.view', 'fines.view', 'fines.collect', 'fines.manage',
        'profile.change', 'password.change', 'assignments.view',
      ],
      shop_assistant: [
        'dashboard.view', 'students.view', 'courses.view', 'timetable.view',
        'attendance.view', 'assignments.view', 'sharedfiles.view', 'reports.view',
        'leaves.view', 'my-leave.submit', 'my-leave.view',
        'notifications.view', 'profile.change', 'password.change',
      ],
      student: [
        'dashboard.view', 'profile.view.own', 'my-attendance.view', 'my-timetable.view',
        'my-leave.submit', 'my-leave.view', 'my-academics.view', 'qr.scan',
        'notifications.view', 'my-warnings.view', 'fines.view.own',
        'profile.change', 'password.change',
        'assignments.submit', 'assignments.view',
      ],
      parent: [
        'dashboard.view', 'child.view', 'child.attendance.view', 'child.leave.view',
        'child.timetable.view', 'child.academics.view', 'notifications.view',
        'parent-meeting.view', 'fines.view.own', 'profile.change', 'password.change',
      ],
    };

    const perms = DEFAULT_PERMS[s.role] || [];
    if (s.role === 'teacher' && (permission === 'fines.view' || permission === 'fines.review')) return true;
    return perms.includes('*') || perms.includes(permission);
  };

  const login = (emailOrCnic: string, pwd: string, rememberMe: boolean = false): UserSession => {
    const rawInput = (emailOrCnic || '').trim();
    const cleanId = rawInput.toLowerCase();
    const cleanNum = rawInput.replace(/\D/g, '');
    const cleanPwd = (pwd || '').trim();

    // Map of common role aliases/nicknames
    const roleAliases: Record<string, UserRole> = {
      principal: 'principal',
      chairman: 'chairman',
      hod: 'hod',
      deputy_chairman: 'deputy_chairman',
      deputy_hod: 'deputy_hod',
      coordinator: 'coordinator',
      coord: 'coordinator',
      clerk: 'clerk',
      accountant_morning: 'accountant_morning',
      accountant_2nd_shift: 'accountant_2nd_shift',
      hostel_accountant: 'hostel_accountant',
      superintendent: 'superintendent',
      ims_incharge: 'ims_incharge',
      assistant: 'assistant',
      shop_assistant: 'shop_assistant',
      teacher: 'teacher',
      student: 'student',
      parent: 'parent',
    };

    // Check platform directory first so multi-college staff & principals work seamlessly
    const dirMatch = platformState.directory.find(
      (d) => d.email.toLowerCase() === cleanId
    );
    const targetCollegeId =
      dirMatch?.role === 'sysadmin'
        ? ''
        : dirMatch?.collegeId || state.settings?.collegeId || DEFAULT_COLLEGE_ID;

    const targetCollegeState =
      targetCollegeId && targetCollegeId !== (state.settings?.collegeId || DEFAULT_COLLEGE_ID)
        ? loadERPState(targetCollegeId)
        : state;

    // Merge default accounts with custom accounts in target college state
    const allAccounts = [
      ...(targetCollegeId === DEFAULT_COLLEGE_ID || !targetCollegeId ? DEFAULT_ACCOUNTS : []),
      ...targetCollegeState.accounts,
    ].filter((a) => !(a.role === 'sysadmin' && a.email.toLowerCase() !== BOOTSTRAP_OWNER_EMAIL.toLowerCase()));

    const acc = allAccounts.find((a) => {
      if (!a) return false;
      const aEmail = (a.email || '').toLowerCase();
      const aPrefix = aEmail.split('@')[0];
      const aCnicNum = (a.cnic || '').replace(/\D/g, '');

      if (aEmail === cleanId) return true;
      if (aPrefix === cleanId && a.role !== 'sysadmin') return true;
      if (roleAliases[cleanId] && a.role === roleAliases[cleanId]) return true;

      const inputPrefix = cleanId.split('@')[0];
      if (roleAliases[inputPrefix] && a.role === roleAliases[inputPrefix]) return true;

      const basePrefix = inputPrefix.split('.')[0];
      if (roleAliases[basePrefix] && a.role === roleAliases[basePrefix]) return true;
      if (a.role === basePrefix && a.role !== 'sysadmin') return true;

      if (a.role === 'student') {
        const stu = a.linkedId
          ? targetCollegeState.students.find((s) => s.id === a.linkedId)
          : targetCollegeState.students.find((s) => s.email?.toLowerCase() === aEmail);
        if (stu) {
          if (stu.classNumber && stu.classNumber.toLowerCase() === cleanId) return true;
          if (stu.registrationNumber && stu.registrationNumber.toLowerCase() === cleanId) return true;
          if (stu.admissionNumber && stu.admissionNumber.toLowerCase() === cleanId) return true;
          if (cleanNum && cleanNum.length >= 7 && stu.cnic.replace(/\D/g, '').includes(cleanNum)) return true;
        }
      }

      if (a.role === 'teacher') {
        const tch = a.linkedId
          ? targetCollegeState.teachers.find((t) => t.id === a.linkedId)
          : targetCollegeState.teachers.find((t) => t.email?.toLowerCase() === aEmail);
        if (tch && tch.employeeCode && tch.employeeCode.toLowerCase() === cleanId) return true;
      }

      if (cleanNum.length >= 11 && aCnicNum && aCnicNum === cleanNum) return true;

      return false;
    });

    if (!acc) {
      throw new Error(`Account not found for "${rawInput}". Please use Continue with Google or Quick Role Access.`);
    }

    const isPasswordValid =
      cleanPwd === 'password' ||
      acc.password === pwd ||
      acc.password === cleanPwd ||
      !acc.password;

    if (!isPasswordValid) {
      throw new Error('Invalid password. Default quick-access password is: password');
    }

    if (acc.status === 'Pending') {
      throw new Error('Your registration request is pending Principal / Chairman approval.');
    }
    if (acc.status === 'Rejected') {
      throw new Error(`Your account registration was rejected: ${acc.rejectionReason || 'Contact college admin.'}`);
    }
    if (acc.status === 'Inactive' || acc.status === 'Suspended') {
      throw new Error('This account has been deactivated. Please contact your institution head.');
    }

    const resolvedCollegeId =
      acc.role === 'sysadmin' ? '' : acc.collegeId || targetCollegeId || DEFAULT_COLLEGE_ID;
    const resolvedCollege = resolvedCollegeId
      ? platformState.colleges.find((c) => c.id === resolvedCollegeId)
      : null;

    if (acc.role !== 'sysadmin' && resolvedCollege && resolvedCollege.status !== 'Approved') {
      throw new Error(
        `${resolvedCollege.name} is currently ${resolvedCollege.status}. Contact Platform Sysadmin for activation.`
      );
    }

    const linkedTeacher = acc.role === 'teacher' && acc.linkedId
      ? targetCollegeState.teachers.find((t) => t.id === acc.linkedId)
      : null;

    const session: UserSession = {
      userId: acc.id,
      email: acc.email,
      role: acc.role,
      displayName: acc.displayName,
      collegeId: resolvedCollegeId || undefined,
      collegeName: resolvedCollege?.name || targetCollegeState.settings.collegeName,
      linkedId: acc.linkedId,
      photoDataUrl: acc.photoDataUrl,
      programId: dirMatch?.programId ?? acc.programId,
      departmentId: dirMatch?.departmentId ?? acc.departmentId,
      designation: dirMatch?.designation || acc.designation || linkedTeacher?.designation || getRoleDefaultDesignation(acc.role),
      permissions: acc.permissions,
      loggedInAt: nowIso(),
      deviceFingerprint: getDeviceFingerprint(),
      authProvider: 'local',
    };

    try {
      localStorage.setItem('gct_active_user', JSON.stringify(session));
      if (rememberMe) {
        localStorage.setItem(REMEMBER_KEY, JSON.stringify(session));
      } else {
        localStorage.removeItem(REMEMBER_KEY);
      }
    } catch (e) {}

    setState(() => {
      const updated = { ...targetCollegeState, session };
      saveERPState(updated, resolvedCollegeId || DEFAULT_COLLEGE_ID);
      return updated;
    });

    audit('auth.login', 'auth', session.userId, null, { role: session.role, email: session.email });
    addToast(`Welcome back, ${session.displayName}!`, 'success');
    return session;
  };

  const logout = () => {
    if (state.session) {
      audit('auth.logout', 'auth', state.session.userId);
    }
    try {
      localStorage.removeItem('gct_active_user');
      localStorage.removeItem(REMEMBER_KEY);
    } catch (e) {}
    setPendingGoogleUser(null);
    setAuthStatusNotice(null);
    signOut(auth).catch(() => {});
    setState((prev) => {
      const updated = { ...prev, session: null };
      saveERPState(updated, prev.settings?.collegeId || DEFAULT_COLLEGE_ID);
      return updated;
    });
    addToast('You have been signed out successfully.', 'info');
  };

  const updateProfile = (patch: Partial<UserSession>) => {
    if (!state.session) return;
    const updated: UserSession = { ...state.session, ...patch };
    setState((prev) => ({
      ...prev,
      session: updated,
      accounts: prev.accounts.map((a) =>
        a.id === updated.userId
          ? { ...a, displayName: updated.displayName, photoDataUrl: updated.photoDataUrl }
          : a
      ),
      teachers:
        updated.role === 'teacher' && updated.linkedId
          ? prev.teachers.map((t) =>
              t.id === updated.linkedId
                ? { ...t, name: updated.displayName, photoDataUrl: updated.photoDataUrl }
                : t
            )
          : prev.teachers,
      students:
        updated.role === 'student' && updated.linkedId
          ? prev.students.map((st) =>
              st.id === updated.linkedId
                ? { ...st, name: updated.displayName, photoDataUrl: updated.photoDataUrl }
                : st
            )
          : prev.students,
    }));

    try {
      localStorage.setItem('gct_active_user', JSON.stringify(updated));
      if (localStorage.getItem(REMEMBER_KEY)) {
        localStorage.setItem(REMEMBER_KEY, JSON.stringify(updated));
      }
    } catch (e) {}

    if (auth.currentUser) {
      const firestorePatch: Record<string, unknown> = {
        displayName: updated.displayName,
        updatedAt: serverTimestamp(),
      };
      if (isHttpImageUrl(updated.photoDataUrl) && (updated.photoDataUrl?.length || 0) <= 500) {
        firestorePatch.photoUrl = updated.photoDataUrl?.trim();
      }
      updateDoc(doc(db, 'users', auth.currentUser.uid), firestorePatch).catch((err) => {
        handleFirestoreError(err, OperationType.UPDATE, `users/${auth.currentUser?.uid}`);
      });
    }

    audit('profile.update', 'user', updated.userId, null, {
      displayName: updated.displayName,
      photoUpdated: patch.photoDataUrl !== undefined,
    });
    addToast('Profile updated successfully', 'success');
  };

  const changePassword = (oldPwd: string, newPwd: string) => {
    if (!state.session) throw new Error('Not logged in');
    if (!newPwd || newPwd.length < 6) throw new Error('New password must be at least 6 characters.');

    const allAccounts = [...DEFAULT_ACCOUNTS, ...state.accounts];
    const userAcc = allAccounts.find((a) => a.id === state.session?.userId || a.email.toLowerCase() === state.session?.email.toLowerCase());

    if (userAcc && userAcc.password !== oldPwd) {
      throw new Error('Current password is not correct.');
    }

    setState((prev) => {
      const existingIdx = prev.accounts.findIndex((a) => a.email.toLowerCase() === state.session?.email.toLowerCase());
      if (existingIdx >= 0) {
        const accs = [...prev.accounts];
        accs[existingIdx] = { ...accs[existingIdx], password: newPwd };
        return { ...prev, accounts: accs };
      }
      const newAcc: Account = {
        id: uid('acc'),
        email: state.session!.email,
        password: newPwd,
        role: state.session!.role,
        collegeId: state.session!.collegeId,
        displayName: state.session!.displayName,
        status: 'Approved',
        linkedId: state.session!.linkedId,
        createdAt: nowIso(),
      };
      return { ...prev, accounts: [...prev.accounts, newAcc] };
    });

    audit('password.change', 'auth', state.session.userId);
    addToast('Password changed successfully', 'success');
  };

  const updateSettings = (patch: Partial<ERPState['settings']>) => {
    setState((prev) => ({
      ...prev,
      settings: { ...prev.settings, ...patch },
    }));
    audit('settings.update', 'settings', 'singleton', null, patch);
    addToast('Settings updated successfully', 'success');
  };

  // Student CRUD
  const createStudent = (data: Omit<Student, 'id' | 'createdAt'>): Student => {
    const studentId = uid('stu');
    const collegeId = state.settings?.collegeId || DEFAULT_COLLEGE_ID;
    const newStudent: Student = {
      ...data,
      id: studentId,
      cnic: data.cnic.replace(/\D/g, ''),
      email: data.email.trim().toLowerCase(),
      createdAt: nowIso(),
    };

    const autoAccount: Account = {
      id: uid('acc'),
      email: newStudent.email,
      password: newStudent.studentMobile || 'password123',
      role: 'student',
      collegeId,
      displayName: newStudent.name,
      status: 'Approved',
      linkedId: studentId,
      cnic: newStudent.cnic,
      programId: newStudent.programId,
      departmentId: newStudent.departmentId,
      autoCreated: true,
      createdAt: nowIso(),
    };

    setState((prev) => ({
      ...prev,
      students: [...prev.students, newStudent],
      accounts: [...prev.accounts, autoAccount],
    }));

    if (newStudent.email) {
      upsertPlatformUser({
        email: newStudent.email,
        displayName: newStudent.name,
        role: 'student',
        collegeId,
        programId: newStudent.programId,
        departmentId: newStudent.departmentId,
        linkedId: studentId,
        designation: 'Student',
        status: 'Approved',
      });
    }

    syncStudentIndexToFirestore(collegeId, newStudent, stateRef.current).catch(() => {});

    audit('student.create', 'students', studentId, null, newStudent);
    addToast(`Student ${newStudent.name} admitted successfully`, 'success');
    return newStudent;
  };

  const updateStudent = (id: string, data: Partial<Student>) => {
    const existingStu = state.students.find((s) => s.id === id);
    const nextStu = existingStu ? { ...existingStu, ...data, updatedAt: nowIso() } : null;
    setState((prev) => ({
      ...prev,
      students: prev.students.map((s) => (s.id === id ? { ...s, ...data, updatedAt: nowIso() } : s)),
    }));
    if (nextStu) {
      const collegeId = state.session?.collegeId || state.settings?.collegeId || DEFAULT_COLLEGE_ID;
      syncStudentIndexToFirestore(collegeId, nextStu, stateRef.current).catch(() => {});
    }
    audit('student.update', 'students', id, null, data);
    addToast('Student record updated', 'success');
  };

  const deleteStudent = (id: string) => {
    const existingStu = state.students.find((s) => s.id === id);
    setState((prev) => ({
      ...prev,
      students: prev.students.filter((s) => s.id !== id),
      accounts: prev.accounts.filter((a) => !(a.role === 'student' && a.linkedId === id)),
      parentLinks: prev.parentLinks.filter((l) => l.studentId !== id),
    }));
    if (existingStu) {
      const collegeId = state.session?.collegeId || state.settings?.collegeId || DEFAULT_COLLEGE_ID;
      syncStudentIndexToFirestore(collegeId, existingStu, stateRef.current, 'Cancelled').catch(() => {});
    }
    audit('student.delete', 'students', id);
    addToast('Student deleted', 'info');
  };

  const promoteStudent = (
    studentId: string,
    toSemesterId: string,
    toSectionId: string,
    remarks: string = ''
  ) => {
    const stu = state.students.find((s) => s.id === studentId);
    if (!stu) throw new Error('Student not found');

    const historyEntry = {
      id: uid('hist'),
      studentId,
      semesterId: stu.currentSemesterId,
      sectionId: stu.currentSectionId,
      endedAt: nowIso(),
    };

    const promoRecord = {
      id: uid('prom'),
      studentId,
      fromSemesterId: stu.currentSemesterId,
      toSemesterId,
      fromSectionId: stu.currentSectionId,
      toSectionId,
      promotedBy: state.session?.userId || 'system',
      promotedAt: nowIso(),
      remarks,
    };

    setState((prev) => ({
      ...prev,
      students: prev.students.map((s) =>
        s.id === studentId ? { ...s, currentSemesterId: toSemesterId, currentSectionId: toSectionId } : s
      ),
      semesterHistory: [...prev.semesterHistory, historyEntry],
      promotions: [...prev.promotions, promoRecord],
    }));

    const fromSem = state.semesters.find((s) => s.id === stu.currentSemesterId);
    const toSem = state.semesters.find((s) => s.id === toSemesterId);

    pushNotification({
      recipientId: studentId,
      recipientRole: 'student',
      title: 'Semester Academic Promotion Approved',
      message: `Congratulations ${stu.name}! You have been officially advanced from ${fromSem?.name || 'Previous Term'} to ${toSem?.name || 'Next Term'}.`,
      type: 'success',
      relatedRoute: '#/app/dashboard',
    });

    const promotedStu: Student = { ...stu, currentSemesterId: toSemesterId, currentSectionId: toSectionId };
    syncStudentIndexToFirestore(
      state.session?.collegeId || state.settings?.collegeId || DEFAULT_COLLEGE_ID,
      promotedStu,
      stateRef.current
    ).catch(() => {});

    audit('student.promote', 'promotions', studentId, null, promoRecord);
    playNotificationTone('success');
    addToast(`Student ${stu.name} promoted successfully`, 'success');
  };

  const strikeOffStudent = (studentId: string, reason: string) => {
    const stu = state.students.find((s) => s.id === studentId);
    if (!stu) throw new Error('Student record not found');

    setState((prev) => ({
      ...prev,
      students: prev.students.map((s) =>
        s.id === studentId ? { ...s, status: 'StruckOff', updatedAt: nowIso() } : s
      ),
    }));

    const parentAccount = state.accounts.find(
      (a) => a.role === 'parent' && (a.linkedId === studentId || a.linkedId === stu.id)
    );

    pushNotification({
      recipientId: studentId,
      recipientRole: 'student',
      title: 'CRITICAL: Struck Off from College Rolls',
      message: `You have been officially struck off from college rolls. Reason: ${reason}. Please contact Chairman Office immediately.`,
      type: 'error',
      relatedRoute: '#/app/dashboard',
    });

    pushNotification({
      recipientId: parentAccount?.id || studentId,
      recipientRole: 'parent',
      title: `URGENT NOTICE: ${stu.name} Struck Off from College Rolls`,
      message: `Dear Parent/Guardian, your ward ${stu.name} (${stu.admissionNumber}) has been officially STRUCK OFF from college rolls due to: ${reason}. Please visit the Chairman Directorate immediately.`,
      type: 'error',
      relatedRoute: '#/app/dashboard',
    });

    syncStudentIndexToFirestore(
      state.session?.collegeId || state.settings?.collegeId || DEFAULT_COLLEGE_ID,
      stu,
      stateRef.current,
      'StruckOff'
    ).catch(() => {});

    audit('student.strikeOff', 'students', studentId, null, { reason });
    playNotificationTone('warning');
    addToast(`Student ${stu.name} has been struck off from rolls`, 'warn');
  };

  const reinstateStudent = (studentId: string, remarks: string = '') => {
    const stu = state.students.find((s) => s.id === studentId);
    if (!stu) throw new Error('Student record not found');

    setState((prev) => ({
      ...prev,
      students: prev.students.map((s) =>
        s.id === studentId ? { ...s, status: 'Active', updatedAt: nowIso() } : s
      ),
    }));

    const parentAccount = state.accounts.find(
      (a) => a.role === 'parent' && (a.linkedId === studentId || a.linkedId === stu.id)
    );

    pushNotification({
      recipientId: studentId,
      recipientRole: 'student',
      title: 'Admission Reinstated to Active Standing',
      message: remarks || 'Your academic status has been reinstated to Active standing by the Chairman.',
      type: 'success',
      relatedRoute: '#/app/dashboard',
    });

    pushNotification({
      recipientId: parentAccount?.id || studentId,
      recipientRole: 'parent',
      title: `Ward Reinstated: ${stu.name}`,
      message: `Notice to Parents: Your ward ${stu.name} has been reinstated to Active student rolls. ${remarks}`,
      type: 'success',
      relatedRoute: '#/app/dashboard',
    });

    syncStudentIndexToFirestore(
      state.session?.collegeId || state.settings?.collegeId || DEFAULT_COLLEGE_ID,
      stu,
      stateRef.current,
      'Active'
    ).catch(() => {});

    audit('student.reinstate', 'students', studentId, null, { remarks });
    playNotificationTone('success');
    addToast(`Student ${stu.name} reinstated to Active standing`, 'success');
  };

  const cancelStudentAdmission = (studentId: string, reason: string) => {
    const stu = state.students.find((s) => s.id === studentId);
    if (!stu) throw new Error('Student record not found');

    setState((prev) => ({
      ...prev,
      students: prev.students.map((s) =>
        s.id === studentId ? { ...s, status: 'Cancelled', updatedAt: nowIso() } : s
      ),
    }));

    const parentAccount = state.accounts.find(
      (a) => a.role === 'parent' && (a.linkedId === studentId || a.linkedId === stu.id)
    );

    pushNotification({
      recipientId: studentId,
      recipientRole: 'student',
      title: 'Official Admission Cancelled',
      message: `Your admission at GCT Peshawar has been cancelled. Order: ${reason}`,
      type: 'error',
      relatedRoute: '#/app/dashboard',
    });

    pushNotification({
      recipientId: parentAccount?.id || studentId,
      recipientRole: 'parent',
      title: `Official Admission Cancelled: ${stu.name}`,
      message: `Dear Parent/Guardian, admission for ${stu.name} (${stu.admissionNumber}) has been cancelled. Reason: ${reason}`,
      type: 'error',
      relatedRoute: '#/app/dashboard',
    });

    syncStudentIndexToFirestore(
      state.session?.collegeId || state.settings?.collegeId || DEFAULT_COLLEGE_ID,
      stu,
      stateRef.current,
      'Cancelled'
    ).catch(() => {});

    audit('student.cancelAdmission', 'students', studentId, null, { reason });
    playNotificationTone('warning');
    addToast(`Admission cancelled for ${stu.name}`, 'warn');
  };

  const requestAdmissionCancellation = (studentId: string, reason: string) => {
    const stu = state.students.find((s) => s.id === studentId);
    if (!stu) throw new Error('Student record not found');

    pushNotification({
      recipientRole: 'chairman',
      title: `Admission Cancellation Request: ${stu.name}`,
      message: `Student ${stu.name} (${stu.admissionNumber}) has submitted an admission cancellation request: "${reason}"`,
      type: 'warn',
      relatedRoute: '#/app/students',
    });

    pushNotification({
      recipientId: studentId,
      recipientRole: 'student',
      title: 'Admission Cancellation Request Submitted',
      message: 'Your formal cancellation request has been forwarded to the Chairman Directorate for review.',
      type: 'info',
      relatedRoute: '#/app/dashboard',
    });

    const parentAccount = state.accounts.find(
      (a) => a.role === 'parent' && (a.linkedId === studentId || a.linkedId === stu.id)
    );
    pushNotification({
      recipientId: parentAccount?.id || studentId,
      recipientRole: 'parent',
      title: `Cancellation Request Submitted by ${stu.name}`,
      message: `Your ward ${stu.name} submitted an admission cancellation request: "${reason}". The Directorate is reviewing it.`,
      type: 'warn',
      relatedRoute: '#/app/dashboard',
    });

    audit('student.requestCancellation', 'students', studentId, null, { reason });
    playNotificationTone('info');
    addToast('Admission cancellation request forwarded to Chairman', 'info');
  };

  // Teachers
  const createTeacher = (data: Omit<Teacher, 'id' | 'createdAt'>): Teacher => {
    const teacherId = uid('tch');
    const collegeId = state.settings?.collegeId || DEFAULT_COLLEGE_ID;
    const cleanEmail = data.email.trim().toLowerCase();
    const newTeacher: Teacher = { ...data, email: cleanEmail, id: teacherId, createdAt: nowIso() };
    const autoAccount: Account = {
      id: uid('acc'),
      email: cleanEmail,
      password: 'password',
      role: 'teacher',
      collegeId,
      displayName: newTeacher.name,
      designation: newTeacher.designation,
      status: 'Approved',
      linkedId: teacherId,
      programId: newTeacher.programId,
      departmentId: newTeacher.departmentId,
      createdAt: nowIso(),
    };

    setState((prev) => ({
      ...prev,
      teachers: [...prev.teachers, newTeacher],
      accounts: [...prev.accounts, autoAccount],
    }));

    if (cleanEmail) {
      upsertPlatformUser({
        email: cleanEmail,
        displayName: newTeacher.name,
        role: 'teacher',
        collegeId,
        programId: newTeacher.programId || null,
        departmentId: newTeacher.departmentId || null,
        linkedId: teacherId,
        designation: newTeacher.designation,
        status: 'Approved',
      });
    }

    audit('teacher.create', 'teachers', teacherId, null, newTeacher);
    addToast(`Teacher ${newTeacher.name} registered`, 'success');
    return newTeacher;
  };

  const updateTeacher = (id: string, data: Partial<Teacher>) => {
    setState((prev) => ({
      ...prev,
      teachers: prev.teachers.map((t) => (t.id === id ? { ...t, ...data } : t)),
    }));
    audit('teacher.update', 'teachers', id, null, data);
    addToast('Teacher details updated', 'success');
  };

  const deleteTeacher = (id: string) => {
    setState((prev) => ({
      ...prev,
      teachers: prev.teachers.filter((t) => t.id !== id),
      accounts: prev.accounts.filter((a) => !(a.role === 'teacher' && a.linkedId === id)),
    }));
    audit('teacher.delete', 'teachers', id);
    addToast('Teacher removed', 'info');
  };

  // Staff accounts with strict hierarchical governance
  const createStaffAccount = (data: Partial<Account>): Account => {
    const actor = state.session;
    const role = (data.role || 'assistant') as UserRole;
    const cleanEmail = data.email!.trim().toLowerCase();

    if (role === 'sysadmin' && cleanEmail !== BOOTSTRAP_OWNER_EMAIL.toLowerCase()) {
      throw new Error(`Only ${BOOTSTRAP_OWNER_EMAIL} can be Platform Super Admin.`);
    }
    if (actor?.role === 'principal' && !PRINCIPAL_MANAGED_ROLES.includes(role as CollegeRole)) {
      throw new Error(
        `Principal creates college-tier roles only (Chairman, HOD, Deputy Chairman/HOD, Clerk, Accountants, Superintendent, IMS Incharge). Department staff are managed by Chairman/HOD.`
      );
    }
    if ((actor?.role === 'chairman' || actor?.role === 'hod') && !DEPT_HEAD_STAFF_ROLES.includes(role as CollegeRole)) {
      throw new Error(
        `Chairman / HOD can only add department staff (Coordinator, Assistant, Shop Assistant, Teacher).`
      );
    }

    const accountId = uid('acc');
    const collegeId = role === 'sysadmin' ? '' : data.collegeId || state.settings?.collegeId || DEFAULT_COLLEGE_ID;
    const enforcedProgramId =
      actor?.role === 'chairman' || actor?.role === 'hod'
        ? actor.programId || data.programId || null
        : role === 'principal' || role === 'sysadmin'
        ? null
        : data.programId || null;
    const enforcedDepartmentId =
      actor?.role === 'chairman' || actor?.role === 'hod'
        ? actor.departmentId || data.departmentId || null
        : role === 'principal' || role === 'sysadmin'
        ? null
        : data.departmentId || null;

    let linkedTeacherId: string | null = data.linkedId || null;
    let newTeacherRecord: Teacher | null = null;
    if (role === 'teacher' && !linkedTeacherId) {
      const existingTeacher = state.teachers.find((t) => t.email.toLowerCase() === cleanEmail);
      if (existingTeacher) {
        linkedTeacherId = existingTeacher.id;
      } else {
        linkedTeacherId = uid('tch');
        newTeacherRecord = {
          id: linkedTeacherId,
          employeeCode: `EMP-${Math.floor(1000 + Math.random() * 9000)}`,
          name: data.displayName || 'Faculty Member',
          email: cleanEmail,
          designation: data.designation || getRoleDefaultDesignation('teacher'),
          programId: enforcedProgramId,
          departmentId: enforcedDepartmentId,
          active: true,
          createdAt: nowIso(),
        };
      }
    }

    const newAcc: Account = {
      id: accountId,
      email: cleanEmail,
      password: data.password || 'gct_123456',
      role,
      collegeId: collegeId || undefined,
      displayName: data.displayName || 'Staff Member',
      designation: data.designation || getRoleDefaultDesignation(role),
      status: 'Approved',
      programId: enforcedProgramId,
      departmentId: enforcedDepartmentId,
      linkedId: linkedTeacherId,
      permissions: data.permissions || null,
      createdAt: nowIso(),
    };

    setState((prev) => ({
      ...prev,
      accounts: [...prev.accounts, newAcc],
      teachers: newTeacherRecord ? [...prev.teachers, newTeacherRecord] : prev.teachers,
    }));

    upsertPlatformUser({
      email: cleanEmail,
      displayName: newAcc.displayName,
      role,
      collegeId,
      programId: newAcc.programId || null,
      departmentId: newAcc.departmentId || null,
      linkedId: newAcc.linkedId || null,
      designation: newAcc.designation,
      status: 'Approved',
    });

    audit('staff.create', 'accounts', accountId, null, newAcc);
    addToast(`Staff account for ${newAcc.displayName} created & linked for Google Sign-In`, 'success');
    return newAcc;
  };

  const updateStaffAccount = (id: string, patch: Partial<Account>) => {
    const actor = state.session;
    const targetAcc = state.accounts.find((a) => a.id === id);
    const nextRole = (patch.role || targetAcc?.role || 'assistant') as UserRole;

    if (actor?.role === 'principal' && !PRINCIPAL_MANAGED_ROLES.includes(nextRole as CollegeRole)) {
      throw new Error('Principal can only manage college-tier staff roles.');
    }
    if ((actor?.role === 'chairman' || actor?.role === 'hod') && !DEPT_HEAD_STAFF_ROLES.includes(nextRole as CollegeRole)) {
      throw new Error('Chairman / HOD can only manage department staff roles.');
    }

    const safePatch: Partial<Account> = {
      ...patch,
      programId:
        actor?.role === 'chairman' || actor?.role === 'hod'
          ? actor.programId || patch.programId || targetAcc?.programId || null
          : nextRole === 'principal' || nextRole === 'sysadmin'
          ? null
          : patch.programId,
      departmentId:
        actor?.role === 'chairman' || actor?.role === 'hod'
          ? actor.departmentId || patch.departmentId || targetAcc?.departmentId || null
          : nextRole === 'principal' || nextRole === 'sysadmin'
          ? null
          : patch.departmentId,
    };

    let updatedAcc: Account | null = null;
    setState((prev) => ({
      ...prev,
      accounts: prev.accounts.map((a) => {
        if (a.id !== id) return a;
        updatedAcc = { ...a, ...safePatch };
        return updatedAcc;
      }),
    }));
    if (updatedAcc) {
      const u = updatedAcc as Account;
      upsertPlatformUser({
        email: u.email,
        displayName: u.displayName,
        role: u.role,
        collegeId: u.role === 'sysadmin' ? '' : u.collegeId || state.settings?.collegeId || DEFAULT_COLLEGE_ID,
        programId: u.programId || null,
        departmentId: u.departmentId || null,
        linkedId: u.linkedId || null,
        designation: u.designation || getRoleDefaultDesignation(u.role),
        status: u.status === 'Inactive' ? 'Suspended' : (u.status as any),
      });
    }
    audit('staff.update', 'accounts', id, null, safePatch);
    addToast('Staff account updated', 'success');
  };

  const deleteStaffAccount = (id: string) => {
    setState((prev) => ({
      ...prev,
      accounts: prev.accounts.filter((a) => a.id !== id),
    }));
    audit('staff.delete', 'accounts', id);
    addToast('Staff account removed', 'info');
  };

  const deactivateStaffAccount = (id: string) => {
    setState((prev) => ({
      ...prev,
      accounts: prev.accounts.map((a) =>
        a.id === id ? { ...a, status: a.status === 'Inactive' ? 'Approved' : 'Inactive' } : a
      ),
    }));
    audit('staff.toggleStatus', 'accounts', id);
    addToast('Staff account status toggled', 'success');
  };

  const approveRegistration = (accountId: string, linkedIdOverride?: string) => {
    const acc = state.accounts.find((a) => a.id === accountId);
    if (!acc) throw new Error('Account request not found');

    const actor = state.session;
    if (actor?.role === 'principal' && !PRINCIPAL_MANAGED_ROLES.includes(acc.role as CollegeRole)) {
      throw new Error('Department-tier requests (Coordinator, Assistant, Shop Assistant, Teacher, Student, Parent) are approved by the Department Chairman / HOD.');
    }
    if (actor?.role === 'chairman' || actor?.role === 'hod') {
      if (!DEPT_HEAD_APPROVABLE_ROLES.includes(acc.role as CollegeRole)) {
        throw new Error('College executive/office roles are approved by the Principal.');
      }
      if (actor.departmentId && acc.departmentId && acc.departmentId !== actor.departmentId) {
        throw new Error('You can only approve requests belonging to your own department.');
      }
    }

    const linkedId = linkedIdOverride || acc.requestedLinkedId || acc.linkedId || null;
    const collegeId = acc.collegeId || state.settings?.collegeId || DEFAULT_COLLEGE_ID;

    setState((prev) => ({
      ...prev,
      accounts: prev.accounts.map((a) =>
        a.id === accountId
          ? {
              ...a,
              status: 'Approved',
              linkedId,
              approvedAt: nowIso(),
              approvedBy: state.session?.userId,
            }
          : a
      ),
    }));

    upsertPlatformUser({
      uid: acc.id.length > 10 && !acc.id.startsWith('acc_') ? acc.id : undefined,
      email: acc.email,
      displayName: acc.displayName,
      role: acc.role,
      collegeId: acc.role === 'sysadmin' ? '' : collegeId,
      programId: acc.programId || null,
      departmentId: acc.departmentId || null,
      linkedId,
      designation: acc.designation || getRoleDefaultDesignation(acc.role),
      status: 'Approved',
    });

    pushNotification({
      recipientId: accountId,
      recipientRole: acc.role,
      title: 'Registration Approved',
      message: 'Your account registration has been approved. You can now access all portal features.',
      type: 'success',
    });

    audit('registration.approve', 'accounts', accountId);
    addToast(`Account for ${acc.displayName} approved & directory synced`, 'success');
  };

  const rejectRegistration = (accountId: string, reason?: string) => {
    const acc = state.accounts.find((a) => a.id === accountId);
    if (acc) {
      const actor = state.session;
      if (actor?.role === 'principal' && !PRINCIPAL_MANAGED_ROLES.includes(acc.role as CollegeRole)) {
        throw new Error('Department-tier requests are handled by the Department Chairman / HOD.');
      }
      if (actor?.role === 'chairman' || actor?.role === 'hod') {
        if (!DEPT_HEAD_APPROVABLE_ROLES.includes(acc.role as CollegeRole)) {
          throw new Error('College executive/office roles are handled by the Principal.');
        }
        if (actor.departmentId && acc.departmentId && acc.departmentId !== actor.departmentId) {
          throw new Error('You can only reject requests belonging to your own department.');
        }
      }
    }
    setState((prev) => ({
      ...prev,
      accounts: prev.accounts.map((a) =>
        a.id === accountId ? { ...a, status: 'Rejected', rejectionReason: reason || 'Not eligible' } : a
      ),
    }));
    if (acc) {
      upsertPlatformUser({
        email: acc.email,
        displayName: acc.displayName,
        role: acc.role,
        collegeId: acc.collegeId || state.settings?.collegeId || DEFAULT_COLLEGE_ID,
        programId: acc.programId || null,
        departmentId: acc.departmentId || null,
        status: 'Rejected',
      });
    }
    audit('registration.reject', 'accounts', accountId, null, { reason });
    addToast('Account request rejected', 'info');
  };

  const registerAccount = (data: Partial<Account>): Account => {
    const cleanEmail = data.email?.trim().toLowerCase();
    const existing = [...DEFAULT_ACCOUNTS, ...state.accounts].find(
      (a) => a.email.toLowerCase() === cleanEmail
    );
    if (existing) throw new Error('An account with this email already exists.');

    const desiredRole = (data.role && data.role !== 'sysadmin' && data.role !== 'principal' ? data.role : 'student') as CollegeRole;

    const newAcc: Account = {
      id: uid('acc'),
      email: cleanEmail || '',
      password: data.password || 'password123',
      role: desiredRole,
      displayName: data.displayName || 'New User',
      designation: getRoleDefaultDesignation(desiredRole),
      status: 'Pending',
      cnic: data.cnic ? data.cnic.replace(/\D/g, '') : null,
      dob: data.dob || null,
      programId: data.programId || null,
      departmentId: data.departmentId || null,
      createdAt: nowIso(),
    };

    setState((prev) => ({
      ...prev,
      accounts: [...prev.accounts, newAcc],
    }));

    const isPrincipalTier = PRINCIPAL_MANAGED_ROLES.includes(desiredRole);
    pushNotification({
      recipientRole: isPrincipalTier ? 'principal' : 'chairman',
      title: 'New Account Registration',
      message: `${newAcc.displayName} (${getRoleDefaultDesignation(desiredRole)}) submitted a registration request.`,
      type: 'warn',
      relatedRoute: '#/app/registrations-admin',
      programId: newAcc.programId || null,
      departmentId: newAcc.departmentId || null,
    });

    audit('registration.submit', 'accounts', newAcc.id, null, newAcc);
    addToast('Registration submitted! Await administrative approval.', 'success');
    return newAcc;
  };

  // Program & Department & Courses
  const createProgram = (data: Omit<Program, 'id' | 'createdAt'>): Program => {
    const prog: Program = { ...data, id: uid('prog'), createdAt: nowIso() };
    const totalSems = Math.max(1, Math.min(16, Number(data.totalSemesters) || 1));
    const sectionNames = ['A', 'B', 'C', 'D', 'E'];
    const generatedSemesters: Semester[] = [];
    const generatedSections: Section[] = [];

    for (let num = 1; num <= totalSems; num++) {
      const semId = uid('sem');
      generatedSemesters.push({
        id: semId,
        number: num,
        name: `Semester ${num}`,
        programId: prog.id,
      });
      sectionNames.forEach((secName) => {
        generatedSections.push({
          id: uid('sec'),
          name: secName,
          semesterId: semId,
          programId: prog.id,
        });
      });
    }

    setState((prev) => ({
      ...prev,
      programs: [...prev.programs, prog],
      semesters: [...prev.semesters, ...generatedSemesters],
      sections: [...prev.sections, ...generatedSections],
    }));
    audit('program.create', 'programs', prog.id, null, prog);
    addToast(
      `Program ${prog.code} created with ${generatedSemesters.length} semesters & Sections A–E`,
      'success'
    );
    return prog;
  };

  const updateProgram = (id: string, data: Partial<Program>) => {
    setState((prev) => {
      const target = prev.programs.find((p) => p.id === id);
      if (!target) return prev;
      const updatedProg = { ...target, ...data };
      const existingSems = prev.semesters.filter((s) => s.programId === id);
      const maxExisting = existingSems.reduce((max, s) => Math.max(max, s.number), 0);
      const targetTotal = Math.max(1, Math.min(16, Number(updatedProg.totalSemesters) || maxExisting || 1));
      const newSems: Semester[] = [];
      const newSecs: Section[] = [];
      const sectionNames = ['A', 'B', 'C', 'D', 'E'];

      for (let num = 1; num <= targetTotal; num++) {
        if (!existingSems.some((s) => s.number === num)) {
          const semId = uid('sem');
          newSems.push({
            id: semId,
            number: num,
            name: `Semester ${num}`,
            programId: id,
          });
          sectionNames.forEach((secName) => {
            newSecs.push({
              id: uid('sec'),
              name: secName,
              semesterId: semId,
              programId: id,
            });
          });
        }
      }

      return {
        ...prev,
        programs: prev.programs.map((p) => (p.id === id ? updatedProg : p)),
        semesters: newSems.length > 0 ? [...prev.semesters, ...newSems] : prev.semesters,
        sections: newSecs.length > 0 ? [...prev.sections, ...newSecs] : prev.sections,
      };
    });
    audit('program.update', 'programs', id, null, data);
    addToast('Academic program updated successfully', 'success');
  };

  const deleteProgram = (id: string) => {
    const target = state.programs.find((p) => p.id === id);
    setState((prev) => ({
      ...prev,
      programs: prev.programs.filter((p) => p.id !== id),
      departments: prev.departments.filter((d) => d.programId !== id),
      semesters: prev.semesters.filter((s) => s.programId !== id),
      sections: prev.sections.filter((sec) => sec.programId !== id),
      courses: prev.courses.filter((c) => c.programId !== id),
    }));
    audit('program.delete', 'programs', id, target, null);
    addToast(`Program ${target?.code || ''} and linked departments removed`, 'info');
  };

  const createDepartment = (data: Omit<Department, 'id' | 'createdAt'>): Department => {
    const dept: Department = { ...data, id: uid('dept'), createdAt: nowIso() };
    setState((prev) => ({
      ...prev,
      departments: [...prev.departments, dept],
    }));
    audit('department.create', 'departments', dept.id, null, dept);
    addToast(`Department ${dept.name} created`, 'success');
    return dept;
  };

  const updateDepartment = (id: string, data: Partial<Department>) => {
    setState((prev) => ({
      ...prev,
      departments: prev.departments.map((d) => (d.id === id ? { ...d, ...data } : d)),
    }));
    audit('department.update', 'departments', id, null, data);
    addToast('Department updated successfully', 'success');
  };

  const deleteDepartment = (id: string) => {
    const target = state.departments.find((d) => d.id === id);
    setState((prev) => ({
      ...prev,
      departments: prev.departments.filter((d) => d.id !== id),
      courses: prev.courses.filter((c) => c.departmentId !== id),
    }));
    audit('department.delete', 'departments', id, target, null);
    addToast(`Department ${target?.name || ''} deleted`, 'info');
  };

  const createCourse = (data: Omit<Course, 'id' | 'createdAt'>): Course => {
    const crs: Course = { ...data, id: uid('crs'), createdAt: nowIso() };
    setState((prev) => ({
      ...prev,
      courses: [...prev.courses, crs],
    }));
    audit('course.create', 'courses', crs.id, null, crs);
    addToast(`Course ${crs.code} added`, 'success');
    return crs;
  };

  const updateCourse = (id: string, data: Partial<Course>) => {
    setState((prev) => ({
      ...prev,
      courses: prev.courses.map((c) => (c.id === id ? { ...c, ...data } : c)),
    }));
    audit('course.update', 'courses', id, null, data);
    addToast('Course updated', 'success');
  };

  const deleteCourse = (id: string) => {
    setState((prev) => ({
      ...prev,
      courses: prev.courses.filter((c) => c.id !== id),
    }));
    audit('course.delete', 'courses', id);
    addToast('Course deleted', 'info');
  };

  // Timetable
  const createSlot = (data: Omit<TimetableSlot, 'id' | 'createdAt'>): TimetableSlot => {
    const slot: TimetableSlot = { ...data, id: uid('tt'), createdAt: nowIso() };
    setState((prev) => ({
      ...prev,
      timetable: [...prev.timetable, slot],
    }));
    audit('timetable.create', 'timetable', slot.id, null, slot);
    addToast('Timetable slot added', 'success');
    return slot;
  };

  const updateSlot = (id: string, data: Partial<TimetableSlot>) => {
    setState((prev) => ({
      ...prev,
      timetable: prev.timetable.map((t) => (t.id === id ? { ...t, ...data } : t)),
    }));
    audit('timetable.update', 'timetable', id, null, data);
    addToast('Timetable slot updated', 'success');
  };

  const deleteSlot = (id: string) => {
    setState((prev) => ({
      ...prev,
      timetable: prev.timetable.filter((t) => t.id !== id),
    }));
    audit('timetable.delete', 'timetable', id);
    addToast('Timetable slot removed', 'info');
  };

  // Attendance & QR Engine
  const startClassSession = (
    timetableId: string,
    actualStartIso?: string,
    sectionIdOverride?: string
  ): AttendanceSession => {
    let slot: TimetableSlot | undefined = state.timetable.find((t) => t.id === timetableId);
    if (!slot) {
      const course = state.courses.find((c) => c.id === timetableId);
      if (course) {
        const currentHHMM = formatTime(actualStartIso || nowIso());
        const teacherLookupId = state.session?.linkedId || state.session?.userId || '';
        const matchingSlot =
          state.timetable.find(
            (t) =>
              t.courseId === course.id &&
              (!teacherLookupId || t.teacherId === teacherLookupId) &&
              (!sectionIdOverride || t.sectionId === sectionIdOverride)
          ) ||
          state.timetable.find(
            (t) =>
              t.courseId === course.id &&
              (!sectionIdOverride || t.sectionId === sectionIdOverride)
          );
        const resolvedDeptId =
          matchingSlot?.departmentId ||
          course.departmentId ||
          state.session?.departmentId ||
          state.departments.find((d) => d.programId === course.programId)?.id ||
          null;
        slot = {
          id: matchingSlot?.id || `tt_${course.id}_dynamic`,
          day: (getDayOfWeek(new Date()) as TimetableSlot['day']) || 'Monday',
          startTime: matchingSlot?.startTime || currentHHMM,
          endTime: matchingSlot?.endTime || formatTime(new Date(Date.now() + 60 * 60000).toISOString()),
          courseId: course.id,
          teacherId: state.session?.linkedId || matchingSlot?.teacherId || state.session?.userId || 'teacher',
          programId: matchingSlot?.programId || course.programId,
          departmentId: resolvedDeptId,
          semesterId: matchingSlot?.semesterId || course.semesterId,
          sectionId:
            sectionIdOverride ||
            matchingSlot?.sectionId ||
            state.sections.find((s) => s.semesterId === course.semesterId)?.id ||
            state.sections[0]?.id ||
            '',
          className: matchingSlot?.className || 'Lecture Hall A',
          slotType: 'Theory',
          status: 'Active',
          createdAt: nowIso(),
        };
      } else if (state.timetable.length > 0) {
        const teacherLookupId = state.session?.linkedId || state.session?.userId || '';
        slot = state.timetable.find((t) => t.teacherId === teacherLookupId) || state.timetable[0];
      } else {
        slot = {
          id: 'tt_general_class',
          day: (getDayOfWeek(new Date()) as TimetableSlot['day']) || 'Monday',
          startTime: formatTime(actualStartIso || nowIso()),
          endTime: formatTime(new Date(Date.now() + 60 * 60000).toISOString()),
          courseId: state.courses[0]?.id || 'course_default',
          teacherId: state.session?.linkedId || state.session?.userId || 'teacher',
          programId: state.session?.programId || state.programs[0]?.id || 'prog_bt',
          departmentId: state.session?.departmentId || null,
          semesterId: state.semesters[0]?.id || 'sem_1',
          sectionId: sectionIdOverride || state.sections[0]?.id || 'sec_1',
          className: 'Lecture Room 1',
          slotType: 'Theory',
          status: 'Active',
          createdAt: nowIso(),
        };
      }
    }

    const safeSlot = sectionIdOverride ? { ...slot, sectionId: sectionIdOverride } : slot;
    const actualStart = actualStartIso || nowIso();
    const actualStartTime = formatTime(actualStart);
    const delay = Math.max(0, timeToMinutes(actualStartTime) - timeToMinutes(safeSlot.startTime));
    const validitySec = Math.max(90, state.settings.qrValiditySeconds || 90);
    const expiresAt = new Date(Date.now() + validitySec * 1000).toISOString();

    const session: AttendanceSession = {
      id: uid('atts'),
      timetableId: safeSlot.id,
      teacherId: state.session?.linkedId || safeSlot.teacherId,
      originalTeacherId: safeSlot.teacherId,
      courseId: safeSlot.courseId,
      semesterId: safeSlot.semesterId,
      sectionId: safeSlot.sectionId,
      className: safeSlot.className,
      date: todayIso(),
      scheduledStart: safeSlot.startTime,
      scheduledEnd: safeSlot.endTime,
      actualStart,
      actualStartTime,
      delayMinutes: delay,
      qrToken: secureToken(),
      qrExpiresAt: expiresAt,
      status: 'open',
      gracePeriodMinutes: state.settings.gracePeriodMinutes || 15,
      startedBy: state.session?.userId || 'teacher',
      programId: safeSlot.programId,
      departmentId: safeSlot.departmentId,
    };

    setState((prev) => ({
      ...prev,
      attendanceSessions: [...prev.attendanceSessions, session],
    }));

    const activeCollegeId = state.session?.collegeId || state.settings?.collegeId || DEFAULT_COLLEGE_ID;
    syncQrSessionToFirestore(session, activeCollegeId, state);

    audit('attendance.startSession', 'attendanceSessions', session.id, null, session);
    addToast(`Live QR session started at exact time ${actualStartTime}`, 'success');
    return session;
  };

  const closeClassSession = (sessionId: string, autoPunchOutRemaining = false) => {
    const matchingSess = state.attendanceSessions.find((s) => s.id === sessionId);
    const nowHHMM = new Date().toTimeString().slice(0, 5);
    const outTime = matchingSess?.scheduledEnd || nowHHMM;
    const course = matchingSess ? state.courses.find((c) => c.id === matchingSess.courseId) : undefined;
    const autoOutStudents: { stuId: string; arrivalTime: string }[] = [];

    setState((prev) => {
      const updatedSessions = prev.attendanceSessions.map((s) =>
        s.id === sessionId ? { ...s, status: 'closed' as const, actualEnd: nowIso() } : s
      );

      if (!autoPunchOutRemaining) {
        return { ...prev, attendanceSessions: updatedSessions };
      }

      const newExits: ERPState['exitRecords'] = [];
      const updatedRecords = prev.attendanceRecords.map((r) => {
        if (r.sessionId === sessionId && !r.exitTime) {
          autoOutStudents.push({ stuId: r.studentId, arrivalTime: r.arrivalTime || '—' });
          newExits.push({
            id: uid('ex'),
            studentId: r.studentId,
            courseId: r.courseId,
            date: r.date,
            entryTime: r.arrivalTime || '',
            exitTime: outTime,
            scheduledEnd: matchingSess?.scheduledEnd,
            isEarlyOut: false,
            reason: 'Class completed — Auto punch-out at class end',
            recordedBy: prev.session?.userId || 'teacher',
            auto: true,
          });
          return {
            ...r,
            exitTime: outTime,
            isEarlyOut: false,
            remarks: r.remarks || 'Class completed — Auto punch-out',
          };
        }
        return r;
      });

      return {
        ...prev,
        attendanceSessions: updatedSessions,
        attendanceRecords: updatedRecords,
        exitRecords: [...prev.exitRecords, ...newExits],
      };
    });

    if (matchingSess) {
      const activeCollegeId = state.session?.collegeId || state.settings?.collegeId || DEFAULT_COLLEGE_ID;
      closeQrSessionInFirestore(activeCollegeId, matchingSess);
    }

    if (autoPunchOutRemaining && autoOutStudents.length > 0) {
      autoOutStudents.forEach(({ stuId, arrivalTime }) => {
        const stu = state.students.find((s) => s.id === stuId);
        pushNotification({
          recipientId: stuId,
          recipientRole: 'parent',
          title: `Ward Punch-Out (Class Ended): ${stu?.name || 'Student'}`,
          message: `${stu?.name || 'Your ward'} punched OUT at ${outTime} (IN: ${arrivalTime}) on completion of ${course?.code || 'Class'} (${course?.name || ''}).`,
          type: 'info',
          relatedRoute: '#/app/attendance',
          programId: stu?.programId,
          departmentId: stu?.departmentId,
        });
      });
    }

    audit('attendance.closeSession', 'attendanceSessions', sessionId, null, { autoPunchOutRemaining });
    addToast(
      autoPunchOutRemaining
        ? `Class ended & ${autoOutStudents.length} student(s) auto punched-OUT at ${outTime}`
        : 'Class session closed — students can now punch OUT at class end',
      'info'
    );
  };

  const rotateQrToken = (sessionId: string, silent = false) => {
    const validitySec = Math.max(90, state.settings.qrValiditySeconds || 90);
    const expiresAt = new Date(Date.now() + validitySec * 1000).toISOString();
    const newToken = secureToken();
    const matchingSess = state.attendanceSessions.find((s) => s.id === sessionId);

    setState((prev) => ({
      ...prev,
      attendanceSessions: prev.attendanceSessions.map((s) =>
        s.id === sessionId ? { ...s, qrToken: newToken, qrExpiresAt: expiresAt } : s
      ),
    }));

    if (matchingSess) {
      const activeCollegeId = state.session?.collegeId || state.settings?.collegeId || DEFAULT_COLLEGE_ID;
      updateQrTokenInFirestore(activeCollegeId, matchingSess, newToken, expiresAt);
    }

    if (!silent) {
      addToast('QR code rotated', 'success');
    }
  };

  const scanQr = (
    tokenOrUrl: string,
    studentId: string,
    options?: { deviceFingerprint?: string; allowCrossDevice?: boolean }
  ): AttendanceRecord => {
    const parsed = parseQrScanInput(tokenOrUrl);
    const cleanToken = parsed.token.trim().toUpperCase();
    const session =
      (parsed.sessionId
        ? state.attendanceSessions.find((s) => s.id === parsed.sessionId)
        : undefined) ||
      state.attendanceSessions.find(
        (s) =>
          s.qrToken.trim().toUpperCase() === cleanToken ||
          cleanToken.endsWith(s.qrToken.trim().toUpperCase()) ||
          s.qrToken.trim().toUpperCase().endsWith(cleanToken)
      );

    if (!session) {
      throw new Error(`QR token "${cleanToken || 'EMPTY'}" not recognized or expired. Please check current code.`);
    }
    if (parsed.sessionId && cleanToken && session.qrToken.trim().toUpperCase() !== cleanToken) {
      // Allow matching sessionId if token rotated within the last grace window OR verify token matches
      if (new Date(session.qrExpiresAt) < new Date()) {
        throw new Error('QR token expired. Please scan the latest QR code from projector.');
      }
    }
    if (session.status !== 'open') {
      throw new Error('This attendance session has already ended. If you punched IN earlier, use Punch Out.');
    }
    if (new Date(session.qrExpiresAt) < new Date()) {
      throw new Error('QR token expired. Please ask teacher to refresh.');
    }

    const stu = state.students.find((s) => s.id === studentId);
    if (!stu) {
      throw new Error('Ap ka record college database / portal mein maujood nahi hai. Attendance mark nahi ki ja sakti.');
    }
    if (stu.status !== 'Active') {
      if (stu.status === 'StruckOff') throw new Error('You are currently Struck Off from college rolls. Contact Chairman office.');
      if (stu.status === 'Cancelled') throw new Error('Your admission is cancelled. Attendance cannot be recorded.');
      throw new Error(`Your student standing is ${stu.status}. Only Active students may punch in.`);
    }
    if (session.departmentId && stu.departmentId && stu.departmentId !== session.departmentId) {
      throw new Error('Ap is department mein enrolled nahi hain. Ap ka record is department ke QR session se match nahi karta.');
    }
    if (session.programId && stu.programId && stu.programId !== session.programId) {
      throw new Error('Ap is class program mein enrolled nahi hain.');
    }
    if (session.semesterId && stu.currentSemesterId !== session.semesterId) {
      throw new Error('Ap is class semester mein enrolled nahi hain.');
    }
    if (session.sectionId && stu.currentSectionId !== session.sectionId) {
      throw new Error('Ap is class section mein enrolled nahi hain.');
    }

    const fp = options?.deviceFingerprint || getDeviceFingerprint();

    const existingStudentRec = state.attendanceRecords.find(
      (r) => r.sessionId === session.id && r.studentId === studentId
    );
    if (existingStudentRec) {
      throw new Error(
        `Ap ka attendance already punch IN ho chuka hai (IN: ${existingStudentRec.arrivalTime || 'Recorded'}). Out punch ap ki class khatam hone par (${session.scheduledEnd}) ho ga.`
      );
    }

    if (!options?.allowCrossDevice && fp) {
      const sameDeviceOtherStudent = state.attendanceRecords.find(
        (r) => r.sessionId === session.id && r.deviceFingerprint === fp && r.studentId !== studentId
      );
      if (sameDeviceOtherStudent) {
        throw new Error(
          'Security & Privacy Lock: Is device se is class ke liye attendance pehle hi punch ho chuka hai. Proxy punch allowed nahi hai.'
        );
      }
    }

    const now = new Date();
    const arrivalTime = now.toTimeString().slice(0, 5);
    const exactStartTime = session.actualStartTime || formatTime(session.actualStart);
    const actualStartM = timeToMinutes(exactStartTime);
    const arrivalM = timeToMinutes(arrivalTime);
    const grace = session.gracePeriodMinutes || state.settings.gracePeriodMinutes || 15;
    const isLate = arrivalM > actualStartM + grace;

    const record: AttendanceRecord = {
      id: uid('rec'),
      sessionId: session.id,
      studentId,
      courseId: session.courseId,
      teacherId: session.teacherId,
      semesterId: session.semesterId,
      sectionId: session.sectionId,
      date: session.date,
      scheduledStart: session.scheduledStart,
      scheduledEnd: session.scheduledEnd,
      actualStart: session.actualStart,
      actualStartTime: exactStartTime,
      arrivalTime,
      deviceFingerprint: fp,
      status: isLate ? 'late' : 'present',
      lateMinutes: isLate ? arrivalM - actualStartM : 0,
      markedBy: state.session?.userId || studentId,
      markedAt: nowIso(),
      gracePeriodUsed: grace,
      programId: stu.programId,
      departmentId: stu.departmentId,
    };

    setState((prev) => ({
      ...prev,
      attendanceRecords: [...prev.attendanceRecords, record],
    }));

    const course = state.courses.find((c) => c.id === session.courseId);
    const teacher = state.teachers.find((t) => t.id === session.teacherId);

    // Notify Parent about mandatory Punch-In
    pushNotification({
      recipientId: stu.id,
      recipientRole: 'parent',
      title: `Ward Punch-In: ${stu.name} (${isLate ? 'LATE' : 'PRESENT'})`,
      message: `${stu.name} punched IN at ${arrivalTime} for ${course?.code || 'Class'} (${course?.name || 'Lecture'}) with ${teacher?.name || 'Instructor'}. Class started at ${exactStartTime} (Scheduled: ${session.scheduledStart}–${session.scheduledEnd}).`,
      type: isLate ? 'warn' : 'success',
      relatedRoute: '#/app/attendance',
      programId: stu.programId,
      departmentId: stu.departmentId,
    });

    audit('attendance.scan', 'attendanceRecords', record.id, null, record);
    playNotificationTone(isLate ? 'warning' : 'success');
    addToast(
      isLate
        ? `LATE Attendance (+${arrivalM - actualStartM}m after ${exactStartTime}; >${grace}m limit)`
        : `Attendance recorded as PRESENT (IN: ${arrivalTime})`,
      isLate ? 'warn' : 'success'
    );
    return record;
  };

  const punchOutQr = (
    studentId: string,
    reason?: string,
    sessionId?: string,
    options?: { deviceFingerprint?: string; isGuestScan?: boolean }
  ) => {
    const today = todayIso();
    const candidates = state.attendanceRecords
      .filter((r) => r.studentId === studentId && (sessionId ? r.sessionId === sessionId : r.date === today))
      .sort((a, b) => new Date(b.markedAt).getTime() - new Date(a.markedAt).getTime());

    const latest = candidates.find((r) => !r.exitTime) || candidates[0];

    if (!latest) throw new Error('No punch-in recorded for today. Please punch in first.');
    if (latest.exitTime) throw new Error('Punch-out has already been recorded for this class.');

    const fp = options?.deviceFingerprint || getDeviceFingerprint();
    if (options?.isGuestScan) {
      const sameDevice = Boolean(latest.deviceFingerprint && latest.deviceFingerprint === fp);
      if (!sameDevice) {
        throw new Error(
          'LOGIN_REQUIRED_FOR_OUT: Out punch lagane ke liye Student Login lazmi hai, ya usi device se scan karein jis se ap ne Punch-IN kiya tha.'
        );
      }
    }

    const exitTime = new Date().toTimeString().slice(0, 5);
    const matchingSession = state.attendanceSessions.find((s) => s.id === latest.sessionId);
    const scheduledEnd =
      latest.scheduledEnd ||
      matchingSession?.scheduledEnd ||
      state.timetable.find((t) => t.courseId === latest.courseId && t.sectionId === latest.sectionId)?.endTime ||
      '';

    const classStillRunning =
      (matchingSession && matchingSession.status === 'open') ||
      (scheduledEnd ? timeToMinutes(exitTime) < timeToMinutes(scheduledEnd) : false);

    const isEarlyOut = Boolean(classStillRunning);
    const trimmedReason = (reason || '').trim();

    if (isEarlyOut && !trimmedReason) {
      throw new Error(
        `Class has not ended yet${scheduledEnd ? ` (ends at ${scheduledEnd})` : ''}. Please enter a valid reason for Early Punch-Out.`
      );
    }

    const stu = state.students.find((s) => s.id === studentId);
    const course = state.courses.find((c) => c.id === latest.courseId);
    const teacher = state.teachers.find((t) => t.id === latest.teacherId);
    const exitLabel = isEarlyOut ? `Early OUT (${trimmedReason})` : trimmedReason || 'Class completed — Standard punch-out';

    const earlyOutReq: EarlyOutRequest | null = isEarlyOut
      ? {
          id: uid('eor'),
          attendanceRecordId: latest.id,
          sessionId: latest.sessionId,
          studentId,
          studentName: stu?.name || latest.guestName || 'Student',
          admissionNumber: stu?.admissionNumber || latest.guestAdmissionNumber,
          classNumber: stu?.classNumber,
          courseId: latest.courseId,
          courseName: course ? `${course.code} — ${course.name}` : 'Class Lecture',
          teacherId: latest.teacherId,
          teacherName: teacher?.name || 'Class Instructor',
          date: latest.date || today,
          arrivalTime: latest.arrivalTime || undefined,
          exitTime,
          scheduledEnd: scheduledEnd || undefined,
          reason: trimmedReason,
          status: 'with_teacher',
          programId: stu?.programId || latest.programId,
          departmentId: stu?.departmentId || latest.departmentId,
          requestedAt: nowIso(),
        }
      : null;

    setState((prev) => ({
      ...prev,
      attendanceRecords: prev.attendanceRecords.map((r) =>
        r.id === latest.id
          ? {
              ...r,
              exitTime,
              scheduledEnd: scheduledEnd || r.scheduledEnd,
              outDeviceFingerprint: fp,
              isEarlyOut,
              earlyOutReason: isEarlyOut ? trimmedReason : undefined,
              earlyOutStatus: isEarlyOut ? 'with_teacher' : undefined,
              remarks: isEarlyOut
                ? `Early OUT: ${trimmedReason}`
                : trimmedReason || r.remarks,
            }
          : r
      ),
      exitRecords: [
        ...prev.exitRecords,
        {
          id: uid('ex'),
          studentId,
          courseId: latest.courseId,
          date: latest.date || today,
          entryTime: latest.arrivalTime || '',
          exitTime,
          scheduledEnd: scheduledEnd || undefined,
          isEarlyOut,
          earlyOutStatus: isEarlyOut ? 'with_teacher' : undefined,
          reason: exitLabel,
          recordedBy: state.session?.userId || studentId,
          auto: true,
        },
      ],
      earlyOutRequests: earlyOutReq
        ? [earlyOutReq, ...(prev.earlyOutRequests || [])]
        : prev.earlyOutRequests || [],
    }));

    // Notify Parent on Punch-Out (including IN, OUT, and Early OUT reason if applicable)
    pushNotification({
      recipientId: studentId,
      recipientRole: 'parent',
      title: isEarlyOut
        ? `EARLY OUT SUBMITTED: ${stu?.name || 'Ward'} Left Class Early`
        : `Ward Punch-Out: ${stu?.name || 'Student'}`,
      message: isEarlyOut
        ? `${stu?.name || 'Your ward'} requested Early OUT at ${exitTime} (IN: ${latest.arrivalTime || '—'}, Class ends: ${scheduledEnd || 'Open Session'}) from ${course?.code || 'Class'} — ${course?.name || ''}. Reason: "${trimmedReason}". Sent to Teacher & Chairman for approval.`
        : `${stu?.name || 'Your ward'} punched OUT at ${exitTime} (IN: ${latest.arrivalTime || '—'}) after ${course?.code || 'Class'} (${course?.name || ''}).`,
      type: isEarlyOut ? 'warn' : 'info',
      relatedRoute: '#/app/attendance',
      programId: stu?.programId,
      departmentId: stu?.departmentId,
    });

    // If Early OUT, send approval request first to Class Teacher
    if (isEarlyOut && earlyOutReq) {
      pushNotification({
        recipientId: latest.teacherId || undefined,
        recipientRole: 'teacher',
        title: `Early Out Approval Needed: ${stu?.name || 'Student'} (${course?.code || 'Class'})`,
        message: `${stu?.name || 'Student'} (${stu?.classNumber || stu?.admissionNumber || ''}) punched OUT early at ${exitTime} (IN: ${latest.arrivalTime || '—'}). Reason: "${trimmedReason}". Please approve & forward to Chairman.`,
        type: 'warn',
        relatedRoute: '#/app/qr/start',
        relatedRecordId: earlyOutReq.id,
        programId: stu?.programId,
        departmentId: stu?.departmentId,
      });
    }

    audit('attendance.punchOut', 'attendanceRecords', latest.id, null, {
      exitTime,
      isEarlyOut,
      earlyOutReason: isEarlyOut ? trimmedReason : undefined,
    });
    playNotificationTone(isEarlyOut ? 'warning' : 'info');
    addToast(
      isEarlyOut
        ? `Early Punch-Out (${exitTime}) submitted — sent to Teacher for approval → Chairman → Parent`
        : `Punch-Out recorded at ${exitTime}`,
      isEarlyOut ? 'warn' : 'success'
    );
  };

  const decideEarlyOutRequest = (
    requestId: string,
    actor: 'teacher' | 'chairman',
    decision: 'approve' | 'reject',
    remarks?: string
  ) => {
    const req = (state.earlyOutRequests || []).find((r) => r.id === requestId);
    if (!req) throw new Error('Early-Out request not found.');
    const cleanRemarks = (remarks || '').trim();
    const actorName = state.session?.displayName || (actor === 'teacher' ? 'Class Teacher' : 'Chairman / HOD');
    const now = nowIso();

    const nextStatus: EarlyOutRequest['status'] =
      actor === 'teacher'
        ? decision === 'approve'
          ? 'with_chairman'
          : 'rejected'
        : decision === 'approve'
          ? 'approved'
          : 'rejected';

    setState((prev) => ({
      ...prev,
      earlyOutRequests: (prev.earlyOutRequests || []).map((r) =>
        r.id === requestId
          ? {
              ...r,
              status: nextStatus,
              ...(actor === 'teacher'
                ? {
                    teacherRemarks: cleanRemarks || (decision === 'approve' ? 'Verified by Teacher & forwarded to Chairman' : 'Rejected by Teacher'),
                    teacherDecidedBy: actorName,
                    teacherDecidedAt: now,
                  }
                : {
                    chairmanRemarks: cleanRemarks || (decision === 'approve' ? 'Approved by Chairman / HOD' : 'Rejected by Chairman / HOD'),
                    chairmanDecidedBy: actorName,
                    chairmanDecidedAt: now,
                  }),
            }
          : r
      ),
      attendanceRecords: prev.attendanceRecords.map((rec) =>
        rec.id === req.attendanceRecordId ? { ...rec, earlyOutStatus: nextStatus } : rec
      ),
      exitRecords: prev.exitRecords.map((ex) =>
        ex.studentId === req.studentId && ex.date === req.date && ex.exitTime === req.exitTime
          ? { ...ex, earlyOutStatus: nextStatus }
          : ex
      ),
    }));

    if (actor === 'teacher' && decision === 'approve') {
      pushNotification({
        recipientRole: 'chairman',
        title: `Teacher Approved Early Out → Chairman Review: ${req.studentName}`,
        message: `${actorName} verified & forwarded Early Out for ${req.studentName} (${req.classNumber || req.admissionNumber || ''}) at ${req.exitTime} in ${req.courseName || 'Class'}. Reason: "${req.reason}".${cleanRemarks ? ` Teacher Note: "${cleanRemarks}"` : ''}`,
        type: 'warn',
        relatedRoute: '#/app/live-monitor',
        relatedRecordId: req.id,
        programId: req.programId,
        departmentId: req.departmentId,
      });
      pushNotification({
        recipientRole: 'hod',
        title: `Teacher Approved Early Out → HOD Review: ${req.studentName}`,
        message: `${actorName} forwarded Early Out for ${req.studentName} at ${req.exitTime}. Reason: "${req.reason}".`,
        type: 'warn',
        relatedRoute: '#/app/live-monitor',
        relatedRecordId: req.id,
        programId: req.programId,
        departmentId: req.departmentId,
      });
      addToast('Early Out approved & forwarded to Chairman/HOD', 'success');
    } else {
      const outcomeLabel = decision === 'approve' ? 'APPROVED' : 'REJECTED';
      const detailMsg = `Early Out request (${req.exitTime} · ${req.courseName || 'Class'}) for ${req.studentName} was ${outcomeLabel} by ${actorName}. Reason: "${req.reason}".${cleanRemarks ? ` Remarks: "${cleanRemarks}"` : ''}`;

      pushNotification({
        recipientId: req.studentId,
        recipientRole: 'student',
        title: `Early Out ${outcomeLabel}: ${req.courseName || 'Class'}`,
        message: detailMsg,
        type: decision === 'approve' ? 'success' : 'error',
        relatedRoute: '#/app/attendance',
        programId: req.programId,
        departmentId: req.departmentId,
      });

      pushNotification({
        recipientId: req.studentId,
        recipientRole: 'parent',
        title: `Parent Notice — Ward Early Out ${outcomeLabel}: ${req.studentName}`,
        message: detailMsg,
        type: decision === 'approve' ? 'info' : 'error',
        relatedRoute: '#/app/attendance',
        programId: req.programId,
        departmentId: req.departmentId,
      });

      addToast(
        decision === 'approve'
          ? 'Early Out Final Approved — Student & Parent notified'
          : 'Early Out Rejected — Student & Parent notified',
        decision === 'approve' ? 'success' : 'warn'
      );
    }

    const activeCollegeId = state.session?.collegeId || state.settings?.collegeId || DEFAULT_COLLEGE_ID;
    const punchDocId = req.attendanceRecordId?.startsWith('p_')
      ? req.attendanceRecordId
      : req.id.startsWith('eor_p_')
        ? req.id.slice(4)
        : '';
    if (punchDocId && req.sessionId) {
      const punchPatch: Record<string, unknown> = {
        earlyOutStatus: nextStatus,
        updatedAt: serverTimestamp(),
      };
      if (actor === 'teacher') {
        punchPatch.teacherRemarks = (
          cleanRemarks ||
          (decision === 'approve' ? 'Verified by Teacher & forwarded to Chairman' : 'Rejected by Teacher')
        ).slice(0, 300);
      } else {
        punchPatch.chairmanRemarks = (
          cleanRemarks || (decision === 'approve' ? 'Approved by Chairman / HOD' : 'Rejected by Chairman / HOD')
        ).slice(0, 300);
      }
      updateDoc(
        doc(db, 'colleges', activeCollegeId, 'qr_sessions', req.sessionId, 'punches', punchDocId),
        punchPatch
      ).catch((err) => {
        handleFirestoreError(
          err,
          OperationType.UPDATE,
          `colleges/${activeQrCollegeId}/qr_sessions/${req.sessionId}/punches/${punchDocId}`
        );
      });
    }

    audit(`earlyOut.${actor}.${decision}`, 'earlyOutRequests', requestId, req, { nextStatus, remarks: cleanRemarks });
  };

  const markManualAttendance = (data: {
    studentId: string;
    courseId: string;
    teacherId: string;
    date: string;
    status: AttendanceStatus;
    lateMinutes?: number;
    remarks?: string;
    correct?: boolean;
  }) => {
    const stu = state.students.find((s) => s.id === data.studentId);
    if (!stu) throw new Error('Student not found');

    const existing = state.attendanceRecords.find(
      (r) => r.studentId === data.studentId && r.date === data.date && r.courseId === data.courseId
    );
    const fineRate = state.settings.absenteeFinePerDay ?? 10;
    const course = state.courses.find((c) => c.id === data.courseId);

    if (existing) {
      setState((prev) => ({
        ...prev,
        attendanceRecords: prev.attendanceRecords.map((r) =>
          r.id === existing.id
            ? {
                ...r,
                status: data.status,
                lateMinutes: data.lateMinutes || 0,
                remarks: data.remarks || r.remarks || '',
                manual: true,
                markedAt: nowIso(),
                markedBy: state.session?.userId || r.markedBy,
              }
            : r
        ),
      }));
      if (data.status === 'absent' && existing.status !== 'absent') {
        pushNotification({
          recipientId: stu.id,
          recipientRole: 'parent',
          title: `Absence & Fine Notice (Rs. ${fineRate}): ${stu.name}`,
          message: `${stu.name} was marked ABSENT on ${data.date} for ${course?.code || 'Class'}. An absentee fine of Rs. ${fineRate} applies.`,
          type: 'warn',
          relatedRoute: '#/app/fines',
        });
      }
      audit('attendance.update', 'attendanceRecords', existing.id, existing, data);
      return;
    }

    const row: AttendanceRecord = {
      id: uid('rec'),
      sessionId: `manual_${data.studentId}_${data.date}_${data.courseId}`,
      studentId: data.studentId,
      courseId: data.courseId,
      teacherId: data.teacherId || state.session?.linkedId || state.session?.userId || '',
      semesterId: stu.currentSemesterId,
      sectionId: stu.currentSectionId,
      date: data.date,
      status: data.status,
      lateMinutes: data.lateMinutes || 0,
      markedBy: state.session?.userId || 'faculty',
      markedAt: nowIso(),
      manual: true,
      remarks: data.remarks || '',
      programId: stu.programId,
      departmentId: stu.departmentId,
    };

    setState((prev) => ({
      ...prev,
      attendanceRecords: [...prev.attendanceRecords, row],
    }));

    if (data.status === 'absent') {
      pushNotification({
        recipientId: stu.id,
        recipientRole: 'student',
        title: `Absent Marked (Rs. ${fineRate} Fine): ${course?.code || 'Class'}`,
        message: `You were marked absent on ${data.date} for ${course?.name || 'class'}. Absentee fine: Rs. ${fineRate}.`,
        type: 'warn',
        relatedRoute: '#/app/fines',
      });
      pushNotification({
        recipientId: stu.id,
        recipientRole: 'parent',
        title: `Ward Absentee & Fine Notice (Rs. ${fineRate}): ${stu.name}`,
        message: `Your ward ${stu.name} was marked absent on ${data.date} in ${course?.code || 'Class'}. An absentee fine of Rs. ${fineRate} is recorded.`,
        type: 'warn',
        relatedRoute: '#/app/fines',
      });
    }

    audit('attendance.manualMark', 'attendanceRecords', row.id, null, row);
    addToast('Attendance marked manually', 'success');
  };

  // Absentee Fines Management (Rs. 10 per absentee)
  const collectAbsenteeFine = (params: {
    studentId: string;
    teacherId: string;
    teacherName?: string;
    semesterId?: string;
    absenteeDates: string[];
    absentRecordIds: string[];
    totalAmount?: number;
    receivedDate?: string;
    remarks?: string;
  }): FineRecord => {
    const stu = state.students.find((s) => s.id === params.studentId);
    if (!stu) throw new Error('Student not found');
    const teacher = state.teachers.find((t) => t.id === params.teacherId);
    const rate = state.settings.absenteeFinePerDay ?? 10;
    const count = Math.max(1, params.absenteeDates.length);
    const totalAmount = params.totalAmount ?? count * rate;
    const receiverName = state.session?.displayName || 'Authorized Officer';
    const receiverDesignation = getUserDesignation(state.session, state);
    const receivedDate = params.receivedDate || todayIso();

    const fine: FineRecord = {
      id: uid('fine'),
      studentId: stu.id,
      semesterId: params.semesterId || stu.currentSemesterId,
      absenteeDates: params.absenteeDates,
      absentRecordIds: params.absentRecordIds,
      teacherId: params.teacherId,
      teacherName: params.teacherName || teacher?.name || 'Class Teacher',
      ratePerAbsentee: rate,
      totalAmount,
      status: 'Received',
      receivedByUserId: state.session?.userId || 'staff',
      receivedByName: receiverName,
      receivedByDesignation: receiverDesignation,
      receivedDate,
      remarks: params.remarks || `Absentee fine (${count} day(s) × Rs. ${rate})`,
      programId: stu.programId,
      departmentId: stu.departmentId,
      createdAt: nowIso(),
    };

    setState((prev) => ({
      ...prev,
      fineRecords: [fine, ...(prev.fineRecords || [])],
    }));

    // Dispatch shared notifications to Student, Parent, Class Teacher, and Chairman
    const summaryMsg = `${stu.name} (S/O ${stu.fatherName}) — Rs. ${totalAmount} received on ${receivedDate} by ${receiverName} (${receiverDesignation}) for ${count} absentee(s) [${params.absenteeDates.join(', ')}] under ${fine.teacherName}.`;

    pushNotification({
      recipientId: stu.id,
      recipientRole: 'student',
      title: `Absentee Fine Receipt: Rs. ${totalAmount} Paid`,
      message: summaryMsg,
      type: 'success',
      relatedRoute: '#/app/fines',
      programId: stu.programId,
      departmentId: stu.departmentId,
    });

    pushNotification({
      recipientId: stu.id,
      recipientRole: 'parent',
      title: `Ward Absentee Fine Receipt: Rs. ${totalAmount}`,
      message: summaryMsg,
      type: 'info',
      relatedRoute: '#/app/fines',
      programId: stu.programId,
      departmentId: stu.departmentId,
    });

    if (params.teacherId) {
      pushNotification({
        recipientId: params.teacherId,
        recipientRole: 'teacher',
        title: `Class Absentee Fine Received: ${stu.name}`,
        message: summaryMsg,
        type: 'info',
        relatedRoute: '#/app/fines',
        programId: stu.programId,
        departmentId: stu.departmentId,
      });
    }

    pushNotification({
      recipientRole: 'chairman',
      title: `Absentee Fine Collected: Rs. ${totalAmount} (${stu.name})`,
      message: summaryMsg,
      type: 'success',
      relatedRoute: '#/app/fines',
      programId: stu.programId,
      departmentId: stu.departmentId,
    });

    audit('fines.collect', 'fineRecords', fine.id, null, fine);
    addToast(`Fine of Rs. ${totalAmount} recorded & synced across portals`, 'success');
    return fine;
  };

  const updateFineRecord = (id: string, patch: Partial<FineRecord>) => {
    setState((prev) => ({
      ...prev,
      fineRecords: (prev.fineRecords || []).map((f) =>
        f.id === id ? { ...f, ...patch, updatedAt: nowIso() } : f
      ),
    }));
    audit('fines.update', 'fineRecords', id, null, patch);
    addToast('Fine record updated', 'success');
  };

  const deleteFineRecord = (id: string) => {
    setState((prev) => ({
      ...prev,
      fineRecords: (prev.fineRecords || []).filter((f) => f.id !== id),
    }));
    audit('fines.delete', 'fineRecords', id);
    addToast('Fine receipt record removed', 'info');
  };

  const requestLateScan = (reason: string): LateScanRequest => {
    const studentId = state.session?.linkedId;
    if (!studentId) throw new Error('User not linked to student record');
    const stu = state.students.find((s) => s.id === studentId);

    const req: LateScanRequest = {
      id: uid('lsr'),
      studentId,
      studentName: stu?.name || state.session?.displayName || 'Student',
      date: todayIso(),
      reason,
      requestedAt: nowIso(),
      status: 'pending',
      programId: stu?.programId,
      departmentId: stu?.departmentId,
    };

    setState((prev) => ({
      ...prev,
      lateScanRequests: [...prev.lateScanRequests, req],
    }));

    pushNotification({
      recipientRole: 'chairman',
      title: 'Late Scan Request',
      message: `${req.studentName} requested late scan approval: ${reason}`,
      type: 'warn',
      relatedRoute: '#/app/late-scan-requests',
    });

    addToast('Late scan clearance requested', 'info');
    return req;
  };

  const decideLateScan = (requestId: string, decision: 'approved' | 'rejected', remarks?: string) => {
    setState((prev) => ({
      ...prev,
      lateScanRequests: prev.lateScanRequests.map((r) =>
        r.id === requestId ? { ...r, status: decision, decidedAt: nowIso(), remarks: remarks || '' } : r
      ),
    }));
    audit(`latescan.${decision}`, 'lateScanRequests', requestId);
    addToast(`Late scan request ${decision}`, decision === 'approved' ? 'success' : 'warn');
  };

  // Leaves
  const submitStudentLeave = (data: {
    leaveType: string;
    startDate: string;
    endDate: string;
    reason: string;
    description?: string;
  }): LeaveApplication => {
    const studentId = state.session?.linkedId;
    if (!studentId) throw new Error('Student account not linked');
    const stu = state.students.find((s) => s.id === studentId);
    if (!stu) throw new Error('Student record not found');

    const start = new Date(data.startDate);
    const end = new Date(data.endDate);
    const days = Math.max(1, Math.round((end.getTime() - start.getTime()) / 86400000) + 1);

    const leave: LeaveApplication = {
      id: uid('lv'),
      studentId,
      leaveType: data.leaveType,
      startDate: data.startDate,
      endDate: data.endDate,
      days,
      reason: data.reason,
      description: data.description,
      status: 'with_teacher',
      currentOwnerRole: 'teacher',
      submittedAt: nowIso(),
      timeline: [
        {
          at: nowIso(),
          action: 'Submitted',
          by: state.session?.userId || studentId,
          role: 'student',
          note: data.reason,
        },
      ],
      programId: stu.programId,
      departmentId: stu.departmentId,
    };

    setState((prev) => ({
      ...prev,
      leaveApplications: [leave, ...prev.leaveApplications],
    }));

    pushNotification({
      recipientRole: 'teacher',
      title: 'New Student Leave Application',
      message: `${stu.name} applied for ${leave.days} day(s) ${leave.leaveType} leave.`,
      type: 'info',
      relatedRoute: '#/app/leaves',
    });

    addToast('Leave application submitted to teacher for verification', 'success');
    return leave;
  };

  const forwardStudentLeave = (leaveId: string, remarks?: string) => {
    setState((prev) => ({
      ...prev,
      leaveApplications: prev.leaveApplications.map((l) =>
        l.id === leaveId
          ? {
              ...l,
              status: 'with_chairman',
              currentOwnerRole: 'chairman',
              teacherRemarks: remarks || 'Recommended',
              forwardedAt: nowIso(),
              timeline: [
                ...l.timeline,
                {
                  at: nowIso(),
                  action: 'Forwarded',
                  by: state.session?.userId || 'teacher',
                  role: 'teacher',
                  note: remarks || 'Verified and forwarded to Chairman',
                },
              ],
            }
          : l
      ),
    }));

    pushNotification({
      recipientRole: 'chairman',
      title: 'Leave Awaiting Approval',
      message: 'A student leave application has been recommended by faculty.',
      type: 'warn',
      relatedRoute: '#/app/leaves',
    });

    addToast('Leave forwarded to Chairman/HOD for final decision', 'success');
  };

  const decideStudentLeave = (leaveId: string, decision: 'approve' | 'reject', remarks: string) => {
    const leave = state.leaveApplications.find((l) => l.id === leaveId);
    if (!leave) throw new Error('Leave application not found');

    const status = decision === 'approve' ? 'approved' : 'rejected';

    setState((prev) => {
      // If approved, mark existing absences during this date span as approved_leave
      let updatedRecords = prev.attendanceRecords;
      if (decision === 'approve') {
        updatedRecords = updatedRecords.map((r) => {
          if (r.studentId === leave.studentId && r.date >= leave.startDate && r.date <= leave.endDate) {
            return { ...r, status: 'approved_leave', leaveId: leave.id };
          }
          return r;
        });
      }

      return {
        ...prev,
        attendanceRecords: updatedRecords,
        leaveApplications: prev.leaveApplications.map((l) =>
          l.id === leaveId
            ? {
                ...l,
                status,
                chairmanRemarks: remarks,
                decidedAt: nowIso(),
                timeline: [
                  ...l.timeline,
                  {
                    at: nowIso(),
                    action: decision === 'approve' ? 'Approved' : 'Rejected',
                    by: state.session?.userId || 'chairman',
                    role: state.session?.role || 'chairman',
                    note: remarks,
                  },
                ],
              }
            : l
        ),
      };
    });

    pushNotification({
      recipientId: leave.studentId,
      recipientRole: 'student',
      title: `Leave Application ${decision === 'approve' ? 'Approved' : 'Rejected'}`,
      message: `Remarks: ${remarks}`,
      type: decision === 'approve' ? 'success' : 'error',
      relatedRoute: '#/app/my-leave',
    });

    addToast(`Leave application ${status}`, decision === 'approve' ? 'success' : 'warn');
  };

  const submitTeacherLeave = (data: {
    leaveType: string;
    startDate: string;
    endDate: string;
    reason: string;
    description?: string;
  }): TeacherLeaveApplication => {
    const sess = state.session;
    const teacherId = sess?.linkedId || sess?.userId || '';
    const applicantRole = sess?.role || 'teacher';
    const applicantDesignation =
      sess?.designation || getRoleDefaultDesignation(applicantRole);
    const days = Math.max(
      1,
      Math.round((new Date(data.endDate).getTime() - new Date(data.startDate).getTime()) / 86400000) + 1
    );

    const directToPrincipalRoles: UserRole[] = [
      'chairman',
      'hod',
      'clerk',
      'accountant_morning',
      'accountant_2nd_shift',
      'hostel_accountant',
      'superintendent',
      'ims_incharge',
    ];
    const startsAtPrincipal = directToPrincipalRoles.includes(applicantRole);
    const initialStatus: TeacherLeaveApplication['status'] = startsAtPrincipal
      ? 'with_principal'
      : 'with_chairman';

    const leave: TeacherLeaveApplication = {
      id: uid('tlv'),
      teacherId,
      teacherName: sess?.displayName || 'Staff Member',
      applicantRole,
      applicantDesignation,
      leaveType: data.leaveType,
      startDate: data.startDate,
      endDate: data.endDate,
      days,
      reason: data.reason,
      description: data.description,
      status: initialStatus,
      submittedAt: nowIso(),
      programId: sess?.programId,
      departmentId: sess?.departmentId,
    };

    setState((prev) => ({
      ...prev,
      teacherLeaveApplications: [leave, ...prev.teacherLeaveApplications],
    }));

    if (startsAtPrincipal) {
      pushNotification({
        recipientRole: 'principal',
        title: 'Dept Head / Officer Leave Request',
        message: `${leave.teacherName} (${applicantDesignation}) requested ${leave.days} day(s) leave.`,
        type: 'warn',
        relatedRoute: '#/app/teacher-leaves',
      });
      addToast('Leave application submitted directly to Principal', 'success');
    } else {
      pushNotification({
        recipientRole: 'chairman',
        title: 'Department Staff Leave Request',
        message: `${leave.teacherName} (${applicantDesignation}) requested ${leave.days} day(s) leave.`,
        type: 'warn',
        relatedRoute: '#/app/teacher-leaves',
      });
      addToast('Leave application submitted to Department Head (Chairman / HOD)', 'success');
    }
    return leave;
  };

  const decideTeacherLeave = (leaveId: string, decision: 'approve' | 'reject', remarks: string) => {
    const sess = state.session;
    const leave = state.teacherLeaveApplications.find((l) => l.id === leaveId);
    if (!leave) return;
    const timestamp = nowIso();
    const actorName = sess?.displayName || 'Authorized Officer';

    if (leave.status === 'with_chairman') {
      const nextStatus: TeacherLeaveApplication['status'] =
        decision === 'approve' ? 'with_principal' : 'rejected';

      setState((prev) => ({
        ...prev,
        teacherLeaveApplications: prev.teacherLeaveApplications.map((l) =>
          l.id === leaveId
            ? {
                ...l,
                status: nextStatus,
                chairmanRemarks: remarks || (decision === 'approve' ? 'Recommended & approved by Department Head' : 'Rejected by Department Head'),
                chairmanDecidedBy: actorName,
                chairmanDecidedAt: timestamp,
                decidedAt: decision === 'reject' ? timestamp : l.decidedAt,
              }
            : l
        ),
      }));

      if (decision === 'approve') {
        pushNotification({
          recipientRole: 'principal',
          title: 'Dept Head Approved Leave — Awaiting Principal',
          message: `${leave.teacherName}'s ${leave.days}-day leave was approved by ${actorName} and forwarded for Principal approval.`,
          type: 'warn',
          relatedRoute: '#/app/teacher-leaves',
        });
        addToast('Approved by Department Head & forwarded to Principal', 'success');
      } else {
        pushNotification({
          recipientId: leave.teacherId,
          recipientRole: leave.applicantRole,
          title: 'Leave Application Rejected by Department Head',
          message: `${remarks || 'Rejected by Chairman / HOD'}`,
          type: 'error',
          relatedRoute: '#/app/teacher-leaves',
        });
        addToast('Leave application rejected', 'warn');
      }
      return;
    }

    if (leave.status === 'with_principal') {
      const nextStatus: TeacherLeaveApplication['status'] =
        decision === 'approve' ? 'with_ims' : 'rejected';

      setState((prev) => ({
        ...prev,
        teacherLeaveApplications: prev.teacherLeaveApplications.map((l) =>
          l.id === leaveId
            ? {
                ...l,
                status: nextStatus,
                principalRemarks: remarks || (decision === 'approve' ? 'Approved by Principal & forwarded to IMS Incharge for biometric update' : 'Rejected by Principal'),
                principalDecidedBy: actorName,
                principalDecidedAt: timestamp,
                decidedAt: decision === 'reject' ? timestamp : l.decidedAt,
              }
            : l
        ),
      }));

      if (decision === 'approve') {
        pushNotification({
          recipientRole: 'ims_incharge',
          title: 'Principal Approved Leave — Biometric Print & Update Required',
          message: `${leave.teacherName}'s ${leave.days}-day leave was approved by Principal. Please print leave order and update biometric status.`,
          type: 'warn',
          relatedRoute: '#/app/teacher-leaves',
        });
        addToast('Approved by Principal & forwarded to IMS Incharge', 'success');
      } else {
        pushNotification({
          recipientId: leave.teacherId,
          recipientRole: leave.applicantRole,
          title: 'Leave Application Rejected by Principal',
          message: `${remarks || 'Rejected by Principal'}`,
          type: 'error',
          relatedRoute: '#/app/teacher-leaves',
        });
        addToast('Leave application rejected by Principal', 'warn');
      }
      return;
    }

    if (leave.status === 'with_ims') {
      const nextStatus: TeacherLeaveApplication['status'] =
        decision === 'approve' ? 'approved' : 'rejected';

      setState((prev) => ({
        ...prev,
        teacherLeaveApplications: prev.teacherLeaveApplications.map((l) =>
          l.id === leaveId
            ? {
                ...l,
                status: nextStatus,
                biometricUpdated: decision === 'approve',
                imsRemarks:
                  remarks ||
                  (decision === 'approve'
                    ? 'Biometric leave slip printed and biometric status updated by IMS Incharge'
                    : 'Returned / rejected at IMS Biometric Desk'),
                imsUpdatedBy: actorName,
                imsUpdatedAt: timestamp,
                decidedAt: timestamp,
              }
            : l
        ),
      }));

      pushNotification({
        recipientId: leave.teacherId,
        recipientRole: leave.applicantRole,
        title:
          decision === 'approve'
            ? 'Leave Approved & Biometric Status Updated'
            : 'Leave Rejected at IMS Biometric Desk',
        message: `${remarks || (decision === 'approve' ? 'IMS Incharge printed and updated your biometric leave record.' : 'Rejected by IMS Incharge.')}`,
        type: decision === 'approve' ? 'success' : 'error',
        relatedRoute: '#/app/teacher-leaves',
      });

      if (decision === 'approve') {
        pushNotification({
          recipientRole: 'principal',
          title: 'IMS Biometric Leave Updated',
          message: `Biometric status updated by ${actorName} for ${leave.teacherName} (${leave.days} day(s)).`,
          type: 'success',
          relatedRoute: '#/app/teacher-leaves',
        });
      }

      addToast(
        decision === 'approve'
          ? 'Biometric status updated & leave finalized'
          : 'Leave rejected by IMS Incharge',
        decision === 'approve' ? 'success' : 'warn'
      );
    }
  };

  // Substitutions
  const createSubstitutionRequest = (
    timetableId: string,
    date: string,
    reason: string,
    targetTeacherId?: string
  ): SubstitutionRequest => {
    const slot = state.timetable.find((t) => t.id === timetableId);
    if (!slot) throw new Error('Timetable slot not found');

    const course = state.courses.find((c) => c.id === slot.courseId);
    const origTeacher = state.teachers.find((t) => t.id === slot.teacherId);

    let candidates: string[] = [];
    if (targetTeacherId && targetTeacherId !== 'broadcast') {
      candidates = [targetTeacherId];
    } else {
      candidates = state.teachers
        .filter((t) => t.id !== slot.teacherId && t.active)
        .map((t) => t.id);
    }

    const req: SubstitutionRequest = {
      id: uid('sub'),
      timetableId,
      courseId: slot.courseId,
      semesterId: slot.semesterId,
      sectionId: slot.sectionId,
      originalTeacherId: slot.teacherId,
      date,
      reason,
      candidates,
      declinedBy: [],
      status: candidates.length ? 'pending' : 'no_candidates',
      requestedBy: state.session?.userId || 'teacher',
      requestedAt: nowIso(),
      programId: slot.programId,
      departmentId: slot.departmentId || undefined,
    };

    setState((prev) => ({
      ...prev,
      substitutionRequests: [req, ...prev.substitutionRequests],
    }));

    // Notification to candidate teacher(s)
    if (targetTeacherId && targetTeacherId !== 'broadcast') {
      const nominee = state.teachers.find((t) => t.id === targetTeacherId);
      pushNotification({
        recipientId: targetTeacherId,
        recipientRole: 'teacher',
        title: `Class Substitution Request: ${course?.code || 'Course'}`,
        message: `Engr. ${origTeacher?.name || 'Faculty'} requested you to substitute ${course?.name || 'their class'} on ${date} (${slot.startTime}–${slot.endTime}). Reason: ${reason}. Please accept or decline.`,
        type: 'warn',
        relatedRoute: '#/app/substitutions',
      });
    } else {
      pushNotification({
        recipientRole: 'teacher',
        title: `Broadcast: Substitute Teacher Needed for ${course?.code || 'Class'}`,
        message: `${origTeacher?.name || 'Faculty'} requested a substitute for ${slot.startTime}–${slot.endTime} on ${date}.`,
        type: 'info',
        relatedRoute: '#/app/substitutions',
      });
    }

    // High-visibility Notification to Chairman
    pushNotification({
      recipientRole: 'chairman',
      title: `Substitution Logged: ${course?.code || 'Class'}`,
      message: `${origTeacher?.name || 'Faculty'} submitted a substitution request for ${course?.name || 'Class'} on ${date} (${slot.startTime}–${slot.endTime}).`,
      type: 'info',
      relatedRoute: '#/app/substitutions',
    });

    playNotificationTone('info');
    addToast('Substitution request submitted with notifications dispatched', 'success');
    return req;
  };

  const acceptSubstitution = (id: string) => {
    const teacherId = state.session?.linkedId || state.session?.userId;
    const req = state.substitutionRequests.find((r) => r.id === id);
    if (!req) return;

    const slot = state.timetable.find((t) => t.id === req.timetableId);
    const course = state.courses.find((c) => c.id === req.courseId);
    const origTeacher = state.teachers.find((t) => t.id === req.originalTeacherId);
    const subTeacher = state.teachers.find((t) => t.id === teacherId);
    const subName = subTeacher?.name || state.session?.displayName || 'Substitute Faculty';

    setState((prev) => ({
      ...prev,
      substitutionRequests: prev.substitutionRequests.map((r) =>
        r.id === id ? { ...r, status: 'accepted', substituteTeacherId: teacherId, decidedAt: nowIso() } : r
      ),
    }));

    // Notification to Chairman
    pushNotification({
      recipientRole: 'chairman',
      title: `Substitution Accepted: ${course?.code || 'Class'}`,
      message: `Engr. ${subName} has ACCEPTED to substitute ${course?.name || 'class'} for ${origTeacher?.name || 'Faculty'} on ${req.date} (${slot?.startTime || '08:30'}–${slot?.endTime || '09:30'}).`,
      type: 'success',
      relatedRoute: '#/app/substitutions',
    });

    // Notification to Original Teacher
    pushNotification({
      recipientId: req.originalTeacherId,
      recipientRole: 'teacher',
      title: `Substitution Accepted by ${subName}`,
      message: `Good news! Engr. ${subName} has accepted to cover your ${course?.name || 'class'} on ${req.date}.`,
      type: 'success',
      relatedRoute: '#/app/substitutions',
    });

    playNotificationTone('success');
    addToast('You have accepted the substitution class. Live QR enabled.', 'success');
  };

  const declineSubstitution = (id: string, reason?: string) => {
    const teacherId = state.session?.linkedId || state.session?.userId;
    const req = state.substitutionRequests.find((r) => r.id === id);
    if (!req) return;

    const course = state.courses.find((c) => c.id === req.courseId);
    const origTeacher = state.teachers.find((t) => t.id === req.originalTeacherId);
    const subTeacher = state.teachers.find((t) => t.id === teacherId);
    const subName = subTeacher?.name || state.session?.displayName || 'Faculty';

    setState((prev) => ({
      ...prev,
      substitutionRequests: prev.substitutionRequests.map((r) => {
        if (r.id !== id) return r;
        const declinedBy = [...r.declinedBy, teacherId!];
        const remaining = r.candidates.filter((c) => !declinedBy.includes(c));
        return {
          ...r,
          declinedBy,
          status: remaining.length ? 'pending' : 'no_candidates',
        };
      }),
    }));

    // Notification to Chairman
    pushNotification({
      recipientRole: 'chairman',
      title: `Substitution Declined: ${course?.code || 'Class'}`,
      message: `Engr. ${subName} declined substitution for ${course?.name || 'class'} (${req.date}). Chairman re-allocation may be required.`,
      type: 'warn',
      relatedRoute: '#/app/substitutions',
    });

    // Notification to Original Teacher
    pushNotification({
      recipientId: req.originalTeacherId,
      recipientRole: 'teacher',
      title: `Substitution Declined by ${subName}`,
      message: `Engr. ${subName} is unable to cover your ${course?.name || 'class'} on ${req.date}.`,
      type: 'warn',
      relatedRoute: '#/app/substitutions',
    });

    playNotificationTone('warning');
    addToast('Substitution request declined', 'info');
  };

  const assignSubstitute = (id: string, teacherId: string) => {
    const req = state.substitutionRequests.find((r) => r.id === id);
    const slot = req ? state.timetable.find((t) => t.id === req.timetableId) : null;
    const course = req ? state.courses.find((c) => c.id === req.courseId) : null;
    const origTeacher = req ? state.teachers.find((t) => t.id === req.originalTeacherId) : null;
    const subTeacher = state.teachers.find((t) => t.id === teacherId);

    setState((prev) => ({
      ...prev,
      substitutionRequests: prev.substitutionRequests.map((r) =>
        r.id === id ? { ...r, status: 'accepted', substituteTeacherId: teacherId, decidedAt: nowIso(), assignedBy: state.session?.userId } : r
      ),
    }));

    // Notification to Assigned Substitute Teacher
    pushNotification({
      recipientId: teacherId,
      recipientRole: 'teacher',
      title: `Official Class Substitution Order: ${course?.code || 'Class'}`,
      message: `Chairman Directorate has assigned you to cover ${course?.name || 'class'} on ${req?.date || todayIso()} (${slot?.startTime || '08:30'}–${slot?.endTime || '09:30'}) for ${origTeacher?.name || 'Faculty'}.`,
      type: 'warn',
      relatedRoute: '#/app/substitutions',
    });

    // Notification to Original Teacher
    if (req) {
      pushNotification({
        recipientId: req.originalTeacherId,
        recipientRole: 'teacher',
        title: `Substitute Assigned by Chairman`,
        message: `Engr. ${subTeacher?.name} has been assigned to cover your ${course?.name} on ${req.date}.`,
        type: 'success',
        relatedRoute: '#/app/substitutions',
      });
    }

    playNotificationTone('success');
    addToast('Substitute teacher assigned successfully by Chairman', 'success');
  };

  // Committees
  const createCommittee = (data: Partial<Committee>): Committee => {
    const cmt: Committee = {
      id: uid('cmt'),
      committeeNumber: state.committees.length + 1,
      name: data.name || 'Ad-Hoc Committee',
      formationDate: data.formationDate || todayIso(),
      committeeType: data.committeeType || 'Main',
      committeeKind: data.committeeKind || 'OBE',
      description: data.description,
      status: 'Active',
      createdAt: nowIso(),
    };
    setState((prev) => ({ ...prev, committees: [...prev.committees, cmt] }));
    addToast(`Committee "${cmt.name}" established`, 'success');
    return cmt;
  };

  const updateCommittee = (id: string, data: Partial<Committee>) => {
    setState((prev) => ({
      ...prev,
      committees: prev.committees.map((c) => (c.id === id ? { ...c, ...data } : c)),
    }));
    addToast('Committee updated', 'success');
  };

  const deleteCommittee = (id: string) => {
    setState((prev) => ({
      ...prev,
      committees: prev.committees.filter((c) => c.id !== id),
      committeeMembers: prev.committeeMembers.filter((m) => m.committeeId !== id),
      committeeMeetings: prev.committeeMeetings.filter((m) => m.committeeId !== id),
    }));
    addToast('Committee dissolved and removed', 'info');
  };

  const addCommitteeMember = (data: Partial<CommitteeMember>): CommitteeMember => {
    const mem: CommitteeMember = {
      id: uid('cmm'),
      committeeId: data.committeeId!,
      memberName: data.memberName!,
      designation: data.designation || 'Member',
      position: data.position || 'Member',
      status: 'Active',
      joinedAt: nowIso(),
      addedBy: state.session?.userId || 'chairman',
    };
    setState((prev) => ({ ...prev, committeeMembers: [...prev.committeeMembers, mem] }));
    addToast(`Member ${mem.memberName} added to committee`, 'success');
    return mem;
  };

  const removeCommitteeMember = (memberId: string) => {
    setState((prev) => ({
      ...prev,
      committeeMembers: prev.committeeMembers.map((m) =>
        m.id === memberId ? { ...m, status: 'Removed' } : m
      ),
    }));
    addToast('Member removed from committee', 'info');
  };

  const scheduleMeeting = (data: Partial<CommitteeMeeting>): CommitteeMeeting => {
    const meeting: CommitteeMeeting = {
      id: uid('cme'),
      committeeId: data.committeeId!,
      subject: data.subject || 'Committee Deliberation',
      date: data.date || todayIso(),
      time: data.time || '10:00 AM',
      venue: data.venue || 'Committee Room 1',
      agenda: data.agenda,
      status: state.session?.role === 'chairman' ? 'Approved' : 'Pending',
      createdAt: nowIso(),
    };
    setState((prev) => ({ ...prev, committeeMeetings: [...prev.committeeMeetings, meeting] }));
    addToast('Meeting scheduled', 'success');
    return meeting;
  };

  const approveMeeting = (meetingId: string) => {
    setState((prev) => ({
      ...prev,
      committeeMeetings: prev.committeeMeetings.map((m) =>
        m.id === meetingId ? { ...m, status: 'Approved', approvedAt: nowIso() } : m
      ),
    }));
    addToast('Meeting approved', 'success');
  };

  // PTM
  const createPTM = (data: Partial<ParentTeacherMeeting>): ParentTeacherMeeting => {
    const ptm: ParentTeacherMeeting = {
      id: uid('ptm'),
      title: data.title || 'Parent-Teacher Conference',
      date: data.date || todayIso(),
      time: data.time || '10:30 AM',
      venue: data.venue || 'College Auditorium',
      agenda: data.agenda,
      status: state.session?.role === 'chairman' ? 'Approved' : 'Pending',
      createdAt: nowIso(),
      createdBy: state.session?.userId || 'coordinator',
      createdByName: state.session?.displayName || 'Coordinator',
    };
    setState((prev) => ({ ...prev, parentTeacherMeetings: [...prev.parentTeacherMeetings, ptm] }));
    addToast('Parent-Teacher Meeting scheduled', 'success');
    return ptm;
  };

  const approvePTM = (id: string) => {
    setState((prev) => ({
      ...prev,
      parentTeacherMeetings: prev.parentTeacherMeetings.map((p) =>
        p.id === id ? { ...p, status: 'Approved', approvedAt: nowIso(), approvedBy: state.session?.userId } : p
      ),
    }));
    addToast('Parent-Teacher Meeting approved by Chairman', 'success');
  };

  // Assignments
  const createAssignment = (data: Partial<Assignment>): Assignment => {
    const asg: Assignment = {
      id: uid('asg'),
      title: data.title!,
      description: data.description,
      courseId: data.courseId!,
      semesterId: data.semesterId,
      sectionId: data.sectionId,
      teacherId: state.session?.linkedId || state.session?.userId || '',
      teacherName: state.session?.displayName || 'Teacher',
      dueDate: data.dueDate || todayIso(),
      totalMarks: data.totalMarks || 20,
      status: 'Open',
      createdAt: nowIso(),
    };
    setState((prev) => ({ ...prev, assignments: [asg, ...prev.assignments] }));
    addToast(`Assignment "${asg.title}" created`, 'success');
    return asg;
  };

  const submitAssignment = (
    assignmentId: string,
    notes?: string,
    fileDataUrl?: string,
    fileName?: string
  ) => {
    const studentId = state.session?.linkedId || state.session?.userId || '';
    const asg = state.assignments.find((a) => a.id === assignmentId);
    if (!asg) throw new Error('Assignment not found');

    const sub = {
      id: uid('sub'),
      assignmentId,
      studentId,
      studentName: state.session?.displayName || 'Student',
      notes,
      fileDataUrl,
      fileName,
      submittedAt: nowIso(),
      status: new Date() > new Date(`${asg.dueDate}T23:59:59`) ? ('Late' as const) : ('Submitted' as const),
    };

    setState((prev) => ({
      ...prev,
      assignmentSubmissions: [...prev.assignmentSubmissions, sub],
    }));
    addToast('Assignment submission uploaded successfully', 'success');
  };

  const gradeAssignment = (submissionId: string, grade: string | number, feedback?: string) => {
    setState((prev) => ({
      ...prev,
      assignmentSubmissions: prev.assignmentSubmissions.map((s) =>
        s.id === submissionId
          ? {
              ...s,
              grade,
              feedback,
              status: 'Graded',
              gradedAt: nowIso(),
              gradedBy: state.session?.userId,
            }
          : s
      ),
    }));
    addToast('Assignment evaluated and grade saved', 'success');
  };

  // Files
  const shareFile = (
    data: Omit<SharedFile, 'id' | 'sharedAt' | 'sharedBy' | 'sharedByName'>
  ): SharedFile => {
    const file: SharedFile = {
      ...data,
      id: uid('sf'),
      sharedBy: state.session?.userId || 'staff',
      sharedByName: state.session?.displayName || 'Authorized Staff',
      sharedAt: nowIso(),
    };
    setState((prev) => ({ ...prev, sharedFiles: [file, ...prev.sharedFiles] }));
    addToast(`File "${file.title}" shared with target roles`, 'success');
    return file;
  };

  const deleteSharedFile = (id: string) => {
    setState((prev) => ({ ...prev, sharedFiles: prev.sharedFiles.filter((f) => f.id !== id) }));
    addToast('Shared document removed', 'info');
  };

  // Warnings
  const issueWarning = (
    studentId: string,
    severity: Warning['severity'],
    reason: string
  ): Warning => {
    const warn: Warning = {
      id: uid('wrn'),
      studentId,
      severity,
      reason,
      issuedAt: nowIso(),
      issuedBy: state.session?.displayName || 'Academic Board',
    };
    setState((prev) => ({ ...prev, warnings: [warn, ...prev.warnings] }));

    const stu = state.students.find((s) => s.id === studentId);
    const parentAccount = state.accounts.find(
      (a) => a.role === 'parent' && (a.linkedId === studentId || a.linkedId === stu?.id)
    );

    // 1. Notification to Student
    pushNotification({
      recipientId: studentId,
      recipientRole: 'student',
      title: `Official Attendance Warning: ${severity}`,
      message: `A formal ${severity} notice has been issued: "${reason}". Please present yourself before the Chairman/HOD.`,
      type: 'error',
      relatedRoute: '#/app/my-warnings',
    });

    // 2. Notification to Parent (Crucial user request: must reach parent portal)
    pushNotification({
      recipientId: parentAccount?.id || studentId,
      recipientRole: 'parent',
      title: `Notice to Parents: Official ${severity} Issued for ${stu?.name || 'Ward'}`,
      message: `Dear Parent/Guardian, an official ${severity} notice has been issued for your child ${stu?.name || 'Student'} (${stu?.admissionNumber || ''}). Reason: "${reason}". Attendance is below the mandatory 70% institutional threshold.`,
      type: 'error',
      relatedRoute: '#/app/attendance',
    });

    playNotificationTone('warning');
    addToast(`Formal ${severity} notice issued to student and parent portal`, 'warn');
    return warn;
  };

  // Real CSV Import
  const importStudents = (rows: Partial<Student>[]): { imported: number; errors: string[] } => {
    const errors: string[] = [];
    const validStudents: Student[] = [];
    const validAccounts: Account[] = [];

    rows.forEach((r, idx) => {
      const line = idx + 1;
      if (!r.name) {
        errors.push(`Row ${line}: Name is missing.`);
        return;
      }
      if (!r.admissionNumber) {
        errors.push(`Row ${line}: Admission # is required.`);
        return;
      }

      const cnicClean = String(r.cnic || '').replace(/\D/g, '');
      const studentId = uid('stu');

      const stu: Student = {
        id: studentId,
        admissionNumber: r.admissionNumber,
        registrationNumber: r.registrationNumber || '',
        classNumber: r.classNumber || `MECH-${Math.floor(10 + Math.random() * 90)}`,
        name: r.name,
        fatherName: r.fatherName || 'Father',
        studentMobile: cleanMobile(r.studentMobile || '03001234567'),
        fatherMobile: cleanMobile(r.fatherMobile || ''),
        cnic: cnicClean || '1730100000000',
        dob: r.dob || '2005-01-01',
        email: r.email?.trim().toLowerCase() || `stu_${r.admissionNumber.toLowerCase()}@gct.edu.pk`,
        programId: r.programId || 'prog_bt',
        departmentId: r.departmentId || 'dept_bt_mech',
        currentSemesterId: r.currentSemesterId || state.semesters[0]?.id || '',
        currentSectionId: r.currentSectionId || state.sections[0]?.id || '',
        batch: r.batch || '2026-2030',
        session: r.session || 'Spring',
        status: (r.status as any) || 'Active',
        admissionDate: r.admissionDate || todayIso(),
        createdAt: nowIso(),
      };

      const acc: Account = {
        id: uid('acc'),
        email: stu.email,
        password: stu.studentMobile || 'password',
        role: 'student',
        displayName: stu.name,
        status: 'Approved',
        linkedId: studentId,
        cnic: stu.cnic,
        programId: stu.programId,
        departmentId: stu.departmentId,
        autoCreated: true,
        createdAt: nowIso(),
      };

      validStudents.push(stu);
      validAccounts.push(acc);
    });

    if (validStudents.length > 0) {
      const collegeId = state.session?.collegeId || state.settings?.collegeId || DEFAULT_COLLEGE_ID;
      setState((prev) => ({
        ...prev,
        students: [...prev.students, ...validStudents],
        accounts: [...prev.accounts, ...validAccounts],
      }));
      Promise.all(
        validStudents.map((stu) => syncStudentIndexToFirestore(collegeId, stu, stateRef.current))
      ).catch(() => {});
      addToast(`Imported ${validStudents.length} students successfully`, 'success');
    }

    return { imported: validStudents.length, errors };
  };

  const restoreDemoData: ERPContextValue['restoreDemoData'] = async (targetCollegeId) => {
    const collegeId = targetCollegeId || state.session?.collegeId || state.settings?.collegeId || DEFAULT_COLLEGE_ID;
    const activeCollegeId = state.settings?.collegeId || DEFAULT_COLLEGE_ID;
    const current = collegeId === activeCollegeId ? stateRef.current : loadERPState(collegeId);
    const restored = mergeDemoSeedIntoState(current);
    saveERPState(restored, collegeId);
    try {
      localStorage.setItem(`${DEMO_RESTORE_FLAG_V2}_${collegeId}`, '1');
    } catch {}

    if (collegeId === activeCollegeId) {
      setState(restored);
    }

    const fbUser = auth.currentUser;
    if (fbUser && fbUser.emailVerified) {
      try {
        const { session: _omitSession, ...restState } = restored;
        let sanitized = stripUndefinedDeep(restState);
        if (JSON.stringify(sanitized).length > 850000) {
          sanitized = {
            ...sanitized,
            sharedFiles: (sanitized.sharedFiles || []).map((f) => ({ ...f, dataUrl: '' })),
            assignmentSubmissions: (sanitized.assignmentSubmissions || []).map((s) => ({
              ...s,
              fileDataUrl: null,
            })),
          };
        }
        await setDoc(doc(db, 'colleges', collegeId, 'erp_data', 'state'), {
          collegeId,
          data: sanitized,
          updatedByUid: fbUser.uid,
          updatedAt: serverTimestamp(),
        });
        await Promise.all(
          (restored.students || [])
            .slice(0, 200)
            .map((stu) => syncStudentIndexToFirestore(collegeId, stu, restored))
        );
        addToast('Demo academic data restored (users preserved) & synced to Firebase Cloud.', 'success');
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `colleges/${collegeId}/erp_data/state`);
        addToast('Demo academic data restored locally (Firebase cloud push requires verified access).', 'warn');
      }
    } else {
      addToast('Demo academic data restored locally while preserving all existing user accounts.', 'success');
    }
  };

  const syncCollegeToFirebaseNow: ERPContextValue['syncCollegeToFirebaseNow'] = async (
    direction,
    targetCollegeId
  ) => {
    const fbUser = auth.currentUser;
    if (!fbUser || !fbUser.emailVerified) {
      addToast('Please sign in with Google Firebase first to enable live cloud sync.', 'warn');
      return;
    }

    const collegeId = targetCollegeId || state.session?.collegeId || state.settings?.collegeId || DEFAULT_COLLEGE_ID;
    const activeCollegeId = state.settings?.collegeId || DEFAULT_COLLEGE_ID;
    const isOwner = (fbUser.email || '').toLowerCase() === BOOTSTRAP_OWNER_EMAIL.toLowerCase();

    if (direction === 'push') {
      try {
        if (isOwner) {
          for (const p of platformState.plans) await syncPlanToFirestore(p);
          for (const c of platformState.colleges) await syncCollegeToFirestore(c);
          for (const entry of platformState.directory) await syncDirectoryEntryToFirestore(entry);
        }
        const sourceState = collegeId === activeCollegeId ? stateRef.current : loadERPState(collegeId);
        const { session: _omitSession, ...restState } = sourceState;
        let sanitized = stripUndefinedDeep(restState);
        if (JSON.stringify(sanitized).length > 850000) {
          sanitized = {
            ...sanitized,
            sharedFiles: (sanitized.sharedFiles || []).map((f) => ({ ...f, dataUrl: '' })),
            assignmentSubmissions: (sanitized.assignmentSubmissions || []).map((s) => ({
              ...s,
              fileDataUrl: null,
            })),
          };
        }
        await setDoc(doc(db, 'colleges', collegeId, 'erp_data', 'state'), {
          collegeId,
          data: sanitized,
          updatedByUid: fbUser.uid,
          updatedAt: serverTimestamp(),
        });
        await Promise.all(
          (sourceState.students || [])
            .slice(0, 300)
            .map((stu) => syncStudentIndexToFirestore(collegeId, stu, sourceState))
        );
        addToast('All college records, students, and platform directories pushed to Firebase.', 'success');
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `colleges/${collegeId}/erp_data/state`);
        addToast('Could not push to Firebase. Check Firestore access permissions.', 'error');
      }
      return;
    }

    // Pull from Firebase
    try {
      if (isOwner) {
        await syncPlatformFromFirestore(fbUser, platformState);
      }
      const remoteSnap = await getDoc(doc(db, 'colleges', collegeId, 'erp_data', 'state'));
      if (!remoteSnap.exists() || !remoteSnap.data()?.data) {
        addToast('No remote cloud snapshot found for this college yet. Try Push to Firebase first.', 'info');
        return;
      }
      const remoteData = remoteSnap.data()!.data;
      const baseLocal = collegeId === activeCollegeId ? stateRef.current : loadERPState(collegeId);
      isApplyingRemoteERPRef.current = true;
      const merged: ERPState = {
        ...baseLocal,
        ...remoteData,
        session: baseLocal.session,
        settings: { ...baseLocal.settings, ...(remoteData.settings || {}), collegeId },
      };
      saveERPState(merged, collegeId);
      if (collegeId === activeCollegeId) {
        setState(merged);
      }
      setTimeout(() => {
        isApplyingRemoteERPRef.current = false;
      }, 250);
      addToast('Latest college data pulled from Firebase Cloud successfully.', 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, `colleges/${collegeId}/erp_data/state`);
      addToast('Could not pull from Firebase Cloud.', 'error');
    }
  };

  return (
    <ERPContext.Provider
      value={{
        state,
        platformState,
        activeCollege,
        session: state.session,
        user: state.session,
        firebaseUser,
        authLoading,
        pendingGoogleUser,
        authStatusNotice,
        clearAuthNotices,
        setUser,
        toasts,
        addToast,
        removeToast,
        login,
        loginWithGoogle,
        submitGoogleRegistration,
        logout,
        updateProfile,
        changePassword,
        updateSettings,
        getScope,
        can,
        isModuleEnabled,
        pushNotification,
        markNotificationRead,
        markAllNotificationsRead,
        createPlan,
        updatePlan,
        deletePlan,
        createCollege,
        updateCollege,
        approveCollege,
        suspendCollege,
        rejectCollege,
        assignCollegePlan,
        toggleCollegeModule,
        setPrincipalMatrixAccess,
        updateCollegeRoleModules,
        updateDefaultRoleModules,
        upsertPlatformUser,
        removePlatformUser,
        loadCollegeStateForReset,
        submitDataResetRequest,
        executeCollegeDataReset,
        rejectDataResetRequest,
        restoreDemoData,
        syncCollegeToFirebaseNow,
        createStudent,
        updateStudent,
        deleteStudent,
        promoteStudent,
        strikeOffStudent,
        reinstateStudent,
        cancelStudentAdmission,
        requestAdmissionCancellation,
        createTeacher,
        updateTeacher,
        deleteTeacher,
        createStaffAccount,
        updateStaffAccount,
        deleteStaffAccount,
        deactivateStaffAccount,
        approveRegistration,
        rejectRegistration,
        registerAccount,
        createProgram,
        updateProgram,
        deleteProgram,
        createDepartment,
        updateDepartment,
        deleteDepartment,
        createCourse,
        updateCourse,
        deleteCourse,
        createSlot,
        updateSlot,
        deleteSlot,
        startClassSession,
        closeClassSession,
        rotateQrToken,
        scanQr,
        punchOutQr,
        decideEarlyOutRequest,
        markManualAttendance,
        requestLateScan,
        decideLateScan,
        collectAbsenteeFine,
        updateFineRecord,
        deleteFineRecord,
        submitStudentLeave,
        forwardStudentLeave,
        decideStudentLeave,
        submitTeacherLeave,
        decideTeacherLeave,
        createSubstitutionRequest,
        acceptSubstitution,
        declineSubstitution,
        assignSubstitute,
        createCommittee,
        updateCommittee,
        deleteCommittee,
        addCommitteeMember,
        removeCommitteeMember,
        scheduleMeeting,
        approveMeeting,
        createPTM,
        approvePTM,
        createAssignment,
        submitAssignment,
        gradeAssignment,
        shareFile,
        deleteSharedFile,
        issueWarning,
        importStudents,
      }}
    >
      {children}
    </ERPContext.Provider>
  );
};

export const useERP = (): ERPContextValue => {
  const ctx = useContext(ERPContext);
  if (!ctx) throw new Error('useERP must be used within an ERPProvider');
  return ctx;
};
