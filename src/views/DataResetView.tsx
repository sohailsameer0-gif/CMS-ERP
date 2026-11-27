import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  Calendar,
  CheckCircle2,
  Clock,
  Database,
  History,
  Layers,
  Lock,
  RotateCcw,
  Send,
  ShieldAlert,
  Trash2,
  XCircle,
} from 'lucide-react';
import { useERP } from '../context/ERPContext';
import {
  CollegeTenant,
  DataResetCategory,
  DataResetMode,
  DataResetRequest,
  DataResetYearFilter,
} from '../types/erp';
import {
  calculateResetImpact,
  RESET_CATEGORY_META,
} from '../services/resetEngine';
import { formatDateTime } from '../services/calculations';
import { ALL_TOGGLEABLE_MODULE_IDS } from '../services/storage';
import { AdvancedResetConfirmModal } from '../components/common/AdvancedResetConfirmModal';

export const DataResetView: React.FC = () => {
  const {
    session,
    state,
    platformState,
    activeCollege,
    submitDataResetRequest,
    executeCollegeDataReset,
    rejectDataResetRequest,
    addToast,
  } = useERP();

  const isPrincipal = session?.role === 'principal';
  const isDeptHead = session?.role === 'chairman' || session?.role === 'hod';

  const collegeId =
    session?.collegeId || state.settings?.collegeId || activeCollege?.id || 'gct_peshawar';

  const collegeTenant: CollegeTenant = useMemo(() => {
    if (activeCollege) return activeCollege;
    const found = platformState.colleges.find((c) => c.id === collegeId);
    if (found) return found;
    return {
      id: collegeId,
      code: collegeId.toUpperCase(),
      name: state.settings?.collegeName || 'College',
      status: 'Approved',
      planId: 'plan_standard',
      billingCycle: 'monthly',
      principalName: state.settings?.principalName || 'Principal',
      principalEmail: state.settings?.email || '',
      enabledModules: [...ALL_TOGGLEABLE_MODULE_IDS],
      createdAt: new Date().toISOString(),
    };
  }, [activeCollege, platformState.colleges, collegeId, state.settings]);

  const myDept = useMemo(
    () =>
      session?.departmentId
        ? state.departments.find((d) => d.id === session.departmentId) || null
        : null,
    [session?.departmentId, state.departments]
  );

  // Builder state
  const [resetMode, setResetMode] = useState<DataResetMode>(
    isDeptHead ? 'department_reset' : 'student_only_keep_users'
  );
  const [selectedScopes, setSelectedScopes] = useState<DataResetCategory[]>(
    isDeptHead ? ['students', 'attendance_fines'] : ['students', 'attendance_fines']
  );
  const [keepUsersOnFactory, setKeepUsersOnFactory] = useState<boolean>(true);
  const [targetDeptId, setTargetDeptId] = useState<string>(
    session?.departmentId || state.departments[0]?.id || ''
  );
  const [yearFilter, setYearFilter] = useState<DataResetYearFilter>('2026');
  const [specificYear, setSpecificYear] = useState<number>(2026);
  const [reason, setReason] = useState<string>('');
  const [message, setMessage] = useState<string>('');
  const [submittingReq, setSubmittingReq] = useState<boolean>(false);

  // Direct execution modal state (protected by AdvancedResetConfirmModal)
  const [confirmModalState, setConfirmModalState] = useState<{
    open: boolean;
    title: string;
    subtitle: string;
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

  // Inline reject state for Principal reviewing Dept Head requests
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [rejectNote, setRejectNote] = useState<string>('');

  if (!session || (!isPrincipal && !isDeptHead)) {
    return (
      <div className="bg-white rounded-2xl p-10 text-center max-w-md mx-auto my-12 border border-slate-200 shadow-xs">
        <ShieldAlert className="w-10 h-10 text-rose-500 mx-auto mb-3" />
        <h2 className="text-base font-bold text-slate-900">Access Restricted</h2>
        <p className="text-xs text-slate-500 mt-1">
          Only College Principals or Department Heads (Chairman / HOD) can access data reset controls.
        </p>
      </div>
    );
  }

  if (isDeptHead && (!session.departmentId || !myDept)) {
    return (
      <div className="bg-white rounded-2xl p-10 text-center max-w-lg mx-auto my-12 border border-amber-200 shadow-xs">
        <AlertTriangle className="w-10 h-10 text-amber-500 mx-auto mb-3" />
        <h2 className="text-base font-bold text-slate-900">Department Scope Required</h2>
        <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
          Your Chairman / HOD profile is not linked to a specific academic department yet. Please ask your College Principal to assign your department before requesting or running department data resets.
        </p>
      </div>
    );
  }

  const effectiveScopeLevel: 'college' | 'department' =
    isDeptHead || resetMode === 'department_reset' ? 'department' : 'college';

  const effectiveDeptId = isDeptHead
    ? myDept?.id
    : resetMode === 'department_reset'
    ? targetDeptId
    : undefined;

  const effectiveDeptObj = effectiveDeptId
    ? state.departments.find((d) => d.id === effectiveDeptId) || null
    : null;

  const handleModeChange = (mode: DataResetMode) => {
    setResetMode(mode);
    if (mode === 'student_only_keep_users') {
      setSelectedScopes(['students', 'attendance_fines']);
    } else if (mode === 'factory_reset') {
      setSelectedScopes(['factory_full']);
    } else if (mode === 'department_reset') {
      setSelectedScopes(['department_only', 'students', 'attendance_fines', 'academics']);
    } else {
      setSelectedScopes(['students']);
    }
  };

  const toggleCategory = (cat: DataResetCategory) => {
    setSelectedScopes((prev) =>
      prev.includes(cat) ? prev.filter((c) => c !== cat) : [...prev, cat]
    );
  };

  const previewScopes: DataResetCategory[] = useMemo(() => {
    if (resetMode === 'factory_reset') {
      return keepUsersOnFactory
        ? ['factory_full']
        : ['factory_full', 'users_roles'];
    }
    if (resetMode === 'student_only_keep_users') {
      return selectedScopes.filter((s) => s !== 'users_roles' && s !== 'factory_full');
    }
    return selectedScopes;
  }, [resetMode, selectedScopes, keepUsersOnFactory]);

  const impact = useMemo(
    () =>
      calculateResetImpact(state, {
        scopes: previewScopes,
        yearFilter,
        specificYear,
        scopeLevel: effectiveScopeLevel,
        targetDepartmentId: effectiveDeptId,
        keepUsersAndRoles:
          resetMode === 'student_only_keep_users'
            ? true
            : resetMode === 'factory_reset'
            ? keepUsersOnFactory
            : !previewScopes.includes('users_roles'),
        preservePrincipal: true,
        preserveProgramsAndDepts: resetMode !== 'factory_reset',
      }),
    [
      state,
      previewScopes,
      yearFilter,
      specificYear,
      effectiveScopeLevel,
      effectiveDeptId,
      resetMode,
      keepUsersOnFactory,
    ]
  );

  const handleSendResetRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (reason.trim().length < 5) {
      addToast('Please provide a clear reason (at least 5 characters).', 'error');
      return;
    }
    if (previewScopes.length === 0) {
      addToast('Select at least one data category to include in the reset request.', 'error');
      return;
    }
    if (effectiveScopeLevel === 'department' && !effectiveDeptId) {
      addToast('Please select a target department.', 'error');
      return;
    }

    setSubmittingReq(true);
    try {
      await submitDataResetRequest({
        scopeLevel: effectiveScopeLevel,
        targetDepartmentId: effectiveDeptId,
        targetDepartmentName: effectiveDeptObj?.name,
        resetMode,
        selectedScopes: previewScopes,
        yearFilter,
        specificYear,
        reason: reason.trim(),
        message: message.trim() || undefined,
      });
      setReason('');
      setMessage('');
    } catch (err: any) {
      addToast(err?.message || 'Failed to submit data reset request.', 'error');
    } finally {
      setSubmittingReq(false);
    }
  };

  const handleOpenDirectModal = () => {
    if (isPrincipal && resetMode === 'factory_reset') {
      addToast(
        'Full College Factory Reset requires submitting a request to Platform Sysadmin for verified execution.',
        'warn'
      );
      return;
    }
    if (previewScopes.length === 0) {
      addToast('Select at least one data category before continuing.', 'error');
      return;
    }
    if (effectiveScopeLevel === 'department' && !effectiveDeptId) {
      addToast('Please select a target department.', 'error');
      return;
    }

    setConfirmModalState({
      open: true,
      title:
        effectiveScopeLevel === 'department'
          ? `Department Data Reset: ${effectiveDeptObj?.name || 'Department'}`
          : `College Scoped Data Cleanup: ${collegeTenant.code}`,
      subtitle:
        effectiveScopeLevel === 'department'
          ? 'All selected operational records inside this department are subject to advanced year-filtered verification.'
          : 'Protected cleanup for your college records with year filter & optional User/Role preservation.',
      scopes: previewScopes.filter((s) => s !== 'factory_full'),
      yearFilter,
      specificYear,
      scopeLevel: effectiveScopeLevel,
      targetDepartmentId: effectiveDeptId,
      targetDepartmentName: effectiveDeptObj?.name,
      initialReason: reason.trim(),
      initialKeepUsers:
        resetMode === 'student_only_keep_users' || !previewScopes.includes('users_roles'),
    });
  };

  const handleReviewDeptRequest = (req: DataResetRequest) => {
    setConfirmModalState({
      open: true,
      title: `Approve & Execute Dept Request: ${req.targetDepartmentName || req.targetDepartmentId || 'Department'}`,
      subtitle: `Requested by ${req.requestedByName} (${req.requestedByRole.toUpperCase()})`,
      scopes: req.selectedScopes.filter((s) => s !== 'factory_full'),
      yearFilter: req.yearFilter,
      specificYear: req.specificYear || 2026,
      scopeLevel: 'department',
      targetDepartmentId: req.targetDepartmentId,
      targetDepartmentName: req.targetDepartmentName,
      initialReason: req.reason,
      initialKeepUsers: !req.selectedScopes.includes('users_roles'),
      requestId: req.id,
      requestSummaryText: `${req.requestedByName} (${req.requestedByEmail}) requested ${req.resetMode} for ${req.targetDepartmentName || 'Department'}. Reason: "${req.reason}"${req.message ? ` · Message: "${req.message}"` : ''}`,
    });
  };

  // Requests relevant to current user
  const myCollegeRequests = useMemo(() => {
    const all = (platformState.resetRequests || []).filter((r) => r.collegeId === collegeId);
    if (isPrincipal) return all;
    return all.filter(
      (r) =>
        r.requestedByUid === session.userId ||
        r.requestedByEmail.toLowerCase() === session.email.toLowerCase() ||
        (myDept && r.targetDepartmentId === myDept.id)
    );
  }, [platformState.resetRequests, collegeId, isPrincipal, session.userId, session.email, myDept]);

  const incomingDeptRequests = useMemo(
    () =>
      isPrincipal
        ? myCollegeRequests.filter(
            (r) => r.scopeLevel === 'department' && r.status === 'Pending'
          )
        : [],
    [isPrincipal, myCollegeRequests]
  );

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div
        className={`rounded-2xl p-6 text-white shadow-xl border flex flex-col lg:flex-row lg:items-center justify-between gap-4 ${
          isPrincipal
            ? 'bg-gradient-to-r from-[#062b26] via-[#04211e] to-slate-900 border-emerald-900/60'
            : 'bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 border-indigo-900/50'
        }`}
      >
        <div>
          <div className="flex items-center gap-2 text-amber-300 text-[11px] font-extrabold uppercase tracking-widest mb-1">
            <Database size={14} />
            {isPrincipal
              ? `${collegeTenant.code} · College Data Lifecycle & Factory Reset Requests`
              : `${myDept?.code || 'DEPT'} · Department-Scoped Data Reset Console`}
          </div>
          <h1 className="text-xl lg:text-2xl font-black tracking-tight">
            {isPrincipal
              ? 'College Data Reset & Sysadmin Purge Requests'
              : `Department Data Reset (${myDept?.name || 'Department'})`}
          </h1>
          <p className="text-xs text-slate-300 mt-1 max-w-2xl">
            {isPrincipal
              ? 'Select specific college data categories (or Student data without touching Users & Roles), specify academic year (2026 / older / all), and send a verified reset or factory purge request with reason & message to Platform Sysadmin.'
              : 'Scoped strictly to your assigned department. Request or execute year-filtered cleanup of students, attendance, courses, fines, or department staff with multi-step verification.'}
          </p>
        </div>

        <div className="flex items-center gap-2 bg-white/10 border border-white/15 rounded-xl px-4 py-2.5 text-xs shrink-0">
          <Lock size={15} className="text-amber-300" />
          <div>
            <div className="font-bold text-white">Protected Purge Guard</div>
            <div className="text-[10px] text-slate-300">No 1-click deletion allowed</div>
          </div>
        </div>
      </div>

      {/* Principal: Incoming Pending Department Head Requests */}
      {isPrincipal && incomingDeptRequests.length > 0 && (
        <div className="bg-amber-50/70 border border-amber-200 rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-extrabold text-amber-950 flex items-center gap-2">
                <AlertTriangle size={16} className="text-amber-600" />
                Incoming Department Head Reset Requests ({incomingDeptRequests.length})
              </h2>
              <p className="text-xs text-amber-800">
                Submitted by Chairmen / HODs for department-level cleanup inside {collegeTenant.name}.
              </p>
            </div>
          </div>

          <div className="space-y-3">
            {incomingDeptRequests.map((req) => (
              <div
                key={req.id}
                className="bg-white rounded-xl p-4 border border-amber-200 flex flex-col lg:flex-row lg:items-center justify-between gap-4 text-xs"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-extrabold text-slate-900">
                      {req.targetDepartmentName || req.targetDepartmentId || 'Department'}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 font-bold text-[10px] border border-indigo-200">
                      Year:{' '}
                      {req.yearFilter === 'all_years'
                        ? 'All Years'
                        : req.yearFilter === 'before_2026'
                        ? `Before ${req.specificYear || 2026}`
                        : req.specificYear || 2026}
                    </span>
                    <span className="text-[11px] text-slate-500">
                      by <strong>{req.requestedByName}</strong> ({req.requestedByRole.toUpperCase()}) ·{' '}
                      {formatDateTime(req.createdAt)}
                    </span>
                  </div>
                  <div className="text-slate-700">
                    <strong>Reason:</strong> {req.reason}
                  </div>
                  {req.message && (
                    <div className="text-slate-600 bg-slate-50 p-2 rounded-lg border border-slate-100">
                      <strong>Message:</strong> {req.message}
                    </div>
                  )}
                  <div className="flex flex-wrap gap-1 pt-1">
                    {req.selectedScopes.map((sc) => (
                      <span
                        key={sc}
                        className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-semibold text-[10px]"
                      >
                        {RESET_CATEGORY_META.find((m) => m.id === sc)?.label || sc}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleReviewDeptRequest(req)}
                    className="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold flex items-center gap-1.5"
                  >
                    <Trash2 size={14} />
                    <span>Verify &amp; Execute</span>
                  </button>
                  {rejectingId === req.id ? (
                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        value={rejectNote}
                        onChange={(e) => setRejectNote(e.target.value)}
                        placeholder="Decline reason..."
                        className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs"
                      />
                      <button
                        type="button"
                        onClick={async () => {
                          await rejectDataResetRequest(
                            req.id,
                            rejectNote || 'Declined by College Principal'
                          );
                          setRejectingId(null);
                          setRejectNote('');
                        }}
                        className="px-3 py-1.5 rounded-lg bg-slate-900 text-white font-bold"
                      >
                        Confirm
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setRejectingId(null);
                          setRejectNote('');
                        }}
                        className="px-2 py-1.5 rounded-lg bg-slate-100 text-slate-600"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setRejectingId(req.id)}
                      className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold"
                    >
                      Decline
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Main 2-Column Grid: Builder + Live Impact Preview */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <form
          onSubmit={handleSendResetRequest}
          className="lg:col-span-2 bg-white rounded-2xl p-6 border border-slate-200/80 shadow-xs space-y-5 text-xs"
        >
          <div>
            <h2 className="text-base font-extrabold text-slate-900">
              {isPrincipal
                ? 'Configure College Data Reset / Sysadmin Request'
                : `Configure Department Reset (${myDept?.name})`}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Choose exactly which datasets should be deleted (with or without Users &amp; Roles), select the academic year, and include your official justification.
            </p>
          </div>

          {/* 1. Preset Modes */}
          <div className="space-y-2">
            <label className="block font-bold text-slate-700 uppercase text-[10px] tracking-wider">
              1. Reset Preset Mode
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => handleModeChange('student_only_keep_users')}
                className={`p-3.5 rounded-xl border text-left transition-colors ${
                  resetMode === 'student_only_keep_users'
                    ? 'bg-emerald-50 border-emerald-500 text-emerald-950'
                    : 'bg-slate-50/70 border-slate-200 text-slate-700 hover:bg-slate-100'
                }`}
              >
                <div className="font-extrabold flex items-center gap-1.5">
                  <CheckCircle2 size={14} className="text-emerald-600" />
                  <span>Students &amp; Records Only (Keep Users &amp; Roles)</span>
                </div>
                <div className="text-[11px] text-slate-500 mt-1">
                  Deletes student profiles, attendance, and fines while keeping all staff, chairman, teacher &amp; login accounts untouched.
                </div>
              </button>

              <button
                type="button"
                onClick={() => handleModeChange('custom_selective')}
                className={`p-3.5 rounded-xl border text-left transition-colors ${
                  resetMode === 'custom_selective'
                    ? 'bg-indigo-50 border-indigo-500 text-indigo-950'
                    : 'bg-slate-50/70 border-slate-200 text-slate-700 hover:bg-slate-100'
                }`}
              >
                <div className="font-extrabold flex items-center gap-1.5">
                  <Layers size={14} className="text-indigo-600" />
                  <span>Custom Selective Categories</span>
                </div>
                <div className="text-[11px] text-slate-500 mt-1">
                  Individually pick Students, Accounts/Fines, IMS/Committees, Academics, or Users &amp; Roles.
                </div>
              </button>

              <button
                type="button"
                onClick={() => handleModeChange('department_reset')}
                className={`p-3.5 rounded-xl border text-left transition-colors ${
                  resetMode === 'department_reset'
                    ? 'bg-sky-50 border-sky-500 text-sky-950'
                    : 'bg-slate-50/70 border-slate-200 text-slate-700 hover:bg-slate-100'
                }`}
              >
                <div className="font-extrabold flex items-center gap-1.5">
                  <Building2 size={14} className="text-sky-600" />
                  <span>{isDeptHead ? 'Full Department Scope' : 'Specific Department Reset'}</span>
                </div>
                <div className="text-[11px] text-slate-500 mt-1">
                  {isDeptHead
                    ? `Target only ${myDept?.name} records without affecting other college departments.`
                    : 'Isolate cleanup to a single technology / department without touching the rest of the college.'}
                </div>
              </button>

              {isPrincipal && (
                <button
                  type="button"
                  onClick={() => handleModeChange('factory_reset')}
                  className={`p-3.5 rounded-xl border text-left transition-colors ${
                    resetMode === 'factory_reset'
                      ? 'bg-rose-50 border-rose-500 text-rose-950'
                      : 'bg-slate-50/70 border-slate-200 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <div className="font-extrabold flex items-center gap-1.5">
                    <RotateCcw size={14} className="text-rose-600" />
                    <span>Full College Factory Reset (Via Sysadmin)</span>
                  </div>
                  <div className="text-[11px] text-slate-500 mt-1">
                    Requests Platform Sysadmin to wipe all college operational data or restore clean factory defaults.
                  </div>
                </button>
              )}
            </div>
          </div>

          {/* Department selector when Principal selects Specific Department */}
          {isPrincipal && resetMode === 'department_reset' && (
            <div className="p-4 rounded-xl bg-sky-50/60 border border-sky-200 space-y-2">
              <label className="block font-bold text-sky-950">Target Department *</label>
              <select
                value={targetDeptId}
                onChange={(e) => setTargetDeptId(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-white border border-sky-300 font-semibold text-slate-800"
              >
                {state.departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name} ({d.code})
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* 2. Data Categories Selection */}
          {resetMode === 'factory_reset' ? (
            <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 space-y-2.5">
              <div className="font-bold text-rose-950">Full Factory Reset Scope</div>
              <p className="text-[11px] text-rose-800">
                Includes Students, Attendance, Leaves, Warnings, Courses, Timetable, Accounts &amp; Fines, and IMS/Audit records across the entire college.
              </p>
              <label className="flex items-start gap-2.5 p-3 rounded-xl bg-white border border-rose-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={keepUsersOnFactory}
                  onChange={(e) => setKeepUsersOnFactory(e.target.checked)}
                  className="mt-0.5 rounded border-rose-400 text-rose-600"
                />
                <div>
                  <div className="font-bold text-slate-900">
                    Keep Existing Users &amp; Roles (Delete All Data Without Users &amp; Roles)
                  </div>
                  <div className="text-[11px] text-slate-500">
                    Uncheck only if you want Sysadmin to also purge staff, teacher, student &amp; parent login accounts.
                  </div>
                </div>
              </label>
            </div>
          ) : (
            <div className="space-y-2">
              <label className="block font-bold text-slate-700 uppercase text-[10px] tracking-wider">
                2. Select Data Categories to Include
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {RESET_CATEGORY_META.map((cat) => {
                  const lockedOff =
                    resetMode === 'student_only_keep_users' && cat.id === 'users_roles';
                  const checked = !lockedOff && selectedScopes.includes(cat.id);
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
                        onChange={() => toggleCategory(cat.id)}
                        className="mt-0.5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                      />
                      <div>
                        <div className="font-bold text-slate-900">{cat.label}</div>
                        <div className="text-[10px] text-slate-500 leading-snug mt-0.5">
                          {lockedOff
                            ? 'Protected in "Keep Users & Roles" mode'
                            : cat.description}
                        </div>
                      </div>
                    </label>
                  );
                })}
              </div>
            </div>
          )}

          {/* 3. Academic Year Selection (2026 / Before 2026 / All Years) */}
          <div className="space-y-2.5">
            <label className="block font-bold text-slate-700 uppercase text-[10px] tracking-wider">
              3. Academic Year Scope (2026 &amp; Historical Filter)
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {[
                { id: '2026' as const, title: `Year ${specificYear}`, desc: `Only ${specificYear} records` },
                { id: 'before_2026' as const, title: `Before ${specificYear}`, desc: 'Old sessions archive' },
                { id: 'all_years' as const, title: 'All Years', desc: 'Complete dataset' },
              ].map((y) => (
                <button
                  key={y.id}
                  type="button"
                  onClick={() => setYearFilter(y.id)}
                  className={`p-3 rounded-xl border text-left transition-colors ${
                    yearFilter === y.id
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  <div className="font-bold flex items-center gap-1.5">
                    <Calendar size={13} />
                    <span>{y.title}</span>
                  </div>
                  <div
                    className={`text-[10px] mt-0.5 ${
                      yearFilter === y.id ? 'text-slate-300' : 'text-slate-500'
                    }`}
                  >
                    {y.desc}
                  </div>
                </button>
              ))}
            </div>

            {yearFilter !== 'all_years' && (
              <div className="flex items-center gap-3 p-3 rounded-xl bg-slate-50 border border-slate-200">
                <span className="font-bold text-slate-700">Reference Academic Year:</span>
                <input
                  type="number"
                  min={2020}
                  max={2035}
                  value={specificYear}
                  onChange={(e) => setSpecificYear(Number(e.target.value) || 2026)}
                  className="w-24 px-3 py-1.5 rounded-lg border border-slate-300 bg-white font-mono font-bold tabular-nums"
                />
              </div>
            )}
          </div>

          {/* 4. Reason & Official Message */}
          <div className="space-y-3 pt-2 border-t border-slate-100">
            <div>
              <label className="block font-bold text-slate-700 mb-1">
                Reason for Data Reset / Purge * (shown in notification &amp; audit trail)
              </label>
              <input
                type="text"
                required
                minLength={5}
                maxLength={300}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="e.g. Clear 2026 graduating student records while retaining all faculty & staff accounts"
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">
                Detailed Message for {isPrincipal ? 'Platform Sysadmin' : 'College Principal & Sysadmin'}
              </label>
              <textarea
                rows={3}
                maxLength={1000}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Write instructions on exactly which records, batch, or department should be cleared..."
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={handleOpenDirectModal}
              disabled={isPrincipal && resetMode === 'factory_reset'}
              className="px-4 py-2.5 rounded-xl bg-rose-50 hover:bg-rose-100 disabled:opacity-40 disabled:cursor-not-allowed text-rose-700 font-bold border border-rose-200 flex items-center gap-2 transition-colors"
              title={
                isPrincipal && resetMode === 'factory_reset'
                  ? 'Full factory reset must be requested from Platform Sysadmin'
                  : 'Open advanced verification modal to execute scoped cleanup'
              }
            >
              <Trash2 size={15} />
              <span>Execute Protected Cleanup Now</span>
            </button>

            <button
              type="submit"
              disabled={submittingReq}
              className="px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white font-extrabold flex items-center gap-2 shadow-md transition-colors"
            >
              <Send size={15} />
              <span>
                {submittingReq
                  ? 'Sending Request...'
                  : isPrincipal
                  ? 'Send Reset Request & Notification to Sysadmin'
                  : 'Send Request to Principal & Sysadmin'}
              </span>
            </button>
          </div>
        </form>

        {/* Right Column: Live Impact Preview & Safeguard Summary */}
        <div className="space-y-5">
          <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-xs space-y-4 text-xs">
            <div>
              <div className="text-[10px] font-bold uppercase tracking-wider text-indigo-600">
                Live Scope Simulator
              </div>
              <h3 className="text-base font-extrabold text-slate-900 mt-0.5">
                {impact.totalAffectedRecords.toLocaleString()} Records Targeted
              </h3>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Scope:{' '}
                <strong>
                  {effectiveScopeLevel === 'department'
                    ? effectiveDeptObj?.name || 'Selected Department'
                    : collegeTenant.name}
                </strong>{' '}
                · Year:{' '}
                <strong>
                  {yearFilter === 'all_years'
                    ? 'All Years'
                    : yearFilter === 'before_2026'
                    ? `Before ${specificYear}`
                    : specificYear}
                </strong>
              </p>
            </div>

            <div className="space-y-2 tabular-nums">
              {[
                { label: 'Students, Promotions & History', count: impact.students },
                { label: 'Attendance, QR, Leaves & Warnings', count: impact.attendanceAndLeaves },
                { label: 'Accounts & Absentee Fines', count: impact.fines },
                { label: 'Courses, Timetable & Assignments', count: impact.coursesAndTimetable },
                { label: 'IMS, Committees & Audit Trail', count: impact.imsAndGovernance },
                { label: 'Users, Staff & Role Logins', count: impact.accountsAndUsers },
              ].map((item) => (
                <div
                  key={item.label}
                  className="p-2.5 rounded-xl bg-slate-50 border border-slate-100 flex items-center justify-between"
                >
                  <span className="text-slate-600">{item.label}</span>
                  <span className="font-mono font-extrabold text-slate-900">{item.count}</span>
                </div>
              ))}
            </div>

            <div className="p-3.5 rounded-xl bg-indigo-50/70 border border-indigo-200 text-[11px] text-indigo-950 leading-relaxed">
              <strong>Security Policy:</strong> Every purge or factory reset logs a permanent audit entry, allows JSON backup export, and requires typed confirmation phrase verification.
            </div>
          </div>

          {/* Recent Requests Status */}
          <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-xs space-y-3 text-xs">
            <div className="flex items-center gap-2 font-bold text-slate-900 text-sm">
              <History size={15} className="text-indigo-600" />
              <span>Submitted Reset Requests ({myCollegeRequests.length})</span>
            </div>

            {myCollegeRequests.length === 0 ? (
              <div className="py-6 text-center text-slate-400 border border-dashed border-slate-200 rounded-xl">
                No reset requests submitted yet.
              </div>
            ) : (
              <div className="space-y-2.5 max-h-96 overflow-y-auto pr-1">
                {myCollegeRequests.map((req) => (
                  <div
                    key={req.id}
                    className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-slate-900 truncate">
                        {req.scopeLevel === 'department'
                          ? req.targetDepartmentName || 'Department Reset'
                          : 'College-Wide Reset'}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-extrabold uppercase inline-flex items-center gap-1 ${
                          req.status === 'Completed'
                            ? 'bg-emerald-100 text-emerald-800'
                            : req.status === 'Rejected'
                            ? 'bg-rose-100 text-rose-800'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {req.status === 'Pending' && <Clock size={10} />}
                        {req.status === 'Completed' && <CheckCircle2 size={10} />}
                        {req.status === 'Rejected' && <XCircle size={10} />}
                        {req.status}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-600">{req.reason}</div>
                    <div className="text-[10px] text-slate-500">
                      Scopes: {req.selectedScopes.join(', ')} · Year: {req.yearFilter}
                    </div>
                    {req.sysadminNotes && (
                      <div className="text-[10px] bg-white p-2 rounded border border-slate-200 text-slate-700">
                        <strong>Response:</strong> {req.sysadminNotes}
                      </div>
                    )}
                    <div className="text-[10px] text-slate-400">{formatDateTime(req.createdAt)}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Advanced Verification Modal */}
      {confirmModalState && (
        <AdvancedResetConfirmModal
          isOpen={confirmModalState.open}
          onClose={() => setConfirmModalState(null)}
          title={confirmModalState.title}
          subtitle={confirmModalState.subtitle}
          college={collegeTenant}
          targetState={state}
          initialScopes={confirmModalState.scopes}
          initialYearFilter={confirmModalState.yearFilter}
          initialSpecificYear={confirmModalState.specificYear}
          scopeLevel={confirmModalState.scopeLevel}
          targetDepartmentId={confirmModalState.targetDepartmentId}
          targetDepartmentName={confirmModalState.targetDepartmentName}
          initialReason={confirmModalState.initialReason}
          initialKeepUsers={confirmModalState.initialKeepUsers}
          allowFactoryOptions={false}
          allowUserPurgeToggle={true}
          requestSummaryText={confirmModalState.requestSummaryText}
          onConfirmExecute={async (finalParams) => {
            await executeCollegeDataReset({
              collegeId: collegeTenant.id,
              scopes: finalParams.scopes,
              yearFilter: finalParams.yearFilter,
              specificYear: finalParams.specificYear,
              scopeLevel: confirmModalState.scopeLevel,
              targetDepartmentId: confirmModalState.targetDepartmentId,
              keepUsersAndRoles: finalParams.keepUsersAndRoles,
              preservePrincipal: true,
              preserveProgramsAndDepts: true,
              reason: finalParams.reason,
              requestId: confirmModalState.requestId,
              sysadminNotes: finalParams.sysadminNotes,
            });
          }}
        />
      )}
    </div>
  );
};
