import {
  Account,
  Assignment,
  AttendanceRecord,
  CollegeRole,
  CollegeSettings,
  CollegeTenant,
  Committee,
  CommitteeMember,
  Course,
  CourseAssignment,
  Department,
  ERPState,
  LeaveApplication,
  Notification,
  Parent,
  ParentLink,
  ParentTeacherMeeting,
  PlatformModuleId,
  PlatformState,
  PlatformUserEntry,
  Program,
  Section,
  Semester,
  Student,
  SubscriptionPlan,
  Teacher,
  TeacherLeaveApplication,
  TimetableSlot,
} from '../types/erp';
import { BOOTSTRAP_OWNER_EMAIL } from '../firebase';
import { nowIso, todayIso, uid } from './calculations';

export const STORAGE_KEY = 'gct_erp_v14';
export const PLATFORM_STORAGE_KEY = 'gct_platform_v1';
export const DEFAULT_COLLEGE_ID = 'col_gct_peshawar';
export const REMEMBER_KEY = 'gct_remember_me';

export interface PlatformModuleMeta {
  id: PlatformModuleId;
  label: string;
  category: 'People' | 'Academics' | 'Attendance & Fines' | 'Governance' | 'Administration';
  description: string;
  defaultRoles: CollegeRole[];
}

export const ALL_PLATFORM_MODULES: PlatformModuleMeta[] = [
  { id: 'students', label: 'Students Directory', category: 'People', description: 'Admissions, roll numbers & student profiles', defaultRoles: ['chairman', 'hod', 'deputy_chairman', 'deputy_hod', 'coordinator', 'clerk', 'assistant', 'shop_assistant', 'superintendent', 'ims_incharge', 'teacher'] },
  { id: 'teachers', label: 'Faculty Members', category: 'People', description: 'Teaching faculty profiles & department mapping', defaultRoles: ['principal', 'chairman', 'hod', 'deputy_chairman', 'deputy_hod', 'coordinator', 'assistant', 'superintendent', 'ims_incharge'] },
  { id: 'staff', label: 'Staff & Roles', category: 'People', description: 'Create & manage college/department staff credentials', defaultRoles: ['principal', 'chairman', 'hod'] },
  { id: 'registrations', label: 'Registrations Queue', category: 'People', description: 'Approve or reject portal signups', defaultRoles: ['principal', 'chairman', 'hod'] },
  { id: 'programs', label: 'Programs & Depts', category: 'Academics', description: 'B.Tech, DAE, DIT & departments setup', defaultRoles: ['principal'] },
  { id: 'courses', label: 'Course Catalog', category: 'Academics', description: 'Subjects, credit hours & theory/lab setup', defaultRoles: ['chairman', 'hod', 'deputy_chairman', 'deputy_hod', 'clerk', 'assistant', 'shop_assistant', 'ims_incharge', 'teacher'] },
  { id: 'timetable', label: 'Class Timetable', category: 'Academics', description: 'Weekly period slots & hall allocation', defaultRoles: ['chairman', 'hod', 'deputy_chairman', 'deputy_hod', 'clerk', 'assistant', 'shop_assistant', 'superintendent', 'ims_incharge', 'teacher', 'student'] },
  { id: 'assignments', label: 'Course Assignments', category: 'Academics', description: 'Homework publishing, submissions & grading', defaultRoles: ['chairman', 'hod', 'deputy_chairman', 'deputy_hod', 'coordinator', 'teacher', 'clerk', 'shop_assistant', 'student'] },
  { id: 'shared_files', label: 'Shared Documents', category: 'Academics', description: 'Notices, syllabus & circular file sharing', defaultRoles: ['principal', 'chairman', 'hod', 'deputy_chairman', 'deputy_hod', 'coordinator', 'clerk', 'accountant_morning', 'accountant_2nd_shift', 'hostel_accountant', 'superintendent', 'ims_incharge', 'assistant', 'shop_assistant', 'teacher', 'student', 'parent'] },
  { id: 'qr_attendance', label: 'QR Punch IN / OUT', category: 'Attendance & Fines', description: 'Teacher live QR broadcast & student punch-in/out', defaultRoles: ['teacher', 'student'] },
  { id: 'manual_attendance', label: 'Manual Attendance', category: 'Attendance & Fines', description: 'Roll-call register & manual entry', defaultRoles: ['chairman', 'hod', 'deputy_chairman', 'deputy_hod', 'teacher', 'clerk', 'ims_incharge'] },
  { id: 'live_monitor', label: 'Live Radar Monitor', category: 'Attendance & Fines', description: 'Real-time running classes & late clearance', defaultRoles: ['principal', 'chairman', 'hod', 'deputy_chairman', 'deputy_hod', 'superintendent', 'ims_incharge'] },
  { id: 'attendance_logs', label: 'Attendance Logs', category: 'Attendance & Fines', description: 'Daily IN/OUT logs & percentage tracking', defaultRoles: ['principal', 'chairman', 'hod', 'deputy_chairman', 'deputy_hod', 'teacher', 'clerk', 'accountant_morning', 'accountant_2nd_shift', 'hostel_accountant', 'superintendent', 'ims_incharge', 'assistant', 'shop_assistant', 'student', 'parent'] },
  { id: 'exit_records', label: 'Gate Exit Records', category: 'Attendance & Fines', description: 'Early-out reasons & campus exit tracking', defaultRoles: ['chairman', 'deputy_chairman', 'deputy_hod', 'clerk', 'assistant', 'superintendent'] },
  { id: 'fines', label: 'Absentee Fines', category: 'Attendance & Fines', description: 'Rs. 10 per absentee ledger & receipts', defaultRoles: ['principal', 'chairman', 'hod', 'deputy_chairman', 'deputy_hod', 'assistant', 'clerk', 'accountant_morning', 'accountant_2nd_shift', 'hostel_accountant', 'superintendent', 'teacher', 'student', 'parent'] },
  { id: 'leaves', label: 'Leave Applications', category: 'Governance', description: 'Staff, Dept Head & Student leave workflow with IMS biometric clearance', defaultRoles: ['principal', 'chairman', 'hod', 'deputy_chairman', 'deputy_hod', 'clerk', 'accountant_morning', 'accountant_2nd_shift', 'hostel_accountant', 'superintendent', 'ims_incharge', 'coordinator', 'assistant', 'shop_assistant', 'teacher', 'student'] },
  { id: 'substitutions', label: 'Substitute Teachers', category: 'Governance', description: 'Class cover requests & conflict detection', defaultRoles: ['chairman', 'hod', 'deputy_chairman', 'deputy_hod', 'teacher'] },
  { id: 'committees', label: 'Committees & OBE', category: 'Governance', description: 'College committees & meeting minutes', defaultRoles: ['principal', 'chairman', 'hod', 'deputy_chairman', 'deputy_hod', 'coordinator', 'ims_incharge'] },
  { id: 'parent_meetings', label: 'Parent-Teacher Meets', category: 'Governance', description: 'PTM scheduling & parent notices', defaultRoles: ['chairman', 'hod', 'deputy_chairman', 'deputy_hod', 'coordinator', 'teacher', 'parent'] },
  { id: 'promotions', label: 'Semester Promotions', category: 'Governance', description: 'Term-end progression & batch roll-over', defaultRoles: ['chairman', 'hod', 'deputy_chairman', 'deputy_hod', 'assistant', 'clerk', 'ims_incharge'] },
  { id: 'warnings', label: 'Attendance Warnings', category: 'Governance', description: 'Shortage alerts & formal notices', defaultRoles: ['chairman', 'hod', 'deputy_chairman', 'deputy_hod', 'superintendent', 'student'] },
  { id: 'import', label: 'Excel / CSV Import', category: 'Administration', description: 'Bulk student roster import', defaultRoles: ['chairman', 'hod', 'assistant', 'clerk', 'ims_incharge'] },
  { id: 'reports', label: 'Official Reports & PDF', category: 'Administration', description: 'Printable roll registers & attendance reports', defaultRoles: ['principal', 'chairman', 'hod', 'deputy_chairman', 'deputy_hod', 'coordinator', 'clerk', 'accountant_morning', 'accountant_2nd_shift', 'hostel_accountant', 'superintendent', 'ims_incharge', 'assistant', 'shop_assistant', 'teacher'] },
  { id: 'audit', label: 'System Audit Logs', category: 'Administration', description: 'College security & change trail', defaultRoles: ['principal', 'chairman', 'ims_incharge'] },
  { id: 'settings', label: 'College Settings', category: 'Administration', description: 'College identity, fine rates & thresholds', defaultRoles: ['principal'] },
];

export const ALL_TOGGLEABLE_MODULE_IDS: PlatformModuleId[] = ALL_PLATFORM_MODULES.map((m) => m.id);

export function buildDefaultRoleModules(): Record<CollegeRole, PlatformModuleId[]> {
  const roles: CollegeRole[] = [
    'principal',
    'chairman',
    'hod',
    'deputy_chairman',
    'deputy_hod',
    'clerk',
    'accountant_morning',
    'accountant_2nd_shift',
    'hostel_accountant',
    'superintendent',
    'ims_incharge',
    'coordinator',
    'assistant',
    'shop_assistant',
    'teacher',
    'student',
    'parent',
  ];
  const out = {} as Record<CollegeRole, PlatformModuleId[]>;
  roles.forEach((role) => {
    out[role] = ALL_PLATFORM_MODULES.filter((m) => m.defaultRoles.includes(role)).map((m) => m.id);
  });
  return out;
}

export const DEFAULT_ROLE_MODULES: Record<CollegeRole, PlatformModuleId[]> = buildDefaultRoleModules();

export const DEFAULT_PLANS: SubscriptionPlan[] = [
  {
    id: 'plan_starter',
    code: 'STARTER',
    name: 'Starter Campus',
    description: 'Essential attendance, students, courses & timetable for single-department institutes.',
    monthlyPricePkr: 15000,
    yearlyPricePkr: 150000,
    maxStudents: 400,
    maxTeachers: 30,
    maxDepartments: 3,
    enabledModules: [
      'students', 'teachers', 'staff', 'registrations', 'courses', 'timetable',
      'manual_attendance', 'attendance_logs', 'leaves', 'reports', 'settings',
    ],
    active: true,
    createdAt: nowIso(),
  },
  {
    id: 'plan_standard',
    code: 'STANDARD',
    name: 'Technical College Pro',
    description: 'Includes Dynamic QR Punch-IN/OUT, Absentee Fines, Early-Out alerts & Parent Portal.',
    monthlyPricePkr: 30000,
    yearlyPricePkr: 300000,
    maxStudents: 1500,
    maxTeachers: 100,
    maxDepartments: 10,
    enabledModules: [
      'students', 'teachers', 'staff', 'registrations', 'programs', 'courses', 'timetable',
      'assignments', 'shared_files', 'qr_attendance', 'manual_attendance', 'live_monitor',
      'attendance_logs', 'exit_records', 'fines', 'leaves', 'substitutions',
      'parent_meetings', 'warnings', 'reports', 'settings',
    ],
    active: true,
    createdAt: nowIso(),
  },
  {
    id: 'plan_enterprise',
    code: 'ENTERPRISE',
    name: 'Directorate Enterprise',
    description: 'Full KP-TEVTA / UET institutional suite with OBE committees, promotions, CSV import & audit logs.',
    monthlyPricePkr: 50000,
    yearlyPricePkr: 480000,
    maxStudents: 5000,
    maxTeachers: 400,
    maxDepartments: 30,
    enabledModules: [...ALL_TOGGLEABLE_MODULE_IDS],
    active: true,
    createdAt: nowIso(),
  },
];

export const DEFAULT_COLLEGES: CollegeTenant[] = [
  {
    id: DEFAULT_COLLEGE_ID,
    code: 'GCT-PSH',
    name: 'Government College of Technology Peshawar',
    city: 'Peshawar',
    affiliation: 'UET Peshawar & KP-TEVTA',
    email: 'GCT_Peshawar@kptevta.gov.pk',
    phone: '+92-91-9212739',
    status: 'Approved',
    planId: 'plan_enterprise',
    billingCycle: 'yearly',
    subscriptionStartsAt: '2026-01-01',
    subscriptionEndsAt: '2026-12-31',
    principalName: 'Prof. Dr. Engr. Tariq Mahmood',
    principalEmail: 'principal@gct.edu.pk',
    enabledModules: [...ALL_TOGGLEABLE_MODULE_IDS],
    roleModules: buildDefaultRoleModules(),
    principalCanManageMatrix: false,
    createdAt: nowIso(),
  },
  {
    id: 'col_gct_mardan',
    code: 'GCT-MRD',
    name: 'Government College of Technology Mardan',
    city: 'Mardan',
    affiliation: 'KP-TEVTA / KP-BTE',
    email: 'principal@gctmardan.edu.pk',
    phone: '+92-937-9230122',
    status: 'Approved',
    planId: 'plan_standard',
    billingCycle: 'monthly',
    subscriptionStartsAt: '2026-06-01',
    subscriptionEndsAt: '2026-07-01',
    principalName: 'Engr. Shahidullah Khan',
    principalEmail: 'principal@gctmardan.edu.pk',
    enabledModules: [...DEFAULT_PLANS[1].enabledModules],
    roleModules: buildDefaultRoleModules(),
    principalCanManageMatrix: false,
    createdAt: nowIso(),
  },
  {
    id: 'col_gct_abbottabad',
    code: 'GCT-ATD',
    name: 'Government College of Technology Abbottabad',
    city: 'Abbottabad',
    affiliation: 'KP-TEVTA',
    email: 'principal@gctabbottabad.edu.pk',
    phone: '+92-992-381120',
    status: 'Pending',
    planId: 'plan_standard',
    billingCycle: 'yearly',
    principalName: 'Engr. Kamran Javed',
    principalEmail: 'principal@gctabbottabad.edu.pk',
    enabledModules: [...DEFAULT_PLANS[1].enabledModules],
    roleModules: buildDefaultRoleModules(),
    principalCanManageMatrix: false,
    createdAt: nowIso(),
  },
];

export const DEFAULT_PLATFORM_USERS: PlatformUserEntry[] = [
  {
    id: BOOTSTRAP_OWNER_EMAIL.toLowerCase(),
    email: BOOTSTRAP_OWNER_EMAIL.toLowerCase(),
    displayName: 'Sohail Sameer (Platform Super Admin)',
    role: 'sysadmin',
    collegeId: '',
    designation: 'Platform Super Administrator',
    status: 'Approved',
    createdAt: nowIso(),
  },
  {
    id: 'principal@gct.edu.pk',
    email: 'principal@gct.edu.pk',
    displayName: 'Prof. Dr. Engr. Tariq Mahmood',
    role: 'principal',
    collegeId: DEFAULT_COLLEGE_ID,
    designation: 'College Principal',
    status: 'Approved',
    createdAt: nowIso(),
  },
  {
    id: 'chairman@gct.edu.pk',
    email: 'chairman@gct.edu.pk',
    displayName: 'Prof. Engr. Muhammad Tariq',
    role: 'chairman',
    collegeId: DEFAULT_COLLEGE_ID,
    programId: 'prog_bt',
    departmentId: 'dept_bt_mech',
    designation: 'Chairman (Mechanical B.Tech)',
    status: 'Approved',
    createdAt: nowIso(),
  },
  {
    id: 'hod.dae.mech@gct.edu.pk',
    email: 'hod.dae.mech@gct.edu.pk',
    displayName: 'Engr. Zafar Iqbal',
    role: 'hod',
    collegeId: DEFAULT_COLLEGE_ID,
    programId: 'prog_dae',
    departmentId: 'dept_dae_mech',
    designation: 'HOD (DAE Mechanical)',
    status: 'Approved',
    createdAt: nowIso(),
  },
  {
    id: 'coordinator@gct.edu.pk',
    email: 'coordinator@gct.edu.pk',
    displayName: 'Engr. Haroon Rasheed',
    role: 'coordinator',
    collegeId: DEFAULT_COLLEGE_ID,
    programId: 'prog_bt',
    designation: 'Academic Coordinator',
    status: 'Approved',
    createdAt: nowIso(),
  },
  {
    id: 'assistant@gct.edu.pk',
    email: 'assistant@gct.edu.pk',
    displayName: 'Mr. Asif Khan',
    role: 'assistant',
    collegeId: DEFAULT_COLLEGE_ID,
    programId: 'prog_bt',
    designation: 'Office Assistant',
    status: 'Approved',
    createdAt: nowIso(),
  },
  {
    id: 'clerk@gct.edu.pk',
    email: 'clerk@gct.edu.pk',
    displayName: 'Mr. Niaz Muhammad',
    role: 'clerk',
    collegeId: DEFAULT_COLLEGE_ID,
    programId: 'prog_bt',
    designation: 'Assistant Clerk',
    status: 'Approved',
    createdAt: nowIso(),
  },
  {
    id: 'teacher@gct.edu.pk',
    email: 'teacher@gct.edu.pk',
    displayName: 'Engr. Ahmed Khan',
    role: 'teacher',
    collegeId: DEFAULT_COLLEGE_ID,
    programId: 'prog_bt',
    departmentId: 'dept_bt_mech',
    linkedId: 'tch_demo_1',
    designation: 'Senior Lecturer',
    status: 'Approved',
    createdAt: nowIso(),
  },
  {
    id: 'student@gct.edu.pk',
    email: 'student@gct.edu.pk',
    displayName: 'Kashif Ali (B.Tech)',
    role: 'student',
    collegeId: DEFAULT_COLLEGE_ID,
    programId: 'prog_bt',
    departmentId: 'dept_bt_mech',
    linkedId: 'stu_demo_1',
    designation: 'Student',
    status: 'Approved',
    createdAt: nowIso(),
  },
  {
    id: 'parent@gct.edu.pk',
    email: 'parent@gct.edu.pk',
    displayName: 'Haji Ali Muhammad (Parent)',
    role: 'parent',
    collegeId: DEFAULT_COLLEGE_ID,
    programId: 'prog_bt',
    departmentId: 'dept_bt_mech',
    linkedId: 'par_demo_1',
    designation: 'Parent / Guardian',
    status: 'Approved',
    createdAt: nowIso(),
  },
];

export const DEFAULT_PROGRAMS: Program[] = [
  {
    id: 'prog_bt',
    code: 'BT',
    name: 'B.Tech (Bachelor of Technology)',
    durationYears: 4,
    totalSemesters: 8,
    deptHeadRole: 'chairman',
    status: 'Active',
    createdAt: nowIso(),
  },
  {
    id: 'prog_dae',
    code: 'DAE',
    name: 'DAE (Diploma of Associate Engineer)',
    durationYears: 3,
    totalSemesters: 6,
    deptHeadRole: 'hod',
    status: 'Active',
    createdAt: nowIso(),
  },
  {
    id: 'prog_dit',
    code: 'DIT',
    name: 'DIT (Diploma in Information Technology)',
    durationYears: 3,
    totalSemesters: 6,
    deptHeadRole: 'hod',
    status: 'Active',
    createdAt: nowIso(),
  },
  {
    id: 'prog_rs',
    code: 'RS',
    name: 'Related Studies (Allied Sciences)',
    durationYears: 1,
    totalSemesters: 2,
    deptHeadRole: 'hod',
    status: 'Active',
    createdAt: nowIso(),
  },
];

export const DEFAULT_DEPARTMENTS: Department[] = [
  {
    id: 'dept_bt_mech',
    programId: 'prog_bt',
    code: 'BT-MECH',
    name: 'Mechanical Technology (B.Tech)',
    status: 'Active',
    createdAt: nowIso(),
  },
  {
    id: 'dept_bt_civil',
    programId: 'prog_bt',
    code: 'BT-CIVIL',
    name: 'Civil Technology (B.Tech)',
    status: 'Active',
    createdAt: nowIso(),
  },
  {
    id: 'dept_bt_elec',
    programId: 'prog_bt',
    code: 'BT-ELEC',
    name: 'Electrical Technology (B.Tech)',
    status: 'Active',
    createdAt: nowIso(),
  },
  {
    id: 'dept_dae_mech',
    programId: 'prog_dae',
    code: 'DAE-MECH',
    name: 'Mechanical Technology (DAE)',
    status: 'Active',
    createdAt: nowIso(),
  },
  {
    id: 'dept_dae_civil',
    programId: 'prog_dae',
    code: 'DAE-CIVIL',
    name: 'Civil Technology (DAE)',
    status: 'Active',
    createdAt: nowIso(),
  },
  {
    id: 'dept_dae_elec',
    programId: 'prog_dae',
    code: 'DAE-ELEC',
    name: 'Electrical Technology (DAE)',
    status: 'Active',
    createdAt: nowIso(),
  },
  {
    id: 'dept_dae_chem',
    programId: 'prog_dae',
    code: 'DAE-CHEM',
    name: 'Chemical Technology (DAE)',
    status: 'Active',
    createdAt: nowIso(),
  },
  {
    id: 'dept_dae_auto',
    programId: 'prog_dae',
    code: 'DAE-AUTO',
    name: 'Automobile & Diesel (DAE)',
    status: 'Active',
    createdAt: nowIso(),
  },
  {
    id: 'dept_dae_comp',
    programId: 'prog_dae',
    code: 'DAE-COMP',
    name: 'Computer Information Tech (DAE)',
    status: 'Active',
    createdAt: nowIso(),
  },
  {
    id: 'dept_dit_it',
    programId: 'prog_dit',
    code: 'DIT-IT',
    name: 'Information Technology (DIT)',
    status: 'Active',
    createdAt: nowIso(),
  },
  {
    id: 'dept_rs_math',
    programId: 'prog_rs',
    code: 'RS-MATH',
    name: 'Department of Mathematics',
    status: 'Active',
    createdAt: nowIso(),
  },
  {
    id: 'dept_rs_phy',
    programId: 'prog_rs',
    code: 'RS-PHY',
    name: 'Department of Physics & Chemistry',
    status: 'Active',
    createdAt: nowIso(),
  },
];

export const DEFAULT_SETTINGS: CollegeSettings = {
  id: 'settings_singleton',
  collegeId: DEFAULT_COLLEGE_ID,
  collegeName: 'GOVERNMENT COLLEGE OF TECHNOLOGY PESHAWAR',
  departmentName: 'Academic Directorate & Examination Cell',
  affiliation: 'Affiliated with University of Engineering and Technology (UET) Peshawar',
  address: 'Kohat Road, Peshawar, Khyber Pakhtunkhwa, Pakistan',
  phone: '+92-91-9212739',
  email: 'GCT_Peshawar@kptevta.gov.pk',
  website: 'www.gctpesh.edu.pk',
  logoDataUrl: '',
  letterheadDataUrl: '',
  footerText: 'This is an official computer-generated document. For verification contact GCT Peshawar Academic Cell.',
  signatureLabel: 'Authorized Officer / Principal',
  principalName: 'Prof. Dr. Engr. Tariq Mahmood',
  chairmanName: 'Prof. Engr. Muhammad Tariq',
  chairmanSignatureDataUrl: '',
  shortageThreshold: 70,
  lateToAbsenceThreshold: 3,
  gracePeriodMinutes: 15,
  absenteeFinePerDay: 10,
  currentTerm: 'Spring',
  currentYear: 2026,
  qrValiditySeconds: 45,
  qrAttendanceEnabled: true,
};

export const DEFAULT_ACCOUNTS: Account[] = [
  {
    id: 'acc_sysadmin_owner',
    email: BOOTSTRAP_OWNER_EMAIL.toLowerCase(),
    password: 'password',
    role: 'sysadmin',
    displayName: 'Sohail Sameer (Platform Super Admin)',
    designation: 'Platform Super Administrator',
    status: 'Approved',
    linkedId: null,
    createdAt: nowIso(),
  },
  {
    id: 'acc_principal',
    email: 'principal@gct.edu.pk',
    password: 'password',
    role: 'principal',
    collegeId: DEFAULT_COLLEGE_ID,
    displayName: 'Prof. Dr. Engr. Tariq Mahmood (Principal)',
    designation: 'College Principal',
    status: 'Approved',
    linkedId: null,
    createdAt: nowIso(),
  },
  {
    id: 'acc_chairman',
    email: 'chairman@gct.edu.pk',
    password: 'password',
    role: 'chairman',
    collegeId: DEFAULT_COLLEGE_ID,
    displayName: 'Prof. Engr. Muhammad Tariq (Chairman Mech B.Tech)',
    designation: 'Chairman (Mechanical B.Tech)',
    status: 'Approved',
    programId: 'prog_bt',
    departmentId: 'dept_bt_mech',
    linkedId: null,
    createdAt: nowIso(),
  },
  {
    id: 'acc_chairman_alias',
    email: 'chairman.civil@gctpeshawar.edu.pk',
    password: 'password',
    role: 'chairman',
    collegeId: DEFAULT_COLLEGE_ID,
    displayName: 'Engr. Salman Khattak (Chairman Civil B.Tech)',
    designation: 'Chairman (Civil B.Tech)',
    status: 'Approved',
    programId: 'prog_bt',
    departmentId: 'dept_bt_civil',
    linkedId: null,
    createdAt: nowIso(),
  },
  {
    id: 'acc_hod_mech',
    email: 'hod.dae.mech@gct.edu.pk',
    password: 'password',
    role: 'hod',
    displayName: 'Engr. Zafar Iqbal (HOD DAE Mechanical)',
    designation: 'Head of Department (HOD)',
    status: 'Approved',
    programId: 'prog_dae',
    departmentId: 'dept_dae_mech',
    linkedId: null,
    createdAt: nowIso(),
  },
  {
    id: 'acc_hod_alias',
    email: 'hod.mechanical@gctpeshawar.edu.pk',
    password: 'password',
    role: 'hod',
    displayName: 'Engr. Zafar Iqbal (HOD DAE Mechanical)',
    designation: 'Head of Department (HOD)',
    status: 'Approved',
    programId: 'prog_dae',
    departmentId: 'dept_dae_mech',
    linkedId: null,
    createdAt: nowIso(),
  },
  {
    id: 'acc_coordinator',
    email: 'coordinator@gct.edu.pk',
    password: 'password',
    role: 'coordinator',
    displayName: 'Engr. Haroon Rasheed (Academic Coordinator)',
    designation: 'Academic Coordinator',
    status: 'Approved',
    programId: 'prog_bt',
    linkedId: null,
    createdAt: nowIso(),
  },
  {
    id: 'acc_coordinator_alias',
    email: 'coord.civil@gctpeshawar.edu.pk',
    password: 'password',
    role: 'coordinator',
    displayName: 'Engr. Haroon Rasheed (Academic Coordinator)',
    designation: 'Academic Coordinator',
    status: 'Approved',
    programId: 'prog_bt',
    linkedId: null,
    createdAt: nowIso(),
  },
  {
    id: 'acc_clerk',
    email: 'clerk@gct.edu.pk',
    password: 'password',
    role: 'clerk',
    displayName: 'Mr. Niaz Muhammad (Assistant Clerk)',
    designation: 'Assistant Clerk',
    status: 'Approved',
    programId: 'prog_bt',
    linkedId: null,
    createdAt: nowIso(),
  },
  {
    id: 'acc_assistant',
    email: 'assistant@gct.edu.pk',
    password: 'password',
    role: 'assistant',
    displayName: 'Mr. Asif Khan (Office Assistant)',
    designation: 'Office Assistant',
    status: 'Approved',
    programId: 'prog_bt',
    linkedId: null,
    createdAt: nowIso(),
  },
  {
    id: 'acc_assistant_alias',
    email: 'assistant.admin@gctpeshawar.edu.pk',
    password: 'password',
    role: 'assistant',
    displayName: 'Mr. Asif Khan (Office Assistant)',
    designation: 'Office Assistant',
    status: 'Approved',
    programId: 'prog_bt',
    linkedId: null,
    createdAt: nowIso(),
  },
  {
    id: 'acc_teacher_1',
    email: 'teacher@gct.edu.pk',
    password: 'password',
    role: 'teacher',
    displayName: 'Engr. Ahmed Khan',
    status: 'Approved',
    linkedId: 'tch_demo_1',
    programId: 'prog_bt',
    departmentId: 'dept_bt_mech',
    createdAt: nowIso(),
  },
  {
    id: 'acc_teacher_alias',
    email: 'teacher.khan@gctpeshawar.edu.pk',
    password: 'password',
    role: 'teacher',
    displayName: 'Engr. Tariq Khan',
    status: 'Approved',
    linkedId: 'tch_demo_1',
    programId: 'prog_bt',
    departmentId: 'dept_bt_mech',
    createdAt: nowIso(),
  },
  {
    id: 'acc_teacher_2',
    email: 'teacher2@gct.edu.pk',
    password: 'password',
    role: 'teacher',
    displayName: 'Engr. Bilal Ahmad',
    status: 'Approved',
    linkedId: 'tch_demo_2',
    programId: 'prog_bt',
    departmentId: 'dept_bt_mech',
    createdAt: nowIso(),
  },
  {
    id: 'acc_student_1',
    email: 'student@gct.edu.pk',
    password: 'password',
    role: 'student',
    displayName: 'Kashif Ali (B.Tech)',
    status: 'Approved',
    linkedId: 'stu_demo_1',
    cnic: '1730112345671',
    programId: 'prog_bt',
    departmentId: 'dept_bt_mech',
    createdAt: nowIso(),
  },
  {
    id: 'acc_student_alias',
    email: 'student.ahmad@gctpeshawar.edu.pk',
    password: 'password',
    role: 'student',
    displayName: 'Ahmad Khan (Roll: 001)',
    status: 'Approved',
    linkedId: 'stu_demo_1',
    cnic: '1730112345671',
    programId: 'prog_bt',
    departmentId: 'dept_bt_mech',
    createdAt: nowIso(),
  },
  {
    id: 'acc_parent_1',
    email: 'parent@gct.edu.pk',
    password: 'password',
    role: 'parent',
    displayName: 'Haji Ali Muhammad (Parent)',
    status: 'Approved',
    linkedId: 'par_demo_1',
    programId: 'prog_bt',
    departmentId: 'dept_bt_mech',
    createdAt: nowIso(),
  },
  {
    id: 'acc_parent_alias',
    email: 'parent.ahmad@gctpeshawar.edu.pk',
    password: 'password',
    role: 'parent',
    displayName: 'Guardian of Ahmad Khan',
    status: 'Approved',
    linkedId: 'par_demo_1',
    programId: 'prog_bt',
    departmentId: 'dept_bt_mech',
    createdAt: nowIso(),
  },
];

export function buildDefaultSemestersAndSections(programs: Program[]): {
  semesters: Semester[];
  sections: Section[];
} {
  const semesters: Semester[] = [];
  const sections: Section[] = [];
  const ordinals = ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th'];

  programs.forEach((prog) => {
    for (let i = 1; i <= prog.totalSemesters; i++) {
      const semId = `sem_${prog.code.toLowerCase()}_${i}`;
      const sem: Semester = {
        id: semId,
        number: i,
        name: `${prog.code} · Semester ${i} (${ordinals[i - 1] || `${i}th`})`,
        programId: prog.id,
      };
      semesters.push(sem);

      ['A', 'B'].forEach((secName) => {
        sections.push({
          id: `sec_${prog.code.toLowerCase()}_${i}_${secName.toLowerCase()}`,
          name: secName,
          semesterId: semId,
          programId: prog.id,
          capacity: 60,
        });
      });
    }
  });

  return { semesters, sections };
}

function isoDaysAgo(daysAgo: number): string {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  return d.toISOString().slice(0, 10);
}

function getActiveTestWeekdays(): {
  todayDay: TimetableSlot['day'];
  nextDay: TimetableSlot['day'];
} {
  const days: TimetableSlot['day'][] = [
    'Monday',
    'Tuesday',
    'Wednesday',
    'Thursday',
    'Friday',
    'Saturday',
  ];
  const jsDay = new Date().getDay(); // 0 = Sun, 1 = Mon ... 6 = Sat
  const idx = jsDay >= 1 && jsDay <= 6 ? jsDay - 1 : 0;
  return {
    todayDay: days[idx],
    nextDay: days[(idx + 1) % days.length],
  };
}

export function buildDemoAcademicSeed(): {
  teachers: Teacher[];
  students: Student[];
  parents: Parent[];
  parentLinks: ParentLink[];
  courses: Course[];
  courseAssignments: CourseAssignment[];
  timetable: TimetableSlot[];
  attendanceRecords: AttendanceRecord[];
  leaveApplications: LeaveApplication[];
  teacherLeaveApplications: TeacherLeaveApplication[];
  committees: Committee[];
  committeeMembers: CommitteeMember[];
  parentTeacherMeetings: ParentTeacherMeeting[];
  assignments: Assignment[];
  notifications: Notification[];
} {
  const created = nowIso();
  const today = todayIso();
  const yday1 = isoDaysAgo(1);
  const yday2 = isoDaysAgo(2);
  const { todayDay, nextDay } = getActiveTestWeekdays();

  const teachers: Teacher[] = [
    {
      id: 'tch_demo_1',
      name: 'Engr. Ahmed Khan',
      employeeCode: 'EMP-0101',
      email: 'teacher@gct.edu.pk',
      designation: 'Senior Lecturer',
      programId: 'prog_bt',
      departmentId: 'dept_bt_mech',
      active: true,
      phone: '03001234567',
      createdAt: created,
    },
    {
      id: 'tch_demo_2',
      name: 'Engr. Bilal Ahmad',
      employeeCode: 'EMP-0102',
      email: 'teacher2@gct.edu.pk',
      designation: 'Assistant Professor',
      programId: 'prog_bt',
      departmentId: 'dept_bt_mech',
      active: true,
      phone: '03007654321',
      createdAt: created,
    },
    {
      id: 'tch_demo_3',
      name: 'Engr. Sana Ullah',
      employeeCode: 'EMP-0103',
      email: 'teacher3@gct.edu.pk',
      designation: 'Lecturer',
      programId: 'prog_dae',
      departmentId: 'dept_dae_mech',
      active: true,
      phone: '03339876543',
      createdAt: created,
    },
  ];

  const students: Student[] = [
    {
      id: 'stu_demo_1',
      admissionNumber: 'GCT-BT-2026-001',
      registrationNumber: 'UET-BT-2026-101',
      classNumber: 'MECH-1A-01',
      name: 'Kashif Ali',
      fatherName: 'Haji Ali Muhammad',
      studentMobile: '03011112233',
      fatherMobile: '03001112233',
      cnic: '1730112345671',
      dob: '2006-05-14',
      email: 'student@gct.edu.pk',
      programId: 'prog_bt',
      departmentId: 'dept_bt_mech',
      currentSemesterId: 'sem_bt_1',
      currentSectionId: 'sec_bt_1_a',
      batch: '2026-2030',
      session: 'Spring',
      status: 'Active',
      admissionDate: '2026-02-10',
      createdAt: created,
    },
    {
      id: 'stu_demo_2',
      admissionNumber: 'GCT-BT-2026-002',
      registrationNumber: 'UET-BT-2026-102',
      classNumber: 'MECH-1A-02',
      name: 'Hamza Khan',
      fatherName: 'Tariq Mehmood',
      studentMobile: '03022223344',
      fatherMobile: '03002223344',
      cnic: '1730176543211',
      dob: '2006-08-22',
      email: 'hamza.khan@gct.edu.pk',
      programId: 'prog_bt',
      departmentId: 'dept_bt_mech',
      currentSemesterId: 'sem_bt_1',
      currentSectionId: 'sec_bt_1_a',
      batch: '2026-2030',
      session: 'Spring',
      status: 'Active',
      admissionDate: '2026-02-11',
      createdAt: created,
    },
    {
      id: 'stu_demo_3',
      admissionNumber: 'GCT-DAE-2026-001',
      registrationNumber: 'KPBTE-DAE-2026-201',
      classNumber: 'DAE-M1A-01',
      name: 'Usman Shah',
      fatherName: 'Fazal Amin',
      studentMobile: '03133334455',
      fatherMobile: '03123334455',
      cnic: '1730198765431',
      dob: '2007-03-10',
      email: 'usman.shah@gct.edu.pk',
      programId: 'prog_dae',
      departmentId: 'dept_dae_mech',
      currentSemesterId: 'sem_dae_1',
      currentSectionId: 'sec_dae_1_a',
      batch: '2026-2029',
      session: 'Spring',
      status: 'Active',
      admissionDate: '2026-02-12',
      createdAt: created,
    },
  ];

  const parents: Parent[] = [
    {
      id: 'par_demo_1',
      name: 'Haji Ali Muhammad',
      email: 'parent@gct.edu.pk',
      mobile: '03001112233',
      relation: 'Father',
    },
  ];

  const parentLinks: ParentLink[] = [
    {
      id: 'pl_1',
      parentId: 'par_demo_1',
      studentId: 'stu_demo_1',
      relation: 'Father',
      isPrimary: true,
      verified: true,
      linkedAt: created,
    },
  ];

  const courses: Course[] = [
    {
      id: 'crs_bt_101',
      code: 'BT-ME-101',
      name: 'Engineering Mechanics & Statics',
      creditHours: 3,
      type: 'theory',
      programId: 'prog_bt',
      departmentId: 'dept_bt_mech',
      semesterId: 'sem_bt_1',
      status: 'Active',
      createdAt: created,
    },
    {
      id: 'crs_bt_102',
      code: 'BT-ME-102',
      name: 'Workshop Practice & Metrology Lab',
      creditHours: 2,
      type: 'lab',
      programId: 'prog_bt',
      departmentId: 'dept_bt_mech',
      semesterId: 'sem_bt_1',
      status: 'Active',
      createdAt: created,
    },
    {
      id: 'crs_bt_103',
      code: 'DAE-ME-111',
      name: 'Applied Mechanics & Workshop Tech',
      creditHours: 3,
      type: 'theory',
      programId: 'prog_dae',
      departmentId: 'dept_dae_mech',
      semesterId: 'sem_dae_1',
      status: 'Active',
      createdAt: created,
    },
  ];

  const courseAssignments: CourseAssignment[] = [
    {
      id: 'asg_1',
      courseId: 'crs_bt_101',
      teacherId: 'tch_demo_1',
      semesterId: 'sem_bt_1',
      sectionId: 'sec_bt_1_a',
      academicYear: 2026,
    },
    {
      id: 'asg_2',
      courseId: 'crs_bt_102',
      teacherId: 'tch_demo_2',
      semesterId: 'sem_bt_1',
      sectionId: 'sec_bt_1_a',
      academicYear: 2026,
    },
    {
      id: 'asg_3',
      courseId: 'crs_bt_103',
      teacherId: 'tch_demo_3',
      semesterId: 'sem_dae_1',
      sectionId: 'sec_dae_1_a',
      academicYear: 2026,
    },
  ];

  const timetable: TimetableSlot[] = [
    {
      id: 'tt_1',
      day: todayDay,
      startTime: '08:30',
      endTime: '09:30',
      courseId: 'crs_bt_101',
      teacherId: 'tch_demo_1',
      programId: 'prog_bt',
      departmentId: 'dept_bt_mech',
      semesterId: 'sem_bt_1',
      sectionId: 'sec_bt_1_a',
      className: 'B.Tech Mech 1st-A (Hall 01)',
      slotType: 'Theory',
      status: 'Active',
      createdAt: created,
    },
    {
      id: 'tt_2',
      day: nextDay,
      startTime: '09:30',
      endTime: '11:30',
      courseId: 'crs_bt_102',
      teacherId: 'tch_demo_2',
      programId: 'prog_bt',
      departmentId: 'dept_bt_mech',
      semesterId: 'sem_bt_1',
      sectionId: 'sec_bt_1_a',
      className: 'B.Tech Mech Workshop Lab-A',
      slotType: 'Lab',
      status: 'Active',
      createdAt: created,
    },
    {
      id: 'tt_3',
      day: todayDay,
      startTime: '10:30',
      endTime: '11:30',
      courseId: 'crs_bt_103',
      teacherId: 'tch_demo_3',
      programId: 'prog_dae',
      departmentId: 'dept_dae_mech',
      semesterId: 'sem_dae_1',
      sectionId: 'sec_dae_1_a',
      className: 'DAE Mech 1st-A (Room 12)',
      slotType: 'Theory',
      status: 'Active',
      createdAt: created,
    },
  ];

  const attendanceRecords: AttendanceRecord[] = [
    {
      id: 'rec_init_1',
      sessionId: 'session_demo_1',
      studentId: 'stu_demo_1',
      courseId: 'crs_bt_101',
      teacherId: 'tch_demo_1',
      semesterId: 'sem_bt_1',
      sectionId: 'sec_bt_1_a',
      date: yday2,
      scheduledStart: '08:30',
      scheduledEnd: '09:30',
      arrivalTime: '08:32',
      exitTime: '09:30',
      status: 'present',
      lateMinutes: 2,
      markedBy: 'tch_demo_1',
      markedAt: `${yday2}T08:32:00.000Z`,
      programId: 'prog_bt',
      departmentId: 'dept_bt_mech',
    },
    {
      id: 'rec_init_2',
      sessionId: 'session_demo_1',
      studentId: 'stu_demo_2',
      courseId: 'crs_bt_101',
      teacherId: 'tch_demo_1',
      semesterId: 'sem_bt_1',
      sectionId: 'sec_bt_1_a',
      date: yday2,
      scheduledStart: '08:30',
      scheduledEnd: '09:30',
      arrivalTime: '08:50',
      exitTime: '09:30',
      status: 'late',
      lateMinutes: 20,
      markedBy: 'tch_demo_1',
      markedAt: `${yday2}T08:50:00.000Z`,
      programId: 'prog_bt',
      departmentId: 'dept_bt_mech',
    },
    {
      id: 'rec_init_3',
      sessionId: 'session_demo_2',
      studentId: 'stu_demo_1',
      courseId: 'crs_bt_101',
      teacherId: 'tch_demo_1',
      semesterId: 'sem_bt_1',
      sectionId: 'sec_bt_1_a',
      date: yday1,
      scheduledStart: '08:30',
      scheduledEnd: '09:30',
      arrivalTime: '08:31',
      exitTime: '09:30',
      status: 'present',
      lateMinutes: 1,
      markedBy: 'tch_demo_1',
      markedAt: `${yday1}T08:31:00.000Z`,
      programId: 'prog_bt',
      departmentId: 'dept_bt_mech',
    },
    {
      id: 'rec_init_4',
      sessionId: 'session_demo_2',
      studentId: 'stu_demo_2',
      courseId: 'crs_bt_101',
      teacherId: 'tch_demo_1',
      semesterId: 'sem_bt_1',
      sectionId: 'sec_bt_1_a',
      date: yday1,
      scheduledStart: '08:30',
      scheduledEnd: '09:30',
      arrivalTime: null,
      exitTime: null,
      status: 'absent',
      lateMinutes: 0,
      markedBy: 'tch_demo_1',
      markedAt: `${yday1}T09:30:00.000Z`,
      programId: 'prog_bt',
      departmentId: 'dept_bt_mech',
    },
  ];

  const leaveApplications: LeaveApplication[] = [
    {
      id: 'lv_demo_1',
      studentId: 'stu_demo_1',
      leaveType: 'Medical Leave',
      startDate: today,
      endDate: today,
      days: 1,
      reason: 'High fever & seasonal flu rest advised by physician.',
      status: 'with_teacher',
      currentOwnerRole: 'teacher',
      submittedAt: created,
      timeline: [
        {
          at: created,
          action: 'Submitted',
          by: 'Kashif Ali',
          role: 'student',
          note: 'Medical leave request submitted.',
        },
      ],
      programId: 'prog_bt',
      departmentId: 'dept_bt_mech',
    },
  ];

  const teacherLeaveApplications: TeacherLeaveApplication[] = [
    {
      id: 'tlv_demo_1',
      teacherId: 'tch_demo_1',
      teacherName: 'Engr. Ahmed Khan',
      applicantRole: 'teacher',
      applicantDesignation: 'Senior Lecturer',
      leaveType: 'Casual Leave',
      startDate: nextDay === todayDay ? today : yday1,
      endDate: nextDay === todayDay ? today : yday1,
      days: 1,
      reason: 'Urgent family affairs in hometown.',
      status: 'with_chairman',
      submittedAt: created,
      programId: 'prog_bt',
      departmentId: 'dept_bt_mech',
    },
  ];

  const committees: Committee[] = [
    {
      id: 'cmt_obe',
      committeeNumber: 1,
      name: 'OBE & Accreditation Committee',
      formationDate: '2026-02-01',
      committeeType: 'Standing',
      committeeKind: 'OBE',
      description: 'Outcome-Based Education review and KP-TEVTA / PEC compliance.',
      status: 'Active',
      programId: 'prog_bt',
      departmentId: 'dept_bt_mech',
      createdAt: created,
    },
  ];

  const committeeMembers: CommitteeMember[] = [
    {
      id: 'cmm_1',
      committeeId: 'cmt_obe',
      memberName: 'Prof. Engr. Muhammad Tariq',
      designation: 'Chairman (Mechanical B.Tech)',
      position: 'Convener',
      serialNo: 1,
      status: 'Active',
      joinedAt: '2026-02-01',
      addedBy: 'principal@gct.edu.pk',
    },
  ];

  const parentTeacherMeetings: ParentTeacherMeeting[] = [
    {
      id: 'ptm_1',
      title: 'Spring 2026 Mid-Term Parent-Teacher Conference',
      date: today,
      time: '11:00',
      venue: 'GCT Peshawar Main Auditorium',
      agenda: 'Review attendance thresholds, lab performance, and mid-term readiness.',
      status: 'Approved',
      createdAt: created,
      createdBy: 'chairman@gct.edu.pk',
      createdByName: 'Prof. Engr. Muhammad Tariq',
      approvedBy: 'principal@gct.edu.pk',
      approvedAt: created,
    },
  ];

  const due = new Date();
  due.setDate(due.getDate() + 5);

  const assignments: Assignment[] = [
    {
      id: 'asg_demo_1',
      title: 'Statics Free-Body Diagram Assignment #1',
      description: 'Solve Equilibrium Problems 1 to 5 from Chapter 3 with neat free-body diagrams.',
      courseId: 'crs_bt_101',
      semesterId: 'sem_bt_1',
      sectionId: 'sec_bt_1_a',
      teacherId: 'tch_demo_1',
      teacherName: 'Engr. Ahmed Khan',
      dueDate: due.toISOString().slice(0, 10),
      totalMarks: 20,
      status: 'Open',
      createdAt: created,
      programId: 'prog_bt',
      departmentId: 'dept_bt_mech',
    },
  ];

  const notifications: Notification[] = [
    {
      id: 'ntf_welcome',
      title: 'Spring 2026 Academic Portal Ready',
      message: 'Department timetables, QR attendance, OBE committees, and biometric leave workflow are active.',
      type: 'info',
      read: false,
      createdAt: created,
    },
    {
      id: 'ntf_chr_faculty_leave',
      recipientRole: 'chairman',
      title: 'Faculty Leave Awaiting Chairman Approval',
      message: 'Engr. Ahmed Khan submitted a Casual Leave request for your review.',
      type: 'warn',
      relatedRoute: '#/app/leaves',
      programId: 'prog_bt',
      departmentId: 'dept_bt_mech',
      read: false,
      createdAt: created,
    },
    {
      id: 'ntf_stu_asg',
      recipientRole: 'student',
      title: 'New Course Assignment Published',
      message: 'BT-ME-101: Statics Free-Body Diagram Assignment #1 has been posted by Engr. Ahmed Khan.',
      type: 'info',
      relatedRoute: '#/app/assignments',
      programId: 'prog_bt',
      departmentId: 'dept_bt_mech',
      read: false,
      createdAt: created,
    },
    {
      id: 'ntf_par_ptm',
      recipientRole: 'parent',
      title: 'Parent-Teacher Meeting Scheduled',
      message: 'Spring 2026 Mid-Term Parent-Teacher Conference scheduled at GCT Peshawar Main Auditorium.',
      type: 'success',
      relatedRoute: '#/app/parent-meetings',
      programId: 'prog_bt',
      departmentId: 'dept_bt_mech',
      read: false,
      createdAt: created,
    },
  ];

  return {
    teachers,
    students,
    parents,
    parentLinks,
    courses,
    courseAssignments,
    timetable,
    attendanceRecords,
    leaveApplications,
    teacherLeaveApplications,
    committees,
    committeeMembers,
    parentTeacherMeetings,
    assignments,
    notifications,
  };
}

function mergeArrayById<T extends { id: string }>(existing: T[] | undefined, incoming: T[]): T[] {
  const list = Array.isArray(existing) ? [...existing] : [];
  const seen = new Set(list.map((item) => item.id));
  incoming.forEach((item) => {
    if (!seen.has(item.id)) {
      list.push(item);
      seen.add(item.id);
    }
  });
  return list;
}

export function mergeDemoSeedIntoState(state: ERPState): ERPState {
  const demo = buildDemoAcademicSeed();
  const { semesters: defaultSems, sections: defaultSecs } = buildDefaultSemestersAndSections(DEFAULT_PROGRAMS);
  const programs = mergeArrayById(state.programs, DEFAULT_PROGRAMS);
  const departments = mergeArrayById(state.departments, DEFAULT_DEPARTMENTS);
  const semesters = mergeArrayById(state.semesters, defaultSems);
  const sections = mergeArrayById(state.sections, defaultSecs);

  const accountMap = new Map<string, Account>();
  DEFAULT_ACCOUNTS.forEach((a) =>
    accountMap.set(a.email.toLowerCase(), {
      ...a,
      collegeId: a.role === 'sysadmin' ? '' : DEFAULT_COLLEGE_ID,
    })
  );
  (state.accounts || []).forEach((a) => {
    if (a?.email) accountMap.set(a.email.toLowerCase(), a);
  });

  return {
    ...state,
    programs,
    departments,
    semesters,
    sections,
    accounts: Array.from(accountMap.values()),
    teachers: mergeArrayById(state.teachers, demo.teachers),
    students: mergeArrayById(state.students, demo.students),
    parents: mergeArrayById(state.parents, demo.parents),
    parentLinks: mergeArrayById(state.parentLinks, demo.parentLinks),
    courses: mergeArrayById(state.courses, demo.courses),
    courseAssignments: mergeArrayById(state.courseAssignments, demo.courseAssignments),
    timetable: mergeArrayById(state.timetable, demo.timetable),
    attendanceRecords: mergeArrayById(state.attendanceRecords, demo.attendanceRecords),
    leaveApplications: mergeArrayById(state.leaveApplications, demo.leaveApplications),
    teacherLeaveApplications: mergeArrayById(state.teacherLeaveApplications, demo.teacherLeaveApplications),
    committees: mergeArrayById(state.committees, demo.committees),
    committeeMembers: mergeArrayById(state.committeeMembers, demo.committeeMembers),
    parentTeacherMeetings: mergeArrayById(state.parentTeacherMeetings, demo.parentTeacherMeetings),
    assignments: mergeArrayById(state.assignments, demo.assignments),
    notifications: mergeArrayById(state.notifications, demo.notifications),
  };
}

export function createInitialState(): ERPState {
  const { semesters, sections } = buildDefaultSemestersAndSections(DEFAULT_PROGRAMS);
  const demo = buildDemoAcademicSeed();

  return {
    session: null,
    settings: DEFAULT_SETTINGS,
    programs: DEFAULT_PROGRAMS,
    departments: DEFAULT_DEPARTMENTS,
    semesters,
    sections,
    students: demo.students,
    teachers: demo.teachers,
    accounts: DEFAULT_ACCOUNTS,
    courses: demo.courses,
    courseAssignments: demo.courseAssignments,
    timetable: demo.timetable,
    attendanceSessions: [],
    attendanceRecords: demo.attendanceRecords,
    leaveApplications: demo.leaveApplications,
    teacherLeaveApplications: demo.teacherLeaveApplications,
    lateScanRequests: [],
    substitutionRequests: [],
    committees: demo.committees,
    committeeMembers: demo.committeeMembers,
    committeeMeetings: [],
    parentTeacherMeetings: demo.parentTeacherMeetings,
    assignments: demo.assignments,
    assignmentSubmissions: [],
    sharedFiles: [],
    notifications: demo.notifications,
    warnings: [],
    exitRecords: [],
    earlyOutRequests: [],
    fineRecords: [],
    auditLogs: [
      {
        id: 'audit_init',
        userId: 'system',
        role: 'system',
        action: 'system.bootstrap',
        module: 'core',
        timestamp: nowIso(),
      },
    ],
    parents: demo.parents,
    parentLinks: demo.parentLinks,
    semesterHistory: [],
    promotions: [],
  };
}

export const DEMO_RESTORE_FLAG_V2 = 'gct_demo_data_restored_v2';

export function getCollegeStorageKey(collegeId?: string): string {
  if (!collegeId || collegeId === DEFAULT_COLLEGE_ID) return STORAGE_KEY;
  return `${STORAGE_KEY}_${collegeId}`;
}

export function createCollegeInitialState(college: CollegeTenant): ERPState {
  if (college.id === DEFAULT_COLLEGE_ID) {
    return createInitialState();
  }
  const { semesters, sections } = buildDefaultSemestersAndSections(DEFAULT_PROGRAMS);
  return {
    session: null,
    settings: {
      ...DEFAULT_SETTINGS,
      collegeId: college.id,
      collegeName: college.name.toUpperCase(),
      affiliation: college.affiliation || 'KP-TEVTA Affiliated Technical Institute',
      address: college.city ? `${college.city}, Khyber Pakhtunkhwa, Pakistan` : 'Khyber Pakhtunkhwa, Pakistan',
      phone: college.phone || '',
      email: college.email || college.principalEmail,
      principalName: college.principalName,
      chairmanName: college.principalName,
    },
    programs: DEFAULT_PROGRAMS,
    departments: DEFAULT_DEPARTMENTS,
    semesters,
    sections,
    students: [],
    teachers: [],
    accounts: [
      {
        id: uid('acc'),
        email: college.principalEmail.toLowerCase(),
        password: 'password',
        role: 'principal',
        collegeId: college.id,
        displayName: college.principalName,
        designation: 'College Principal',
        status: 'Approved',
        linkedId: null,
        createdAt: nowIso(),
      },
    ],
    courses: [],
    courseAssignments: [],
    timetable: [],
    attendanceSessions: [],
    attendanceRecords: [],
    leaveApplications: [],
    teacherLeaveApplications: [],
    lateScanRequests: [],
    substitutionRequests: [],
    committees: [],
    committeeMembers: [],
    committeeMeetings: [],
    parentTeacherMeetings: [],
    assignments: [],
    assignmentSubmissions: [],
    sharedFiles: [],
    notifications: [
      {
        id: uid('ntf'),
        title: `Welcome to ${college.name}`,
        message: 'Your institution portal has been initialized. Configure departments, faculty, and students from your Principal Console.',
        type: 'success',
        read: false,
        createdAt: nowIso(),
      },
    ],
    warnings: [],
    exitRecords: [],
    earlyOutRequests: [],
    fineRecords: [],
    auditLogs: [
      {
        id: uid('audit'),
        userId: 'platform',
        role: 'sysadmin',
        action: 'college.provisioned',
        module: 'core',
        timestamp: nowIso(),
      },
    ],
    parents: [],
    parentLinks: [],
    semesterHistory: [],
    promotions: [],
  };
}

export function loadERPState(collegeId: string = DEFAULT_COLLEGE_ID): ERPState {
  const key = getCollegeStorageKey(collegeId);
  try {
    const raw = localStorage.getItem(key);
    if (!raw) {
      const initial =
        collegeId === DEFAULT_COLLEGE_ID
          ? createInitialState()
          : createCollegeInitialState(
              DEFAULT_COLLEGES.find((c) => c.id === collegeId) || {
                id: collegeId,
                code: collegeId.toUpperCase(),
                name: `College (${collegeId})`,
                status: 'Approved',
                planId: 'plan_standard',
                billingCycle: 'monthly',
                principalName: 'Principal',
                principalEmail: `principal@${collegeId}.edu.pk`,
                enabledModules: [...DEFAULT_PLANS[1].enabledModules],
                createdAt: nowIso(),
              }
            );
      saveERPState(initial, collegeId);
      return initial;
    }
    const parsed = JSON.parse(raw);
    const initial = createInitialState();

    // Merge default accounts only for the primary GCT Peshawar tenant so other colleges stay isolated
    const accountMap = new Map<string, Account>();
    if (collegeId === DEFAULT_COLLEGE_ID) {
      DEFAULT_ACCOUNTS.forEach((a) =>
        accountMap.set(a.email.toLowerCase(), { ...a, collegeId: a.role === 'sysadmin' ? '' : DEFAULT_COLLEGE_ID })
      );
    }
    (Array.isArray(parsed.accounts) ? parsed.accounts : []).forEach((a: Account) => {
      if (a && a.email) accountMap.set(a.email.toLowerCase(), a);
    });

    if (collegeId !== DEFAULT_COLLEGE_ID) {
      return {
        ...createCollegeInitialState(
          DEFAULT_COLLEGES.find((c) => c.id === collegeId) || {
            id: collegeId,
            code: collegeId.toUpperCase(),
            name: parsed?.settings?.collegeName || collegeId,
            status: 'Approved',
            planId: 'plan_standard',
            billingCycle: 'monthly',
            principalName: parsed?.settings?.principalName || 'Principal',
            principalEmail: parsed?.settings?.email || `principal@${collegeId}.edu.pk`,
            enabledModules: [...DEFAULT_PLANS[1].enabledModules],
            createdAt: nowIso(),
          }
        ),
        ...parsed,
        accounts: Array.from(accountMap.values()),
        earlyOutRequests: Array.isArray(parsed.earlyOutRequests) ? parsed.earlyOutRequests : [],
        fineRecords: Array.isArray(parsed.fineRecords) ? parsed.fineRecords : [],
      };
    }

    let loaded: ERPState = {
      ...initial,
      ...parsed,
      accounts: Array.from(accountMap.values()).filter(
        (a) => !(a.role === 'sysadmin' && a.email.toLowerCase() !== BOOTSTRAP_OWNER_EMAIL.toLowerCase())
      ),
      settings: { ...initial.settings, ...(parsed.settings || {}), collegeId },
      notifications: Array.isArray(parsed.notifications) ? parsed.notifications : [],
      leaveApplications: Array.isArray(parsed.leaveApplications) ? parsed.leaveApplications : [],
      teacherLeaveApplications: Array.isArray(parsed.teacherLeaveApplications) ? parsed.teacherLeaveApplications : [],
      earlyOutRequests: Array.isArray(parsed.earlyOutRequests) ? parsed.earlyOutRequests : [],
      fineRecords: Array.isArray(parsed.fineRecords) ? parsed.fineRecords : [],
    };

    const restoreKey = `${DEMO_RESTORE_FLAG_V2}_${collegeId}`;
    if (
      localStorage.getItem(restoreKey) !== '1' &&
      (loaded.teachers || []).length === 0 &&
      (loaded.students || []).length === 0 &&
      (loaded.courses || []).length === 0
    ) {
      loaded = mergeDemoSeedIntoState(loaded);
      saveERPState(loaded, collegeId);
      localStorage.setItem(restoreKey, '1');
    }

    return loaded;
  } catch (e) {
    console.error('Error loading ERP state, falling back to clean seed:', e);
    const initial = createInitialState();
    saveERPState(initial, collegeId);
    return initial;
  }
}

export function saveERPState(state: ERPState, collegeId?: string): void {
  const resolvedCollegeId = collegeId || state.settings?.collegeId || DEFAULT_COLLEGE_ID;
  const key = getCollegeStorageKey(resolvedCollegeId);
  try {
    localStorage.setItem(key, JSON.stringify(state));
  } catch (e) {
    console.warn('Failed to write ERP state to localStorage:', e);
  }
}

export function createInitialPlatformState(): PlatformState {
  return {
    plans: DEFAULT_PLANS,
    colleges: DEFAULT_COLLEGES,
    directory: DEFAULT_PLATFORM_USERS,
    defaultRoleModules: buildDefaultRoleModules(),
    platformAuditLogs: [
      {
        id: 'paudit_boot',
        action: 'platform.initialized',
        actorEmail: BOOTSTRAP_OWNER_EMAIL,
        details: 'Multi-College SaaS Control Plane bootstrapped with GCT Peshawar, GCT Mardan & GCT Abbottabad.',
        timestamp: nowIso(),
      },
    ],
    resetRequests: [],
  };
}

export function loadPlatformState(): PlatformState {
  try {
    const raw = localStorage.getItem(PLATFORM_STORAGE_KEY);
    if (!raw) {
      const initial = createInitialPlatformState();
      savePlatformState(initial);
      return initial;
    }
    const parsed = JSON.parse(raw);
    const initial = createInitialPlatformState();

    // Ensure bootstrap owner is the sole sysadmin in directory
    const dirMap = new Map<string, PlatformUserEntry>();
    initial.directory.forEach((d) => dirMap.set(d.email.toLowerCase(), d));
    (Array.isArray(parsed.directory) ? parsed.directory : []).forEach((d: PlatformUserEntry) => {
      if (!d?.email) return;
      const clean = d.email.toLowerCase();
      if (d.role === 'sysadmin' && clean !== BOOTSTRAP_OWNER_EMAIL.toLowerCase()) return;
      dirMap.set(clean, d);
    });

    return {
      plans: Array.isArray(parsed.plans) && parsed.plans.length > 0 ? parsed.plans : initial.plans,
      colleges: Array.isArray(parsed.colleges) && parsed.colleges.length > 0 ? parsed.colleges : initial.colleges,
      directory: Array.from(dirMap.values()),
      defaultRoleModules: { ...initial.defaultRoleModules, ...(parsed.defaultRoleModules || {}) },
      platformAuditLogs: Array.isArray(parsed.platformAuditLogs)
        ? parsed.platformAuditLogs
        : initial.platformAuditLogs,
      resetRequests: Array.isArray(parsed.resetRequests) ? parsed.resetRequests : [],
    };
  } catch (e) {
    console.warn('Failed to load platform state, using defaults:', e);
    const initial = createInitialPlatformState();
    savePlatformState(initial);
    return initial;
  }
}

export function savePlatformState(platform: PlatformState): void {
  try {
    localStorage.setItem(PLATFORM_STORAGE_KEY, JSON.stringify(platform));
  } catch (e) {
    console.warn('Failed to save platform state:', e);
  }
}
