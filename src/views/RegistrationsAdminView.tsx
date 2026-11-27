import React, { useState } from 'react';
import { Check, Clock, Shield, X } from 'lucide-react';
import { useERP } from '../context/ERPContext';
import {
  Account,
  DEPT_HEAD_APPROVABLE_ROLES,
  PRINCIPAL_MANAGED_ROLES,
} from '../types/erp';
import { formatDateTime, getRoleDefaultDesignation } from '../services/calculations';

export const RegistrationsAdminView: React.FC = () => {
  const { state, session, approveRegistration, rejectRegistration, addToast } = useERP();
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState('');

  const isPrincipal = session?.role === 'principal';
  const isDeptHead = session?.role === 'chairman' || session?.role === 'hod';

  const canReviewAccount = (acc: Account): boolean => {
    if (acc.role === 'sysadmin' || acc.role === 'principal') return false;
    if (isPrincipal) {
      return (PRINCIPAL_MANAGED_ROLES as string[]).includes(acc.role);
    }
    if (isDeptHead) {
      if (!(DEPT_HEAD_APPROVABLE_ROLES as string[]).includes(acc.role)) return false;
      if (session?.departmentId && acc.departmentId && acc.departmentId !== session.departmentId) {
        return false;
      }
      if (session?.programId && acc.programId && acc.programId !== session.programId) {
        return false;
      }
      return true;
    }
    return false;
  };

  const pendingRequests = state.accounts.filter(
    (a) => a.status === 'Pending' && canReviewAccount(a)
  );
  const pastDecisions = state.accounts.filter(
    (a) => (a.status === 'Approved' || a.status === 'Rejected') && canReviewAccount(a)
  );

  const deptPendingCount = isPrincipal
    ? state.accounts.filter(
        (a) => a.status === 'Pending' && (DEPT_HEAD_APPROVABLE_ROLES as string[]).includes(a.role)
      ).length
    : 0;

  const sessionDept = session?.departmentId
    ? state.departments.find((d) => d.id === session.departmentId)
    : null;

  const handleApprove = (accountId: string) => {
    try {
      approveRegistration(accountId);
    } catch (e: any) {
      addToast(e.message || 'Approval failed', 'error');
    }
  };

  const handleConfirmReject = () => {
    if (!rejectingId) return;
    try {
      rejectRegistration(rejectingId, rejectReason || 'Ineligible application.');
      setRejectingId(null);
      setRejectReason('');
    } catch (e: any) {
      addToast(e.message || 'Rejection failed', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-800 tracking-tight font-sans">
          Portal Registration Requests
        </h1>
        <p className="text-xs text-slate-500">
          {isPrincipal
            ? 'Principal Approval Queue: Chairman/HOD, Deputy Chairman/HOD, Clerk, Accountants, Superintendent & IMS Incharge'
            : `Department Approval Queue${
                sessionDept ? ` (${sessionDept.name})` : ''
              }: Coordinator, Assistant, Shop Assistant, Teacher, Student & Parent`}
        </p>
      </div>

      {/* Tier Info Banner */}
      <div className="bg-indigo-50/80 border border-indigo-200 rounded-2xl p-4 text-xs text-indigo-950 flex items-start gap-3">
        <Shield size={18} className="text-indigo-600 shrink-0 mt-0.5" />
        <div className="space-y-1">
          <div className="font-bold">
            {isPrincipal ? 'Principal Registration Queue' : 'Chairman / HOD Registration Queue'}
          </div>
          <p className="text-[11px] text-indigo-800 leading-relaxed">
            {isPrincipal ? (
              <>
                You approve college-level officers (<strong>Chairman/HOD</strong>,{' '}
                <strong>Deputy Chairman/HOD</strong>, <strong>Clerk</strong>,{' '}
                <strong>Accountants</strong>, <strong>Superintendent</strong>,{' '}
                <strong>IMS Incharge</strong>).
                {deptPendingCount > 0 && (
                  <>
                    {' '}
                    Note: <strong>{deptPendingCount}</strong> department-level request(s) (Teachers, Students, Parents, Assistants) are currently routed to their respective Department Chairmen/HODs.
                  </>
                )}
              </>
            ) : (
              <>
                You review and approve <strong>Coordinator</strong>, <strong>Assistant</strong>,{' '}
                <strong>Shop Assistant</strong>, <strong>Teacher</strong>, <strong>Student</strong>, and{' '}
                <strong>Parent</strong> registrations belonging to{' '}
                <strong>{sessionDept?.name || 'your department'}</strong>.
              </>
            )}
          </p>
        </div>
      </div>

      {/* Pending Queue */}
      <div className="bg-white rounded-2xl p-6 shadow-sm border border-slate-200/80">
        <div className="flex items-center gap-2 mb-4">
          <Clock size={18} className="text-amber-500" />
          <h2 className="text-sm font-bold text-slate-800">
            Pending Queue ({pendingRequests.length})
          </h2>
        </div>

        {pendingRequests.length === 0 ? (
          <div className="py-8 text-center text-slate-400 text-xs">
            No pending registration requests in your approval queue.
          </div>
        ) : (
          <div className="space-y-3">
            {pendingRequests.map((req) => {
              const prog = state.programs.find((p) => p.id === req.programId);
              const dept = state.departments.find((d) => d.id === req.departmentId);

              return (
                <div
                  key={req.id}
                  className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 flex flex-col md:flex-row md:items-center justify-between gap-4"
                >
                  <div className="space-y-1 text-xs">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-bold text-slate-900 text-sm">{req.displayName}</span>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-amber-100 text-amber-800">
                        {getRoleDefaultDesignation(req.role)}
                      </span>
                      {req.designation && (
                        <span className="text-[11px] font-semibold text-indigo-700">
                          {req.designation}
                        </span>
                      )}
                    </div>

                    <div className="text-slate-600 font-mono text-[11px]">
                      {req.email} {req.cnic ? `· CNIC: ${req.cnic}` : ''}
                    </div>

                    <div className="text-slate-500 text-[11px]">
                      Program: {prog?.name || 'All'}{' '}
                      {dept ? `· Dept: ${dept.name} (${dept.code})` : ''} · Applied on{' '}
                      {formatDateTime(req.createdAt)}
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => handleApprove(req.id)}
                      className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-md shadow-emerald-600/20 flex items-center gap-1.5 transition-colors"
                    >
                      <Check size={15} />
                      <span>Approve</span>
                    </button>
                    <button
                      onClick={() => {
                        setRejectingId(req.id);
                        setRejectReason('');
                      }}
                      className="px-3.5 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold text-xs border border-rose-200 flex items-center gap-1.5 transition-colors"
                    >
                      <X size={15} />
                      <span>Reject</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Decision History */}
      <div className="bg-white rounded-2xl p-6 shadow-sm border border-slate-200/80">
        <h2 className="text-sm font-bold text-slate-800 mb-3">Recent Registration Records</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 text-[10px] uppercase font-bold text-slate-500 border-b border-slate-200">
                <th className="py-2.5 px-3">Applicant Name</th>
                <th className="py-2.5 px-3">Email</th>
                <th className="py-2.5 px-3">Role</th>
                <th className="py-2.5 px-3">Status</th>
                <th className="py-2.5 px-3">Applied At</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {pastDecisions.slice(-10).reverse().map((a) => (
                <tr key={a.id}>
                  <td className="py-2.5 px-3 font-semibold text-slate-800">{a.displayName}</td>
                  <td className="py-2.5 px-3 font-mono text-slate-600">{a.email}</td>
                  <td className="py-2.5 px-3 text-[10px] font-bold text-slate-600">
                    {getRoleDefaultDesignation(a.role)}
                  </td>
                  <td className="py-2.5 px-3">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        a.status === 'Approved' ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'
                      }`}
                    >
                      {a.status}
                    </span>
                  </td>
                  <td className="py-2.5 px-3 text-slate-400">{formatDateTime(a.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Rejection Modal */}
      {rejectingId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl shadow-2xl max-w-sm w-full p-6 space-y-4">
            <h3 className="font-bold text-slate-900 text-sm">Reject Registration Request</h3>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Reason for Rejection</label>
              <textarea
                rows={3}
                placeholder="CNIC mismatch or invalid academic enrollment..."
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                className="w-full p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs focus:bg-white focus:outline-hidden"
              />
            </div>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                onClick={() => setRejectingId(null)}
                className="px-3 py-1.5 rounded-xl bg-slate-100 font-semibold text-xs text-slate-700"
              >
                Cancel
              </button>
              <button
                onClick={handleConfirmReject}
                className="px-4 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 font-bold text-xs text-white"
              >
                Confirm Rejection
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
