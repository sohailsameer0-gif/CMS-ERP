import React, { useState } from 'react';
import {
  CheckCircle2,
  Layers,
  Lock,
  RotateCcw,
  ShieldAlert,
  Sliders,
} from 'lucide-react';
import { useERP } from '../context/ERPContext';
import {
  ALL_PLATFORM_MODULES,
  DEFAULT_ROLE_MODULES,
} from '../services/storage';
import { CollegeRole, PlatformModuleId } from '../types/erp';
import { getRoleDefaultDesignation } from '../services/calculations';

interface CollegePortalMatrixViewProps {
  onNavigate?: (route: string) => void;
}

const MANAGEABLE_COLLEGE_ROLES: CollegeRole[] = [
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

export const CollegePortalMatrixView: React.FC<CollegePortalMatrixViewProps> = ({ onNavigate }) => {
  const {
    session,
    activeCollege,
    platformState,
    updateCollegeRoleModules,
  } = useERP();

  const [selectedRole, setSelectedRole] = useState<CollegeRole>('chairman');

  if (!session || session.role !== 'principal') {
    return (
      <div className="bg-white rounded-2xl p-8 border border-slate-200 text-center space-y-3">
        <ShieldAlert size={36} className="mx-auto text-rose-500" />
        <h2 className="text-base font-bold text-slate-800">Principal Access Only</h2>
        <p className="text-xs text-slate-500">
          Only the College Principal (when authorized by Platform Sysadmin) can configure this college’s user portal matrix.
        </p>
      </div>
    );
  }

  if (!activeCollege || !activeCollege.principalCanManageMatrix) {
    return (
      <div className="bg-white rounded-2xl p-8 border border-amber-200 shadow-xs text-center space-y-4 max-w-xl mx-auto mt-6">
        <div className="w-14 h-14 rounded-2xl bg-amber-50 border border-amber-200 flex items-center justify-center mx-auto text-amber-600">
          <Lock size={26} />
        </div>
        <h2 className="text-lg font-black text-slate-900">
          User Portal Feature &amp; Module Matrix Locked
        </h2>
        <p className="text-xs text-slate-600 leading-relaxed">
          Your Platform Super Admin currently controls the User Portal Feature &amp; Module Matrix for{' '}
          <strong>{activeCollege?.name || 'your college'}</strong>. Ask Platform Sysadmin to enable Principal Portal Matrix delegation if you need to check or uncheck sidebar modules for your staff, teachers, students, or parents.
        </p>
        {onNavigate && (
          <button
            type="button"
            onClick={() => onNavigate('#/app/dashboard')}
            className="px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs"
          >
            Back to Principal Overview
          </button>
        )}
      </div>
    );
  }

  const currentRoleModules: PlatformModuleId[] =
    activeCollege.roleModules?.[selectedRole] ||
    platformState.defaultRoleModules[selectedRole] ||
    DEFAULT_ROLE_MODULES[selectedRole];

  const handleToggleModule = (moduleId: PlatformModuleId) => {
    if (!activeCollege.enabledModules.includes(moduleId)) return;
    const exists = currentRoleModules.includes(moduleId);
    const next = exists
      ? currentRoleModules.filter((m) => m !== moduleId)
      : [...currentRoleModules, moduleId];
    updateCollegeRoleModules(activeCollege.id, selectedRole, next);
  };

  const handleEnableAllPlanModules = () => {
    updateCollegeRoleModules(activeCollege.id, selectedRole, [...activeCollege.enabledModules]);
  };

  const handleResetRoleDefaults = () => {
    const allowedDefaults = DEFAULT_ROLE_MODULES[selectedRole].filter((m) =>
      activeCollege.enabledModules.includes(m)
    );
    updateCollegeRoleModules(activeCollege.id, selectedRole, allowedDefaults);
  };

  const enabledInRoleCount = currentRoleModules.filter((m) =>
    activeCollege.enabledModules.includes(m)
  ).length;

  return (
    <div className="space-y-6">
      {/* Executive Header */}
      <div className="bg-gradient-to-r from-[#062b26] via-[#0b3b34] to-[#0f172a] rounded-2xl p-6 text-white shadow-xl border border-emerald-800/40 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-emerald-300 text-[11px] font-extrabold uppercase tracking-wider mb-1">
            <Sliders size={14} />
            <span>Principal Delegated Governance · {activeCollege.code}</span>
          </div>
          <h1 className="text-xl lg:text-2xl font-black tracking-tight font-sans">
            User Portal Feature &amp; Module Matrix
          </h1>
          <p className="text-xs text-emerald-100/80 mt-1 max-w-2xl">
            Check or uncheck sidebar modules and features for every user role inside{' '}
            <strong>{activeCollege.name}</strong>. Changes take effect immediately across user portals.
          </p>
        </div>

        <div className="px-4 py-2.5 rounded-xl bg-emerald-500/20 border border-emerald-400/30 text-xs text-emerald-100 flex items-center gap-2 shrink-0">
          <CheckCircle2 size={16} className="text-emerald-300" />
          <span>Authorized by Platform Sysadmin</span>
        </div>
      </div>

      {/* Role Selector & Checklist Card */}
      <div className="bg-white rounded-2xl p-6 border border-slate-200/80 shadow-xs space-y-5">
        <div>
          <h2 className="text-sm font-black text-slate-800 mb-1">
            Select College Role to Configure
          </h2>
          <p className="text-xs text-slate-500 mb-3">
            Principal permissions remain managed by Platform Sysadmin; select any officer, faculty, student, or parent role below.
          </p>

          <div className="flex flex-wrap gap-1.5">
            {MANAGEABLE_COLLEGE_ROLES.map((role) => (
              <button
                key={role}
                type="button"
                onClick={() => setSelectedRole(role)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors ${
                  selectedRole === role
                    ? 'bg-emerald-700 text-white border-emerald-700 shadow-xs'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                {getRoleDefaultDesignation(role)}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-slate-100 text-xs">
          <div className="text-slate-600">
            Configuring sidebar options for{' '}
            <strong className="text-emerald-800">{getRoleDefaultDesignation(selectedRole)}</strong>{' '}
            ({enabledInRoleCount} of {activeCollege.enabledModules.length} college plan modules enabled)
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleEnableAllPlanModules}
              className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-[11px]"
            >
              Check All Allowed
            </button>
            <button
              type="button"
              onClick={handleResetRoleDefaults}
              className="px-3 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 font-bold text-[11px] flex items-center gap-1"
            >
              <RotateCcw size={12} />
              <span>Reset Role Defaults</span>
            </button>
          </div>
        </div>

        {/* Category Grouped Modules */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {MODULE_CATEGORIES.map((cat) => {
            const catMods = ALL_PLATFORM_MODULES.filter((m) => m.category === cat);
            return (
              <div
                key={cat}
                className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 space-y-2.5"
              >
                <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                  <Layers size={13} className="text-emerald-700" />
                  <span>{cat}</span>
                </div>

                <div className="space-y-1.5">
                  {catMods.map((mod) => {
                    const availableInPlan = activeCollege.enabledModules.includes(mod.id);
                    const checked = availableInPlan && currentRoleModules.includes(mod.id);

                    return (
                      <label
                        key={mod.id}
                        className={`flex items-start gap-2.5 p-2.5 rounded-lg border transition-colors ${
                          !availableInPlan
                            ? 'bg-slate-100/80 border-slate-200/60 opacity-60 cursor-not-allowed'
                            : checked
                            ? 'bg-white border-emerald-200 shadow-2xs cursor-pointer'
                            : 'bg-slate-100/60 border-transparent opacity-80 cursor-pointer hover:bg-white/80'
                        }`}
                      >
                        <input
                          type="checkbox"
                          disabled={!availableInPlan}
                          checked={checked}
                          onChange={() => handleToggleModule(mod.id)}
                          className="mt-0.5 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500 disabled:cursor-not-allowed"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-bold text-slate-800 flex items-center justify-between gap-1">
                            <span>{mod.label}</span>
                            {!availableInPlan && (
                              <span className="text-[9px] font-extrabold text-amber-700 bg-amber-100 px-1.5 py-0.5 rounded">
                                Locked by Plan
                              </span>
                            )}
                          </div>
                          <div className="text-[10px] text-slate-500 leading-snug">
                            {mod.description}
                          </div>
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
  );
};
