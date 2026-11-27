import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  Database,
  Download,
  Lock,
  RotateCcw,
  ShieldAlert,
  Trash2,
  X,
} from 'lucide-react';
import {
  CollegeTenant,
  DataResetCategory,
  DataResetYearFilter,
  ERPState,
} from '../../types/erp';
import {
  calculateResetImpact,
  RESET_CATEGORY_META,
} from '../../services/resetEngine';

interface AdvancedResetConfirmModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  subtitle: string;
  college: CollegeTenant;
  targetState: ERPState;
  initialScopes: DataResetCategory[];
  initialYearFilter: DataResetYearFilter;
  initialSpecificYear?: number;
  scopeLevel: 'college' | 'department';
  targetDepartmentId?: string;
  targetDepartmentName?: string;
  initialReason?: string;
  initialKeepUsers?: boolean;
  allowFactoryOptions?: boolean;
  allowUserPurgeToggle?: boolean;
  requestSummaryText?: string;
  onConfirmExecute: (finalParams: {
    scopes: DataResetCategory[];
    yearFilter: DataResetYearFilter;
    specificYear: number;
    keepUsersAndRoles: boolean;
    preservePrincipal: boolean;
    preserveProgramsAndDepts: boolean;
    reason: string;
    sysadminNotes: string;
  }) => Promise<void>;
}

export const AdvancedResetConfirmModal: React.FC<AdvancedResetConfirmModalProps> = ({
  isOpen,
  onClose,
  title,
  subtitle,
  college,
  targetState,
  initialScopes,
  initialYearFilter,
  initialSpecificYear = 2026,
  scopeLevel,
  targetDepartmentId,
  targetDepartmentName,
  initialReason = '',
  initialKeepUsers = true,
  allowFactoryOptions = true,
  allowUserPurgeToggle = true,
  requestSummaryText,
  onConfirmExecute,
}) => {
  const [yearFilter, setYearFilter] = useState<DataResetYearFilter>(initialYearFilter);
  const [specificYear, setSpecificYear] = useState<number>(initialSpecificYear);
  const [keepUsersAndRoles, setKeepUsersAndRoles] = useState<boolean>(
    initialScopes.includes('users_roles') ? false : initialKeepUsers
  );
  const [preservePrincipal, setPreservePrincipal] = useState<boolean>(true);
  const [preserveProgramsAndDepts, setPreserveProgramsAndDepts] = useState<boolean>(true);
  const [reason, setReason] = useState<string>(initialReason);
  const [sysadminNotes, setSysadminNotes] = useState<string>('');
  const [backupDownloaded, setBackupDownloaded] = useState<boolean>(false);
  const [ackChecked, setAckChecked] = useState<boolean>(false);
  const [typedCode, setTypedCode] = useState<string>('');
  const [submitting, setSubmitting] = useState<boolean>(false);

  const isFactory = initialScopes.includes('factory_full');
  const expectedPhrase =
    yearFilter === '2026'
      ? `RESET ${college.code.toUpperCase()} ${specificYear}`
      : `RESET ${college.code.toUpperCase()}`;

  const effectiveScopes: DataResetCategory[] = useMemo(() => {
    if (keepUsersAndRoles) {
      return initialScopes.filter((s) => s !== 'users_roles');
    }
    return initialScopes;
  }, [initialScopes, keepUsersAndRoles]);

  const impact = useMemo(
    () =>
      calculateResetImpact(targetState, {
        scopes: effectiveScopes,
        yearFilter,
        specificYear,
        scopeLevel,
        targetDepartmentId,
        keepUsersAndRoles,
        preservePrincipal,
        preserveProgramsAndDepts,
      }),
    [
      targetState,
      effectiveScopes,
      yearFilter,
      specificYear,
      scopeLevel,
      targetDepartmentId,
      keepUsersAndRoles,
      preservePrincipal,
      preserveProgramsAndDepts,
    ]
  );

  if (!isOpen) return null;

  const handleDownloadBackup = () => {
    try {
      const snapshot = {
        exportedAt: new Date().toISOString(),
        college: { id: college.id, code: college.code, name: college.name },
        scopeLevel,
        targetDepartmentId,
        erpState: targetState,
      };
      const blob = new Blob([JSON.stringify(snapshot, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${college.code.toLowerCase()}-backup-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      setBackupDownloaded(true);
    } catch {
      setBackupDownloaded(true);
    }
  };

  const canExecute =
    !submitting &&
    reason.trim().length >= 5 &&
    ackChecked &&
    typedCode.trim().toUpperCase() === expectedPhrase;

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canExecute) return;
    setSubmitting(true);
    try {
      await onConfirmExecute({
        scopes: effectiveScopes.length > 0 ? effectiveScopes : initialScopes,
        yearFilter,
        specificYear,
        keepUsersAndRoles,
        preservePrincipal,
        preserveProgramsAndDepts,
        reason: reason.trim(),
        sysadminNotes: sysadminNotes.trim(),
      });
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl max-w-2xl w-full shadow-2xl border border-rose-200 overflow-hidden my-6">
        {/* Warning Header */}
        <div className="bg-gradient-to-r from-rose-950 via-rose-900 to-slate-900 px-6 py-5 text-white flex items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 rounded-xl bg-rose-500/25 border border-rose-400/40 flex items-center justify-center shrink-0">
              <ShieldAlert className="w-6 h-6 text-rose-200" />
            </div>
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-rose-200">
                Advanced Security Verification Required
              </div>
              <h3 className="text-lg font-extrabold tracking-tight">{title}</h3>
              <p className="text-xs text-rose-100/80 mt-0.5">{subtitle}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-rose-200 hover:text-white hover:bg-white/10"
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleConfirm} className="p-6 space-y-5 text-xs max-h-[80vh] overflow-y-auto">
          {requestSummaryText && (
            <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-950 space-y-1">
              <div className="font-bold flex items-center gap-1.5 text-amber-800">
                <AlertTriangle size={14} />
                <span>Incoming Request Details</span>
              </div>
              <p className="leading-relaxed">{requestSummaryText}</p>
            </div>
          )}

          {/* Target Scope & Categories */}
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="text-slate-500 font-semibold">Target Institution:</span>{' '}
                <strong className="text-slate-900">
                  {college.name} ({college.code})
                </strong>
              </div>
              {scopeLevel === 'department' && targetDepartmentName && (
                <div className="text-indigo-700 font-bold">
                  Department Scope: {targetDepartmentName}
                </div>
              )}
            </div>

            <div className="flex flex-wrap gap-1.5 pt-1">
              {initialScopes.map((sc) => {
                const meta = RESET_CATEGORY_META.find((m) => m.id === sc);
                return (
                  <span
                    key={sc}
                    className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-[11px] font-bold text-slate-700"
                  >
                    {sc === 'factory_full'
                      ? 'Full Factory Reset'
                      : sc === 'department_only'
                      ? 'Department-Scoped Data'
                      : meta?.label || sc}
                  </span>
                );
              })}
            </div>
          </div>

          {/* 1. Year & Advanced Filter Options */}
          <div className="space-y-3">
            <div className="font-bold text-slate-900 flex items-center gap-1.5 text-sm">
              <Calendar size={15} className="text-indigo-600" />
              <span>Step 1 · Academic Year &amp; Safeguard Options</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {[
                {
                  id: '2026' as const,
                  label: `Year ${specificYear} Only`,
                  desc: `Only purge ${specificYear} records`,
                },
                {
                  id: 'before_2026' as const,
                  label: `Before ${specificYear}`,
                  desc: 'Archive / old sessions cleanup',
                },
                {
                  id: 'all_years' as const,
                  label: 'All Years (Complete)',
                  desc: 'All historical & current records',
                },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setYearFilter(opt.id)}
                  className={`p-3 rounded-xl border text-left transition-colors ${
                    yearFilter === opt.id
                      ? 'bg-indigo-50 border-indigo-500 text-indigo-950'
                      : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <div className="font-bold">{opt.label}</div>
                  <div className="text-[11px] text-slate-500 mt-0.5">{opt.desc}</div>
                </button>
              ))}
            </div>

            {yearFilter !== 'all_years' && (
              <div className="flex items-center gap-3 bg-slate-50 p-3 rounded-xl border border-slate-200">
                <label className="font-semibold text-slate-700 whitespace-nowrap">
                  Target Reference Year:
                </label>
                <input
                  type="number"
                  min={2020}
                  max={2035}
                  value={specificYear}
                  onChange={(e) => setSpecificYear(Number(e.target.value) || 2026)}
                  className="w-28 px-3 py-1.5 rounded-lg border border-slate-300 bg-white font-mono font-bold text-slate-900 tabular-nums"
                />
                <span className="text-[11px] text-slate-500">
                  Records matching {yearFilter === '2026' ? `year ${specificYear}` : `years before ${specificYear}`} will be targeted.
                </span>
              </div>
            )}

            <div className="space-y-2 pt-1">
              {allowUserPurgeToggle && (
                <label className="flex items-start gap-2.5 p-3 rounded-xl bg-emerald-50/60 border border-emerald-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={keepUsersAndRoles}
                    onChange={(e) => setKeepUsersAndRoles(e.target.checked)}
                    className="mt-0.5 rounded border-emerald-400 text-emerald-600 focus:ring-emerald-500"
                  />
                  <div>
                    <div className="font-bold text-emerald-950">
                      Preserve Users, Staff &amp; Role Accounts (Delete Operational Data Without Users &amp; Roles)
                    </div>
                    <div className="text-[11px] text-emerald-800">
                      Recommended when resetting student admissions, attendance, and fines while keeping existing login accounts intact.
                    </div>
                  </div>
                </label>
              )}

              {allowFactoryOptions && !keepUsersAndRoles && (
                <label className="flex items-start gap-2.5 p-3 rounded-xl bg-slate-50 border border-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={preservePrincipal}
                    onChange={(e) => setPreservePrincipal(e.target.checked)}
                    className="mt-0.5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                  />
                  <div>
                    <div className="font-bold text-slate-800">Preserve College Principal Login</div>
                    <div className="text-[11px] text-slate-500">
                      Keeps the Principal&apos;s Google/portal login active after user reset.
                    </div>
                  </div>
                </label>
              )}

              {isFactory && (
                <label className="flex items-start gap-2.5 p-3 rounded-xl bg-slate-50 border border-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={preserveProgramsAndDepts}
                    onChange={(e) => setPreserveProgramsAndDepts(e.target.checked)}
                    className="mt-0.5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                  />
                  <div>
                    <div className="font-bold text-slate-800">
                      Keep Programs, Departments &amp; Semester Setup
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Uncheck to restore default factory Programs &amp; Departments from scratch.
                    </div>
                  </div>
                </label>
              )}
            </div>
          </div>

          {/* 2. Live Impact Count Preview */}
          <div className="space-y-2.5">
            <div className="font-bold text-slate-900 flex items-center justify-between gap-2 text-sm">
              <span className="flex items-center gap-1.5">
                <Database size={15} className="text-rose-600" />
                <span>Step 2 · Impact Preview ({impact.totalAffectedRecords.toLocaleString()} records targeted)</span>
              </span>
              <button
                type="button"
                onClick={handleDownloadBackup}
                className={`px-3 py-1.5 rounded-lg font-bold text-[11px] flex items-center gap-1.5 border transition-colors ${
                  backupDownloaded
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    : 'bg-slate-100 hover:bg-slate-200 text-slate-800 border-slate-200'
                }`}
              >
                {backupDownloaded ? <CheckCircle2 size={13} /> : <Download size={13} />}
                <span>{backupDownloaded ? 'Backup Downloaded' : 'Download JSON Backup'}</span>
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 tabular-nums">
              {[
                { label: 'Students & Promotions', val: impact.students },
                { label: 'Attendance & Leaves', val: impact.attendanceAndLeaves },
                { label: 'Absentee Fines', val: impact.fines },
                { label: 'Courses & Timetable', val: impact.coursesAndTimetable },
                { label: 'IMS & Audit Logs', val: impact.imsAndGovernance },
                { label: 'Users, Staff & Roles', val: impact.accountsAndUsers },
              ].map((row) => (
                <div
                  key={row.label}
                  className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between"
                >
                  <span className="text-[11px] text-slate-600">{row.label}</span>
                  <span className="font-mono font-extrabold text-slate-900">{row.val}</span>
                </div>
              ))}
            </div>
          </div>

          {/* 3. Reason, Audit Note & Typed Confirmation */}
          <div className="space-y-3 pt-2 border-t border-slate-200">
            <div className="font-bold text-slate-900 flex items-center gap-1.5 text-sm">
              <Lock size={15} className="text-rose-600" />
              <span>Step 3 · Mandatory Justification &amp; Typed Confirmation</span>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Verified Reason / Audit Summary * (min 5 characters)
              </label>
              <input
                type="text"
                required
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="e.g. End of 2026 academic session purge requested by Principal"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-rose-500"
              />
            </div>

            {allowFactoryOptions && (
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Execution Notes (sent back to requester)
                </label>
                <input
                  type="text"
                  value={sysadminNotes}
                  onChange={(e) => setSysadminNotes(e.target.value)}
                  placeholder="Optional completion note for Principal / Department Head"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
            )}

            <div className="p-4 rounded-xl bg-rose-50/70 border border-rose-200 space-y-3">
              <label className="flex items-start gap-2 cursor-pointer text-rose-950 font-semibold">
                <input
                  type="checkbox"
                  checked={ackChecked}
                  onChange={(e) => setAckChecked(e.target.checked)}
                  className="mt-0.5 rounded border-rose-400 text-rose-600 focus:ring-rose-500"
                />
                <span>
                  I confirm that the selected {yearFilter === '2026' ? `Year ${specificYear}` : yearFilter === 'before_2026' ? `Pre-${specificYear}` : 'All-Years'} records should be permanently removed and cannot be undone.
                </span>
              </label>

              <div>
                <label className="block text-[11px] font-bold text-rose-900 mb-1">
                  Type <span className="font-mono bg-white px-1.5 py-0.5 rounded border border-rose-200 select-all">{expectedPhrase}</span> to unlock execution:
                </label>
                <input
                  type="text"
                  value={typedCode}
                  onChange={(e) => setTypedCode(e.target.value)}
                  placeholder={expectedPhrase}
                  className="w-full px-3 py-2 rounded-xl border border-rose-300 bg-white font-mono font-bold text-rose-900 focus:outline-none focus:ring-2 focus:ring-rose-500 uppercase"
                />
              </div>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!canExecute}
              className="px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:bg-slate-300 disabled:cursor-not-allowed text-white font-extrabold flex items-center gap-2 transition-colors"
            >
              {isFactory ? <RotateCcw size={15} /> : <Trash2 size={15} />}
              <span>
                {submitting
                  ? 'Executing Reset...'
                  : isFactory
                  ? 'Confirm & Execute Factory Reset'
                  : 'Confirm & Delete Selected Data'}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
