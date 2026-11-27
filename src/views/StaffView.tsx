import React, { useState } from 'react';
import {
  Building2,
  Edit,
  Lock,
  Plus,
  Search,
  Shield,
  Trash2,
  UserCheck,
  UserX,
  X,
} from 'lucide-react';
import { useERP } from '../context/ERPContext';
import {
  Account,
  CollegeRole,
  DEPT_HEAD_STAFF_ROLES,
  PRINCIPAL_MANAGED_ROLES,
  UserRole,
} from '../types/erp';
import { getRoleDefaultDesignation } from '../services/calculations';
import { ConfirmModal } from '../components/common/ConfirmModal';

const COLLEGE_WIDE_OFFICER_ROLES: UserRole[] = [
  'clerk',
  'accountant_morning',
  'accountant_2nd_shift',
  'hostel_accountant',
  'superintendent',
  'ims_incharge',
];

export const StaffView: React.FC = () => {
  const {
    state,
    session,
    createStaffAccount,
    updateStaffAccount,
    deleteStaffAccount,
    deactivateStaffAccount,
  } = useERP();

  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingAcc, setEditingAcc] = useState<Account | null>(null);
  const [staffToDelete, setStaffToDelete] = useState<Account | null>(null);

  const isPrincipal = session?.role === 'principal';
  const isDeptHead = session?.role === 'chairman' || session?.role === 'hod';

  const creatableRoles: CollegeRole[] = isDeptHead
    ? DEPT_HEAD_STAFF_ROLES
    : PRINCIPAL_MANAGED_ROLES;

  const [formData, setFormData] = useState({
    displayName: '',
    email: '',
    password: '',
    role: (isDeptHead ? 'teacher' : 'chairman') as UserRole,
    programId: '',
    departmentId: '',
    designation: '',
  });

  const [err, setErr] = useState('');

  const canManageAccount = (acc: Account): boolean => {
    if (acc.role === 'sysadmin' || acc.role === 'principal') return false;
    if (isPrincipal) {
      return (PRINCIPAL_MANAGED_ROLES as string[]).includes(acc.role);
    }
    if (isDeptHead) {
      if (!(DEPT_HEAD_STAFF_ROLES as string[]).includes(acc.role)) return false;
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

  const openCreateModal = () => {
    setEditingAcc(null);
    const defaultProgId = isDeptHead
      ? session?.programId || state.programs[0]?.id || ''
      : state.programs[0]?.id || '';
    const defaultDept = isDeptHead
      ? state.departments.find((d) => d.id === session?.departmentId)
      : state.departments.find((d) => d.programId === defaultProgId) || state.departments[0];

    setFormData({
      displayName: '',
      email: '',
      password: 'gct_password123',
      role: isDeptHead ? 'teacher' : 'chairman',
      programId: defaultProgId,
      departmentId: defaultDept?.id || session?.departmentId || '',
      designation: '',
    });
    setErr('');
    setIsModalOpen(true);
  };

  const openEditModal = (acc: Account) => {
    setEditingAcc(acc);
    setFormData({
      displayName: acc.displayName,
      email: acc.email,
      password: '',
      role: acc.role,
      programId: isDeptHead ? session?.programId || acc.programId || '' : acc.programId || '',
      departmentId: isDeptHead ? session?.departmentId || acc.departmentId || '' : acc.departmentId || '',
      designation: acc.designation || '',
    });
    setErr('');
    setIsModalOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.displayName.trim()) return setErr('Name required');
    if (!formData.email.trim()) return setErr('Email required');

    const isCollegeOfficer = COLLEGE_WIDE_OFFICER_ROLES.includes(formData.role);
    const scopedPayload = {
      ...formData,
      programId: isDeptHead
        ? session?.programId || formData.programId || null
        : isCollegeOfficer || formData.role === 'principal' || formData.role === 'sysadmin'
        ? null
        : formData.programId || null,
      departmentId: isDeptHead
        ? session?.departmentId || formData.departmentId || null
        : isCollegeOfficer || formData.role === 'principal' || formData.role === 'sysadmin'
        ? null
        : formData.departmentId || null,
      designation: formData.designation.trim() || undefined,
    };

    try {
      if (editingAcc) {
        updateStaffAccount(editingAcc.id, scopedPayload);
      } else {
        createStaffAccount(scopedPayload);
      }
      setIsModalOpen(false);
    } catch (e: any) {
      setErr(e.message || 'Operation failed');
    }
  };

  const sessionDept = session?.departmentId
    ? state.departments.find((d) => d.id === session.departmentId)
    : null;
  const sessionProg = session?.programId
    ? state.programs.find((p) => p.id === session.programId)
    : null;

  // Filter accounts strictly by portal tier:
  // - Principal sees ONLY college-level officers/heads added/managed by Principal (PRINCIPAL_MANAGED_ROLES)
  // - Chairman/HOD sees ONLY their own department's staff (DEPT_HEAD_STAFF_ROLES)
  const accounts = state.accounts.filter((a) => {
    if (a.role === 'sysadmin' || a.role === 'principal') return false;
    if (isPrincipal) {
      if (!(PRINCIPAL_MANAGED_ROLES as string[]).includes(a.role)) return false;
    } else if (isDeptHead) {
      if (!(DEPT_HEAD_STAFF_ROLES as string[]).includes(a.role)) return false;
      if (session?.departmentId && a.departmentId !== session.departmentId) {
        return false;
      }
      if (!session?.departmentId && session?.programId && a.programId !== session.programId) {
        return false;
      }
    }
    if (roleFilter && a.role !== roleFilter) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      const match = `${a.displayName} ${a.email} ${a.role} ${getRoleDefaultDesignation(a.role)} ${
        a.designation || ''
      }`.toLowerCase();
      if (!match.includes(q)) return false;
    }
    return true;
  });

  const modalDepartments = formData.programId
    ? state.departments.filter((d) => d.programId === formData.programId)
    : state.departments;

  const filterRoleOptions: CollegeRole[] = isDeptHead
    ? DEPT_HEAD_STAFF_ROLES
    : PRINCIPAL_MANAGED_ROLES;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-800 tracking-tight font-sans">
            Staff & Role Permissions
          </h1>
          <p className="text-xs text-slate-500">
            {isPrincipal
              ? 'College / Institute Staff Directory: Chairman/HOD, Deputy Chairman/HOD, Clerk, Accountants, Superintendent & IMS Incharge'
              : isDeptHead
              ? `Department Staff Directory (${sessionDept?.name || 'My Department'}): Coordinator, Assistant, Shop Assistant & Teachers`
              : 'College credentials, Google Sign-In directory mapping, and department scope delegation'}
          </p>
        </div>

        {(isPrincipal || isDeptHead) && (
          <button
            onClick={openCreateModal}
            className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-indigo-600 to-indigo-700 hover:from-indigo-700 hover:to-indigo-800 text-white font-bold text-xs shadow-md shadow-indigo-600/20 flex items-center gap-2 self-start sm:self-auto"
          >
            <Plus size={16} />
            <span>
              {isPrincipal ? 'Add College Officer / HOD' : 'Add Department Staff'}
            </span>
          </button>
        )}
      </div>

      {/* Role Hierarchy Banner */}
      <div className="bg-indigo-50/80 border border-indigo-200 rounded-2xl p-4 text-xs text-indigo-950 flex items-start gap-3">
        <Shield size={18} className="text-indigo-600 shrink-0 mt-0.5" />
        <div className="space-y-1">
          <div className="font-bold">
            {isPrincipal
              ? 'College / Institute Staff Scope (Principal Only)'
              : `Department Staff Scope${sessionDept ? `: ${sessionDept.name} (${sessionDept.code})` : ''}`}
          </div>
          <p className="text-[11px] text-indigo-800 leading-relaxed">
            {isPrincipal ? (
              <>
                This directory displays and manages only college-tier staff added by the{' '}
                <strong>Principal</strong> (<strong>Chairman/HOD</strong>,{' '}
                <strong>Deputy Chairman/HOD</strong>, <strong>Clerk</strong>,{' '}
                <strong>Accountants</strong>, <strong>Superintendent</strong>, and{' '}
                <strong>IMS Incharge</strong>). Department staff added by a Chairman/HOD appear only in their respective department portal.
              </>
            ) : (
              <>
                As <strong>{getRoleDefaultDesignation(session?.role || 'chairman')}</strong>, you see and manage{' '}
                <strong>Coordinator</strong>, <strong>Assistant</strong>, <strong>Shop Assistant</strong>, and{' '}
                <strong>Teachers</strong> strictly within your own department
                {sessionProg ? ` (${sessionProg.name})` : ''}.
              </>
            )}
          </p>
        </div>
      </div>

      <div className="bg-white p-4 rounded-2xl shadow-sm border border-slate-200/80 flex flex-col sm:flex-row gap-3">
        <div className="flex-1 relative">
          <Search size={16} className="absolute left-3.5 top-3 text-slate-400" />
          <input
            type="text"
            placeholder="Search accounts by name, email, role..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-4 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-800 focus:bg-white focus:outline-hidden"
          />
        </div>

        <select
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value)}
          className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-700 focus:bg-white focus:outline-hidden"
        >
          <option value="">
            {isDeptHead ? 'All Department Roles' : 'All College Roles'}
          </option>
          {filterRoleOptions.map((r) => (
            <option key={r} value={r}>
              {getRoleDefaultDesignation(r)}
            </option>
          ))}
        </select>
      </div>

      <div className="bg-white rounded-2xl shadow-sm border border-slate-200/80 overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="bg-slate-50/80 border-b border-slate-200/80 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
              <th className="py-3.5 px-4">User</th>
              <th className="py-3.5 px-4">Email (Google & Portal)</th>
              <th className="py-3.5 px-4">Assigned Role</th>
              <th className="py-3.5 px-4">Department Scope</th>
              <th className="py-3.5 px-4">Status</th>
              <th className="py-3.5 px-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {accounts.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-8 text-center text-slate-400">
                  No staff accounts found in this scope.
                </td>
              </tr>
            ) : (
              accounts.map((acc) => {
                const prog = state.programs.find((p) => p.id === acc.programId);
                const dept = state.departments.find((d) => d.id === acc.departmentId);
                const manageable = canManageAccount(acc);

                return (
                  <tr key={acc.id} className="hover:bg-indigo-50/20 transition-colors">
                    <td className="py-3 px-4">
                      <div className="font-bold text-slate-800">{acc.displayName}</div>
                      {acc.designation && (
                        <div className="text-[10px] text-slate-400">{acc.designation}</div>
                      )}
                    </td>
                    <td className="py-3 px-4 font-mono text-slate-600">{acc.email}</td>
                    <td className="py-3 px-4">
                      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-indigo-50 text-indigo-700 border border-indigo-200">
                        {getRoleDefaultDesignation(acc.role)}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-slate-600">
                      {prog ? `${prog.code} ` : ''}
                      {dept
                        ? `· ${dept.name}`
                        : acc.role === 'principal' || COLLEGE_WIDE_OFFICER_ROLES.includes(acc.role)
                        ? 'College-Wide'
                        : 'All Departments'}
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          acc.status === 'Approved'
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : acc.status === 'Pending'
                            ? 'bg-amber-50 text-amber-700 border border-amber-200'
                            : 'bg-rose-50 text-rose-700 border border-rose-200'
                        }`}
                      >
                        {acc.status}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right">
                      {manageable ? (
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            onClick={() => openEditModal(acc)}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-indigo-600 hover:bg-indigo-50"
                            title="Edit Account"
                          >
                            <Edit size={14} />
                          </button>
                          <button
                            onClick={() => deactivateStaffAccount(acc.id)}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-amber-600 hover:bg-amber-50"
                            title="Toggle Active Status"
                          >
                            {acc.status === 'Inactive' ? <UserCheck size={14} /> : <UserX size={14} />}
                          </button>
                          {session?.userId !== acc.id && (
                            <button
                              onClick={() => setStaffToDelete(acc)}
                              className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50"
                              title="Delete Account"
                            >
                              <Trash2 size={14} />
                            </button>
                          )}
                        </div>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-slate-400">
                          <Lock size={11} />
                          {acc.role === 'principal'
                            ? 'Sysadmin Managed'
                            : (DEPT_HEAD_STAFF_ROLES as string[]).includes(acc.role)
                            ? 'Dept Head Managed'
                            : 'Read Only'}
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
              <h2 className="font-bold text-base text-slate-800">
                {editingAcc
                  ? 'Edit Staff User'
                  : isPrincipal
                  ? 'Add College Officer / HOD'
                  : 'Add Department Staff User'}
              </h2>
              <button onClick={() => setIsModalOpen(false)}>
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 space-y-4 text-xs">
              {err && <div className="p-2.5 rounded-xl bg-rose-50 text-rose-700 font-medium">{err}</div>}

              <div>
                <label className="block font-bold text-slate-700 mb-1">Full Name *</label>
                <input
                  type="text"
                  required
                  value={formData.displayName}
                  onChange={(e) => setFormData({ ...formData, displayName: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Official / Google Email *</label>
                <input
                  type="email"
                  required
                  value={formData.email}
                  onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 font-mono"
                />
              </div>

              {!editingAcc && (
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Temporary Password</label>
                  <input
                    type="text"
                    value={formData.password}
                    onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 font-mono"
                  />
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Assigned Role *</label>
                  <select
                    value={formData.role}
                    onChange={(e) => setFormData({ ...formData, role: e.target.value as UserRole })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 font-semibold"
                  >
                    {creatableRoles.map((r) => (
                      <option key={r} value={r}>
                        {getRoleDefaultDesignation(r)}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Designation</label>
                  <input
                    type="text"
                    value={formData.designation}
                    onChange={(e) => setFormData({ ...formData, designation: e.target.value })}
                    placeholder={getRoleDefaultDesignation(formData.role)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200"
                  />
                </div>
              </div>

              {isDeptHead ? (
                <div className="p-3 rounded-xl bg-indigo-50 border border-indigo-200 text-[11px] text-indigo-900 flex items-center gap-2">
                  <Building2 size={15} className="text-indigo-600 shrink-0" />
                  <div>
                    <div className="font-bold">Locked to Your Department</div>
                    <div className="text-indigo-700">
                      {sessionProg ? `${sessionProg.code} · ` : ''}
                      {sessionDept?.name || 'Assigned Department'}
                    </div>
                  </div>
                </div>
              ) : COLLEGE_WIDE_OFFICER_ROLES.includes(formData.role) ? (
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-[11px] text-slate-600 flex items-center gap-2">
                  <Building2 size={15} className="text-slate-500 shrink-0" />
                  <span>
                    <strong>College-Wide Officer:</strong> {getRoleDefaultDesignation(formData.role)} operates across the entire institution.
                  </span>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Program Scope</label>
                    <select
                      value={formData.programId}
                      onChange={(e) => {
                        const nextProg = e.target.value;
                        const firstDept = state.departments.find((d) => d.programId === nextProg);
                        setFormData({
                          ...formData,
                          programId: nextProg,
                          departmentId: firstDept?.id || '',
                        });
                      }}
                      className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200"
                    >
                      <option value="">All Programs</option>
                      {state.programs.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.code} — {p.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Department Scope</label>
                    <select
                      value={formData.departmentId}
                      onChange={(e) => setFormData({ ...formData, departmentId: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200"
                    >
                      <option value="">All / College-Wide</option>
                      {modalDepartments.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.name} ({d.code})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              )}

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 rounded-xl bg-slate-100 font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-indigo-600 font-bold text-white shadow-md shadow-indigo-600/20"
                >
                  {editingAcc ? 'Save Changes' : 'Create Account'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Staff Account Modal */}
      <ConfirmModal
        isOpen={!!staffToDelete}
        title="Delete Administrative Staff Account"
        message={`Are you sure you want to permanently delete the staff credentials for ${staffToDelete?.displayName} (${staffToDelete?.email})?`}
        confirmLabel="Yes, Delete Account"
        onConfirm={() => {
          if (staffToDelete) {
            deleteStaffAccount(staffToDelete.id);
            setStaffToDelete(null);
          }
        }}
        onCancel={() => setStaffToDelete(null)}
      />
    </div>
  );
};

