import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Ban,
  Building2,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Cloud,
  CreditCard,
  Database,
  DownloadCloud,
  Edit3,
  Globe,
  History,
  KeyRound,
  Layers,
  Lock,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Settings2,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  Trash2,
  UploadCloud,
  UserCheck,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import { useERP } from '../context/ERPContext';
import {
  ALL_PLATFORM_MODULES,
  ALL_TOGGLEABLE_MODULE_IDS,
  DEFAULT_ROLE_MODULES,
  loadERPState,
} from '../services/storage';
import {
  BillingCycle,
  CollegeRole,
  CollegeTenant,
  DataResetCategory,
  DataResetMode,
  DataResetRequest,
  DataResetYearFilter,
  ERPState,
  PlatformModuleId,
  PlatformUserEntry,
  SubscriptionPlan,
  UserRole,
} from '../types/erp';
import { formatDate, formatDateTime, getRoleDefaultDesignation } from '../services/calculations';
import { calculateResetImpact, RESET_CATEGORY_META } from '../services/resetEngine';
import { AdvancedResetConfirmModal } from '../components/common/AdvancedResetConfirmModal';
import { BOOTSTRAP_OWNER_EMAIL } from '../firebase';

type SectionTab = 'overview' | 'colleges' | 'plans' | 'access' | 'users' | 'reset';

interface PlatformSysadminViewProps {
  initialSection?: SectionTab;
  onNavigate?: (route: string) => void;
}

const COLLEGE_ROLES: CollegeRole[] = [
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

const MODULE_CATEGORIES = [
  'People',
  'Academics',
  'Attendance & Fines',
  'Governance',
  'Administration',
] as const;

export const PlatformSysadminView: React.FC<PlatformSysadminViewProps> = ({
  initialSection = 'overview',
  onNavigate,
}) => {
  const {
    platformState,
    state,
    session,
    firebaseUser,
    loginWithGoogle,
    createPlan,
    updatePlan,
    deletePlan,
    createCollege,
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
    executeCollegeDataReset,
    rejectDataResetRequest,
    restoreDemoData,
    syncCollegeToFirebaseNow,
    addToast,
  } = useERP();

  const [cloudBusy, setCloudBusy] = useState(false);

  const [activeTab, setActiveTab] = useState<SectionTab>(initialSection);

  useEffect(() => {
    setActiveTab(initialSection);
  }, [initialSection]);

  // Filters & search
  const [collegeFilter, setCollegeFilter] = useState<string>('ALL');
  const [collegeSearch, setCollegeSearch] = useState('');
  const [userSearch, setUserSearch] = useState('');
  const [userCollegeFilter, setUserCollegeFilter] = useState<string>('');

  // Modals
  const [isCollegeModalOpen, setIsCollegeModalOpen] = useState(false);
  const [editingCollegeModules, setEditingCollegeModules] = useState<CollegeTenant | null>(null);
  const [isPlanModalOpen, setIsPlanModalOpen] = useState(false);
  const [editingPlan, setEditingPlan] = useState<SubscriptionPlan | null>(null);
  const [isUserModalOpen, setIsUserModalOpen] = useState(false);

  // Access matrix state
  const [matrixScope, setMatrixScope] = useState<string>(
    platformState.colleges[0]?.id || 'GLOBAL_DEFAULT'
  );
  const [matrixRole, setMatrixRole] = useState<CollegeRole>('principal');

  // College Form State
  const [colForm, setColForm] = useState({
    name: '',
    code: '',
    city: '',
    affiliation: 'KP-TEVTA',
    email: '',
    phone: '',
    principalName: '',
    principalEmail: '',
    planId: platformState.plans[1]?.id || platformState.plans[0]?.id || 'plan_standard',
    billingCycle: 'monthly' as BillingCycle,
    status: 'Approved' as CollegeTenant['status'],
    principalCanManageMatrix: false,
  });

  // Plan Form State
  const [planForm, setPlanForm] = useState({
    code: '',
    name: '',
    description: '',
    monthlyPricePkr: 25000,
    yearlyPricePkr: 250000,
    maxStudents: 1000,
    maxTeachers: 80,
    maxDepartments: 8,
    active: true,
    enabledModules: [...ALL_TOGGLEABLE_MODULE_IDS] as PlatformModuleId[],
  });

  // College Principal Form State (Sysadmin provisions College Principals only)
  const [userForm, setUserForm] = useState({
    email: '',
    displayName: '',
    role: 'principal' as UserRole,
    collegeId: platformState.colleges[0]?.id || 'col_gct_peshawar',
    designation: 'College Principal',
    status: 'Approved' as PlatformUserEntry['status'],
  });

  // Data Reset & Factory Purge Workbench State
  const [resetCollegeId, setResetCollegeId] = useState<string>(
    platformState.colleges[0]?.id || 'gct_peshawar'
  );
  const [resetTargetState, setResetTargetState] = useState<ERPState>(() =>
    loadERPState(platformState.colleges[0]?.id || 'gct_peshawar')
  );
  const [loadingResetState, setLoadingResetState] = useState<boolean>(false);
  const [resetMode, setResetMode] = useState<DataResetMode>('student_only_keep_users');
  const [resetScopes, setResetScopes] = useState<DataResetCategory[]>([
    'students',
    'attendance_fines',
  ]);
  const [resetKeepUsersOnFactory, setResetKeepUsersOnFactory] = useState<boolean>(true);
  const [resetDeptId, setResetDeptId] = useState<string>('');
  const [resetYearFilter, setResetYearFilter] = useState<DataResetYearFilter>('2026');
  const [resetSpecificYear, setResetSpecificYear] = useState<number>(2026);
  const [resetReason, setResetReason] = useState<string>('');
  const [rejectingRequestId, setRejectingRequestId] = useState<string | null>(null);
  const [rejectNoteText, setRejectNoteText] = useState<string>('');
  const [resetConfirmModal, setResetConfirmModal] = useState<{
    open: boolean;
    title: string;
    subtitle: string;
    college: CollegeTenant;
    targetState: ERPState;
    scopes: DataResetCategory[];
    yearFilter: DataResetYearFilter;
    specificYear: number;
    scopeLevel: 'college' | 'department';
    targetDepartmentId?: string;
    targetDepartmentName?: string;
    initialReason: string;
    initialKeepUsers: boolean;
    requestId?: string;
    requestSummaryText?: string;
  } | null>(null);

  useEffect(() => {
    if (!resetCollegeId) return;
    let active = true;
    setLoadingResetState(true);
    loadCollegeStateForReset(resetCollegeId)
      .then((loaded) => {
        if (!active) return;
        setResetTargetState(loaded);
        if (loaded.departments?.length > 0 && !loaded.departments.some((d) => d.id === resetDeptId)) {
          setResetDeptId(loaded.departments[0].id);
        }
      })
      .finally(() => {
        if (active) setLoadingResetState(false);
      });
    return () => {
      active = false;
    };
  }, [resetCollegeId]);

  // Derived metrics
  const approvedColleges = platformState.colleges.filter((c) => c.status === 'Approved');
  const pendingColleges = platformState.colleges.filter((c) => c.status === 'Pending');
  const suspendedColleges = platformState.colleges.filter((c) => c.status === 'Suspended');
  const allResetRequests = platformState.resetRequests || [];
  const pendingResetRequests = allResetRequests.filter((r) => r.status === 'Pending');

  const estimatedMrrPkr = approvedColleges.reduce((sum, col) => {
    const plan = platformState.plans.find((p) => p.id === col.planId);
    if (!plan) return sum;
    return sum + (col.billingCycle === 'yearly' ? Math.round(plan.yearlyPricePkr / 12) : plan.monthlyPricePkr);
  }, 0);

  const estimatedArrPkr = approvedColleges.reduce((sum, col) => {
    const plan = platformState.plans.find((p) => p.id === col.planId);
    if (!plan) return sum;
    return sum + (col.billingCycle === 'yearly' ? plan.yearlyPricePkr : plan.monthlyPricePkr * 12);
  }, 0);

  const openCreateCollege = () => {
    setColForm({
      name: '',
      code: '',
      city: '',
      affiliation: 'KP-TEVTA',
      email: '',
      phone: '',
      principalName: '',
      principalEmail: '',
      planId: platformState.plans[1]?.id || platformState.plans[0]?.id || 'plan_standard',
      billingCycle: 'monthly',
      status: 'Approved',
      principalCanManageMatrix: false,
    });
    setIsCollegeModalOpen(true);
  };

  const handleSaveCollege = (e: React.FormEvent) => {
    e.preventDefault();
    if (!colForm.name.trim() || !colForm.code.trim() || !colForm.principalEmail.trim()) {
      addToast('College Name, Code, and Principal Email are required', 'error');
      return;
    }
    const plan = platformState.plans.find((p) => p.id === colForm.planId) || platformState.plans[0];
    const startDate = new Date().toISOString().slice(0, 10);
    const endObj = new Date();
    if (colForm.billingCycle === 'yearly') endObj.setFullYear(endObj.getFullYear() + 1);
    else endObj.setMonth(endObj.getMonth() + 1);

    createCollege({
      code: colForm.code.trim().toUpperCase(),
      name: colForm.name.trim(),
      city: colForm.city.trim(),
      affiliation: colForm.affiliation.trim(),
      email: colForm.email.trim() || colForm.principalEmail.trim(),
      phone: colForm.phone.trim(),
      status: colForm.status,
      planId: plan.id,
      billingCycle: colForm.billingCycle,
      subscriptionStartsAt: colForm.status === 'Approved' ? startDate : undefined,
      subscriptionEndsAt: colForm.status === 'Approved' ? endObj.toISOString().slice(0, 10) : undefined,
      principalName: colForm.principalName.trim() || 'Principal',
      principalEmail: colForm.principalEmail.trim().toLowerCase(),
      enabledModules: [...plan.enabledModules].slice(0, 25),
      roleModules: { ...platformState.defaultRoleModules },
      principalCanManageMatrix: colForm.principalCanManageMatrix,
    });
    setIsCollegeModalOpen(false);
  };

  const openPlanModal = (plan?: SubscriptionPlan) => {
    if (plan) {
      setEditingPlan(plan);
      setPlanForm({
        code: plan.code,
        name: plan.name,
        description: plan.description || '',
        monthlyPricePkr: plan.monthlyPricePkr,
        yearlyPricePkr: plan.yearlyPricePkr,
        maxStudents: plan.maxStudents,
        maxTeachers: plan.maxTeachers,
        maxDepartments: plan.maxDepartments ?? 10,
        active: plan.active,
        enabledModules: [...plan.enabledModules],
      });
    } else {
      setEditingPlan(null);
      setPlanForm({
        code: '',
        name: '',
        description: '',
        monthlyPricePkr: 25000,
        yearlyPricePkr: 250000,
        maxStudents: 1000,
        maxTeachers: 80,
        maxDepartments: 8,
        active: true,
        enabledModules: [...ALL_TOGGLEABLE_MODULE_IDS],
      });
    }
    setIsPlanModalOpen(true);
  };

  const handleSavePlan = (e: React.FormEvent) => {
    e.preventDefault();
    if (!planForm.name.trim() || !planForm.code.trim()) {
      addToast('Plan name and code are required', 'error');
      return;
    }
    if (planForm.enabledModules.length === 0) {
      addToast('Select at least 1 module for the plan', 'error');
      return;
    }
    if (editingPlan) {
      updatePlan(editingPlan.id, planForm);
    } else {
      createPlan(planForm);
    }
    setIsPlanModalOpen(false);
  };

  const openUserModal = (entry?: PlatformUserEntry) => {
    if (entry) {
      setUserForm({
        email: entry.email,
        displayName: entry.displayName,
        role: 'principal',
        collegeId: entry.collegeId || platformState.colleges[0]?.id || '',
        designation: entry.designation || 'College Principal',
        status: entry.status,
      });
    } else {
      setUserForm({
        email: '',
        displayName: '',
        role: 'principal',
        collegeId: platformState.colleges[0]?.id || 'col_gct_peshawar',
        designation: 'College Principal',
        status: 'Approved',
      });
    }
    setIsUserModalOpen(true);
  };

  const handleSaveUser = (e: React.FormEvent) => {
    e.preventDefault();
    if (!userForm.email.trim() || !userForm.displayName.trim() || !userForm.collegeId) {
      addToast('Principal Name, Google Email, and Assigned College are required', 'error');
      return;
    }
    upsertPlatformUser({
      email: userForm.email.trim().toLowerCase(),
      displayName: userForm.displayName.trim(),
      role: 'principal',
      collegeId: userForm.collegeId,
      programId: null,
      departmentId: null,
      designation: userForm.designation.trim() || getRoleDefaultDesignation('principal'),
      status: userForm.status,
    });
    setIsUserModalOpen(false);
  };

  // Filtered Colleges
  const filteredColleges = platformState.colleges.filter((c) => {
    if (collegeFilter !== 'ALL' && c.status !== collegeFilter) return false;
    if (collegeSearch.trim()) {
      const q = collegeSearch.toLowerCase();
      if (!`${c.name} ${c.code} ${c.city || ''} ${c.principalEmail}`.toLowerCase().includes(q)) {
        return false;
      }
    }
    return true;
  });

  // Sysadmin directory shows ONLY College Principal users with their College/Institute details
  const principalUsers = platformState.directory.filter((u) => u.role === 'principal');

  const filteredUsers = principalUsers.filter((u) => {
    if (userCollegeFilter && u.collegeId !== userCollegeFilter) return false;
    if (userSearch.trim()) {
      const q = userSearch.toLowerCase();
      const col = platformState.colleges.find((c) => c.id === u.collegeId);
      if (
        !`${u.displayName} ${u.email} ${u.designation || ''} ${col?.name || ''} ${col?.code || ''} ${
          col?.city || ''
        } ${col?.affiliation || ''}`
          .toLowerCase()
          .includes(q)
      ) {
        return false;
      }
    }
    return true;
  });

  // Active Access Matrix list
  const selectedMatrixCollege =
    matrixScope === 'GLOBAL_DEFAULT'
      ? null
      : platformState.colleges.find((c) => c.id === matrixScope) || null;
  const currentRoleModules: PlatformModuleId[] = selectedMatrixCollege
    ? selectedMatrixCollege.roleModules?.[matrixRole] ||
      platformState.defaultRoleModules[matrixRole] ||
      DEFAULT_ROLE_MODULES[matrixRole]
    : platformState.defaultRoleModules[matrixRole] || DEFAULT_ROLE_MODULES[matrixRole];

  const handleToggleRoleModule = (moduleId: PlatformModuleId) => {
    const exists = currentRoleModules.includes(moduleId);
    const next = exists
      ? currentRoleModules.filter((m) => m !== moduleId)
      : [...currentRoleModules, moduleId];
    if (selectedMatrixCollege) {
      updateCollegeRoleModules(selectedMatrixCollege.id, matrixRole, next);
    } else {
      updateDefaultRoleModules(matrixRole, next);
    }
  };

  const navigateTab = (tab: SectionTab, route: string) => {
    setActiveTab(tab);
    if (onNavigate) onNavigate(route);
  };

  return (
    <div className="space-y-6">
      {/* Platform Super-Admin Banner (Explicitly separated from any single college) */}
      <div className="bg-gradient-to-r from-slate-950 via-slate-900 to-indigo-950 rounded-2xl p-6 text-white shadow-xl border border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-amber-400 text-[11px] font-extrabold uppercase tracking-widest mb-1">
            <ShieldCheck size={14} />
            Multi-College SaaS Control Plane · Separated Platform Portal
          </div>
          <h1 className="text-xl lg:text-2xl font-black tracking-tight font-sans">
            Platform Super-Admin Console
          </h1>
          <p className="text-xs text-slate-300 mt-1 max-w-2xl">
            Signed in as <span className="font-semibold text-white">{session?.email}</span>. Manage independent college approvals, monthly & yearly subscriptions, per-role portal features, and Google user-to-department access across all institutions.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={openCreateCollege}
            className="px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold text-xs shadow-lg shadow-amber-500/20 flex items-center gap-2 transition-colors"
          >
            <Plus size={15} />
            <span>Register College</span>
          </button>
          <button
            type="button"
            onClick={() => openUserModal()}
            className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white font-bold text-xs border border-white/15 flex items-center gap-2 transition-colors"
          >
            <KeyRound size={15} />
            <span>Add College Principal</span>
          </button>
        </div>
      </div>

      {/* Section Switcher Bar */}
      <div className="bg-white rounded-2xl p-1.5 border border-slate-200/80 shadow-xs flex flex-wrap gap-1">
        {[
          { id: 'overview', label: 'Platform Overview', route: '#/app/platform-dashboard', icon: <Globe size={15} /> },
          {
            id: 'colleges',
            label: `Colleges & Approvals (${platformState.colleges.length})`,
            route: '#/app/platform-colleges',
            icon: <Building2 size={15} />,
            badge: pendingColleges.length,
          },
          { id: 'plans', label: `Subscription Plans (${platformState.plans.length})`, route: '#/app/platform-plans', icon: <CreditCard size={15} /> },
          { id: 'access', label: 'Portal Access Matrix', route: '#/app/platform-access', icon: <Sliders size={15} /> },
          { id: 'users', label: `College Principals (${principalUsers.length})`, route: '#/app/platform-users', icon: <Users size={15} /> },
          {
            id: 'reset',
            label: 'Data Reset & Purge',
            route: '#/app/platform-reset',
            icon: <RotateCcw size={15} />,
            badge: pendingResetRequests.length,
          },
        ].map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => navigateTab(tab.id as SectionTab, tab.route)}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition-all ${
                isActive
                  ? 'bg-slate-900 text-white shadow-sm'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              {tab.icon}
              <span>{tab.label}</span>
              {tab.badge !== undefined && tab.badge > 0 && (
                <span className="px-1.5 py-0.5 rounded bg-amber-500 text-slate-950 text-[10px] font-black tabular-nums">
                  {tab.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* TAB 1: PLATFORM OVERVIEW */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          {/* Firebase Cloud Sync & Demo Academic Data Restore Panel */}
          <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <div
                className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                  firebaseUser?.emailVerified
                    ? 'bg-emerald-50 text-emerald-600 border border-emerald-200'
                    : 'bg-amber-50 text-amber-600 border border-amber-200'
                }`}
              >
                <Cloud size={20} />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-sm font-extrabold text-slate-900">
                    Firebase Cloud Access &amp; Demo Testing Controls
                  </h2>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider ${
                      firebaseUser?.emailVerified
                        ? 'bg-emerald-100 text-emerald-700'
                        : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {firebaseUser?.emailVerified
                      ? `Connected: ${firebaseUser.email}`
                      : 'Local Testing Mode'}
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-1">
                  Restore GCT Peshawar academic demo records while keeping all user accounts, and push or pull live Firestore state across all roles.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {!firebaseUser?.emailVerified && (
                <button
                  type="button"
                  disabled={cloudBusy}
                  onClick={async () => {
                    setCloudBusy(true);
                    try {
                      await loginWithGoogle();
                    } finally {
                      setCloudBusy(false);
                    }
                  }}
                  className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs flex items-center gap-1.5 disabled:opacity-60 cursor-pointer"
                >
                  <ShieldCheck size={14} />
                  <span>Connect Google Firebase</span>
                </button>
              )}

              <button
                type="button"
                disabled={cloudBusy}
                onClick={async () => {
                  setCloudBusy(true);
                  try {
                    await restoreDemoData('col_gct_peshawar');
                  } finally {
                    setCloudBusy(false);
                  }
                }}
                className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs flex items-center gap-1.5 disabled:opacity-60 cursor-pointer"
              >
                <RefreshCw size={14} />
                <span>Restore Demo Data</span>
              </button>

              <button
                type="button"
                disabled={cloudBusy}
                onClick={async () => {
                  setCloudBusy(true);
                  try {
                    await syncCollegeToFirebaseNow('push', 'col_gct_peshawar');
                  } finally {
                    setCloudBusy(false);
                  }
                }}
                className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center gap-1.5 disabled:opacity-60 cursor-pointer"
              >
                <UploadCloud size={14} />
                <span>Push to Firebase</span>
              </button>

              <button
                type="button"
                disabled={cloudBusy}
                onClick={async () => {
                  setCloudBusy(true);
                  try {
                    await syncCollegeToFirebaseNow('pull', 'col_gct_peshawar');
                  } finally {
                    setCloudBusy(false);
                  }
                }}
                className="px-3.5 py-2 rounded-xl bg-white hover:bg-slate-50 text-slate-700 font-bold text-xs border border-slate-200 flex items-center gap-1.5 disabled:opacity-60 cursor-pointer"
              >
                <DownloadCloud size={14} />
                <span>Pull from Firebase</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-xs">
              <div className="flex items-center justify-between text-xs font-bold text-slate-500 uppercase tracking-wider">
                <span>Colleges Onboarded</span>
                <Building2 size={16} className="text-indigo-600" />
              </div>
              <div className="text-3xl font-black text-slate-900 mt-2 tabular-nums">
                {platformState.colleges.length}
              </div>
              <div className="text-[11px] text-slate-500 mt-1 tabular-nums">
                {approvedColleges.length} Approved · {pendingColleges.length} Pending · {suspendedColleges.length} Suspended
              </div>
            </div>

            <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-xs">
              <div className="flex items-center justify-between text-xs font-bold text-slate-500 uppercase tracking-wider">
                <span>Est. Monthly Revenue</span>
                <CreditCard size={16} className="text-emerald-600" />
              </div>
              <div className="text-3xl font-black text-slate-900 mt-2 tabular-nums">
                Rs. {estimatedMrrPkr.toLocaleString()}
              </div>
              <div className="text-[11px] text-emerald-700 font-semibold mt-1 tabular-nums">
                ARR: Rs. {estimatedArrPkr.toLocaleString()} / year
              </div>
            </div>

            <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-xs">
              <div className="flex items-center justify-between text-xs font-bold text-slate-500 uppercase tracking-wider">
                <span>Pending Approvals</span>
                <Clock size={16} className="text-amber-600" />
              </div>
              <div className="text-3xl font-black text-amber-600 mt-2 tabular-nums">
                {pendingColleges.length}
              </div>
              <div className="text-[11px] text-slate-500 mt-1">
                New colleges awaiting verification
              </div>
            </div>

            <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-xs">
              <div className="flex items-center justify-between text-xs font-bold text-slate-500 uppercase tracking-wider">
                <span>College Principals</span>
                <UserCheck size={16} className="text-sky-600" />
              </div>
              <div className="text-3xl font-black text-slate-900 mt-2 tabular-nums">
                {principalUsers.length}
              </div>
              <div className="text-[11px] text-slate-500 mt-1">
                Assigned institute heads across colleges
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Pending College Approval Queue */}
            <div className="lg:col-span-2 bg-white rounded-2xl p-6 border border-slate-200/80 shadow-xs">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h2 className="text-sm font-bold text-slate-900">College Approval Queue</h2>
                  <p className="text-xs text-slate-500">
                    Approve incoming technical college applications and activate their subscription plan
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => navigateTab('colleges', '#/app/platform-colleges')}
                  className="text-xs font-bold text-indigo-600 hover:underline"
                >
                  View All Colleges
                </button>
              </div>

              {pendingColleges.length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-400 border border-dashed border-slate-200 rounded-xl">
                  All college applications have been processed.
                </div>
              ) : (
                <div className="space-y-3">
                  {pendingColleges.map((col) => {
                    const plan = platformState.plans.find((p) => p.id === col.planId);
                    return (
                      <div
                        key={col.id}
                        className="p-4 rounded-xl bg-amber-50/50 border border-amber-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                      >
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-slate-900 text-sm">{col.name}</span>
                            <span className="px-2 py-0.5 rounded bg-slate-900 text-white font-mono text-[10px] font-bold">
                              {col.code}
                            </span>
                          </div>
                          <div className="text-xs text-slate-600">
                            Principal: <strong>{col.principalName}</strong> ({col.principalEmail}) · {col.city || 'KP'}
                          </div>
                          <div className="text-[11px] text-amber-800 font-semibold">
                            Requested Plan: {plan?.name || col.planId} · Billing: {col.billingCycle.toUpperCase()}
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => approveCollege(col.id)}
                            className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center gap-1.5"
                          >
                            <Check size={14} />
                            <span>Approve & Activate</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => rejectCollege(col.id)}
                            className="px-3 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold text-xs border border-rose-200"
                          >
                            Reject
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Platform Governance Activity */}
            <div className="bg-white rounded-2xl p-6 border border-slate-200/80 shadow-xs">
              <h2 className="text-sm font-bold text-slate-900 mb-1">Recent SaaS Activity</h2>
              <p className="text-xs text-slate-500 mb-4">Subscription, approval & access updates</p>
              <div className="space-y-3 max-h-80 overflow-y-auto pr-1">
                {platformState.platformAuditLogs.slice(0, 12).map((log) => (
                  <div key={log.id} className="p-3 rounded-xl bg-slate-50 border border-slate-100 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-indigo-700 font-mono text-[11px]">{log.action}</span>
                      <span className="text-[10px] text-slate-400">{formatDateTime(log.timestamp)}</span>
                    </div>
                    <p className="text-slate-600 mt-1 text-[11px] leading-relaxed">{log.details}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: COLLEGES & SUBSCRIPTION MANAGEMENT */}
      {activeTab === 'colleges' && (
        <div className="space-y-4">
          <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs flex flex-col sm:flex-row gap-3">
            <div className="flex-1 relative">
              <Search size={15} className="absolute left-3.5 top-2.5 text-slate-400" />
              <input
                type="text"
                placeholder="Search college by name, code, city, or principal email..."
                value={collegeSearch}
                onChange={(e) => setCollegeSearch(e.target.value)}
                className="w-full pl-9 pr-4 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs"
              />
            </div>

            <div className="flex flex-wrap gap-1.5">
              {['ALL', 'Pending', 'Approved', 'Suspended', 'Rejected'].map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setCollegeFilter(st)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors ${
                    collegeFilter === st
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-3">
            {filteredColleges.map((col) => {
              const plan = platformState.plans.find((p) => p.id === col.planId);
              const price = plan
                ? col.billingCycle === 'yearly'
                  ? `Rs. ${plan.yearlyPricePkr.toLocaleString()} / yr`
                  : `Rs. ${plan.monthlyPricePkr.toLocaleString()} / mo`
                : 'Custom';

              return (
                <div
                  key={col.id}
                  className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-xs space-y-4"
                >
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-base font-extrabold text-slate-900">{col.name}</h3>
                        <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-mono text-[11px] font-bold border border-slate-200">
                          {col.code}
                        </span>
                        <span
                          className={`px-2.5 py-0.5 rounded text-[10px] font-extrabold uppercase ${
                            col.status === 'Approved'
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : col.status === 'Pending'
                              ? 'bg-amber-50 text-amber-800 border border-amber-200'
                              : 'bg-rose-50 text-rose-700 border border-rose-200'
                          }`}
                        >
                          {col.status}
                        </span>
                      </div>

                      <div className="text-xs text-slate-600 flex flex-wrap items-center gap-x-4 gap-y-1">
                        <span>
                          Principal: <strong className="text-slate-800">{col.principalName}</strong> ({col.principalEmail})
                        </span>
                        {col.city && <span>City: {col.city}</span>}
                        {col.affiliation && <span>Affiliation: {col.affiliation}</span>}
                      </div>

                      <div className="text-[11px] text-slate-500 flex flex-wrap items-center gap-4 pt-0.5 tabular-nums">
                        <span>
                          Active Plan: <strong className="text-indigo-700">{plan?.name || col.planId}</strong> ({col.billingCycle.toUpperCase()} · {price})
                        </span>
                        <span>Modules Enabled: {col.enabledModules.length} / {ALL_PLATFORM_MODULES.length}</span>
                        {col.subscriptionEndsAt && <span>Renews: {formatDate(col.subscriptionEndsAt)}</span>}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {col.status !== 'Approved' && (
                        <button
                          type="button"
                          onClick={() => approveCollege(col.id)}
                          className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center gap-1.5"
                        >
                          <CheckCircle2 size={14} />
                          <span>Approve</span>
                        </button>
                      )}
                      {col.status === 'Approved' && (
                        <button
                          type="button"
                          onClick={() => suspendCollege(col.id)}
                          className="px-3 py-2 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-800 font-bold text-xs border border-amber-200 flex items-center gap-1.5"
                        >
                          <Ban size={14} />
                          <span>Suspend</span>
                        </button>
                      )}
                      {col.status === 'Pending' && (
                        <button
                          type="button"
                          onClick={() => rejectCollege(col.id)}
                          className="px-3 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold text-xs border border-rose-200"
                        >
                          Reject
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setEditingCollegeModules(col)}
                        className="px-3 py-2 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-bold text-xs border border-indigo-200 flex items-center gap-1.5"
                      >
                        <Settings2 size={14} />
                        <span>College Modules</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setResetCollegeId(col.id);
                          navigateTab('reset', '#/app/platform-reset');
                        }}
                        className="px-3 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold text-xs border border-rose-200 flex items-center gap-1.5"
                      >
                        <RotateCcw size={14} />
                        <span>Reset / Purge Data</span>
                      </button>
                    </div>
                  </div>

                  {/* Inline Plan & Billing Cycle Assignment */}
                  <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center gap-3 text-xs">
                    <span className="font-bold text-slate-600 uppercase text-[10px] tracking-wider">
                      Subscription Assignment:
                    </span>
                    <select
                      value={col.planId}
                      onChange={(e) => assignCollegePlan(col.id, e.target.value, col.billingCycle)}
                      className="px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-800"
                    >
                      {platformState.plans.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} (Rs. {p.monthlyPricePkr.toLocaleString()}/mo · Rs. {p.yearlyPricePkr.toLocaleString()}/yr)
                        </option>
                      ))}
                    </select>

                    <div className="inline-flex rounded-lg border border-slate-200 overflow-hidden bg-slate-50">
                      {(['monthly', 'yearly'] as BillingCycle[]).map((cycle) => (
                        <button
                          key={cycle}
                          type="button"
                          onClick={() => assignCollegePlan(col.id, col.planId, cycle)}
                          className={`px-3 py-1.5 text-[11px] font-bold capitalize transition-colors ${
                            col.billingCycle === cycle
                              ? 'bg-indigo-600 text-white'
                              : 'text-slate-600 hover:bg-slate-100'
                          }`}
                        >
                          {cycle}
                        </button>
                      ))}
                    </div>

                    <div className="sm:ml-auto flex items-center gap-2">
                      <span className="text-[11px] text-slate-500 font-semibold">
                        Principal User Portal Matrix:
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setPrincipalMatrixAccess(col.id, !col.principalCanManageMatrix)
                        }
                        className={`px-3 py-1.5 rounded-lg text-[11px] font-bold border transition-colors flex items-center gap-1.5 ${
                          col.principalCanManageMatrix
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                            : 'bg-slate-100 text-slate-600 border-slate-200 hover:bg-slate-200'
                        }`}
                      >
                        <Sliders size={12} />
                        <span>
                          {col.principalCanManageMatrix
                            ? 'Allowed for Principal'
                            : 'Sysadmin Only (Click to Grant)'}
                        </span>
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 3: SUBSCRIPTION PLANS (MONTHLY & YEARLY) */}
      {activeTab === 'plans' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-slate-900">Monthly & Yearly Subscription Plans</h2>
              <p className="text-xs text-slate-500">
                Define pricing tiers, student/teacher capacity limits, and included ERP modules
              </p>
            </div>
            <button
              type="button"
              onClick={() => openPlanModal()}
              className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs flex items-center gap-1.5"
            >
              <Plus size={15} />
              <span>New Plan</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {platformState.plans.map((plan) => {
              const annualSavings = Math.max(0, plan.monthlyPricePkr * 12 - plan.yearlyPricePkr);
              const subscribedCount = platformState.colleges.filter((c) => c.planId === plan.id).length;

              return (
                <div
                  key={plan.id}
                  className="bg-white rounded-2xl p-6 border border-slate-200/80 shadow-xs flex flex-col justify-between space-y-4"
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 font-mono text-[10px] font-bold border border-indigo-100">
                          {plan.code}
                        </span>
                        <h3 className="text-lg font-black text-slate-900 mt-1.5">{plan.name}</h3>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          plan.active ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'
                        }`}
                      >
                        {plan.active ? 'Active' : 'Archived'}
                      </span>
                    </div>

                    <p className="text-xs text-slate-600 leading-relaxed">{plan.description}</p>

                    <div className="grid grid-cols-2 gap-2 pt-2">
                      <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/70">
                        <div className="text-[10px] font-bold uppercase text-slate-500">Monthly Plan</div>
                        <div className="text-base font-black text-slate-900 tabular-nums mt-0.5">
                          Rs. {plan.monthlyPricePkr.toLocaleString()}
                        </div>
                        <div className="text-[10px] text-slate-400">per month</div>
                      </div>
                      <div className="p-3 rounded-xl bg-indigo-50/70 border border-indigo-200/70">
                        <div className="text-[10px] font-bold uppercase text-indigo-700">Yearly Plan</div>
                        <div className="text-base font-black text-indigo-950 tabular-nums mt-0.5">
                          Rs. {plan.yearlyPricePkr.toLocaleString()}
                        </div>
                        <div className="text-[10px] text-emerald-700 font-semibold">
                          {annualSavings > 0 ? `Save Rs. ${annualSavings.toLocaleString()}/yr` : 'Annual billing'}
                        </div>
                      </div>
                    </div>

                    <div className="text-xs text-slate-600 space-y-1 pt-2 border-t border-slate-100 tabular-nums">
                      <div>Capacity: Up to <strong>{plan.maxStudents.toLocaleString()}</strong> students · <strong>{plan.maxTeachers}</strong> teachers</div>
                      <div>Included Modules: <strong>{plan.enabledModules.length}</strong> / {ALL_PLATFORM_MODULES.length}</div>
                      <div>Active Subscribers: <strong>{subscribedCount}</strong> college(s)</div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 pt-3 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => openPlanModal(plan)}
                      className="flex-1 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs flex items-center justify-center gap-1.5"
                    >
                      <Edit3 size={14} />
                      <span>Edit Plan & Modules</span>
                    </button>
                    {subscribedCount === 0 && (
                      <button
                        type="button"
                        onClick={() => deletePlan(plan.id)}
                        className="p-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600"
                        title="Delete unused plan"
                      >
                        <Trash2 size={14} />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 4: PER-USER PORTAL MODULE AVAILABILITY MATRIX */}
      {activeTab === 'access' && (
        <div className="space-y-5">
          <div className="bg-white rounded-2xl p-6 border border-slate-200/80 shadow-xs space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  User Portal Feature & Module Matrix
                </h2>
                <p className="text-xs text-slate-500">
                  Control exactly which features are available inside each user role’s portal across all 17 college roles
                </p>
              </div>

              <div className="flex items-center gap-2">
                <label className="text-[11px] font-bold text-slate-500 uppercase">Target Scope:</label>
                <select
                  value={matrixScope}
                  onChange={(e) => setMatrixScope(e.target.value)}
                  className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold text-slate-800"
                >
                  <option value="GLOBAL_DEFAULT">Global Default Role Template</option>
                  {platformState.colleges.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.code})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {selectedMatrixCollege && (
              <div
                className={`p-4 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                  selectedMatrixCollege.principalCanManageMatrix
                    ? 'bg-emerald-50/70 border-emerald-200'
                    : 'bg-slate-50 border-slate-200'
                }`}
              >
                <div className="space-y-0.5 text-xs">
                  <div className="font-bold text-slate-900 flex items-center gap-2">
                    <Sliders size={14} className="text-indigo-600" />
                    <span>
                      Principal Delegation: User Portal Feature &amp; Module Matrix Control
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-600">
                    {selectedMatrixCollege.principalCanManageMatrix
                      ? `${selectedMatrixCollege.principalName} (${selectedMatrixCollege.principalEmail}) currently sees "User Portal Matrix" in their Principal sidebar and can check/uncheck modules for roles inside ${selectedMatrixCollege.name}.`
                      : `Currently controlled exclusively by Sysadmin. Enable this option if you want ${selectedMatrixCollege.principalName} to check/uncheck sidebar features for users inside ${selectedMatrixCollege.name}.`}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    setPrincipalMatrixAccess(
                      selectedMatrixCollege.id,
                      !selectedMatrixCollege.principalCanManageMatrix
                    )
                  }
                  className={`px-4 py-2 rounded-xl font-bold text-xs shrink-0 transition-colors ${
                    selectedMatrixCollege.principalCanManageMatrix
                      ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                      : 'bg-slate-900 hover:bg-slate-800 text-white'
                  }`}
                >
                  {selectedMatrixCollege.principalCanManageMatrix
                    ? 'Enabled for Principal (Click to Revoke)'
                    : 'Grant Access to Principal'}
                </button>
              </div>
            )}

            {/* Role Selector */}
            <div className="flex flex-wrap gap-1.5 pt-2 border-t border-slate-100">
              {COLLEGE_ROLES.map((role) => (
                <button
                  key={role}
                  type="button"
                  onClick={() => setMatrixRole(role)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors ${
                    matrixRole === role
                      ? 'bg-indigo-600 text-white border-indigo-600'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {getRoleDefaultDesignation(role)}
                </button>
              ))}
            </div>

            <div className="flex items-center justify-between pt-2 text-xs">
              <div className="text-slate-600">
                Configuring <strong className="text-indigo-700">{getRoleDefaultDesignation(matrixRole)}</strong> portal for{' '}
                <strong>{selectedMatrixCollege ? selectedMatrixCollege.name : 'Global Default Template'}</strong>{' '}
                ({currentRoleModules.length} of {ALL_PLATFORM_MODULES.length} enabled)
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    if (selectedMatrixCollege) {
                      updateCollegeRoleModules(selectedMatrixCollege.id, matrixRole, [...ALL_TOGGLEABLE_MODULE_IDS]);
                    } else {
                      updateDefaultRoleModules(matrixRole, [...ALL_TOGGLEABLE_MODULE_IDS]);
                    }
                  }}
                  className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-[11px]"
                >
                  Enable All
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const def = [...DEFAULT_ROLE_MODULES[matrixRole]];
                    if (selectedMatrixCollege) {
                      updateCollegeRoleModules(selectedMatrixCollege.id, matrixRole, def);
                    } else {
                      updateDefaultRoleModules(matrixRole, def);
                    }
                  }}
                  className="px-2.5 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-semibold text-[11px]"
                >
                  Reset Role Defaults
                </button>
              </div>
            </div>

            {/* Modules grouped by category */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 pt-2">
              {MODULE_CATEGORIES.map((cat) => {
                const catMods = ALL_PLATFORM_MODULES.filter((m) => m.category === cat);
                return (
                  <div key={cat} className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 space-y-2.5">
                    <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                      <Layers size={13} className="text-indigo-600" />
                      <span>{cat}</span>
                    </div>
                    <div className="space-y-1.5">
                      {catMods.map((mod) => {
                        const checked = currentRoleModules.includes(mod.id);
                        const disabledByCollegePlan =
                          selectedMatrixCollege && !selectedMatrixCollege.enabledModules.includes(mod.id);

                        return (
                          <label
                            key={mod.id}
                            className={`flex items-start gap-2.5 p-2 rounded-lg border cursor-pointer transition-colors ${
                              checked
                                ? 'bg-white border-indigo-200 shadow-2xs'
                                : 'bg-slate-100/60 border-transparent opacity-75'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => handleToggleRoleModule(mod.id)}
                              className="mt-0.5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                            />
                            <div className="min-w-0 flex-1">
                              <div className="text-xs font-bold text-slate-800 flex items-center justify-between gap-1">
                                <span>{mod.label}</span>
                                {disabledByCollegePlan && (
                                  <span className="text-[9px] font-extrabold text-amber-700 bg-amber-100 px-1.5 py-0.5 rounded">
                                    Off in College Plan
                                  </span>
                                )}
                              </div>
                              <div className="text-[10px] text-slate-500 leading-snug">{mod.description}</div>
                            </div>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: COLLEGE PRINCIPALS & INSTITUTE DIRECTORY */}
      {activeTab === 'users' && (
        <div className="space-y-4">
          <div className="bg-indigo-50 border border-indigo-200 rounded-2xl p-4 text-xs text-indigo-950 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="font-bold flex items-center gap-1.5">
                <KeyRound size={15} className="text-indigo-600" />
                College &amp; Institute Principals Directory
              </div>
              <p className="text-[11px] text-indigo-800 mt-0.5">
                Sysadmin manages <strong>College Principals</strong> and their assigned institutions only. College-level officers are managed inside each Principal&apos;s portal, and department staff are managed by each department&apos;s Chairman / HOD.
              </p>
            </div>
            <button
              type="button"
              onClick={() => openUserModal()}
              className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs shrink-0 flex items-center gap-1.5"
            >
              <Plus size={14} />
              <span>Add College Principal</span>
            </button>
          </div>

          <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs flex flex-col sm:flex-row gap-3">
            <div className="flex-1 relative">
              <Search size={15} className="absolute left-3.5 top-2.5 text-slate-400" />
              <input
                type="text"
                placeholder="Search principal by name, Gmail, college name, code or city..."
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                className="w-full pl-9 pr-4 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs"
              />
            </div>

            <select
              value={userCollegeFilter}
              onChange={(e) => setUserCollegeFilter(e.target.value)}
              className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs"
            >
              <option value="">All Colleges / Institutes</option>
              {platformState.colleges.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.code} — {c.name}
                </option>
              ))}
            </select>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  <th className="py-3 px-4">Principal &amp; Google Email</th>
                  <th className="py-3 px-4">College / Institute Details</th>
                  <th className="py-3 px-4">Plan &amp; Institute Status</th>
                  <th className="py-3 px-4">Principal Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredUsers.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-slate-400">
                      No college principal accounts found.
                    </td>
                  </tr>
                ) : (
                  filteredUsers.map((u) => {
                    const col = platformState.colleges.find((c) => c.id === u.collegeId);
                    const plan = col ? platformState.plans.find((p) => p.id === col.planId) : null;

                    return (
                      <tr key={u.id} className="hover:bg-slate-50/70">
                        <td className="py-3 px-4">
                          <div className="font-bold text-slate-900">{u.displayName}</div>
                          <div className="font-mono text-[11px] text-slate-500">{u.email}</div>
                          <div className="text-[10px] text-indigo-700 font-semibold mt-0.5">
                            {u.designation || getRoleDefaultDesignation(u.role)}
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          {col ? (
                            <div className="space-y-0.5">
                              <div className="font-bold text-slate-800">
                                {col.name}{' '}
                                <span className="ml-1 px-1.5 py-0.5 rounded bg-slate-900 text-white font-mono text-[10px]">
                                  {col.code}
                                </span>
                              </div>
                              <div className="text-[11px] text-slate-500">
                                {[col.city, col.affiliation, col.phone].filter(Boolean).join(' · ') || 'Registered Institute'}
                              </div>
                            </div>
                          ) : (
                            <span className="text-slate-400">{u.collegeId || 'Unassigned Institute'}</span>
                          )}
                        </td>
                        <td className="py-3 px-4">
                          {col ? (
                            <div className="space-y-1">
                              <div className="font-semibold text-slate-800">
                                {plan?.name || col.planId}{' '}
                                <span className="text-[10px] uppercase text-slate-400">
                                  ({col.billingCycle})
                                </span>
                              </div>
                              <span
                                className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold ${
                                  col.status === 'Approved'
                                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                    : col.status === 'Pending'
                                    ? 'bg-amber-50 text-amber-800 border border-amber-200'
                                    : 'bg-rose-50 text-rose-700 border border-rose-200'
                                }`}
                              >
                                Institute: {col.status}
                              </span>
                            </div>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>
                        <td className="py-3 px-4">
                          <div className="space-y-1">
                            <span
                              className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold ${
                                u.status === 'Approved'
                                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                  : u.status === 'Pending'
                                  ? 'bg-amber-50 text-amber-800 border border-amber-200'
                                  : 'bg-rose-50 text-rose-700 border border-rose-200'
                              }`}
                            >
                              {u.status}
                            </span>
                            {col && (
                              <div>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setPrincipalMatrixAccess(col.id, !col.principalCanManageMatrix)
                                  }
                                  className={`px-2 py-0.5 rounded text-[10px] font-bold border transition-colors ${
                                    col.principalCanManageMatrix
                                      ? 'bg-indigo-50 text-indigo-700 border-indigo-200 hover:bg-indigo-100'
                                      : 'bg-slate-50 text-slate-500 border-slate-200 hover:bg-slate-100'
                                  }`}
                                  title="Toggle whether this Principal can manage User Portal Feature & Module Matrix"
                                >
                                  Portal Matrix: {col.principalCanManageMatrix ? 'Allowed' : 'Sysadmin Only'}
                                </button>
                              </div>
                            )}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openUserModal(u)}
                              className="p-1.5 rounded-lg text-slate-500 hover:text-indigo-600 hover:bg-indigo-50"
                              title="Edit Principal / Assigned College"
                            >
                              <Edit3 size={14} />
                            </button>
                            {u.email.toLowerCase() !== BOOTSTRAP_OWNER_EMAIL.toLowerCase() &&
                              u.email !== session?.email && (
                                <button
                                  type="button"
                                  onClick={() => removePlatformUser(u.id)}
                                  className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50"
                                  title="Remove Principal Mapping"
                                >
                                  <Trash2 size={14} />
                                </button>
                              )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 6: COLLEGE DATA RESET & FACTORY PURGE */}
      {activeTab === 'reset' && (() => {
        const selectedResetCollege =
          platformState.colleges.find((c) => c.id === resetCollegeId) ||
          platformState.colleges[0];

        const effectiveDirectScopes: DataResetCategory[] =
          resetMode === 'factory_reset'
            ? resetKeepUsersOnFactory
              ? ['factory_full']
              : ['factory_full', 'users_roles']
            : resetMode === 'student_only_keep_users'
            ? resetScopes.filter((s) => s !== 'users_roles' && s !== 'factory_full')
            : resetScopes;

        const directImpact = calculateResetImpact(resetTargetState, {
          scopes: effectiveDirectScopes,
          yearFilter: resetYearFilter,
          specificYear: resetSpecificYear,
          scopeLevel: resetMode === 'department_reset' ? 'department' : 'college',
          targetDepartmentId: resetMode === 'department_reset' ? resetDeptId : undefined,
          keepUsersAndRoles:
            resetMode === 'student_only_keep_users'
              ? true
              : resetMode === 'factory_reset'
              ? resetKeepUsersOnFactory
              : !effectiveDirectScopes.includes('users_roles'),
          preservePrincipal: true,
          preserveProgramsAndDepts: resetMode !== 'factory_reset',
        });

        const handleOpenRequestModal = async (req: DataResetRequest) => {
          const col =
            platformState.colleges.find((c) => c.id === req.collegeId) || {
              id: req.collegeId,
              code: req.collegeCode,
              name: req.collegeName,
              status: 'Approved' as const,
              planId: 'plan_standard',
              billingCycle: 'monthly' as const,
              principalName: req.requestedByName,
              principalEmail: req.requestedByEmail,
              enabledModules: [...ALL_TOGGLEABLE_MODULE_IDS],
              createdAt: req.createdAt,
            };
          const liveState = await loadCollegeStateForReset(req.collegeId);
          setResetConfirmModal({
            open: true,
            title:
              req.resetMode === 'factory_reset'
                ? `Execute Factory Reset: ${col.name}`
                : `Verify & Execute Reset Request: ${col.code}`,
            subtitle: `Requested by ${req.requestedByName} (${req.requestedByRole.toUpperCase()}) · ${req.requestedByEmail}`,
            college: col,
            targetState: liveState,
            scopes: req.selectedScopes,
            yearFilter: req.yearFilter,
            specificYear: req.specificYear || 2026,
            scopeLevel: req.scopeLevel,
            targetDepartmentId: req.targetDepartmentId,
            targetDepartmentName: req.targetDepartmentName,
            initialReason: req.reason,
            initialKeepUsers: !req.selectedScopes.includes('users_roles'),
            requestId: req.id,
            requestSummaryText: `Principal / Head Reason: "${req.reason}"${
              req.message ? ` · Detailed Message: "${req.message}"` : ''
            }`,
          });
        };

        const handleOpenDirectSysadminModal = () => {
          if (!selectedResetCollege) return;
          if (effectiveDirectScopes.length === 0) {
            addToast('Select at least one dataset category before proceeding.', 'error');
            return;
          }
          if (resetMode === 'department_reset' && !resetDeptId) {
            addToast('Please select a target department for department reset.', 'error');
            return;
          }
          const deptName =
            resetMode === 'department_reset'
              ? resetTargetState.departments.find((d) => d.id === resetDeptId)?.name
              : undefined;

          setResetConfirmModal({
            open: true,
            title:
              resetMode === 'factory_reset'
                ? `Factory Reset Verification: ${selectedResetCollege.name}`
                : `Protected College Data Purge: ${selectedResetCollege.code}`,
            subtitle:
              'Sysadmin resets never execute immediately — verify Year (2026 / historical), safeguards, and confirmation phrase.',
            college: selectedResetCollege,
            targetState: resetTargetState,
            scopes: effectiveDirectScopes,
            yearFilter: resetYearFilter,
            specificYear: resetSpecificYear,
            scopeLevel: resetMode === 'department_reset' ? 'department' : 'college',
            targetDepartmentId: resetMode === 'department_reset' ? resetDeptId : undefined,
            targetDepartmentName: deptName,
            initialReason: resetReason.trim(),
            initialKeepUsers:
              resetMode === 'student_only_keep_users'
                ? true
                : resetMode === 'factory_reset'
                ? resetKeepUsersOnFactory
                : !effectiveDirectScopes.includes('users_roles'),
          });
        };

        return (
          <div className="space-y-6">
            {/* Warning Banner */}
            <div className="bg-rose-950 text-white rounded-2xl p-5 border border-rose-800/70 shadow-lg flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-rose-500/25 border border-rose-400/40 flex items-center justify-center shrink-0">
                  <ShieldAlert size={20} className="text-rose-200" />
                </div>
                <div>
                  <div className="text-[11px] font-extrabold uppercase tracking-wider text-rose-200">
                    Protected Multi-Step Verification Engine
                  </div>
                  <h2 className="text-base font-black">
                    College Data Deletion, Selective Reset &amp; Factory Purge Console
                  </h2>
                  <p className="text-xs text-rose-100/80 mt-0.5 max-w-2xl">
                    Review Principal &amp; HOD reset requests with their reason and message, or configure a custom purge with mandatory Year (2026 / historical / all) filtering, User &amp; Role safeguards, JSON backup, and typed phrase confirmation.
                  </p>
                </div>
              </div>
              <div className="px-3.5 py-2 rounded-xl bg-white/10 border border-white/15 text-xs shrink-0">
                <span className="font-bold text-amber-300">{pendingResetRequests.length}</span> Pending Request(s)
              </div>
            </div>

            {/* Incoming Requests Queue from Principals & Dept Heads */}
            <div className="bg-white rounded-2xl p-6 border border-slate-200/80 shadow-xs space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                    <History size={16} className="text-indigo-600" />
                    <span>Incoming Reset &amp; Factory Purge Notifications ({allResetRequests.length})</span>
                  </h3>
                  <p className="text-xs text-slate-500">
                    Submitted by College Principals (or Department Heads) with exact category selections, reason, and message
                  </p>
                </div>
              </div>

              {allResetRequests.length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-400 border border-dashed border-slate-200 rounded-xl">
                  No college reset requests received yet. Principals can submit requests from their Data Reset console.
                </div>
              ) : (
                <div className="space-y-3">
                  {allResetRequests.map((req) => (
                    <div
                      key={req.id}
                      className={`p-4 rounded-xl border text-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4 ${
                        req.status === 'Pending'
                          ? 'bg-amber-50/50 border-amber-200'
                          : req.status === 'Completed'
                          ? 'bg-emerald-50/40 border-emerald-200/70'
                          : 'bg-slate-50 border-slate-200 opacity-80'
                      }`}
                    >
                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-black text-slate-900 text-sm">
                            {req.collegeName}
                          </span>
                          <span className="px-2 py-0.5 rounded bg-slate-900 text-white font-mono text-[10px] font-bold">
                            {req.collegeCode}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-extrabold uppercase ${
                              req.status === 'Pending'
                                ? 'bg-amber-100 text-amber-900'
                                : req.status === 'Completed'
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-rose-100 text-rose-800'
                            }`}
                          >
                            {req.status}
                          </span>
                          <span className="px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 font-bold text-[10px] border border-indigo-200">
                            {req.scopeLevel === 'department'
                              ? `Dept: ${req.targetDepartmentName || req.targetDepartmentId}`
                              : 'College-Wide'}
                          </span>
                          <span className="px-2 py-0.5 rounded bg-white text-slate-700 font-bold text-[10px] border border-slate-200">
                            Year:{' '}
                            {req.yearFilter === 'all_years'
                              ? 'All Years'
                              : req.yearFilter === 'before_2026'
                              ? `Before ${req.specificYear || 2026}`
                              : req.specificYear || 2026}
                          </span>
                        </div>

                        <div className="text-slate-600">
                          Requested by <strong>{req.requestedByName}</strong> ({req.requestedByRole.toUpperCase()} ·{' '}
                          <span className="font-mono">{req.requestedByEmail}</span>) · {formatDateTime(req.createdAt)}
                        </div>

                        <div className="text-slate-800">
                          <strong>Reason:</strong> {req.reason}
                        </div>

                        {req.message && (
                          <div className="p-2.5 rounded-lg bg-white border border-slate-200 text-slate-700">
                            <strong>Principal / Head Message:</strong> {req.message}
                          </div>
                        )}

                        <div className="flex flex-wrap gap-1 pt-0.5">
                          {req.selectedScopes.map((sc) => (
                            <span
                              key={sc}
                              className="px-2 py-0.5 rounded bg-white border border-slate-200 text-[10px] font-bold text-slate-700"
                            >
                              {sc === 'factory_full'
                                ? 'Full Factory Reset'
                                : sc === 'department_only'
                                ? 'Department Scope'
                                : RESET_CATEGORY_META.find((m) => m.id === sc)?.label || sc}
                            </span>
                          ))}
                        </div>

                        {req.sysadminNotes && (
                          <div className="text-[11px] text-slate-600 italic">
                            Sysadmin Note: {req.sysadminNotes}
                          </div>
                        )}
                      </div>

                      {req.status === 'Pending' && (
                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleOpenRequestModal(req)}
                            className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold flex items-center gap-1.5 shadow-sm"
                          >
                            <Lock size={14} />
                            <span>Review &amp; Execute Reset</span>
                          </button>

                          {rejectingRequestId === req.id ? (
                            <div className="flex items-center gap-1.5">
                              <input
                                type="text"
                                value={rejectNoteText}
                                onChange={(e) => setRejectNoteText(e.target.value)}
                                placeholder="Decline note..."
                                className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs"
                              />
                              <button
                                type="button"
                                onClick={async () => {
                                  await rejectDataResetRequest(
                                    req.id,
                                    rejectNoteText || 'Declined by Platform Sysadmin'
                                  );
                                  setRejectingRequestId(null);
                                  setRejectNoteText('');
                                }}
                                className="px-3 py-1.5 rounded-lg bg-slate-900 text-white font-bold"
                              >
                                Confirm
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setRejectingRequestId(null);
                                  setRejectNoteText('');
                                }}
                                className="px-2 py-1.5 rounded-lg bg-slate-100 text-slate-600"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setRejectingRequestId(req.id)}
                              className="px-3.5 py-2 rounded-xl bg-white hover:bg-slate-100 text-slate-700 font-bold border border-slate-200 flex items-center gap-1"
                            >
                              <XCircle size={14} />
                              <span>Decline</span>
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Direct Sysadmin College Reset / Factory Purge Builder */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <div className="lg:col-span-2 bg-white rounded-2xl p-6 border border-slate-200/80 shadow-xs space-y-5 text-xs">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-extrabold text-slate-900">
                      Direct College Data Purge &amp; Factory Reset Workbench
                    </h3>
                    <p className="text-xs text-slate-500">
                      Choose institution, dataset scope, and academic year (2026 / older / all), then unlock Advanced Verification.
                    </p>
                  </div>
                  {loadingResetState && (
                    <span className="text-[11px] font-semibold text-indigo-600">
                      Loading live college state...
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Target Institution *</label>
                    <select
                      value={resetCollegeId}
                      onChange={(e) => setResetCollegeId(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 font-semibold"
                    >
                      {platformState.colleges.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name} ({c.code})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Reset Preset Mode</label>
                    <select
                      value={resetMode}
                      onChange={(e) => {
                        const mode = e.target.value as DataResetMode;
                        setResetMode(mode);
                        if (mode === 'student_only_keep_users') {
                          setResetScopes(['students', 'attendance_fines']);
                        } else if (mode === 'factory_reset') {
                          setResetScopes(['factory_full']);
                        } else if (mode === 'department_reset') {
                          setResetScopes(['department_only', 'students', 'attendance_fines', 'academics']);
                        } else {
                          setResetScopes(['students']);
                        }
                      }}
                      className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 font-semibold"
                    >
                      <option value="student_only_keep_users">
                        Students &amp; Operational Data (Keep Users &amp; Roles)
                      </option>
                      <option value="custom_selective">Custom Selective Categories</option>
                      <option value="department_reset">Specific Department Reset</option>
                      <option value="factory_reset">Full College Factory Reset</option>
                    </select>
                  </div>
                </div>

                {resetMode === 'department_reset' && (
                  <div className="p-3.5 rounded-xl bg-sky-50 border border-sky-200 space-y-1.5">
                    <label className="block font-bold text-sky-950">Target Department *</label>
                    <select
                      value={resetDeptId}
                      onChange={(e) => setResetDeptId(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-white border border-sky-300 font-semibold"
                    >
                      {resetTargetState.departments.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.name} ({d.code})
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {resetMode === 'factory_reset' ? (
                  <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 space-y-2.5">
                    <div className="font-bold text-rose-950">Full Factory Reset Options</div>
                    <label className="flex items-start gap-2.5 p-3 rounded-xl bg-white border border-rose-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={resetKeepUsersOnFactory}
                        onChange={(e) => setResetKeepUsersOnFactory(e.target.checked)}
                        className="mt-0.5 rounded border-rose-400 text-rose-600"
                      />
                      <div>
                        <div className="font-bold text-slate-900">
                          Preserve Users &amp; Role Accounts (Reset Data Without Deleting Users &amp; Roles)
                        </div>
                        <div className="text-[11px] text-slate-500">
                          Uncheck if you want to also purge staff, teacher, student &amp; parent login accounts.
                        </div>
                      </div>
                    </label>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <label className="block font-bold text-slate-700 uppercase text-[10px] tracking-wider">
                      Data Categories to Purge
                    </label>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {RESET_CATEGORY_META.map((cat) => {
                        const lockedOff =
                          resetMode === 'student_only_keep_users' && cat.id === 'users_roles';
                        const checked = !lockedOff && resetScopes.includes(cat.id);
                        return (
                          <label
                            key={cat.id}
                            className={`flex items-start gap-2.5 p-3 rounded-xl border transition-colors ${
                              lockedOff
                                ? 'bg-slate-100 border-slate-200 opacity-50 cursor-not-allowed'
                                : checked
                                ? 'bg-indigo-50/70 border-indigo-300 cursor-pointer'
                                : 'bg-white border-slate-200 hover:bg-slate-50 cursor-pointer'
                            }`}
                          >
                            <input
                              type="checkbox"
                              disabled={lockedOff}
                              checked={checked}
                              onChange={() =>
                                setResetScopes((prev) =>
                                  prev.includes(cat.id)
                                    ? prev.filter((x) => x !== cat.id)
                                    : [...prev, cat.id]
                                )
                              }
                              className="mt-0.5 rounded border-slate-300 text-indigo-600"
                            />
                            <div>
                              <div className="font-bold text-slate-900">{cat.label}</div>
                              <div className="text-[10px] text-slate-500 leading-snug">{cat.description}</div>
                            </div>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Year Options */}
                <div className="space-y-2">
                  <label className="block font-bold text-slate-700 uppercase text-[10px] tracking-wider">
                    Academic Year Filter (2026 / Historical / All)
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    {[
                      { id: '2026' as const, label: `Year ${resetSpecificYear} Only` },
                      { id: 'before_2026' as const, label: `Before ${resetSpecificYear}` },
                      { id: 'all_years' as const, label: 'All Years (Complete)' },
                    ].map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setResetYearFilter(opt.id)}
                        className={`p-3 rounded-xl border font-bold flex items-center gap-2 transition-colors ${
                          resetYearFilter === opt.id
                            ? 'bg-slate-900 text-white border-slate-900'
                            : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        <Calendar size={13} />
                        <span>{opt.label}</span>
                      </button>
                    ))}
                  </div>

                  {resetYearFilter !== 'all_years' && (
                    <div className="flex items-center gap-3 p-3 rounded-xl bg-slate-50 border border-slate-200">
                      <span className="font-bold text-slate-700">Target Year:</span>
                      <input
                        type="number"
                        min={2020}
                        max={2035}
                        value={resetSpecificYear}
                        onChange={(e) => setResetSpecificYear(Number(e.target.value) || 2026)}
                        className="w-24 px-3 py-1.5 rounded-lg border border-slate-300 bg-white font-mono font-bold tabular-nums"
                      />
                    </div>
                  )}
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Administrative Justification (required in verification step)
                  </label>
                  <input
                    type="text"
                    value={resetReason}
                    onChange={(e) => setResetReason(e.target.value)}
                    placeholder="e.g. Annual 2026 student database archive reset approved by management"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200"
                  />
                </div>

                <div className="flex justify-end pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={handleOpenDirectSysadminModal}
                    className="px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-extrabold flex items-center gap-2 shadow-md transition-colors"
                  >
                    <Lock size={15} />
                    <span>Proceed to Advanced Verification</span>
                  </button>
                </div>
              </div>

              {/* Impact Preview Card */}
              <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-xs space-y-4 text-xs h-fit">
                <div>
                  <div className="text-[10px] font-bold uppercase tracking-wider text-rose-600">
                    Target College Impact Preview
                  </div>
                  <h3 className="text-base font-extrabold text-slate-900 mt-0.5 tabular-nums">
                    {directImpact.totalAffectedRecords.toLocaleString()} Records Selected
                  </h3>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Institution: <strong>{selectedResetCollege?.name || resetCollegeId}</strong>
                  </p>
                </div>

                <div className="space-y-2 tabular-nums">
                  {[
                    { label: 'Students & Promotions', count: directImpact.students },
                    { label: 'Attendance, Leaves & Warnings', count: directImpact.attendanceAndLeaves },
                    { label: 'Absentee Fines Ledger', count: directImpact.fines },
                    { label: 'Courses & Timetable', count: directImpact.coursesAndTimetable },
                    { label: 'IMS & Audit Logs', count: directImpact.imsAndGovernance },
                    { label: 'Users, Staff & Roles', count: directImpact.accountsAndUsers },
                  ].map((row) => (
                    <div
                      key={row.label}
                      className="p-2.5 rounded-xl bg-slate-50 border border-slate-100 flex items-center justify-between"
                    >
                      <span className="text-slate-600">{row.label}</span>
                      <span className="font-mono font-extrabold text-slate-900">{row.count}</span>
                    </div>
                  ))}
                </div>

                <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-[11px] text-amber-950 leading-relaxed">
                  <strong>No Direct Delete Policy:</strong> Clicking &ldquo;Proceed to Advanced Verification&rdquo; opens a multi-step check requiring JSON backup option, Year confirmation, and typed phrase verification.
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* MODAL: REGISTER NEW COLLEGE */}
      {isCollegeModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
              <h3 className="font-bold text-slate-900 text-sm">Register & Provision New College</h3>
              <button type="button" onClick={() => setIsCollegeModalOpen(false)}>
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleSaveCollege} className="p-6 space-y-3.5 text-xs">
              <div className="grid grid-cols-3 gap-3">
                <div className="col-span-2">
                  <label className="block font-bold text-slate-700 mb-1">College Full Name *</label>
                  <input
                    type="text"
                    required
                    value={colForm.name}
                    onChange={(e) => setColForm({ ...colForm, name: e.target.value })}
                    placeholder="e.g. GCT Swat"
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Short Code *</label>
                  <input
                    type="text"
                    required
                    value={colForm.code}
                    onChange={(e) => setColForm({ ...colForm, code: e.target.value })}
                    placeholder="GCT-SWT"
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 uppercase font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Principal Full Name *</label>
                  <input
                    type="text"
                    required
                    value={colForm.principalName}
                    onChange={(e) => setColForm({ ...colForm, principalName: e.target.value })}
                    placeholder="Prof. Engr. ..."
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Principal Google Email *</label>
                  <input
                    type="email"
                    required
                    value={colForm.principalEmail}
                    onChange={(e) => setColForm({ ...colForm, principalEmail: e.target.value })}
                    placeholder="principal@gctswat.edu.pk"
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">City</label>
                  <input
                    type="text"
                    value={colForm.city}
                    onChange={(e) => setColForm({ ...colForm, city: e.target.value })}
                    placeholder="Swat"
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Affiliation Board</label>
                  <input
                    type="text"
                    value={colForm.affiliation}
                    onChange={(e) => setColForm({ ...colForm, affiliation: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Subscription Plan</label>
                  <select
                    value={colForm.planId}
                    onChange={(e) => setColForm({ ...colForm, planId: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200"
                  >
                    {platformState.plans.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Billing Cycle</label>
                  <select
                    value={colForm.billingCycle}
                    onChange={(e) => setColForm({ ...colForm, billingCycle: e.target.value as BillingCycle })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200"
                  >
                    <option value="monthly">Monthly</option>
                    <option value="yearly">Yearly</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Initial Status</label>
                  <select
                    value={colForm.status}
                    onChange={(e) => setColForm({ ...colForm, status: e.target.value as any })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200"
                  >
                    <option value="Approved">Approved</option>
                    <option value="Pending">Pending</option>
                  </select>
                </div>
              </div>

              <label className="flex items-center gap-2.5 p-3 rounded-xl bg-slate-50 border border-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={colForm.principalCanManageMatrix}
                  onChange={(e) =>
                    setColForm({ ...colForm, principalCanManageMatrix: e.target.checked })
                  }
                  className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                />
                <div>
                  <div className="font-bold text-slate-800">
                    Allow Principal to manage User Portal Feature &amp; Module Matrix
                  </div>
                  <div className="text-[10px] text-slate-500">
                    Leave unchecked to keep role sidebar feature configuration controlled by Sysadmin.
                  </div>
                </div>
              </label>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsCollegeModalOpen(false)}
                  className="px-4 py-2 rounded-xl bg-slate-100 font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-slate-900 text-white font-bold"
                >
                  Provision College
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: TOGGLE ENABLED MODULES FOR A SPECIFIC COLLEGE */}
      {editingCollegeModules && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl shadow-2xl max-w-2xl w-full max-h-[85vh] flex flex-col overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
              <div>
                <h3 className="font-bold text-slate-900 text-sm">
                  College Feature Access: {editingCollegeModules.name}
                </h3>
                <p className="text-[11px] text-slate-500">
                  Enable or disable ERP modules specifically for this institution
                </p>
              </div>
              <button type="button" onClick={() => setEditingCollegeModules(null)}>
                <X size={18} />
              </button>
            </div>
            <div className="p-6 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
              {ALL_PLATFORM_MODULES.map((mod) => {
                const liveCol =
                  platformState.colleges.find((c) => c.id === editingCollegeModules.id) ||
                  editingCollegeModules;
                const enabled = liveCol.enabledModules.includes(mod.id);
                return (
                  <label
                    key={mod.id}
                    className={`flex items-start gap-2.5 p-2.5 rounded-xl border cursor-pointer ${
                      enabled ? 'bg-indigo-50/50 border-indigo-200' : 'bg-slate-50 border-slate-200 opacity-70'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={enabled}
                      onChange={() => toggleCollegeModule(liveCol.id, mod.id)}
                      className="mt-0.5 rounded border-slate-300 text-indigo-600"
                    />
                    <div>
                      <div className="font-bold text-slate-800">{mod.label}</div>
                      <div className="text-[10px] text-slate-500">{mod.description}</div>
                    </div>
                  </label>
                );
              })}
            </div>
            <div className="px-6 py-3 border-t border-slate-100 flex justify-end">
              <button
                type="button"
                onClick={() => setEditingCollegeModules(null)}
                className="px-5 py-2 rounded-xl bg-slate-900 text-white font-bold text-xs"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: CREATE / EDIT SUBSCRIPTION PLAN */}
      {isPlanModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl shadow-2xl max-w-2xl w-full max-h-[90vh] flex flex-col overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
              <h3 className="font-bold text-slate-900 text-sm">
                {editingPlan ? `Edit Plan: ${editingPlan.name}` : 'Create Subscription Plan'}
              </h3>
              <button type="button" onClick={() => setIsPlanModalOpen(false)}>
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleSavePlan} className="p-6 overflow-y-auto space-y-4 text-xs">
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Plan Code *</label>
                  <input
                    type="text"
                    required
                    value={planForm.code}
                    onChange={(e) => setPlanForm({ ...planForm, code: e.target.value.toUpperCase() })}
                    placeholder="PRO"
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 font-mono"
                  />
                </div>
                <div className="col-span-2">
                  <label className="block font-bold text-slate-700 mb-1">Plan Name *</label>
                  <input
                    type="text"
                    required
                    value={planForm.name}
                    onChange={(e) => setPlanForm({ ...planForm, name: e.target.value })}
                    placeholder="Technical College Pro"
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Description</label>
                <input
                  type="text"
                  value={planForm.description}
                  onChange={(e) => setPlanForm({ ...planForm, description: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200"
                />
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Monthly (PKR)</label>
                  <input
                    type="number"
                    min={0}
                    value={planForm.monthlyPricePkr}
                    onChange={(e) => setPlanForm({ ...planForm, monthlyPricePkr: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 tabular-nums"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Yearly (PKR)</label>
                  <input
                    type="number"
                    min={0}
                    value={planForm.yearlyPricePkr}
                    onChange={(e) => setPlanForm({ ...planForm, yearlyPricePkr: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 tabular-nums"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Max Students</label>
                  <input
                    type="number"
                    min={10}
                    value={planForm.maxStudents}
                    onChange={(e) => setPlanForm({ ...planForm, maxStudents: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 tabular-nums"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Max Teachers</label>
                  <input
                    type="number"
                    min={1}
                    value={planForm.maxTeachers}
                    onChange={(e) => setPlanForm({ ...planForm, maxTeachers: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 tabular-nums"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-2">
                  Included ERP Modules ({planForm.enabledModules.length} selected)
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-56 overflow-y-auto p-3 rounded-xl bg-slate-50 border border-slate-200">
                  {ALL_PLATFORM_MODULES.map((m) => {
                    const checked = planForm.enabledModules.includes(m.id);
                    return (
                      <label key={m.id} className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => {
                            const next = checked
                              ? planForm.enabledModules.filter((id) => id !== m.id)
                              : [...planForm.enabledModules, m.id];
                            setPlanForm({ ...planForm, enabledModules: next });
                          }}
                          className="rounded border-slate-300 text-indigo-600"
                        />
                        <span className="font-medium text-slate-700 truncate">{m.label}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsPlanModalOpen(false)}
                  className="px-4 py-2 rounded-xl bg-slate-100 font-semibold"
                >
                  Cancel
                </button>
                <button type="submit" className="px-5 py-2 rounded-xl bg-slate-900 text-white font-bold">
                  {editingPlan ? 'Save Plan' : 'Create Plan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: ADD / ASSIGN COLLEGE PRINCIPAL */}
      {isUserModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
              <h3 className="font-bold text-slate-900 text-sm">Add / Assign College Principal</h3>
              <button type="button" onClick={() => setIsUserModalOpen(false)}>
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleSaveUser} className="p-6 space-y-3.5 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Principal Google Email *</label>
                <input
                  type="email"
                  required
                  value={userForm.email}
                  onChange={(e) => setUserForm({ ...userForm, email: e.target.value })}
                  placeholder="principal@college.edu.pk"
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 font-mono"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Principal Full Name *</label>
                <input
                  type="text"
                  required
                  value={userForm.displayName}
                  onChange={(e) => setUserForm({ ...userForm, displayName: e.target.value })}
                  placeholder="Prof. Dr. Engr. ..."
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Portal Role</label>
                  <div className="w-full px-3 py-2 rounded-xl bg-indigo-50 border border-indigo-200 font-bold text-indigo-900">
                    College Principal
                  </div>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Account Status</label>
                  <select
                    value={userForm.status}
                    onChange={(e) => setUserForm({ ...userForm, status: e.target.value as any })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200"
                  >
                    <option value="Approved">Approved</option>
                    <option value="Pending">Pending</option>
                    <option value="Suspended">Suspended</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Assigned College / Institute *</label>
                <select
                  required
                  value={userForm.collegeId}
                  onChange={(e) => setUserForm({ ...userForm, collegeId: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200"
                >
                  {platformState.colleges.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.code}){c.city ? ` · ${c.city}` : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Official Designation</label>
                <input
                  type="text"
                  value={userForm.designation}
                  onChange={(e) => setUserForm({ ...userForm, designation: e.target.value })}
                  placeholder={getRoleDefaultDesignation('principal')}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsUserModalOpen(false)}
                  className="px-4 py-2 rounded-xl bg-slate-100 font-semibold"
                >
                  Cancel
                </button>
                <button type="submit" className="px-5 py-2 rounded-xl bg-indigo-600 text-white font-bold">
                  Save Principal Account
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: ADVANCED RESET / FACTORY PURGE VERIFICATION */}
      {resetConfirmModal && (
        <AdvancedResetConfirmModal
          isOpen={resetConfirmModal.open}
          onClose={() => setResetConfirmModal(null)}
          title={resetConfirmModal.title}
          subtitle={resetConfirmModal.subtitle}
          college={resetConfirmModal.college}
          targetState={resetConfirmModal.targetState}
          initialScopes={resetConfirmModal.scopes}
          initialYearFilter={resetConfirmModal.yearFilter}
          initialSpecificYear={resetConfirmModal.specificYear}
          scopeLevel={resetConfirmModal.scopeLevel}
          targetDepartmentId={resetConfirmModal.targetDepartmentId}
          targetDepartmentName={resetConfirmModal.targetDepartmentName}
          initialReason={resetConfirmModal.initialReason}
          initialKeepUsers={resetConfirmModal.initialKeepUsers}
          allowFactoryOptions={true}
          allowUserPurgeToggle={true}
          requestSummaryText={resetConfirmModal.requestSummaryText}
          onConfirmExecute={async (finalParams) => {
            await executeCollegeDataReset({
              collegeId: resetConfirmModal.college.id,
              scopes: finalParams.scopes,
              yearFilter: finalParams.yearFilter,
              specificYear: finalParams.specificYear,
              scopeLevel: resetConfirmModal.scopeLevel,
              targetDepartmentId: resetConfirmModal.targetDepartmentId,
              keepUsersAndRoles: finalParams.keepUsersAndRoles,
              preservePrincipal: finalParams.preservePrincipal,
              preserveProgramsAndDepts: finalParams.preserveProgramsAndDepts,
              reason: finalParams.reason,
              requestId: resetConfirmModal.requestId,
              sysadminNotes: finalParams.sysadminNotes,
            });
            if (resetConfirmModal.college.id === resetCollegeId) {
              const refreshed = await loadCollegeStateForReset(resetCollegeId);
              setResetTargetState(refreshed);
            }
          }}
        />
      )}
    </div>
  );
};
