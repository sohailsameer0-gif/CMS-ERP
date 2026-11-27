import React, { useState } from 'react';
import { Award, Building2, Edit, Plus, Trash2, X } from 'lucide-react';
import { useERP } from '../context/ERPContext';
import { Department, Program } from '../types/erp';
import { ConfirmModal } from '../components/common/ConfirmModal';

type PresetKey = 'custom' | 'btech' | 'dae' | 'dit';

const PROGRAM_PRESETS: Record<
  Exclude<PresetKey, 'custom'>,
  {
    code: string;
    name: string;
    durationYears: number;
    totalSemesters: number;
    deptHeadRole: 'chairman' | 'hod';
  }
> = {
  btech: {
    code: 'BT',
    name: 'BSc Engineering Technology',
    durationYears: 4,
    totalSemesters: 8,
    deptHeadRole: 'chairman',
  },
  dae: {
    code: 'DAE',
    name: 'DAE',
    durationYears: 3,
    totalSemesters: 6,
    deptHeadRole: 'hod',
  },
  dit: {
    code: 'DIT',
    name: 'Diploma in Information Technology',
    durationYears: 1,
    totalSemesters: 2,
    deptHeadRole: 'hod',
  },
};

export const ProgramsView: React.FC = () => {
  const {
    state,
    createProgram,
    updateProgram,
    deleteProgram,
    createDepartment,
    updateDepartment,
    deleteDepartment,
  } = useERP();

  const [isProgModalOpen, setIsProgModalOpen] = useState(false);
  const [editingProgram, setEditingProgram] = useState<Program | null>(null);
  const [selectedPreset, setSelectedPreset] = useState<PresetKey>('custom');

  const [isDeptModalOpen, setIsDeptModalOpen] = useState(false);
  const [editingDept, setEditingDept] = useState<Department | null>(null);
  const [targetProgramId, setTargetProgramId] = useState('');

  const [progToDelete, setProgToDelete] = useState<Program | null>(null);
  const [deptToDelete, setDeptToDelete] = useState<Department | null>(null);

  const [progForm, setProgForm] = useState({
    code: '',
    name: '',
    durationYears: 4,
    totalSemesters: 8,
    deptHeadRole: 'chairman' as 'chairman' | 'hod',
  });

  const [deptForm, setDeptForm] = useState({
    code: '',
    name: '',
    programId: '',
  });

  const openNewProgramModal = () => {
    setEditingProgram(null);
    setSelectedPreset('custom');
    setProgForm({
      code: '',
      name: '',
      durationYears: 4,
      totalSemesters: 8,
      deptHeadRole: 'chairman',
    });
    setIsProgModalOpen(true);
  };

  const openEditProgramModal = (prog: Program) => {
    setEditingProgram(prog);
    setSelectedPreset('custom');
    setProgForm({
      code: prog.code,
      name: prog.name,
      durationYears: prog.durationYears,
      totalSemesters: prog.totalSemesters,
      deptHeadRole: prog.deptHeadRole,
    });
    setIsProgModalOpen(true);
  };

  const handlePresetChange = (key: PresetKey) => {
    setSelectedPreset(key);
    if (key === 'custom') {
      setProgForm({
        code: '',
        name: '',
        durationYears: 4,
        totalSemesters: 8,
        deptHeadRole: 'chairman',
      });
      return;
    }
    const preset = PROGRAM_PRESETS[key];
    setProgForm({
      code: preset.code,
      name: preset.name,
      durationYears: preset.durationYears,
      totalSemesters: preset.totalSemesters,
      deptHeadRole: preset.deptHeadRole,
    });
  };

  const handleProgramSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!progForm.code.trim() || !progForm.name.trim()) return;

    const cleanPayload = {
      code: progForm.code.trim().toUpperCase(),
      name: progForm.name.trim(),
      durationYears: Math.max(1, Number(progForm.durationYears) || 1),
      totalSemesters: Math.max(1, Number(progForm.totalSemesters) || 1),
      deptHeadRole: progForm.deptHeadRole,
    };

    if (editingProgram) {
      updateProgram(editingProgram.id, cleanPayload);
    } else {
      createProgram({ ...cleanPayload, status: 'Active' });
    }
    setIsProgModalOpen(false);
    setEditingProgram(null);
  };

  const openNewDeptModal = (programId: string) => {
    setEditingDept(null);
    setTargetProgramId(programId);
    setDeptForm({ code: '', name: '', programId });
    setIsDeptModalOpen(true);
  };

  const openEditDeptModal = (dept: Department) => {
    setEditingDept(dept);
    setTargetProgramId(dept.programId);
    setDeptForm({
      code: dept.code,
      name: dept.name,
      programId: dept.programId,
    });
    setIsDeptModalOpen(true);
  };

  const handleDeptSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!deptForm.name.trim()) return;

    const cleanCode =
      deptForm.code.trim().toUpperCase() ||
      deptForm.name
        .trim()
        .split(/\s+/)
        .map((w) => w[0])
        .join('')
        .toUpperCase()
        .slice(0, 8);

    if (editingDept) {
      updateDepartment(editingDept.id, {
        code: cleanCode,
        name: deptForm.name.trim(),
        programId: deptForm.programId || targetProgramId || editingDept.programId,
      });
    } else {
      createDepartment({
        code: cleanCode,
        name: deptForm.name.trim(),
        programId: deptForm.programId || targetProgramId || state.programs[0]?.id || '',
        status: 'Active',
      });
    }
    setIsDeptModalOpen(false);
    setEditingDept(null);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-800 tracking-tight font-sans flex items-center gap-2">
            <Award className="text-teal-700" size={22} />
            <span>Programs &amp; Departments</span>
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Manage academic programs, presets, semesters (Sections A–E), and campus departments
          </p>
        </div>

        <button
          type="button"
          onClick={openNewProgramModal}
          className="px-4 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white font-bold text-xs shadow-md shadow-teal-700/20 flex items-center gap-2 self-start sm:self-auto transition-colors"
        >
          <Plus size={16} />
          <span>New Program</span>
        </button>
      </div>

      {/* Program Cards */}
      {state.programs.length === 0 ? (
        <div className="bg-white rounded-2xl p-12 border border-slate-200 text-center space-y-3">
          <Award className="mx-auto text-slate-300" size={36} />
          <p className="text-sm font-semibold text-slate-600">No academic programs added yet</p>
          <button
            type="button"
            onClick={openNewProgramModal}
            className="px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold inline-flex items-center gap-1.5"
          >
            <Plus size={15} /> Create First Program
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {state.programs.map((prog) => {
            const depts = state.departments.filter((d) => d.programId === prog.id);
            const semesters = state.semesters.filter((s) => s.programId === prog.id);

            return (
              <div
                key={prog.id}
                className="bg-white rounded-2xl p-6 shadow-sm border border-slate-200/80 flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-start justify-between gap-3 mb-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="px-2.5 py-0.5 rounded-md bg-teal-50 text-teal-800 border border-teal-200 text-[11px] font-black tracking-wider uppercase font-mono">
                          {prog.code}
                        </span>
                        <h2 className="font-extrabold text-slate-900 text-base truncate">{prog.name}</h2>
                      </div>
                      <div className="text-xs text-slate-500 mt-1">
                        {prog.durationYears} {prog.durationYears === 1 ? 'Year' : 'Years'} ·{' '}
                        {prog.totalSemesters} Semesters · Head:{' '}
                        <strong className="text-slate-700 uppercase">{prog.deptHeadRole}</strong>
                      </div>
                    </div>

                    {/* Program Edit / Delete Buttons */}
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => openEditProgramModal(prog)}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-[11px] font-bold flex items-center gap-1 transition-colors"
                        title={`Edit ${prog.name}`}
                      >
                        <Edit size={13} />
                        <span>Edit</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setProgToDelete(prog)}
                        className="px-2.5 py-1.5 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-[11px] font-bold flex items-center gap-1 transition-colors"
                        title={`Delete ${prog.name}`}
                      >
                        <Trash2 size={13} />
                        <span>Delete</span>
                      </button>
                    </div>
                  </div>

                  {/* Departments List */}
                  <div className="mt-4 pt-4 border-t border-slate-100">
                    <div className="flex items-center justify-between mb-2.5">
                      <span className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                        <Building2 size={14} className="text-teal-700" />
                        Departments ({depts.length})
                      </span>
                      <button
                        type="button"
                        onClick={() => openNewDeptModal(prog.id)}
                        className="px-2.5 py-1 rounded-lg bg-teal-50 hover:bg-teal-100 text-teal-800 border border-teal-200 text-[11px] font-bold flex items-center gap-1 transition-colors"
                      >
                        <Plus size={13} /> Add Dept
                      </button>
                    </div>

                    {depts.length === 0 ? (
                      <div className="py-5 px-3 rounded-xl bg-slate-50 border border-dashed border-slate-200 text-center text-[11px] text-slate-400">
                        No departments added to {prog.code} yet. Click &ldquo;Add Dept&rdquo; to add one.
                      </div>
                    ) : (
                      <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
                        {depts.map((d) => (
                          <div
                            key={d.id}
                            className="px-3 py-2 rounded-xl bg-slate-50 hover:bg-slate-100/80 text-xs flex items-center justify-between gap-2 border border-slate-200/70 transition-colors"
                          >
                            <div className="min-w-0 flex items-center gap-2">
                              <span className="font-semibold text-slate-800 truncate">{d.name}</span>
                              <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-white border border-slate-200 text-slate-500 shrink-0">
                                {d.code}
                              </span>
                            </div>

                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => openEditDeptModal(d)}
                                className="p-1.5 rounded-lg text-slate-500 hover:text-teal-700 hover:bg-white transition-colors"
                                title={`Edit ${d.name}`}
                              >
                                <Edit size={13} />
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeptToDelete(d)}
                                className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50 transition-colors"
                                title={`Delete ${d.name}`}
                              >
                                <Trash2 size={13} />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                <div className="mt-5 pt-3 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
                  <span>{semesters.length} registered semesters (Sections A–E)</span>
                  <span className="font-bold text-emerald-600">Active Curriculum</span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* New / Edit Program Modal */}
      {isProgModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl shadow-2xl max-w-xl w-full overflow-hidden border border-slate-200">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
              <h2 className="font-bold text-slate-900 text-base">
                {editingProgram ? `Edit Program — ${editingProgram.code}` : 'New Program'}
              </h2>
              <button
                type="button"
                onClick={() => {
                  setIsProgModalOpen(false);
                  setEditingProgram(null);
                }}
                className="w-8 h-8 rounded-lg border border-slate-200 text-slate-500 hover:text-slate-800 hover:bg-slate-50 flex items-center justify-center transition-colors"
                aria-label="Close modal"
              >
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleProgramSubmit} className="p-6 space-y-4 text-xs">
              {!editingProgram && (
                <div>
                  <label className="block font-semibold text-slate-700 mb-1.5">
                    Quick preset (optional)
                  </label>
                  <select
                    value={selectedPreset}
                    onChange={(e) => handlePresetChange(e.target.value as PresetKey)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-white border-2 border-teal-700/80 text-slate-800 text-sm focus:outline-hidden focus:border-teal-700"
                  >
                    <option value="custom">— Custom program —</option>
                    <option value="btech">BSc Engineering Technology · 4 years · 8 semesters</option>
                    <option value="dae">DAE · 3 years · 6 semesters</option>
                    <option value="dit">DIT · 1 year · 2 semesters</option>
                  </select>
                </div>
              )}

              <div>
                <label className="block font-semibold text-slate-700 mb-1.5">Code *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g., BT or DAE"
                  value={progForm.code}
                  onChange={(e) => setProgForm({ ...progForm, code: e.target.value.toUpperCase() })}
                  className="w-full sm:w-56 px-3.5 py-2.5 rounded-xl bg-white border border-slate-200 text-sm text-slate-900 focus:border-teal-700 focus:outline-hidden font-mono"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1.5">Name *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g., BSc Engineering Technology"
                  value={progForm.name}
                  onChange={(e) => setProgForm({ ...progForm, name: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-200 text-sm text-slate-900 focus:border-teal-700 focus:outline-hidden"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1.5">Years</label>
                  <input
                    type="number"
                    min={1}
                    max={6}
                    value={progForm.durationYears}
                    onChange={(e) => {
                      const yrs = Math.max(1, Number(e.target.value) || 1);
                      setProgForm({
                        ...progForm,
                        durationYears: yrs,
                        totalSemesters: yrs * 2,
                      });
                    }}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-200 text-sm text-slate-900 focus:border-teal-700 focus:outline-hidden"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1.5">Semesters *</label>
                  <input
                    type="number"
                    min={1}
                    max={16}
                    required
                    value={progForm.totalSemesters}
                    onChange={(e) =>
                      setProgForm({
                        ...progForm,
                        totalSemesters: Math.max(1, Number(e.target.value) || 1),
                      })
                    }
                    className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-200 text-sm text-slate-900 focus:border-teal-700 focus:outline-hidden"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1.5">Head Role</label>
                  <select
                    value={progForm.deptHeadRole}
                    onChange={(e) =>
                      setProgForm({ ...progForm, deptHeadRole: e.target.value as 'chairman' | 'hod' })
                    }
                    className="w-full px-3 py-2.5 rounded-xl bg-white border border-slate-200 text-sm text-slate-900 focus:border-teal-700 focus:outline-hidden"
                  >
                    <option value="chairman">Chairman</option>
                    <option value="hod">HOD</option>
                  </select>
                </div>
              </div>

              <p className="text-[11px] text-slate-500">
                Sections A–E and all semester records are generated automatically when the program is saved.
              </p>

              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => {
                    setIsProgModalOpen(false);
                    setEditingProgram(null);
                  }}
                  className="px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-semibold text-xs"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 font-bold text-white text-xs shadow-sm transition-colors"
                >
                  {editingProgram ? 'Save Changes' : 'Create'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* New / Edit Department Modal */}
      {isDeptModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full overflow-hidden border border-slate-200">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
              <h2 className="font-bold text-slate-900 text-sm">
                {editingDept ? `Edit Department — ${editingDept.name}` : 'Add Department to Program'}
              </h2>
              <button
                type="button"
                onClick={() => {
                  setIsDeptModalOpen(false);
                  setEditingDept(null);
                }}
                className="w-8 h-8 rounded-lg border border-slate-200 text-slate-500 hover:text-slate-800 hover:bg-slate-50 flex items-center justify-center"
                aria-label="Close modal"
              >
                <X size={16} />
              </button>
            </div>
            <form onSubmit={handleDeptSubmit} className="p-6 space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1.5">Academic Program *</label>
                <select
                  value={deptForm.programId || targetProgramId}
                  onChange={(e) => setDeptForm({ ...deptForm, programId: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-200 text-sm text-slate-900 focus:border-teal-700 focus:outline-hidden"
                >
                  {state.programs.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.code} — {p.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1.5">Department Code</label>
                <input
                  type="text"
                  placeholder="BT-CIVIL"
                  value={deptForm.code}
                  onChange={(e) => setDeptForm({ ...deptForm, code: e.target.value.toUpperCase() })}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-200 text-sm font-mono text-slate-900 focus:border-teal-700 focus:outline-hidden"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1.5">Department Name *</label>
                <input
                  type="text"
                  required
                  placeholder="Civil Engineering Technology"
                  value={deptForm.name}
                  onChange={(e) => setDeptForm({ ...deptForm, name: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-200 text-sm text-slate-900 focus:border-teal-700 focus:outline-hidden"
                />
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => {
                    setIsDeptModalOpen(false);
                    setEditingDept(null);
                  }}
                  className="px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 font-semibold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 font-bold text-white transition-colors"
                >
                  {editingDept ? 'Save Department' : 'Add Department'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Program Confirmation */}
      <ConfirmModal
        isOpen={!!progToDelete}
        title="Delete Academic Program"
        message={
          progToDelete
            ? `Are you sure you want to delete "${progToDelete.code} — ${progToDelete.name}"? All departments, semesters, and sections under this program will also be removed.`
            : ''
        }
        confirmLabel="Yes, Delete Program"
        onConfirm={() => {
          if (progToDelete) {
            deleteProgram(progToDelete.id);
            setProgToDelete(null);
          }
        }}
        onCancel={() => setProgToDelete(null)}
      />

      {/* Delete Department Confirmation */}
      <ConfirmModal
        isOpen={!!deptToDelete}
        title="Delete Department"
        message={
          deptToDelete
            ? `Are you sure you want to permanently delete the "${deptToDelete.name}" (${deptToDelete.code}) department and its linked courses?`
            : ''
        }
        confirmLabel="Yes, Delete Department"
        onConfirm={() => {
          if (deptToDelete) {
            deleteDepartment(deptToDelete.id);
            setDeptToDelete(null);
          }
        }}
        onCancel={() => setDeptToDelete(null)}
      />
    </div>
  );
};
