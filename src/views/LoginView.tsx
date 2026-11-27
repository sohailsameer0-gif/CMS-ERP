import React, { useMemo, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { useERP } from '../context/ERPContext';
import { BillingCycle, UserRole } from '../types/erp';
import { loadERPState } from '../services/storage';
import { BOOTSTRAP_OWNER_EMAIL } from '../firebase';
import {
  GraduationCap,
  Lock,
  Mail,
  CheckCircle,
  AlertCircle,
  ArrowRight,
  ShieldCheck,
  Building2,
  UserPlus,
  KeyRound,
  Eye,
  EyeOff,
  Clock,
  LogOut,
  Loader2,
  Crown,
  Layers,
  ChevronRight,
  QrCode,
} from 'lucide-react';

interface QuickRole {
  role: UserRole;
  label: string;
  email: string;
  desc: string;
  accent: string;
}

const PLATFORM_QUICK_ROLE: QuickRole = {
  role: 'sysadmin',
  label: 'Sohail Sameer',
  email: BOOTSTRAP_OWNER_EMAIL,
  desc: 'Platform Super Admin · College Approvals, Plans & Principals',
  accent: 'text-amber-300',
};

const COLLEGE_QUICK_ROLES: QuickRole[] = [
  {
    role: 'principal',
    label: 'Principal',
    email: 'principal@gct.edu.pk',
    desc: 'Executive Head',
    accent: 'text-emerald-300',
  },
  {
    role: 'chairman',
    label: 'Chairman',
    email: 'chairman@gct.edu.pk',
    desc: 'B.Tech Mechanical',
    accent: 'text-sky-300',
  },
  {
    role: 'hod',
    label: 'HOD',
    email: 'hod.dae.mech@gct.edu.pk',
    desc: 'DAE Mechanical',
    accent: 'text-indigo-300',
  },
  {
    role: 'coordinator',
    label: 'Coordinator',
    email: 'coordinator@gct.edu.pk',
    desc: 'Timetables & OBE',
    accent: 'text-cyan-300',
  },
  {
    role: 'assistant',
    label: 'Assistant',
    email: 'assistant@gct.edu.pk',
    desc: 'Fines & Admin',
    accent: 'text-slate-300',
  },
  {
    role: 'clerk',
    label: 'Clerk',
    email: 'clerk@gct.edu.pk',
    desc: 'Records Office',
    accent: 'text-teal-300',
  },
  {
    role: 'teacher',
    label: 'Teacher',
    email: 'teacher@gct.edu.pk',
    desc: 'Engr. Ahmed Khan',
    accent: 'text-emerald-300',
  },
  {
    role: 'student',
    label: 'Student',
    email: 'student@gct.edu.pk',
    desc: 'Kashif Ali',
    accent: 'text-amber-300',
  },
  {
    role: 'parent',
    label: 'Parent',
    email: 'parent@gct.edu.pk',
    desc: 'Guardian Portal',
    accent: 'text-rose-300',
  },
];

const EASE_OUT_EXPO = [0.16, 1, 0.3, 1] as const;

const GoogleLogo: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
    <path
      fill="#4285F4"
      d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
    />
    <path
      fill="#34A853"
      d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
    />
    <path
      fill="#FBBC05"
      d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
    />
    <path
      fill="#EA4335"
      d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
    />
  </svg>
);

const ArchitecturalBackdrop: React.FC = () => (
  <div className="absolute inset-0 overflow-hidden pointer-events-none select-none">
    <div
      className="auth-ambient-orb absolute -top-28 -left-24 w-[420px] h-[420px] rounded-full blur-3xl"
      style={{ background: 'radial-gradient(circle, rgba(37,99,235,0.28) 0%, rgba(15,23,42,0) 70%)' }}
    />
    <div
      className="auth-ambient-orb-reverse absolute -bottom-32 -right-24 w-[460px] h-[460px] rounded-full blur-3xl"
      style={{ background: 'radial-gradient(circle, rgba(16,185,129,0.22) 0%, rgba(15,23,42,0) 70%)' }}
    />
    <div
      className="absolute inset-0 opacity-[0.07]"
      style={{
        backgroundImage:
          'linear-gradient(to right, rgba(255,255,255,0.4) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.4) 1px, transparent 1px)',
        backgroundSize: '48px 48px',
      }}
    />
  </div>
);

export const LoginView: React.FC<{ onLoginSuccess?: (role?: UserRole) => void }> = ({
  onLoginSuccess,
}) => {
  const {
    login,
    loginWithGoogle,
    submitGoogleRegistration,
    logout,
    setUser,
    registerAccount,
    addToast,
    state,
    platformState,
    authLoading,
    pendingGoogleUser,
    authStatusNotice,
    clearAuthNotices,
  } = useERP();

  const [activeTab, setActiveTab] = useState<'login' | 'register'>('login');
  const [emailOrCnic, setEmailOrCnic] = useState('principal@gct.edu.pk');
  const [password, setPassword] = useState('password');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  // Local Public Signup state
  const [regFullName, setRegFullName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regCnic, setRegCnic] = useState('');
  const [regMobile, setRegMobile] = useState('');
  const [regRole, setRegRole] = useState<UserRole>('student');
  const [regPassword, setRegPassword] = useState('');
  const [showRegPassword, setShowRegPassword] = useState(false);
  const [regProgramId, setRegProgramId] = useState('');
  const [regDeptId, setRegDeptId] = useState('');
  const [regSuccess, setRegSuccess] = useState(false);

  // Google Onboarding state
  const approvedColleges = useMemo(
    () => platformState.colleges.filter((c) => c.status === 'Approved'),
    [platformState.colleges]
  );
  const activePlans = useMemo(
    () => platformState.plans.filter((p) => p.active),
    [platformState.plans]
  );

  const [onboardMode, setOnboardMode] = useState<'join_college' | 'new_college'>('join_college');
  const [obCollegeId, setObCollegeId] = useState<string>(approvedColleges[0]?.id || 'col_gct_peshawar');
  const [obRole, setObRole] = useState<UserRole>('student');
  const [obProgramId, setObProgramId] = useState('');
  const [obDeptId, setObDeptId] = useState('');
  const [obCnic, setObCnic] = useState('');

  const [newCollegeName, setNewCollegeName] = useState('');
  const [newCollegeCode, setNewCollegeCode] = useState('');
  const [newCollegeCity, setNewCollegeCity] = useState('Peshawar');
  const [newCollegeAffiliation, setNewCollegeAffiliation] = useState('KP-TEVTA');
  const [newCollegePhone, setNewCollegePhone] = useState('');
  const [newCollegePlanId, setNewCollegePlanId] = useState<string>(activePlans[0]?.id || 'plan_standard');
  const [newCollegeCycle, setNewCollegeCycle] = useState<BillingCycle>('monthly');

  const selectedCollegeErp = useMemo(() => {
    const targetId = obCollegeId || approvedColleges[0]?.id;
    if (!targetId) return state;
    if (targetId === (state.settings.collegeId || 'col_gct_peshawar')) return state;
    return loadERPState(targetId);
  }, [obCollegeId, approvedColleges, state]);

  const obFilteredDepts = useMemo(() => {
    if (!obProgramId) return selectedCollegeErp.departments;
    return selectedCollegeErp.departments.filter((d) => d.programId === obProgramId);
  }, [selectedCollegeErp.departments, obProgramId]);

  const regFilteredDepts = useMemo(() => {
    if (!regProgramId) return state.departments;
    return state.departments.filter((d) => d.programId === regProgramId);
  }, [state.departments, regProgramId]);

  const handleLoginSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    try {
      const userSession = login(emailOrCnic, password, rememberMe);
      if (setUser) setUser(userSession);
      addToast(
        userSession.role === 'sysadmin'
          ? 'Signed in to Platform Super-Admin Control Plane'
          : `Welcome to ${userSession.collegeName || 'College Management ERP'}`,
        'success'
      );
      if (onLoginSuccess) onLoginSuccess(userSession.role);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Invalid email/CNIC or password');
    }
  };

  const handleQuickRole = (qr: QuickRole) => {
    setEmailOrCnic(qr.email);
    setPassword('password');
    setErrorMsg('');
    try {
      const userSession = login(qr.email, 'password', true);
      if (setUser) setUser(userSession);
      addToast(`Signed in as ${qr.label}`, 'success');
      if (onLoginSuccess) onLoginSuccess(userSession.role);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Login failed');
    }
  };

  const handleGoogleOnboardingSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (onboardMode === 'new_college') {
      if (!newCollegeName.trim() || !newCollegeCode.trim()) {
        addToast('Please provide the College Name and Short Code', 'warn');
        return;
      }
      await submitGoogleRegistration({
        mode: 'new_college',
        collegeName: newCollegeName.trim(),
        collegeCode: newCollegeCode.trim().toUpperCase(),
        city: newCollegeCity.trim(),
        affiliation: newCollegeAffiliation.trim(),
        phone: newCollegePhone.trim(),
        cnic: obCnic.trim(),
        planId: newCollegePlanId || activePlans[0]?.id,
        billingCycle: newCollegeCycle,
      });
    } else {
      await submitGoogleRegistration({
        mode: 'join_college',
        collegeId: obCollegeId || approvedColleges[0]?.id,
        role: obRole,
        programId: obRole === 'principal' ? undefined : obProgramId || undefined,
        departmentId: obRole === 'principal' ? undefined : obDeptId || undefined,
        cnic: obCnic.trim(),
      });
    }
  };

  const handleRegisterSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!regFullName || !regEmail || !regPassword) {
      addToast('Please fill in all required registration fields', 'error');
      return;
    }

    try {
      registerAccount({
        displayName: regFullName,
        email: regEmail,
        cnic: regCnic,
        role: regRole,
        password: regPassword,
        programId: regProgramId || undefined,
        departmentId: regDeptId || undefined,
        status: 'Pending',
      });
      setRegSuccess(true);
      addToast('Application submitted. Awaiting administrative approval.', 'info');
    } catch (err: any) {
      addToast(err?.message || 'Registration failed', 'error');
    }
  };

  // Pending / Rejected / Suspended Notice Screen for Google Users
  if (authStatusNotice) {
    const isPending = authStatusNotice.status === 'Pending';
    return (
      <MotionConfig reducedMotion="user">
        <div className="min-h-screen relative bg-[#071422] flex flex-col justify-center py-12 px-4 sm:px-6 lg:px-8 text-slate-800 overflow-hidden">
          <ArchitecturalBackdrop />
          <motion.div
            initial={{ opacity: 0, y: 18, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.35, ease: EASE_OUT_EXPO }}
            className="relative z-10 sm:mx-auto sm:w-full sm:max-w-lg bg-white rounded-2xl shadow-2xl border border-slate-200 p-8 text-center space-y-5"
          >
            <motion.div
              initial={{ scale: 0.85, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ delay: 0.08, duration: 0.3, ease: EASE_OUT_EXPO }}
              className={`w-16 h-16 mx-auto rounded-2xl flex items-center justify-center ${
                isPending
                  ? 'bg-amber-50 text-amber-600 border border-amber-200'
                  : 'bg-rose-50 text-rose-600 border border-rose-200'
              }`}
            >
              {isPending ? <Clock className="w-8 h-8" /> : <AlertCircle className="w-8 h-8" />}
            </motion.div>

            <div className="space-y-1.5">
              <div className="text-xs font-semibold text-slate-500">
                Account Status:{' '}
                <span className={isPending ? 'text-amber-700 font-bold' : 'text-rose-700 font-bold'}>
                  {authStatusNotice.status}
                </span>
              </div>
              <h2 className="text-xl font-extrabold text-slate-900">{authStatusNotice.title}</h2>
              {authStatusNotice.collegeName && (
                <p className="text-xs font-semibold text-indigo-700">{authStatusNotice.collegeName}</p>
              )}
            </div>

            <p className="text-xs text-slate-600 leading-relaxed bg-slate-50 border border-slate-200/80 rounded-xl p-4">
              {authStatusNotice.message}
            </p>

            {authStatusNotice.email && (
              <p className="text-xs font-mono text-slate-500">Signed in as: {authStatusNotice.email}</p>
            )}

            <div className="flex flex-col sm:flex-row gap-2.5 pt-2">
              <motion.button
                whileHover={{ y: -1 }}
                whileTap={{ scale: 0.98 }}
                type="button"
                onClick={() => loginWithGoogle()}
                disabled={authLoading}
                className="flex-1 py-2.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs flex items-center justify-center gap-2 transition-colors disabled:opacity-60 cursor-pointer"
              >
                {authLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
                <span>Check Approval Status</span>
              </motion.button>
              <motion.button
                whileHover={{ y: -1 }}
                whileTap={{ scale: 0.98 }}
                type="button"
                onClick={() => {
                  clearAuthNotices();
                  logout();
                }}
                className="flex-1 py-2.5 px-4 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                <span>Sign Out</span>
              </motion.button>
            </div>

            <p className="text-[11px] text-slate-400 pt-2 border-t border-slate-100">
              © {new Date().getFullYear()} College Management ERP · Powered by Sohail&apos;s Digital Solution
            </p>
          </motion.div>
        </div>
      </MotionConfig>
    );
  }

  // First-Time Google Sign-In Onboarding Screen
  if (pendingGoogleUser) {
    return (
      <MotionConfig reducedMotion="user">
        <div className="min-h-screen relative bg-[#071422] flex flex-col justify-center py-10 px-4 sm:px-6 lg:px-8 text-slate-800 overflow-hidden">
          <ArchitecturalBackdrop />
          <motion.div
            initial={{ opacity: 0, y: 20, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.35, ease: EASE_OUT_EXPO }}
            className="relative z-10 sm:mx-auto sm:w-full sm:max-w-xl bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden"
          >
            <div className="bg-slate-900 text-white px-6 py-5 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3 min-w-0">
                {pendingGoogleUser.photoUrl ? (
                  <img
                    src={pendingGoogleUser.photoUrl}
                    alt={pendingGoogleUser.displayName}
                    referrerPolicy="no-referrer"
                    className="w-11 h-11 rounded-full border-2 border-indigo-400 object-cover shrink-0"
                  />
                ) : (
                  <div className="w-11 h-11 rounded-full bg-indigo-600 flex items-center justify-center font-bold text-base shrink-0">
                    {pendingGoogleUser.displayName.charAt(0).toUpperCase()}
                  </div>
                )}
                <div className="min-w-0">
                  <h2 className="text-sm font-extrabold truncate">{pendingGoogleUser.displayName}</h2>
                  <p className="text-[11px] font-mono text-indigo-300 truncate">{pendingGoogleUser.email}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  clearAuthNotices();
                  logout();
                }}
                className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold flex items-center gap-1.5 shrink-0 transition-colors cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Cancel</span>
              </button>
            </div>

            <div className="p-6 sm:p-8 space-y-5">
              <div>
                <h3 className="text-base font-extrabold text-slate-900">
                  Complete Google Account Onboarding
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Your Google email is verified. Choose whether to join an approved college or register a new institution.
                </p>
              </div>

              <div className="relative grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-xl">
                {(['join_college', 'new_college'] as const).map((mode) => {
                  const active = onboardMode === mode;
                  return (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => setOnboardMode(mode)}
                      className={`relative z-10 py-2 px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer ${
                        active ? 'text-indigo-700' : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {active && (
                        <motion.div
                          layoutId="googleOnboardTabIndicator"
                          transition={{ type: 'spring', stiffness: 440, damping: 34 }}
                          className="absolute inset-0 bg-white rounded-lg shadow-xs -z-10"
                        />
                      )}
                      {mode === 'join_college' ? (
                        <>
                          <UserPlus className="w-3.5 h-3.5 shrink-0" />
                          <span>Join Existing College</span>
                        </>
                      ) : (
                        <>
                          <Building2 className="w-3.5 h-3.5 shrink-0" />
                          <span>Register New College</span>
                        </>
                      )}
                    </button>
                  );
                })}
              </div>

              <form onSubmit={handleGoogleOnboardingSubmit} className="space-y-4 text-xs">
                <AnimatePresence mode="wait">
                  {onboardMode === 'join_college' ? (
                    <motion.div
                      key="join_college"
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -8 }}
                      transition={{ duration: 0.18, ease: EASE_OUT_EXPO }}
                      className="space-y-4"
                    >
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">
                          Select Approved College *
                        </label>
                        <select
                          required
                          value={obCollegeId}
                          onChange={(e) => {
                            setObCollegeId(e.target.value);
                            setObProgramId('');
                            setObDeptId('');
                          }}
                          className="w-full px-3 py-2.5 border border-slate-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500 transition-shadow"
                        >
                          {approvedColleges.map((col) => (
                            <option key={col.id} value={col.id}>
                              {col.name} ({col.code}) {col.city ? `· ${col.city}` : ''}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block font-semibold text-slate-700 mb-1">
                            Requested Role *
                          </label>
                          <select
                            required
                            value={obRole}
                            onChange={(e) => setObRole(e.target.value as UserRole)}
                            className="w-full px-3 py-2.5 border border-slate-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500 transition-shadow"
                          >
                            <option value="student">Student</option>
                            <option value="parent">Parent / Guardian</option>
                            <option value="teacher">Teacher / Lecturer</option>
                            <option value="coordinator">Academic Coordinator</option>
                            <option value="assistant">Office Assistant</option>
                            <option value="shop_assistant">Shop Assistant</option>
                            <option value="chairman">Chairman (B.Tech Dept)</option>
                            <option value="hod">HOD (DAE / DIT Dept)</option>
                            <option value="deputy_chairman">Deputy Chairman</option>
                            <option value="deputy_hod">Deputy HOD</option>
                            <option value="clerk">Clerk</option>
                            <option value="accountant_morning">Accountant (Morning Shift)</option>
                            <option value="accountant_2nd_shift">Accountant (2nd Shift)</option>
                            <option value="hostel_accountant">Hostel Accountant</option>
                            <option value="superintendent">Superintendent</option>
                            <option value="ims_incharge">IMS Incharge</option>
                          </select>
                        </div>

                        <div>
                          <label className="block font-semibold text-slate-700 mb-1">
                            CNIC Number
                          </label>
                          <input
                            type="text"
                            value={obCnic}
                            onChange={(e) => setObCnic(e.target.value)}
                            placeholder="17301-1234567-1"
                            className="w-full px-3 py-2.5 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 transition-shadow font-mono"
                          />
                        </div>
                      </div>

                      {obRole !== 'principal' && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className="block font-semibold text-slate-700 mb-1">
                              Program
                            </label>
                            <select
                              value={obProgramId}
                              onChange={(e) => {
                                setObProgramId(e.target.value);
                                setObDeptId('');
                              }}
                              className="w-full px-3 py-2.5 border border-slate-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500 transition-shadow"
                            >
                              <option value="">All / Not Specified</option>
                              {selectedCollegeErp.programs.map((p) => (
                                <option key={p.id} value={p.id}>
                                  {p.name}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div>
                            <label className="block font-semibold text-slate-700 mb-1">
                              Department / Technology
                            </label>
                            <select
                              value={obDeptId}
                              onChange={(e) => setObDeptId(e.target.value)}
                              className="w-full px-3 py-2.5 border border-slate-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500 transition-shadow"
                            >
                              <option value="">All / College-Wide</option>
                              {obFilteredDepts.map((d) => (
                                <option key={d.id} value={d.id}>
                                  {d.name} ({d.code})
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>
                      )}
                    </motion.div>
                  ) : (
                    <motion.div
                      key="new_college"
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -8 }}
                      transition={{ duration: 0.18, ease: EASE_OUT_EXPO }}
                      className="space-y-4"
                    >
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div className="sm:col-span-2">
                          <label className="block font-semibold text-slate-700 mb-1">
                            College Full Name *
                          </label>
                          <input
                            type="text"
                            required
                            value={newCollegeName}
                            onChange={(e) => setNewCollegeName(e.target.value)}
                            placeholder="e.g. Govt College of Technology Swat"
                            className="w-full px-3 py-2.5 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
                          />
                        </div>
                        <div>
                          <label className="block font-semibold text-slate-700 mb-1">
                            Short Code *
                          </label>
                          <input
                            type="text"
                            required
                            value={newCollegeCode}
                            onChange={(e) => setNewCollegeCode(e.target.value)}
                            placeholder="GCT-SWT"
                            className="w-full px-3 py-2.5 border border-slate-200 rounded-xl uppercase font-mono focus:outline-none focus:ring-2 focus:ring-indigo-500"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div>
                          <label className="block font-semibold text-slate-700 mb-1">City</label>
                          <input
                            type="text"
                            value={newCollegeCity}
                            onChange={(e) => setNewCollegeCity(e.target.value)}
                            className="w-full px-3 py-2.5 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
                          />
                        </div>
                        <div>
                          <label className="block font-semibold text-slate-700 mb-1">
                            Affiliation / Board
                          </label>
                          <input
                            type="text"
                            value={newCollegeAffiliation}
                            onChange={(e) => setNewCollegeAffiliation(e.target.value)}
                            className="w-full px-3 py-2.5 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
                          />
                        </div>
                        <div>
                          <label className="block font-semibold text-slate-700 mb-1">
                            Official Phone
                          </label>
                          <input
                            type="text"
                            value={newCollegePhone}
                            onChange={(e) => setNewCollegePhone(e.target.value)}
                            placeholder="091-9212345"
                            className="w-full px-3 py-2.5 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block font-semibold text-slate-700 mb-1">
                            Subscription Plan *
                          </label>
                          <select
                            value={newCollegePlanId}
                            onChange={(e) => setNewCollegePlanId(e.target.value)}
                            className="w-full px-3 py-2.5 border border-slate-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                          >
                            {activePlans.map((pl) => (
                              <option key={pl.id} value={pl.id}>
                                {pl.name} — Rs. {pl.monthlyPricePkr.toLocaleString()}/mo · Rs.{' '}
                                {pl.yearlyPricePkr.toLocaleString()}/yr
                              </option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label className="block font-semibold text-slate-700 mb-1">
                            Billing Cycle *
                          </label>
                          <select
                            value={newCollegeCycle}
                            onChange={(e) => setNewCollegeCycle(e.target.value as BillingCycle)}
                            className="w-full px-3 py-2.5 border border-slate-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                          >
                            <option value="monthly">Monthly Billing</option>
                            <option value="yearly">Yearly Billing (Discounted)</option>
                          </select>
                        </div>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>

                <motion.button
                  whileHover={{ y: -1 }}
                  whileTap={{ scale: 0.99 }}
                  type="submit"
                  disabled={authLoading}
                  className="w-full py-3 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs rounded-xl shadow-md shadow-indigo-600/20 flex items-center justify-center gap-2 transition-colors disabled:opacity-60 cursor-pointer"
                >
                  {authLoading ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <CheckCircle className="w-4 h-4" />
                  )}
                  <span>
                    {onboardMode === 'new_college'
                      ? 'Submit College Application to Platform Super Admin'
                      : 'Submit Portal Access Request'}
                  </span>
                </motion.button>
              </form>
            </div>
          </motion.div>
        </div>
      </MotionConfig>
    );
  }

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen flex flex-col lg:grid lg:grid-cols-12 bg-slate-50 text-slate-800">
        {/* LEFT SHOWCASE & QUICK ROLE LAUNCH COLUMN */}
        <section className="lg:col-span-6 xl:col-span-7 relative bg-[#071422] text-white flex flex-col justify-between p-6 sm:p-10 lg:p-12 xl:p-14 overflow-hidden">
          <ArchitecturalBackdrop />

          {/* Top Brand Lockup */}
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, ease: EASE_OUT_EXPO }}
            className="relative z-10 flex items-center justify-between gap-4"
          >
            <div className="flex items-center gap-3.5">
              <motion.div
                whileHover={{ rotate: -4, scale: 1.04 }}
                transition={{ duration: 0.2, ease: EASE_OUT_EXPO }}
                className="w-11 h-11 rounded-xl bg-gradient-to-br from-indigo-500 to-blue-600 flex items-center justify-center shadow-lg shadow-indigo-600/30 border border-white/15 shrink-0"
              >
                <GraduationCap className="w-6 h-6 text-white" />
              </motion.div>
              <div>
                <div className="text-base font-extrabold tracking-tight text-white">
                  College Management ERP
                </div>
                <div className="text-xs text-slate-300">
                  Powered by Sohail&apos;s Digital Solution
                </div>
              </div>
            </div>

            <div className="hidden sm:flex items-center gap-2 text-xs text-slate-300">
              <Layers className="w-3.5 h-3.5 text-emerald-400" />
              <span>Multi-Tenant Cloud Edition</span>
            </div>
          </motion.div>

          {/* Editorial Headline & Real Live Metrics */}
          <div className="relative z-10 my-8 lg:my-auto py-4 space-y-7 max-w-2xl">
            <motion.div
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.06, ease: EASE_OUT_EXPO }}
              className="space-y-3"
            >
              <p className="text-xs font-semibold text-indigo-300 tracking-wide">
                Academic Operations · Attendance &amp; Fines · Role-Scoped Portals
              </p>
              <h1
                className="text-3xl sm:text-4xl xl:text-[2.75rem] font-extrabold tracking-tight text-white leading-[1.12]"
                style={{ textWrap: 'balance' }}
              >
                Unified academic governance for every technical &amp; higher education campus.
              </h1>
              <p className="text-sm sm:text-[15px] text-slate-300 leading-relaxed max-w-xl">
                Seamless Google Sign-In and department-scoped portals connecting Platform Sysadmin, College Principals, Chairmen, Faculty, Students, and Parents in real time.
              </p>
            </motion.div>

            {/* Clean Tabular Metrics Row (no nested boxes) */}
            <motion.div
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, delay: 0.14, ease: EASE_OUT_EXPO }}
              className="grid grid-cols-3 gap-6 py-4 border-y border-white/10"
            >
              <div>
                <div className="text-2xl font-extrabold text-white font-mono tabular-nums">
                  {approvedColleges.length}
                </div>
                <div className="text-xs text-slate-400 mt-0.5">Approved Campuses</div>
              </div>
              <div className="border-l border-white/10 pl-6">
                <div className="text-2xl font-extrabold text-white font-mono tabular-nums">
                  {state.departments.length}
                </div>
                <div className="text-xs text-slate-400 mt-0.5">Active Departments</div>
              </div>
              <div className="border-l border-white/10 pl-6">
                <div className="text-2xl font-extrabold text-white font-mono tabular-nums">
                  17
                </div>
                <div className="text-xs text-slate-400 mt-0.5">Role Portals</div>
              </div>
            </motion.div>

            {/* 1-Click Role Switcher */}
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, delay: 0.2, ease: EASE_OUT_EXPO }}
              className="space-y-3"
            >
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-slate-200 flex items-center gap-2">
                  <KeyRound className="w-3.5 h-3.5 text-indigo-400" />
                  <span>Quick Role Access</span>
                </span>
                <span className="text-xs text-slate-400 font-mono tabular-nums">
                  Password: password
                </span>
              </div>

              {/* Isolated Platform SaaS Sysadmin Row */}
              <motion.button
                type="button"
                whileHover={{ x: 3 }}
                whileTap={{ scale: 0.99 }}
                transition={{ duration: 0.15, ease: EASE_OUT_EXPO }}
                onClick={() => handleQuickRole(PLATFORM_QUICK_ROLE)}
                className="w-full text-left px-3.5 py-2.5 rounded-xl bg-amber-500/10 hover:bg-amber-500/18 border border-amber-400/30 hover:border-amber-300/60 transition-colors group flex items-center justify-between gap-3 cursor-pointer"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-8 h-8 rounded-lg bg-amber-400/15 text-amber-300 flex items-center justify-center shrink-0">
                    <Crown className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-amber-200 group-hover:text-white flex items-center gap-2 truncate">
                      <span>{PLATFORM_QUICK_ROLE.label}</span>
                      <span className="text-[11px] font-medium text-amber-300/80">· SaaS Owner</span>
                    </div>
                    <div className="text-[11px] text-slate-300 truncate">
                      {PLATFORM_QUICK_ROLE.desc}
                    </div>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-amber-300 shrink-0 transition-transform duration-150 group-hover:translate-x-0.5" />
              </motion.button>

              {/* College Role Portals Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-1">
                {COLLEGE_QUICK_ROLES.map((qr, idx) => (
                  <motion.button
                    key={qr.role}
                    type="button"
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{
                      duration: 0.3,
                      delay: 0.24 + idx * 0.03,
                      ease: EASE_OUT_EXPO,
                    }}
                    whileHover={{ y: -2 }}
                    whileTap={{ scale: 0.98 }}
                    onClick={() => handleQuickRole(qr)}
                    className="text-left px-3 py-2 rounded-xl bg-white/[0.04] hover:bg-white/[0.09] border border-white/10 hover:border-indigo-400/50 transition-colors group cursor-pointer"
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="text-xs font-bold text-slate-100 group-hover:text-white truncate">
                        {qr.label}
                      </span>
                      <span className={`text-[10px] font-semibold shrink-0 ${qr.accent}`}>
                        {qr.role}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-400 truncate mt-0.5">{qr.desc}</div>
                  </motion.button>
                ))}
              </div>
            </motion.div>
          </div>

          {/* Left Column Bottom Caption */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.35, duration: 0.4 }}
            className="relative z-10 hidden lg:flex items-center justify-between text-xs text-slate-400 pt-4 border-t border-white/10"
          >
            <span>Real-time Firebase Auth &amp; Role Matrix Sync</span>
            <span>Sohail&apos;s Digital Solution</span>
          </motion.div>
        </section>

        {/* RIGHT AUTHENTICATION WORKSPACE COLUMN */}
        <section className="lg:col-span-6 xl:col-span-5 flex flex-col justify-between p-6 sm:p-10 lg:p-12 bg-slate-50">
          <div className="my-auto w-full max-w-md mx-auto">
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, delay: 0.08, ease: EASE_OUT_EXPO }}
              className="bg-white rounded-2xl border border-slate-200/90 shadow-xl shadow-slate-900/5 p-6 sm:p-8"
            >
              {/* Header inside Form Card */}
              <div className="mb-6">
                <h2 className="text-xl font-extrabold text-slate-900 tracking-tight">
                  {activeTab === 'login' ? 'Welcome back' : 'Request Portal Access'}
                </h2>
                <p className="text-xs text-slate-500 mt-1">
                  {activeTab === 'login'
                    ? 'Sign in with Google or your official institution credentials.'
                    : 'Submit your details for Principal or Head of Department verification.'}
                </p>
              </div>

              {/* Animated Segmented Tabs */}
              <div className="relative grid grid-cols-2 p-1 bg-slate-100 rounded-xl mb-6">
                {(['login', 'register'] as const).map((tab) => {
                  const isActive = activeTab === tab;
                  return (
                    <button
                      key={tab}
                      type="button"
                      onClick={() => {
                        setActiveTab(tab);
                        if (tab === 'register') setRegSuccess(false);
                      }}
                      className={`relative z-10 py-2 px-3 rounded-lg text-xs font-bold transition-colors whitespace-nowrap cursor-pointer ${
                        isActive ? 'text-slate-900' : 'text-slate-500 hover:text-slate-800'
                      }`}
                    >
                      {isActive && (
                        <motion.div
                          layoutId="loginAuthTabIndicator"
                          transition={{ type: 'spring', stiffness: 440, damping: 34 }}
                          className="absolute inset-0 bg-white rounded-lg shadow-xs border border-slate-200/60 -z-10"
                        />
                      )}
                      {tab === 'login' ? 'Sign In to Portal' : 'Apply for Account'}
                    </button>
                  );
                })}
              </div>

              {/* Animated Tab Content */}
              <AnimatePresence mode="wait">
                {activeTab === 'login' ? (
                  <motion.div
                    key="tab-login"
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -10 }}
                    transition={{ duration: 0.22, ease: EASE_OUT_EXPO }}
                    className="space-y-4"
                  >
                    {/* Continue with Google */}
                    <motion.button
                      whileHover={{ y: -1 }}
                      whileTap={{ scale: 0.99 }}
                      transition={{ duration: 0.15, ease: EASE_OUT_EXPO }}
                      type="button"
                      onClick={() => loginWithGoogle()}
                      disabled={authLoading}
                      className="w-full py-2.5 px-4 rounded-xl bg-white hover:bg-slate-50 border border-slate-300 text-slate-800 font-bold text-sm shadow-2xs transition-colors flex items-center justify-center gap-2.5 disabled:opacity-60 cursor-pointer"
                    >
                      {authLoading ? (
                        <Loader2 className="w-4 h-4 animate-spin text-indigo-600" />
                      ) : (
                        <GoogleLogo className="w-4 h-4" />
                      )}
                      <span>Continue with Google</span>
                    </motion.button>
                    <p className="text-[11px] text-center text-slate-500">
                      Auto-detects your Role, College &amp; Department from the cloud directory
                    </p>

                    <div className="relative py-1">
                      <div className="absolute inset-0 flex items-center">
                        <div className="w-full border-t border-slate-200" />
                      </div>
                      <div className="relative flex justify-center text-[11px] font-semibold">
                        <span className="bg-white px-3 text-slate-400">Or sign in with credentials</span>
                      </div>
                    </div>

                    <form onSubmit={handleLoginSubmit} className="space-y-4">
                      <AnimatePresence>
                        {errorMsg && (
                          <motion.div
                            initial={{ opacity: 0, y: -6, scale: 0.98 }}
                            animate={{ opacity: 1, y: 0, scale: 1 }}
                            exit={{ opacity: 0, y: -6, scale: 0.98 }}
                            transition={{ duration: 0.18, ease: EASE_OUT_EXPO }}
                            className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-center gap-2"
                          >
                            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                            <span>{errorMsg}</span>
                          </motion.div>
                        )}
                      </AnimatePresence>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                          Official Email or CNIC Number
                        </label>
                        <div className="relative">
                          <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                          <input
                            type="text"
                            required
                            value={emailOrCnic}
                            onChange={(e) => setEmailOrCnic(e.target.value)}
                            placeholder="e.g. principal@gct.edu.pk or 17301-..."
                            className="w-full pl-10 pr-3.5 py-2.5 border border-slate-200 rounded-xl text-sm bg-slate-50/40 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-600 transition-all"
                          />
                        </div>
                      </div>

                      <div>
                        <div className="flex items-center justify-between mb-1.5">
                          <label className="block text-xs font-semibold text-slate-700">
                            Password
                          </label>
                          <span className="text-[11px] text-slate-400 font-mono">Default: password</span>
                        </div>
                        <div className="relative">
                          <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                          <input
                            type={showPassword ? 'text' : 'password'}
                            required
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            placeholder="••••••••"
                            className="w-full pl-10 pr-10 py-2.5 border border-slate-200 rounded-xl text-sm bg-slate-50/40 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-600 transition-all"
                          />
                          <button
                            type="button"
                            onClick={() => setShowPassword(!showPassword)}
                            className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 transition-colors p-1 cursor-pointer"
                            title={showPassword ? 'Hide password' : 'Show password'}
                          >
                            {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                          </button>
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-2 text-xs pt-0.5">
                        <label className="flex items-center gap-2 cursor-pointer text-slate-600">
                          <input
                            type="checkbox"
                            checked={rememberMe}
                            onChange={(e) => setRememberMe(e.target.checked)}
                            className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                          />
                          <span>Remember session</span>
                        </label>
                        <span className="text-indigo-700 font-semibold truncate max-w-[190px]">
                          {state.settings.collegeName}
                        </span>
                      </div>

                      <motion.button
                        whileHover={{ y: -1 }}
                        whileTap={{ scale: 0.99 }}
                        transition={{ duration: 0.15, ease: EASE_OUT_EXPO }}
                        type="submit"
                        className="w-full mt-1 py-3 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-sm rounded-xl shadow-md shadow-indigo-600/20 transition-colors flex items-center justify-center gap-2 group cursor-pointer"
                      >
                        <span>Sign In to Portal</span>
                        <ArrowRight className="w-4 h-4 transition-transform duration-150 group-hover:translate-x-1" />
                      </motion.button>
                    </form>

                    <div className="pt-3 border-t border-slate-100">
                      <button
                        type="button"
                        onClick={() => {
                          window.location.hash = '#/qr-scan';
                        }}
                        className="w-full py-2.5 px-4 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 font-bold text-xs flex items-center justify-center gap-2 transition-colors cursor-pointer"
                      >
                        <QrCode className="w-4 h-4 text-emerald-600" />
                        <span>Scan Class QR Attendance (Without Login)</span>
                      </button>
                    </div>
                  </motion.div>
                ) : (
                  <motion.div
                    key="tab-register"
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -10 }}
                    transition={{ duration: 0.22, ease: EASE_OUT_EXPO }}
                  >
                    <AnimatePresence mode="wait">
                      {regSuccess ? (
                        <motion.div
                          key="reg-success"
                          initial={{ opacity: 0, scale: 0.96 }}
                          animate={{ opacity: 1, scale: 1 }}
                          exit={{ opacity: 0, scale: 0.96 }}
                          transition={{ duration: 0.22, ease: EASE_OUT_EXPO }}
                          className="py-6 px-4 text-center space-y-3"
                        >
                          <motion.div
                            initial={{ scale: 0.7, opacity: 0 }}
                            animate={{ scale: 1, opacity: 1 }}
                            transition={{ delay: 0.08, type: 'spring', stiffness: 380, damping: 22 }}
                            className="w-12 h-12 mx-auto rounded-full bg-emerald-50 text-emerald-600 border border-emerald-200 flex items-center justify-center"
                          >
                            <CheckCircle className="w-6 h-6" />
                          </motion.div>
                          <h3 className="text-base font-bold text-slate-900">Registration Submitted</h3>
                          <p className="text-xs text-slate-600 leading-relaxed">
                            Your account request has been logged. The College Principal or Head of Department will review your CNIC and department details before activation.
                          </p>
                          <motion.button
                            whileHover={{ y: -1 }}
                            whileTap={{ scale: 0.98 }}
                            type="button"
                            onClick={() => setActiveTab('login')}
                            className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold mt-2 transition-colors cursor-pointer"
                          >
                            Return to Sign In
                          </motion.button>
                        </motion.div>
                      ) : (
                        <motion.form
                          key="reg-form"
                          onSubmit={handleRegisterSubmit}
                          className="space-y-3.5"
                        >
                          <div>
                            <label className="block text-xs font-semibold text-slate-700 mb-1">
                              Full Legal Name *
                            </label>
                            <input
                              type="text"
                              required
                              value={regFullName}
                              onChange={(e) => setRegFullName(e.target.value)}
                              placeholder="e.g. Bilal Ahmad Khan"
                              className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs bg-slate-50/40 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-600 transition-all"
                            />
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div>
                              <label className="block text-xs font-semibold text-slate-700 mb-1">
                                Email Address *
                              </label>
                              <input
                                type="email"
                                required
                                value={regEmail}
                                onChange={(e) => setRegEmail(e.target.value)}
                                placeholder="user@example.com"
                                className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs bg-slate-50/40 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-600 transition-all"
                              />
                            </div>
                            <div>
                              <label className="block text-xs font-semibold text-slate-700 mb-1">
                                CNIC (13 digits) *
                              </label>
                              <input
                                type="text"
                                required
                                value={regCnic}
                                onChange={(e) => setRegCnic(e.target.value)}
                                placeholder="17301-1234567-1"
                                className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs font-mono bg-slate-50/40 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-600 transition-all"
                              />
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div>
                              <label className="block text-xs font-semibold text-slate-700 mb-1">
                                Mobile Number
                              </label>
                              <input
                                type="text"
                                value={regMobile}
                                onChange={(e) => setRegMobile(e.target.value)}
                                placeholder="0300-1234567"
                                className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs font-mono bg-slate-50/40 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-600 transition-all"
                              />
                            </div>
                            <div>
                              <label className="block text-xs font-semibold text-slate-700 mb-1">
                                Desired Role *
                              </label>
                              <select
                                value={regRole}
                                onChange={(e) => setRegRole(e.target.value as UserRole)}
                                className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-600 transition-all"
                              >
                                <option value="student">Student</option>
                                <option value="teacher">Teacher / Lecturer</option>
                                <option value="parent">Parent / Guardian</option>
                                <option value="coordinator">Academic Coordinator</option>
                                <option value="assistant">Office Assistant</option>
                                <option value="shop_assistant">Shop Assistant</option>
                                <option value="chairman">Chairman (B.Tech)</option>
                                <option value="hod">HOD (DAE / DIT)</option>
                                <option value="deputy_chairman">Deputy Chairman</option>
                                <option value="deputy_hod">Deputy HOD</option>
                                <option value="clerk">Clerk</option>
                                <option value="accountant_morning">Accountant (Morning Shift)</option>
                                <option value="accountant_2nd_shift">Accountant (2nd Shift)</option>
                                <option value="hostel_accountant">Hostel Accountant</option>
                                <option value="superintendent">Superintendent</option>
                                <option value="ims_incharge">IMS Incharge</option>
                              </select>
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div>
                              <label className="block text-xs font-semibold text-slate-700 mb-1">
                                Program
                              </label>
                              <select
                                value={regProgramId}
                                onChange={(e) => {
                                  setRegProgramId(e.target.value);
                                  setRegDeptId('');
                                }}
                                className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-600 transition-all"
                              >
                                <option value="">All Programs</option>
                                {state.programs.map((p) => (
                                  <option key={p.id} value={p.id}>
                                    {p.name}
                                  </option>
                                ))}
                              </select>
                            </div>
                            <div>
                              <label className="block text-xs font-semibold text-slate-700 mb-1">
                                Department
                              </label>
                              <select
                                value={regDeptId}
                                onChange={(e) => setRegDeptId(e.target.value)}
                                className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-600 transition-all"
                              >
                                <option value="">-- Choose Department --</option>
                                {regFilteredDepts.map((d) => (
                                  <option key={d.id} value={d.id}>
                                    {d.name}
                                  </option>
                                ))}
                              </select>
                            </div>
                          </div>

                          <div>
                            <label className="block text-xs font-semibold text-slate-700 mb-1">
                              Account Password *
                            </label>
                            <div className="relative">
                              <input
                                type={showRegPassword ? 'text' : 'password'}
                                required
                                value={regPassword}
                                onChange={(e) => setRegPassword(e.target.value)}
                                placeholder="Minimum 6 characters"
                                className="w-full px-3 pr-10 py-2 border border-slate-200 rounded-xl text-xs bg-slate-50/40 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-600 transition-all"
                              />
                              <button
                                type="button"
                                onClick={() => setShowRegPassword(!showRegPassword)}
                                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 transition-colors p-1 cursor-pointer"
                                title={showRegPassword ? 'Hide password' : 'Show password'}
                              >
                                {showRegPassword ? (
                                  <EyeOff className="w-3.5 h-3.5" />
                                ) : (
                                  <Eye className="w-3.5 h-3.5" />
                                )}
                              </button>
                            </div>
                          </div>

                          <motion.button
                            whileHover={{ y: -1 }}
                            whileTap={{ scale: 0.99 }}
                            transition={{ duration: 0.15, ease: EASE_OUT_EXPO }}
                            type="submit"
                            className="w-full py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs rounded-xl shadow-md shadow-indigo-600/20 transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                          >
                            <UserPlus className="w-4 h-4" />
                            <span>Submit Registration Application</span>
                          </motion.button>
                        </motion.form>
                      )}
                    </AnimatePresence>
                  </motion.div>
                )}
              </AnimatePresence>
            </motion.div>
          </div>

          <footer className="text-center text-xs text-slate-500 mt-8 pt-4 border-t border-slate-200/70">
            © {new Date().getFullYear()} College Management ERP. All rights reserved. ·{' '}
            <span className="font-semibold text-slate-700">Powered by Sohail&apos;s Digital Solution</span>
          </footer>
        </section>
      </div>
    </MotionConfig>
  );
};
