import React, { useEffect, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Clock,
  Fingerprint,
  GraduationCap,
  Mail,
  Plus,
  Printer,
  Send,
  Shield,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import { useERP } from '../context/ERPContext';
import {
  escapeHtml,
  formatDate,
  formatDateTime,
  getRoleDefaultDesignation,
  openPrintDocument,
  todayIso,
} from '../services/calculations';
import { TeacherLeaveApplication, UserRole } from '../types/erp';

interface LeavesViewProps {
  initialTab?: 'student' | 'teacher';
  autoApply?: boolean;
}

const COLLEGE_STAFF_ROLES: UserRole[] = [
  'chairman',
  'hod',
  'deputy_chairman',
  'deputy_hod',
  'coordinator',
  'assistant',
  'shop_assistant',
  'clerk',
  'accountant_morning',
  'accountant_2nd_shift',
  'hostel_accountant',
  'superintendent',
  'ims_incharge',
  'teacher',
];

export const LeavesView: React.FC<LeavesViewProps> = ({
  initialTab = 'student',
}) => {
  const {
    state,
    session,
    getScope,
    submitStudentLeave,
    forwardStudentLeave,
    decideStudentLeave,
    submitTeacherLeave,
    decideTeacherLeave,
    addToast,
  } = useERP();

  const role = session?.role || 'student';
  const isStudent = role === 'student';
  const isParent = role === 'parent';
  const isPrincipal = role === 'principal';
  const isImsIncharge = role === 'ims_incharge';
  const isDeptHead = ['chairman', 'hod', 'deputy_chairman', 'deputy_hod'].includes(role);
  const isTeacher = role === 'teacher';
  const isCollegeStaff = COLLEGE_STAFF_ROLES.includes(role as UserRole);
  const canSeeStudentLeaves = isStudent || isParent || isTeacher || isDeptHead || role === 'superintendent' || role === 'sysadmin';
  const hideStudentLeaves = isPrincipal || isImsIncharge || !canSeeStudentLeaves;

  const scope = getScope();

  const isRecordInScope = (rec: { programId?: string | null; departmentId?: string | null }) => {
    if (isPrincipal || isImsIncharge || role === 'sysadmin') return true;
    if (scope.unrestricted) return true;
    if (scope.departmentIds.length > 0 && rec.departmentId && !scope.departmentIds.includes(rec.departmentId)) {
      return false;
    }
    if (scope.programIds.length > 0 && rec.programId && !scope.programIds.includes(rec.programId)) {
      return false;
    }
    if (scope.departmentIds.length > 0 && !rec.departmentId) return false;
    return true;
  };

  // Tab state
  const [activeTab, setActiveTab] = useState<'student' | 'teacher'>(
    isStudent || isParent
      ? 'student'
      : hideStudentLeaves
      ? 'teacher'
      : initialTab
  );

  useEffect(() => {
    if (isStudent || isParent) {
      setActiveTab('student');
    } else if (hideStudentLeaves) {
      setActiveTab('teacher');
    } else {
      setActiveTab(initialTab);
    }
  }, [initialTab, isStudent, isParent, hideStudentLeaves]);

  const [isApplyModalOpen, setIsApplyModalOpen] = useState(false);

  const [statusFilter, setStatusFilter] = useState<'pending' | 'approved' | 'rejected' | 'all'>(
    isPrincipal || isImsIncharge || isDeptHead || isTeacher ? 'pending' : 'all'
  );

  const parentLink = isParent
    ? state.parentLinks.find((l) => l.parentId === session?.linkedId && l.verified)
    : null;
  const effectiveStudentId = isStudent
    ? session?.linkedId || state.students.find((s) => s.email.toLowerCase() === session?.email.toLowerCase())?.id
    : isParent
    ? parentLink?.studentId
    : null;

  // Apply modal fields
  const [leaveType, setLeaveType] = useState('Casual');
  const [startDate, setStartDate] = useState(todayIso());
  const [endDate, setEndDate] = useState(todayIso());
  const [reason, setReason] = useState('');
  const [description, setDescription] = useState('');

  // Decision / Biometric Update modal
  const [decisionModal, setDecisionModal] = useState<{
    leaveId: string;
    action: 'forward' | 'approve' | 'reject' | 'biometric';
    isTeacherLeave?: boolean;
    applicantName?: string;
    stageLabel?: string;
  } | null>(null);

  const [remarksInput, setRemarksInput] = useState('');

  const handleApplySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!reason.trim()) {
      addToast('Please enter a reason for the leave application', 'warn');
      return;
    }

    if (isStudent) {
      submitStudentLeave({ leaveType, startDate, endDate, reason, description });
    } else if (isCollegeStaff) {
      submitTeacherLeave({ leaveType, startDate, endDate, reason, description });
    }
    setIsApplyModalOpen(false);
    setReason('');
    setDescription('');
  };

  const handleQuickApprove = (leave: TeacherLeaveApplication) => {
    if (leave.status === 'with_chairman') {
      decideTeacherLeave(leave.id, 'approve', 'Approved by Department Head & forwarded to Principal');
    } else if (leave.status === 'with_principal') {
      decideTeacherLeave(leave.id, 'approve', 'Approved by Principal & forwarded to IMS Incharge for biometric update');
    } else if (leave.status === 'with_ims') {
      decideTeacherLeave(leave.id, 'approve', 'Leave order printed and biometric attendance status updated by IMS Incharge');
    }
  };

  const handleDecisionConfirm = () => {
    if (!decisionModal) return;

    if (decisionModal.isTeacherLeave) {
      const isApproveAction = decisionModal.action === 'approve' || decisionModal.action === 'biometric';
      const defaultRemark =
        decisionModal.action === 'biometric'
          ? 'Biometric leave slip printed and biometric attendance status updated by IMS Incharge'
          : isApproveAction
          ? isPrincipal
            ? 'Approved by Principal & forwarded to IMS Incharge'
            : 'Approved by Department Head & forwarded to Principal'
          : 'Rejected';
      decideTeacherLeave(
        decisionModal.leaveId,
        isApproveAction ? 'approve' : 'reject',
        remarksInput.trim() || defaultRemark
      );
    } else {
      if (decisionModal.action === 'forward') {
        forwardStudentLeave(decisionModal.leaveId, remarksInput.trim() || 'Verified and recommended to Chairman');
      } else {
        decideStudentLeave(
          decisionModal.leaveId,
          decisionModal.action === 'approve' ? 'approve' : 'reject',
          remarksInput.trim() || (decisionModal.action === 'approve' ? 'Approved by Chairman' : 'Rejected by Chairman')
        );
      }
    }

    setDecisionModal(null);
    setRemarksInput('');
  };

  const handlePrintStaffLeaveOrder = (tLeave: TeacherLeaveApplication) => {
    const dept = tLeave.departmentId
      ? state.departments.find((d) => d.id === tLeave.departmentId)
      : null;
    const prog = tLeave.programId
      ? state.programs.find((p) => p.id === tLeave.programId)
      : null;
    const statusText =
      tLeave.status === 'approved'
        ? 'APPROVED & BIOMETRIC UPDATED'
        : tLeave.status === 'with_ims'
        ? 'APPROVED BY PRINCIPAL — FOR BIOMETRIC UPDATE'
        : tLeave.status === 'with_principal'
        ? 'RECOMMENDED BY DEPT HEAD — PENDING PRINCIPAL'
        : tLeave.status === 'with_chairman'
        ? 'PENDING DEPARTMENT HEAD'
        : 'REJECTED';

    const html = `
      <div style="border:1px solid #cbd5e1;border-radius:10px;padding:16px;margin-bottom:14px;">
        <table style="margin-top:0;">
          <tbody>
            <tr><th style="width:28%;">Leave Reference ID</th><td class="mono">${escapeHtml(tLeave.id)}</td></tr>
            <tr><th>Employee / Staff Name</th><td><strong>${escapeHtml(tLeave.teacherName)}</strong></td></tr>
            <tr><th>Designation / Role</th><td>${escapeHtml(tLeave.applicantDesignation || (tLeave.applicantRole ? getRoleDefaultDesignation(tLeave.applicantRole) : 'Staff Member'))}</td></tr>
            <tr><th>Department / Program</th><td>${escapeHtml(dept ? `${dept.name} (${dept.code})` : 'College Administration')}${prog ? ` · ${escapeHtml(prog.code)}` : ''}</td></tr>
            <tr><th>Leave Type &amp; Duration</th><td>${escapeHtml(tLeave.leaveType)} Leave — <strong>${tLeave.days} day(s)</strong> (${escapeHtml(formatDate(tLeave.startDate))} to ${escapeHtml(formatDate(tLeave.endDate))})</td></tr>
            <tr><th>Reason / Official Purpose</th><td>${escapeHtml(tLeave.reason)}${tLeave.description ? `<br/><span style="color:#475569;font-size:11px;">${escapeHtml(tLeave.description)}</span>` : ''}</td></tr>
            <tr><th>Current Workflow Status</th><td><strong>${escapeHtml(statusText)}</strong></td></tr>
          </tbody>
        </table>
      </div>
      <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:10px;margin-top:14px;">
        <div style="border:1px solid #cbd5e1;border-radius:8px;padding:10px;">
          <div style="font-size:10px;font-weight:700;text-transform:uppercase;color:#475569;margin-bottom:4px;">1. Department Head</div>
          <div style="font-size:11.5px;font-weight:700;">${escapeHtml(tLeave.chairmanDecidedBy || (tLeave.chairmanDecidedAt ? 'Chairman / HOD' : 'Direct / N/A'))}</div>
          <div style="font-size:10.5px;color:#475569;">${escapeHtml(tLeave.chairmanRemarks || '—')}</div>
          <div style="font-size:10px;color:#64748b;margin-top:4px;">${tLeave.chairmanDecidedAt ? escapeHtml(formatDateTime(tLeave.chairmanDecidedAt)) : ''}</div>
        </div>
        <div style="border:1px solid #cbd5e1;border-radius:8px;padding:10px;">
          <div style="font-size:10px;font-weight:700;text-transform:uppercase;color:#475569;margin-bottom:4px;">2. College Principal</div>
          <div style="font-size:11.5px;font-weight:700;">${escapeHtml(tLeave.principalDecidedBy || (tLeave.principalDecidedAt ? 'Principal Office' : 'Pending'))}</div>
          <div style="font-size:10.5px;color:#475569;">${escapeHtml(tLeave.principalRemarks || '—')}</div>
          <div style="font-size:10px;color:#64748b;margin-top:4px;">${tLeave.principalDecidedAt ? escapeHtml(formatDateTime(tLeave.principalDecidedAt)) : ''}</div>
        </div>
        <div style="border:1px solid #cbd5e1;border-radius:8px;padding:10px;">
          <div style="font-size:10px;font-weight:700;text-transform:uppercase;color:#475569;margin-bottom:4px;">3. IMS Biometric Desk</div>
          <div style="font-size:11.5px;font-weight:700;">${tLeave.biometricUpdated ? `Updated (${escapeHtml(tLeave.imsUpdatedBy || 'IMS Incharge')})` : 'Pending Biometric Update'}</div>
          <div style="font-size:10.5px;color:#475569;">${escapeHtml(tLeave.imsRemarks || '—')}</div>
          <div style="font-size:10px;color:#64748b;margin-top:4px;">${tLeave.imsUpdatedAt ? escapeHtml(formatDateTime(tLeave.imsUpdatedAt)) : ''}</div>
        </div>
      </div>
    `;

    openPrintDocument(
      `Staff Leave Order & Biometric Slip — ${tLeave.teacherName}`,
      html,
      `${state.settings.collegeName} · Biometric & HR Leave Office`
    );
  };

  // ---------------- STUDENT LEAVES (Strictly hidden from Principal & IMS Incharge) ----------------
  const rawStudentLeaves = hideStudentLeaves
    ? []
    : isStudent || isParent
    ? state.leaveApplications.filter((l) => l.studentId === effectiveStudentId)
    : state.leaveApplications.filter((l) => isRecordInScope(l));

  const filteredStudentLeaves = rawStudentLeaves.filter((l) => {
    if (statusFilter === 'pending') {
      return l.status === 'with_chairman' || l.status === 'with_teacher';
    }
    if (statusFilter === 'approved') return l.status === 'approved';
    if (statusFilter === 'rejected') return l.status === 'rejected';
    return true;
  });

  // ---------------- STAFF & DEPT HEAD LEAVES ----------------
  const myApplicantId = session?.linkedId || session?.userId || '';
  const rawStaffLeaves = isStudent || isParent
    ? []
    : isPrincipal
    ? state.teacherLeaveApplications
    : isImsIncharge
    ? state.teacherLeaveApplications.filter(
        (l) => l.status === 'with_ims' || l.status === 'approved' || l.teacherId === myApplicantId
      )
    : isDeptHead
    ? state.teacherLeaveApplications.filter(
        (l) => isRecordInScope(l) || l.teacherId === myApplicantId
      )
    : state.teacherLeaveApplications.filter((l) => l.teacherId === myApplicantId);

  const isStaffLeavePendingForViewer = (l: TeacherLeaveApplication): boolean => {
    if (isPrincipal) return l.status === 'with_principal';
    if (isImsIncharge) return l.status === 'with_ims';
    if (isDeptHead) return l.status === 'with_chairman';
    return ['with_chairman', 'with_principal', 'with_ims'].includes(l.status);
  };

  const filteredStaffLeaves = rawStaffLeaves.filter((l) => {
    if (statusFilter === 'pending') return isStaffLeavePendingForViewer(l);
    if (statusFilter === 'approved') return l.status === 'approved';
    if (statusFilter === 'rejected') return l.status === 'rejected';
    return true;
  });

  // Counters
  const pendingStudentLeavesCount = hideStudentLeaves
    ? 0
    : rawStudentLeaves.filter(
        (l) => l.status === 'with_chairman' || (isTeacher && l.status === 'with_teacher')
      ).length;

  const pendingStaffLeavesCount = rawStaffLeaves.filter(isStaffLeavePendingForViewer).length;
  const forwardedToImsCount = state.teacherLeaveApplications.filter((l) => l.status === 'with_ims').length;
  const completedBiometricCount = rawStaffLeaves.filter((l) => l.status === 'approved').length;

  const renderStatusBadge = (l: TeacherLeaveApplication) => {
    if (l.status === 'with_chairman') {
      return (
        <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase bg-amber-100 text-amber-900 border border-amber-200">
          1. Pending Dept Head
        </span>
      );
    }
    if (l.status === 'with_principal') {
      return (
        <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase bg-sky-100 text-sky-900 border border-sky-200">
          2. Pending Principal Approval
        </span>
      );
    }
    if (l.status === 'with_ims') {
      return (
        <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase bg-purple-100 text-purple-900 border border-purple-200 flex items-center gap-1">
          <Fingerprint size={11} />
          3. Forwarded to IMS (Biometric)
        </span>
      );
    }
    if (l.status === 'approved') {
      return (
        <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase bg-emerald-100 text-emerald-800 border border-emerald-200 flex items-center gap-1">
          <CheckCircle2 size={11} />
          4. Approved &amp; Biometric Updated
        </span>
      );
    }
    return (
      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase bg-rose-100 text-rose-800 border border-rose-200">
        Rejected
      </span>
    );
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h1 className="text-xl font-bold text-slate-800 tracking-tight font-sans">
              {isStudent
                ? 'My Leave Applications'
                : isParent
                ? "Ward's Leave Applications"
                : isPrincipal
                ? 'Staff & Department Head Leave Approvals'
                : isImsIncharge
                ? 'IMS Biometric Leave Print & Status Desk'
                : 'Leave Applications & Approvals'}
            </h1>
            {pendingStudentLeavesCount + pendingStaffLeavesCount > 0 && (isPrincipal || isImsIncharge || isDeptHead) && (
              <span className="px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 text-xs font-bold animate-pulse">
                {hideStudentLeaves ? pendingStaffLeavesCount : pendingStudentLeavesCount + pendingStaffLeavesCount} Awaiting Action
              </span>
            )}
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            {isStudent || isParent
              ? 'Submit official absence requests and monitor multi-stage verification status'
              : isPrincipal
              ? 'Approve Department Head & Staff leave requests and forward approved leaves to IMS Incharge for biometric printing'
              : isImsIncharge
              ? 'Print Principal-approved leave orders and update staff biometric attendance status'
              : 'Staff Workflow: Department Staff → Department Head → Principal Approval → IMS Biometric Print & Update'}
          </p>
        </div>

        {(isStudent || isCollegeStaff) && (
          <button
            type="button"
            onClick={() => setIsApplyModalOpen(true)}
            className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-indigo-600 to-indigo-700 hover:from-indigo-700 hover:to-indigo-800 text-white font-bold text-xs shadow-md shadow-indigo-600/20 flex items-center gap-2 self-start sm:self-auto transition-transform active:scale-95"
          >
            <Plus size={16} />
            <span>{isStudent ? 'Apply for Leave' : 'Apply for Staff Leave'}</span>
          </button>
        )}
      </div>

      {/* Top Summary Metric Cards */}
      {!isStudent && !isParent && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {!hideStudentLeaves && (
            <div
              onClick={() => {
                setActiveTab('student');
                setStatusFilter('pending');
              }}
              className={`p-4 rounded-2xl border transition-all cursor-pointer ${
                activeTab === 'student' && statusFilter === 'pending'
                  ? 'bg-amber-50 border-amber-300 shadow-sm'
                  : 'bg-white border-slate-200/80 hover:bg-slate-50'
              }`}
            >
              <div className="flex items-center justify-between text-xs text-slate-500 font-semibold mb-1">
                <span>Student Leaves Pending</span>
                <GraduationCap size={16} className="text-amber-600" />
              </div>
              <div className="text-2xl font-black text-slate-900">{pendingStudentLeavesCount}</div>
              <div className="text-[11px] text-amber-700 font-medium mt-1">Department student queue</div>
            </div>
          )}

          <div
            onClick={() => {
              setActiveTab('teacher');
              setStatusFilter('pending');
            }}
            className={`p-4 rounded-2xl border transition-all cursor-pointer ${
              activeTab === 'teacher' && statusFilter === 'pending'
                ? 'bg-purple-50 border-purple-300 shadow-sm'
                : 'bg-white border-slate-200/80 hover:bg-slate-50'
            }`}
          >
            <div className="flex items-center justify-between text-xs text-slate-500 font-semibold mb-1">
              <span>
                {isPrincipal
                  ? 'Awaiting Principal'
                  : isImsIncharge
                  ? 'Awaiting Biometric Update'
                  : isDeptHead
                  ? 'Awaiting Dept Head'
                  : 'My Pending Leaves'}
              </span>
              <Users size={16} className="text-purple-600" />
            </div>
            <div className="text-2xl font-black text-slate-900">{pendingStaffLeavesCount}</div>
            <div className="text-[11px] text-purple-700 font-medium mt-1">
              {isPrincipal
                ? 'Staff & HOD requests'
                : isImsIncharge
                ? 'Principal-approved queue'
                : isDeptHead
                ? 'Forward to Principal'
                : 'In approval pipeline'}
            </div>
          </div>

          {hideStudentLeaves && (
            <div
              onClick={() => {
                setActiveTab('teacher');
                setStatusFilter('all');
              }}
              className="p-4 rounded-2xl border bg-white border-slate-200/80 hover:bg-slate-50 transition-all cursor-pointer"
            >
              <div className="flex items-center justify-between text-xs text-slate-500 font-semibold mb-1">
                <span>With IMS Biometric Desk</span>
                <Fingerprint size={16} className="text-indigo-600" />
              </div>
              <div className="text-2xl font-black text-slate-900">{forwardedToImsCount}</div>
              <div className="text-[11px] text-indigo-700 font-medium mt-1">
                Ready for print &amp; biometric mark
              </div>
            </div>
          )}

          <div
            onClick={() => setStatusFilter('approved')}
            className={`p-4 rounded-2xl border transition-all cursor-pointer ${
              statusFilter === 'approved'
                ? 'bg-emerald-50 border-emerald-300 shadow-sm'
                : 'bg-white border-slate-200/80 hover:bg-slate-50'
            }`}
          >
            <div className="flex items-center justify-between text-xs text-slate-500 font-semibold mb-1">
              <span>{hideStudentLeaves ? 'Biometric Updated' : 'Approved Applications'}</span>
              <CheckCircle2 size={16} className="text-emerald-600" />
            </div>
            <div className="text-2xl font-black text-slate-900">
              {hideStudentLeaves
                ? completedBiometricCount
                : rawStudentLeaves.filter((l) => l.status === 'approved').length + completedBiometricCount}
            </div>
            <div className="text-[11px] text-emerald-700 font-medium mt-1">
              {hideStudentLeaves ? 'Finalized with IMS biometric' : 'Cleared this semester'}
            </div>
          </div>

          <div
            onClick={() => setStatusFilter('all')}
            className={`p-4 rounded-2xl border transition-all cursor-pointer ${
              statusFilter === 'all'
                ? 'bg-indigo-50 border-indigo-300 shadow-sm'
                : 'bg-white border-slate-200/80 hover:bg-slate-50'
            }`}
          >
            <div className="flex items-center justify-between text-xs text-slate-500 font-semibold mb-1">
              <span>{hideStudentLeaves ? 'Total Staff & Head Leaves' : 'Total Applications'}</span>
              <Mail size={16} className="text-indigo-600" />
            </div>
            <div className="text-2xl font-black text-slate-900">
              {hideStudentLeaves ? rawStaffLeaves.length : rawStudentLeaves.length + rawStaffLeaves.length}
            </div>
            <div className="text-[11px] text-slate-500 font-medium mt-1">All recorded submissions</div>
          </div>
        </div>
      )}

      {/* Control Bar: Tabs and Status Filters */}
      <div className="bg-white p-3.5 rounded-2xl border border-slate-200/80 shadow-xs flex flex-col md:flex-row items-center justify-between gap-3">
        {!isStudent && !isParent && !hideStudentLeaves ? (
          <div className="flex items-center gap-1.5 p-1 bg-slate-100 rounded-xl text-xs font-bold w-full md:w-auto">
            <button
              type="button"
              onClick={() => setActiveTab('teacher')}
              className={`px-4 py-1.5 rounded-lg transition-all ${
                activeTab === 'teacher' ? 'bg-white text-indigo-700 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Staff &amp; Faculty Leaves ({rawStaffLeaves.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('student')}
              className={`px-4 py-1.5 rounded-lg transition-all ${
                activeTab === 'student' ? 'bg-white text-indigo-700 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Student Leaves ({rawStudentLeaves.length})
            </button>
          </div>
        ) : (
          <div className="text-xs font-bold text-slate-700 flex items-center gap-2">
            <Mail size={16} className="text-indigo-600" />
            <span>
              {isStudent || isParent
                ? `My Registered Leaves (${rawStudentLeaves.length})`
                : isImsIncharge
                ? `IMS Biometric Leave Queue (${rawStaffLeaves.length})`
                : `Staff & Dept Head Leaves (${rawStaffLeaves.length})`}
            </span>
          </div>
        )}

        {/* Status Filters */}
        <div className="flex items-center gap-1.5 overflow-x-auto w-full md:w-auto">
          <button
            type="button"
            onClick={() => setStatusFilter('pending')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 whitespace-nowrap ${
              statusFilter === 'pending'
                ? 'bg-amber-600 text-white shadow-xs'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            <Clock size={13} />
            Pending Action
          </button>
          <button
            type="button"
            onClick={() => setStatusFilter('approved')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 whitespace-nowrap ${
              statusFilter === 'approved'
                ? 'bg-emerald-600 text-white shadow-xs'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            <CheckCircle2 size={13} />
            {hideStudentLeaves ? 'Biometric Updated' : 'Approved'}
          </button>
          <button
            type="button"
            onClick={() => setStatusFilter('rejected')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 whitespace-nowrap ${
              statusFilter === 'rejected'
                ? 'bg-rose-600 text-white shadow-xs'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            <XCircle size={13} />
            Rejected
          </button>
          <button
            type="button"
            onClick={() => setStatusFilter('all')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 whitespace-nowrap ${
              statusFilter === 'all'
                ? 'bg-slate-800 text-white shadow-xs'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            All Submissions
          </button>
        </div>
      </div>

      {/* ---------------- STUDENT LEAVES LIST (Hidden for Principal & IMS Incharge) ---------------- */}
      {!hideStudentLeaves && (activeTab === 'student' || isStudent || isParent) && (
        <div className="space-y-4">
          {filteredStudentLeaves.length === 0 ? (
            <div className="py-16 text-center text-slate-400 text-xs bg-white rounded-2xl border border-slate-200/80 p-8">
              <Mail className="mx-auto text-slate-300 mb-2" size={32} />
              <div className="font-bold text-slate-700 text-sm">No Student Leave Applications Found</div>
              <p className="mt-1 text-slate-400">
                {statusFilter === 'pending'
                  ? 'There are currently no student leaves pending approval in your department.'
                  : 'No records match your selected status filter.'}
              </p>
            </div>
          ) : (
            filteredStudentLeaves.map((leave) => {
              const student = state.students.find((s) => s.id === leave.studentId);
              const program = state.programs.find((p) => p.id === leave.programId);
              const section = student ? state.sections.find((sec) => sec.id === student.currentSectionId) : null;

              const isPendingTeacher = leave.status === 'with_teacher';
              const isPendingChairman = leave.status === 'with_chairman';

              const canTeacherForward = isTeacher && isPendingTeacher;
              const canChairmanDecide = (isDeptHead || role === 'superintendent' || role === 'sysadmin') && isPendingChairman;

              return (
                <div
                  key={leave.id}
                  className={`bg-white rounded-2xl p-5 shadow-xs border transition-all ${
                    isPendingChairman
                      ? 'border-amber-200 hover:shadow-md'
                      : isPendingTeacher
                      ? 'border-indigo-200 hover:shadow-md'
                      : 'border-slate-200/80 hover:shadow-sm'
                  }`}
                >
                  <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
                    <div className="space-y-2 flex-1 min-w-0">
                      <div className="flex items-center gap-2.5 flex-wrap">
                        <span className="font-black text-slate-900 text-sm sm:text-base">
                          {student?.name || 'Student Applicant'}
                        </span>
                        <span className="px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase bg-indigo-50 text-indigo-700 border border-indigo-100">
                          {leave.leaveType} Leave
                        </span>
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase flex items-center gap-1 ${
                            leave.status === 'approved'
                              ? 'bg-emerald-100 text-emerald-800'
                              : leave.status === 'rejected'
                              ? 'bg-rose-100 text-rose-800'
                              : leave.status === 'with_chairman'
                              ? 'bg-amber-100 text-amber-900 border border-amber-200'
                              : 'bg-indigo-100 text-indigo-900'
                          }`}
                        >
                          {leave.status === 'with_chairman'
                            ? 'Pending Chairman / HOD Decision'
                            : leave.status === 'with_teacher'
                            ? 'Under Teacher Verification'
                            : leave.status}
                        </span>
                      </div>

                      <div className="text-xs text-slate-600 flex items-center gap-3 flex-wrap">
                        <span>
                          <strong>Registration:</strong> {student?.registrationNumber || 'Pending'}
                        </span>
                        <span>·</span>
                        <span>
                          <strong>Class Roll:</strong> {student?.classNumber || '—'}
                        </span>
                        <span>·</span>
                        <span>
                          <strong>Section:</strong> {section?.name || 'A'} ({program?.code || 'Program'})
                        </span>
                        <span>·</span>
                        <span>
                          <strong>Duration:</strong> {formatDate(leave.startDate)} to {formatDate(leave.endDate)} ({leave.days} day(s))
                        </span>
                      </div>

                      <div className="text-xs text-slate-700 bg-slate-50 p-3 rounded-xl border border-slate-100 leading-relaxed">
                        <span className="font-bold text-slate-900">Reason for Absence: </span>
                        {leave.reason}
                        {leave.description && (
                          <div className="mt-1 text-[11px] text-slate-500 italic">
                            Details: {leave.description}
                          </div>
                        )}
                      </div>

                      {leave.teacherRemarks && (
                        <div className="text-xs text-indigo-900 bg-indigo-50/70 p-2.5 rounded-xl border border-indigo-100 flex items-start gap-2">
                          <CheckCircle2 size={15} className="text-indigo-600 shrink-0 mt-0.5" />
                          <div>
                            <span className="font-bold">Subject Faculty Recommendation: </span>
                            {leave.teacherRemarks}
                          </div>
                        </div>
                      )}

                      {leave.chairmanRemarks && (
                        <div className="text-xs text-emerald-900 bg-emerald-50/70 p-2.5 rounded-xl border border-emerald-100 flex items-start gap-2">
                          <Shield size={15} className="text-emerald-600 shrink-0 mt-0.5" />
                          <div>
                            <span className="font-bold">Chairman / HOD Decision Note: </span>
                            {leave.chairmanRemarks}
                          </div>
                        </div>
                      )}
                    </div>

                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 shrink-0 pt-2 md:pt-0">
                      {canTeacherForward && (
                        <button
                          type="button"
                          onClick={() =>
                            setDecisionModal({
                              leaveId: leave.id,
                              action: 'forward',
                              applicantName: student?.name,
                            })
                          }
                          className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs shadow-md shadow-indigo-600/20 flex items-center justify-center gap-1.5 transition-colors"
                        >
                          <Send size={14} />
                          <span>Recommend &amp; Forward</span>
                        </button>
                      )}

                      {canChairmanDecide && (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              decideStudentLeave(leave.id, 'approve', 'Approved by Chairman / HOD')
                            }
                            className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-md shadow-emerald-600/20 flex items-center justify-center gap-1.5 transition-colors"
                          >
                            <Check size={14} />
                            <span>Approve Leave</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setDecisionModal({
                                leaveId: leave.id,
                                action: 'reject',
                                applicantName: student?.name,
                              })
                            }
                            className="px-3.5 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold text-xs border border-rose-200 flex items-center justify-center gap-1.5 transition-colors"
                          >
                            <X size={14} />
                            <span>Reject</span>
                          </button>
                        </>
                      )}

                      {!canTeacherForward && !canChairmanDecide && (
                        <div className="text-[11px] text-slate-400 font-semibold text-right">
                          Submitted: {formatDate(leave.submittedAt)}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* ---------------- STAFF & DEPARTMENT HEAD LEAVES LIST ---------------- */}
      {!isStudent && !isParent && activeTab === 'teacher' && (
        <div className="space-y-4">
          {filteredStaffLeaves.length === 0 ? (
            <div className="py-16 text-center text-slate-400 text-xs bg-white rounded-2xl border border-slate-200/80 p-8">
              <Users className="mx-auto text-slate-300 mb-2" size={32} />
              <div className="font-bold text-slate-700 text-sm">
                No Staff or Department Head Leave Applications Found
              </div>
              <p className="mt-1 text-slate-400">
                {statusFilter === 'pending'
                  ? 'No applications are currently waiting at your approval/biometric stage.'
                  : 'No leave applications match your selected filter.'}
              </p>
            </div>
          ) : (
            filteredStaffLeaves.map((tLeave) => {
              const dept = tLeave.departmentId
                ? state.departments.find((d) => d.id === tLeave.departmentId)
                : null;
              const designationLabel =
                tLeave.applicantDesignation ||
                (tLeave.applicantRole ? getRoleDefaultDesignation(tLeave.applicantRole) : 'Staff / Faculty');

              const canDeptHeadAct = isDeptHead && tLeave.status === 'with_chairman';
              const canPrincipalAct = isPrincipal && tLeave.status === 'with_principal';
              const canImsAct = isImsIncharge && tLeave.status === 'with_ims';

              return (
                <div
                  key={tLeave.id}
                  className={`bg-white rounded-2xl p-5 shadow-xs border transition-all ${
                    canPrincipalAct || canImsAct || canDeptHeadAct
                      ? 'border-purple-200 hover:shadow-md'
                      : 'border-slate-200/80 hover:shadow-sm'
                  }`}
                >
                  <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                    <div className="space-y-2.5 flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-black text-slate-900 text-sm sm:text-base">
                          {tLeave.teacherName}
                        </span>
                        <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-slate-100 text-slate-700 border border-slate-200">
                          {designationLabel}
                          {dept ? ` · ${dept.code}` : ''}
                        </span>
                        <span className="px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase bg-purple-50 text-purple-700 border border-purple-100">
                          {tLeave.leaveType} Leave
                        </span>
                        {renderStatusBadge(tLeave)}
                      </div>

                      <div className="text-xs text-slate-600 flex items-center gap-3 flex-wrap">
                        <span>
                          <strong>Duration:</strong> {formatDate(tLeave.startDate)} to {formatDate(tLeave.endDate)} ({tLeave.days} day(s))
                        </span>
                        <span>·</span>
                        <span>
                          <strong>Submitted:</strong> {formatDateTime(tLeave.submittedAt)}
                        </span>
                      </div>

                      <div className="text-xs text-slate-700 bg-slate-50 p-3 rounded-xl border border-slate-100 leading-relaxed">
                        <span className="font-bold text-slate-900">Reason / Official Purpose: </span>
                        {tLeave.reason}
                        {tLeave.description && (
                          <div className="mt-1 text-[11px] text-slate-500 italic">
                            Details: {tLeave.description}
                          </div>
                        )}
                      </div>

                      {/* Multi-Stage Audit Chain */}
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px]">
                        <div className={`p-2.5 rounded-xl border ${tLeave.chairmanDecidedAt ? 'bg-emerald-50/70 border-emerald-200' : 'bg-slate-50 border-slate-200/70'}`}>
                          <div className="font-bold text-slate-700 uppercase text-[10px]">1. Department Head</div>
                          <div className="text-slate-600 mt-0.5">
                            {tLeave.chairmanDecidedAt
                              ? `${tLeave.chairmanDecidedBy || 'Chairman/HOD'}: ${tLeave.chairmanRemarks || 'Approved'}`
                              : tLeave.status === 'with_chairman'
                              ? 'Awaiting Chairman / HOD approval'
                              : 'Direct Principal Submission'}
                          </div>
                        </div>
                        <div className={`p-2.5 rounded-xl border ${tLeave.principalDecidedAt ? 'bg-sky-50/70 border-sky-200' : 'bg-slate-50 border-slate-200/70'}`}>
                          <div className="font-bold text-slate-700 uppercase text-[10px]">2. Principal Office</div>
                          <div className="text-slate-600 mt-0.5">
                            {tLeave.principalDecidedAt
                              ? `${tLeave.principalDecidedBy || 'Principal'}: ${tLeave.principalRemarks || 'Approved'}`
                              : tLeave.status === 'with_principal'
                              ? 'Awaiting Principal approval'
                              : 'Pending Dept Head step'}
                          </div>
                        </div>
                        <div className={`p-2.5 rounded-xl border ${tLeave.biometricUpdated ? 'bg-emerald-50/80 border-emerald-200' : tLeave.status === 'with_ims' ? 'bg-purple-50 border-purple-200' : 'bg-slate-50 border-slate-200/70'}`}>
                          <div className="font-bold text-slate-700 uppercase text-[10px]">3. IMS Biometric Desk</div>
                          <div className="text-slate-600 mt-0.5">
                            {tLeave.biometricUpdated
                              ? `Updated by ${tLeave.imsUpdatedBy || 'IMS Incharge'} (${formatDateTime(tLeave.imsUpdatedAt || undefined)})`
                              : tLeave.status === 'with_ims'
                              ? 'Ready for Biometric Print & Update'
                              : 'Awaiting Principal clearance'}
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Action Controls */}
                    <div className="flex flex-col sm:flex-row lg:flex-col items-stretch gap-2 shrink-0 pt-2 lg:pt-0 min-w-[205px]">
                      {canDeptHeadAct && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleQuickApprove(tLeave)}
                            className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-md shadow-emerald-600/20 flex items-center justify-center gap-1.5 transition-colors"
                          >
                            <Send size={14} />
                            <span>Approve &amp; Forward to Principal</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setDecisionModal({
                                leaveId: tLeave.id,
                                action: 'reject',
                                isTeacherLeave: true,
                                applicantName: tLeave.teacherName,
                              })
                            }
                            className="px-3.5 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold text-xs border border-rose-200 flex items-center justify-center gap-1.5 transition-colors"
                          >
                            <X size={14} />
                            <span>Reject Leave</span>
                          </button>
                        </>
                      )}

                      {canPrincipalAct && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleQuickApprove(tLeave)}
                            className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs shadow-md shadow-indigo-600/20 flex items-center justify-center gap-1.5 transition-colors"
                          >
                            <Send size={14} />
                            <span>Approve &amp; Forward to IMS</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setDecisionModal({
                                leaveId: tLeave.id,
                                action: 'reject',
                                isTeacherLeave: true,
                                applicantName: tLeave.teacherName,
                              })
                            }
                            className="px-3.5 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold text-xs border border-rose-200 flex items-center justify-center gap-1.5 transition-colors"
                          >
                            <X size={14} />
                            <span>Reject Leave</span>
                          </button>
                        </>
                      )}

                      {canImsAct && (
                        <>
                          <button
                            type="button"
                            onClick={() => handlePrintStaffLeaveOrder(tLeave)}
                            className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-black text-white font-bold text-xs shadow-sm flex items-center justify-center gap-1.5 transition-colors"
                          >
                            <Printer size={14} />
                            <span>Print Biometric Leave Slip</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setDecisionModal({
                                leaveId: tLeave.id,
                                action: 'biometric',
                                isTeacherLeave: true,
                                applicantName: tLeave.teacherName,
                                stageLabel: 'Confirm Biometric Attendance Update',
                              })
                            }
                            className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-md shadow-emerald-600/20 flex items-center justify-center gap-1.5 transition-colors"
                          >
                            <Fingerprint size={14} />
                            <span>Update Biometric Status</span>
                          </button>
                        </>
                      )}

                      {!canImsAct && ['with_ims', 'approved'].includes(tLeave.status) && (
                        <button
                          type="button"
                          onClick={() => handlePrintStaffLeaveOrder(tLeave)}
                          className="px-3.5 py-2 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 font-bold text-xs flex items-center justify-center gap-1.5 transition-colors"
                        >
                          <Printer size={14} />
                          <span>Print Leave Order</span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* ---------------- APPLY LEAVE MODAL ---------------- */}
      {isApplyModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full p-6 space-y-4 animate-in fade-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <h2 className="font-black text-slate-900 text-sm flex items-center gap-2">
                <Mail size={16} className="text-indigo-600" />
                <span>{isStudent ? 'Submit Student Leave Application' : 'Submit Staff / Head Leave Application'}</span>
              </h2>
              <button
                type="button"
                onClick={() => setIsApplyModalOpen(false)}
                className="w-7 h-7 rounded-lg hover:bg-slate-100 flex items-center justify-center text-slate-400 hover:text-slate-700 transition-colors"
              >
                <X size={16} />
              </button>
            </div>

            {!isStudent && (
              <div className="p-3 rounded-xl bg-indigo-50 border border-indigo-100 text-[11px] text-indigo-900">
                {['chairman', 'hod', 'clerk', 'accountant_morning', 'accountant_2nd_shift', 'hostel_accountant', 'superintendent', 'ims_incharge'].includes(role)
                  ? 'Your application routes directly to Principal for approval, then forwards to IMS Incharge for biometric printing & status update.'
                  : 'Your application goes first to your Department Head (Chairman/HOD), then to Principal, then to IMS Incharge for biometric printing & status update.'}
              </div>
            )}

            <form onSubmit={handleApplySubmit} className="space-y-3.5 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Leave Category *</label>
                <select
                  value={leaveType}
                  onChange={(e) => setLeaveType(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 font-medium text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  <option>Casual</option>
                  <option>Medical</option>
                  <option>Earned</option>
                  <option>Emergency</option>
                  <option>Official Duty / Training</option>
                  <option>Other</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Start Date *</label>
                  <input
                    type="date"
                    required
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 font-medium text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">End Date *</label>
                  <input
                    type="date"
                    required
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 font-medium text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Reason for Absence *</label>
                <input
                  type="text"
                  required
                  placeholder="Urgent family commitment / Medical checkup / Official duty..."
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 font-medium text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Explanatory Notes / Supporting Details</label>
                <textarea
                  rows={2}
                  placeholder="Optional details..."
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 font-medium text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsApplyModalOpen(false)}
                  className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 font-bold text-white shadow-md shadow-indigo-600/20 transition-all"
                >
                  Submit Application
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ---------------- DECISION / BIOMETRIC UPDATE MODAL ---------------- */}
      {decisionModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl shadow-2xl max-w-sm w-full p-6 space-y-4 animate-in fade-in zoom-in-95 duration-200">
            <h3 className="font-black text-slate-900 text-sm capitalize flex items-center gap-2">
              {decisionModal.action === 'reject' ? (
                <XCircle size={18} className="text-rose-600" />
              ) : decisionModal.action === 'biometric' ? (
                <Fingerprint size={18} className="text-emerald-600" />
              ) : (
                <CheckCircle2 size={18} className="text-emerald-600" />
              )}
              <span>
                {decisionModal.stageLabel
                  ? decisionModal.stageLabel
                  : decisionModal.action === 'forward'
                  ? 'Recommend & Forward to Chairman'
                  : `${decisionModal.action} Leave Application`}
              </span>
            </h3>
            {decisionModal.applicantName && (
              <p className="text-xs text-slate-500">
                Applicant: <strong>{decisionModal.applicantName}</strong>
              </p>
            )}
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                {decisionModal.action === 'biometric'
                  ? 'IMS Biometric Log / Slip Reference Note'
                  : 'Official Remarks / Reason note'}
              </label>
              <textarea
                rows={3}
                placeholder={
                  decisionModal.action === 'reject'
                    ? 'State specific reason for refusal...'
                    : decisionModal.action === 'biometric'
                    ? 'e.g., Leave order printed and biometric status updated on ZKTeco / IMS terminal...'
                    : 'Official recommendation or approval note...'
                }
                value={remarksInput}
                onChange={(e) => setRemarksInput(e.target.value)}
                className="w-full p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setDecisionModal(null)}
                className="px-3.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 font-semibold text-xs text-slate-700 transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDecisionConfirm}
                className={`px-4 py-1.5 rounded-xl font-bold text-xs text-white transition-colors ${
                  decisionModal.action === 'reject'
                    ? 'bg-rose-600 hover:bg-rose-700'
                    : decisionModal.action === 'biometric'
                    ? 'bg-emerald-600 hover:bg-emerald-700'
                    : 'bg-indigo-600 hover:bg-indigo-700'
                }`}
              >
                {decisionModal.action === 'biometric' ? 'Mark Biometric Updated' : 'Confirm Decision'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
