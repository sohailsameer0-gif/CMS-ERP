import React, { useState } from 'react';
import { Calendar, Clock, Edit, Plus, Printer, Trash2, X } from 'lucide-react';
import { useERP } from '../context/ERPContext';
import { escapeHtml, openPrintDocument, timeToMinutes } from '../services/calculations';
import { TimetableSlot } from '../types/erp';
import { ConfirmModal } from '../components/common/ConfirmModal';

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] as const;

export const TimetableView: React.FC = () => {
  const { state, session, can, getScope, createSlot, updateSlot, deleteSlot } = useERP();
  const scope = getScope();

  const isStudent = session?.role === 'student';
  const isParent = session?.role === 'parent';
  const isTeacher = session?.role === 'teacher';
  const teacherRecord = isTeacher
    ? state.teachers.find((t) => t.id === session?.linkedId || t.email.toLowerCase() === session?.email.toLowerCase())
    : null;
  const effectiveTeacherId = teacherRecord?.id || session?.linkedId || session?.userId || '';

  const currentStudent = isStudent
    ? state.students.find((s) => s.id === session?.linkedId || s.email.toLowerCase() === session?.email.toLowerCase())
    : isParent
    ? state.students.find((s) => s.id === state.parentLinks.find((l) => l.parentId === session?.linkedId)?.studentId)
    : null;

  const [activeDay, setActiveDay] = useState<typeof DAYS[number]>('Monday');
  const [selectedProg, setSelectedProg] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingSlot, setEditingSlot] = useState<TimetableSlot | null>(null);
  const [slotToDelete, setSlotToDelete] = useState<TimetableSlot | null>(null);

  const defaultProgramId =
    (!scope.unrestricted && scope.programIds[0]) || state.programs[0]?.id || '';
  const defaultDepartmentId =
    (!scope.unrestricted && scope.departmentIds[0]) ||
    state.departments.find((d) => d.programId === defaultProgramId)?.id ||
    '';
  const defaultSemesterId =
    state.semesters.find((s) => s.programId === defaultProgramId)?.id || state.semesters[0]?.id || '';
  const defaultSectionId =
    state.sections.find((s) => s.semesterId === defaultSemesterId)?.id || state.sections[0]?.id || '';

  const [formData, setFormData] = useState({
    day: 'Monday' as TimetableSlot['day'],
    startTime: '08:30',
    endTime: '09:30',
    courseId: state.courses[0]?.id || '',
    teacherId: state.teachers[0]?.id || '',
    programId: defaultProgramId,
    departmentId: defaultDepartmentId,
    semesterId: defaultSemesterId,
    sectionId: defaultSectionId,
    className: 'Lecture Hall 1',
    slotType: 'Theory' as TimetableSlot['slotType'],
    status: 'Active' as 'Active' | 'Inactive',
  });

  const [errorMsg, setErrorMsg] = useState('');

  const slotMatchesRoleScope = (slot: TimetableSlot) => {
    if (isStudent || isParent) {
      if (!currentStudent) return false;
      if (slot.status !== 'Active') return false;
      if (slot.programId && currentStudent.programId && slot.programId !== currentStudent.programId) return false;
      if (slot.departmentId && currentStudent.departmentId && slot.departmentId !== currentStudent.departmentId) return false;
      if (slot.semesterId && currentStudent.currentSemesterId && slot.semesterId !== currentStudent.currentSemesterId) return false;
      if (slot.sectionId && currentStudent.currentSectionId && slot.sectionId !== currentStudent.currentSectionId) return false;
      return true;
    }
    if (isTeacher) {
      const isSubstituted = state.substitutionRequests.some(
        (r) => r.status === 'accepted' && r.substituteTeacherId === effectiveTeacherId && r.timetableId === slot.id
      );
      return slot.teacherId === effectiveTeacherId || isSubstituted;
    }
    if (!scope.unrestricted) {
      if (scope.programIds.length > 0 && slot.programId && !scope.programIds.includes(slot.programId)) return false;
      if (scope.departmentIds.length > 0 && slot.departmentId && !scope.departmentIds.includes(slot.departmentId)) return false;
    }
    return true;
  };

  const openCreateModal = () => {
    setEditingSlot(null);
    const pid = (!scope.unrestricted && scope.programIds[0]) || selectedProg || state.programs[0]?.id || '';
    const did =
      (!scope.unrestricted && scope.departmentIds[0]) ||
      state.departments.find((d) => d.programId === pid)?.id ||
      '';
    const sid = state.semesters.find((s) => s.programId === pid)?.id || state.semesters[0]?.id || '';
    const secId = state.sections.find((s) => s.semesterId === sid)?.id || state.sections[0]?.id || '';
    const matchingCourse =
      state.courses.find(
        (c) =>
          (!pid || c.programId === pid) &&
          (!did || !c.departmentId || c.departmentId === did) &&
          (!sid || c.semesterId === sid)
      ) ||
      state.courses.find((c) => !pid || c.programId === pid) ||
      state.courses[0];
    const matchingTeacher =
      state.teachers.find((t) => (!did || !t.departmentId || t.departmentId === did) && (!pid || !t.programId || t.programId === pid)) ||
      state.teachers[0];

    setFormData({
      day: activeDay,
      startTime: '08:30',
      endTime: '09:30',
      courseId: matchingCourse?.id || '',
      teacherId: matchingTeacher?.id || '',
      programId: pid,
      departmentId: did,
      semesterId: sid,
      sectionId: secId,
      className: 'Lecture Hall 1',
      slotType: 'Theory',
      status: 'Active',
    });
    setErrorMsg('');
    setIsModalOpen(true);
  };

  const openEditModal = (slot: TimetableSlot) => {
    setEditingSlot(slot);
    setFormData({
      day: slot.day,
      startTime: slot.startTime,
      endTime: slot.endTime,
      courseId: slot.courseId,
      teacherId: slot.teacherId,
      programId: slot.programId,
      departmentId: slot.departmentId || '',
      semesterId: slot.semesterId,
      sectionId: slot.sectionId,
      className: slot.className || 'Lecture Hall 1',
      slotType: slot.slotType,
      status: slot.status,
    });
    setErrorMsg('');
    setIsModalOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (timeToMinutes(formData.startTime) >= timeToMinutes(formData.endTime)) {
      return setErrorMsg('Slot end time must be strictly after start time.');
    }

    // Check teacher collision on the same day
    const teacherConflict = state.timetable.find((t) => {
      if (editingSlot && t.id === editingSlot.id) return false;
      if (t.day !== formData.day || t.teacherId !== formData.teacherId) return false;
      return (
        timeToMinutes(formData.startTime) < timeToMinutes(t.endTime) &&
        timeToMinutes(formData.endTime) > timeToMinutes(t.startTime)
      );
    });

    if (teacherConflict) {
      const teacherName = state.teachers.find((t) => t.id === formData.teacherId)?.name;
      return setErrorMsg(
        `Schedule Collision: ${teacherName} is already assigned to another class during this time window (${teacherConflict.startTime}–${teacherConflict.endTime}).`
      );
    }

    try {
      const payload = {
        ...formData,
        departmentId: formData.departmentId || null,
      };
      if (editingSlot) {
        updateSlot(editingSlot.id, payload);
      } else {
        createSlot(payload);
      }
      setIsModalOpen(false);
    } catch (err: any) {
      setErrorMsg(err.message || 'Operation failed');
    }
  };

  const daySlots = state.timetable
    .filter((slot) => slot.day === activeDay)
    .filter((slot) => slotMatchesRoleScope(slot))
    .filter((slot) => (!isStudent && !isParent && selectedProg ? slot.programId === selectedProg : true))
    .sort((a, b) => timeToMinutes(a.startTime) - timeToMinutes(b.startTime));

  const currentSection = currentStudent ? state.sections.find((s) => s.id === currentStudent.currentSectionId) : null;
  const currentProgram = currentStudent ? state.programs.find((p) => p.id === currentStudent.programId) : null;
  const currentDepartment = currentStudent ? state.departments.find((d) => d.id === currentStudent.departmentId) : null;
  const currentSemester = currentStudent ? state.semesters.find((s) => s.id === currentStudent.currentSemesterId) : null;

  const modalDepartments = state.departments.filter(
    (d) =>
      (!formData.programId || d.programId === formData.programId) &&
      (scope.unrestricted || scope.departmentIds.length === 0 || scope.departmentIds.includes(d.id))
  );
  const modalSemesters = state.semesters.filter((s) => !formData.programId || s.programId === formData.programId);
  const modalSections = state.sections.filter(
    (sec) =>
      (!formData.semesterId || sec.semesterId === formData.semesterId) &&
      (!formData.programId || sec.programId === formData.programId)
  );
  const modalCourses = state.courses.filter(
    (c) =>
      (!formData.programId || c.programId === formData.programId) &&
      (!formData.departmentId || !c.departmentId || c.departmentId === formData.departmentId) &&
      (!formData.semesterId || !c.semesterId || c.semesterId === formData.semesterId)
  );
  const effectiveModalCourses = modalCourses.length > 0 ? modalCourses : state.courses;
  const modalTeachers = state.teachers.filter(
    (t) =>
      (!formData.departmentId || !t.departmentId || t.departmentId === formData.departmentId) &&
      (!formData.programId || !t.programId || t.programId === formData.programId)
  );
  const effectiveModalTeachers = modalTeachers.length > 0 ? modalTeachers : state.teachers;

  const handlePrintTimetable = () => {
    const rowsHtml = daySlots
      .map((slot, idx) => {
        const course = state.courses.find((c) => c.id === slot.courseId);
        const teacher = state.teachers.find((t) => t.id === slot.teacherId);
        const sem = state.semesters.find((s) => s.id === slot.semesterId);
        const sec = state.sections.find((s) => s.id === slot.sectionId);
        const prog = state.programs.find((p) => p.id === slot.programId);
        const dept = state.departments.find((d) => d.id === slot.departmentId);
        return `
          <tr>
            <td style="text-align:center;border:1px solid #cbd5e1;padding:6px;">${idx + 1}</td>
            <td style="font-family:monospace;border:1px solid #cbd5e1;padding:6px;">${escapeHtml(slot.startTime)} – ${escapeHtml(slot.endTime)}</td>
            <td style="border:1px solid #cbd5e1;padding:6px;"><strong>${escapeHtml(course ? `${course.code} — ${course.name}` : 'Course')}</strong></td>
            <td style="border:1px solid #cbd5e1;padding:6px;">${escapeHtml(teacher?.name || 'Unassigned')}</td>
            <td style="border:1px solid #cbd5e1;padding:6px;">${escapeHtml(slot.className || 'Lecture Room')}</td>
            <td style="border:1px solid #cbd5e1;padding:6px;">${escapeHtml(`${prog?.code || ''}${dept ? ` · ${dept.name}` : ''} · ${sem?.name || ''} ${sec ? `(Sec ${sec.name})` : ''}`)}</td>
            <td style="border:1px solid #cbd5e1;padding:6px;">${escapeHtml(slot.slotType)}</td>
          </tr>`;
      })
      .join('');

    const html = `
      <div style="margin-bottom:14px;">
        <h3 style="margin:0;color:#1e1b4b;text-transform:uppercase;">Academic Timetable Schedule — ${escapeHtml(activeDay)}</h3>
        <p style="margin:4px 0 0;color:#475569;font-size:12px;">
          ${
            currentStudent
              ? `Student: ${escapeHtml(currentStudent.name)} (${escapeHtml(currentProgram?.code || '')}${currentDepartment ? ` · ${escapeHtml(currentDepartment.name)}` : ''}${currentSemester ? ` · ${escapeHtml(currentSemester.name)}` : ''} · Section ${escapeHtml(currentSection?.name || 'A')})`
              : isTeacher
                ? `Faculty Timetable — ${escapeHtml(teacherRecord?.name || session?.displayName || 'Teacher')}`
                : 'Institutional Schedule'
          } · ${daySlots.length} Periods
        </p>
      </div>
      <table style="width:100%;border-collapse:collapse;font-size:11px;">
        <thead>
          <tr style="background:#f1f5f9;">
            <th style="padding:6px;border:1px solid #cbd5e1;text-align:center;">#</th>
            <th style="padding:6px;border:1px solid #cbd5e1;">Time Window</th>
            <th style="padding:6px;border:1px solid #cbd5e1;">Subject / Course</th>
            <th style="padding:6px;border:1px solid #cbd5e1;">Teacher</th>
            <th style="padding:6px;border:1px solid #cbd5e1;">Room / Lab</th>
            <th style="padding:6px;border:1px solid #cbd5e1;">Class</th>
            <th style="padding:6px;border:1px solid #cbd5e1;">Type</th>
          </tr>
        </thead>
        <tbody>${rowsHtml || '<tr><td colspan="7" style="text-align:center;padding:16px;">No periods scheduled for this day.</td></tr>'}</tbody>
      </table>`;

    openPrintDocument(`Timetable Schedule — ${activeDay}`, html);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-800 tracking-tight font-sans">
            {isStudent
              ? 'My Class Timetable'
              : isParent
                ? "Ward's Class Timetable"
                : isTeacher
                  ? 'My Assigned Teaching Timetable'
                  : 'College Academic Timetable'}
          </h1>
          <p className="text-xs text-slate-500">
            {isStudent || isParent
              ? `${currentStudent?.name || 'Student'} · ${currentProgram?.code || ''}${currentDepartment ? ` · ${currentDepartment.name}` : ''}${currentSemester ? ` · ${currentSemester.name}` : ''} · Section ${currentSection?.name || 'A'}`
              : isTeacher
                ? `Concerned periods & subjects assigned to ${teacherRecord?.name || session?.displayName}`
                : 'Weekly class schedule, lecture rooms, and faculty period assignments'}
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            onClick={handlePrintTimetable}
            className="px-3.5 py-2.5 rounded-xl bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 font-bold text-xs flex items-center gap-2"
          >
            <Printer size={15} />
            <span>Print / PDF Schedule</span>
          </button>
          {can('timetable.manage') && (
            <button
              onClick={openCreateModal}
              className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-indigo-600 to-indigo-700 hover:from-indigo-700 hover:to-indigo-800 text-white font-bold text-xs shadow-md shadow-indigo-600/20 flex items-center gap-2"
            >
              <Plus size={16} />
              <span>Add Class Period</span>
            </button>
          )}
        </div>
      </div>

      {/* Day Selector Tabs */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div className="flex items-center gap-1.5 p-1.5 rounded-2xl bg-white border border-slate-200/80 shadow-xs overflow-x-auto">
          {DAYS.map((day) => {
            const count = state.timetable.filter((s) => {
              if (s.day !== day) return false;
              if (!slotMatchesRoleScope(s)) return false;
              if (!isStudent && !isParent && selectedProg && s.programId !== selectedProg) return false;
              return true;
            }).length;
            const isSelected = activeDay === day;

            return (
              <button
                key={day}
                onClick={() => setActiveDay(day)}
                className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 whitespace-nowrap ${
                  isSelected
                    ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/20'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                }`}
              >
                <span>{day}</span>
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold ${
                    isSelected ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        {!isStudent && !isParent && !isTeacher && (
          <select
            value={selectedProg}
            onChange={(e) => setSelectedProg(e.target.value)}
            className="px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs text-slate-700 shadow-xs focus:outline-hidden"
          >
            <option value="">All Programs</option>
            {state.programs
              .filter((p) => scope.unrestricted || scope.programIds.length === 0 || scope.programIds.includes(p.id))
              .map((p) => (
                <option key={p.id} value={p.id}>
                  {p.code} — {p.name}
                </option>
              ))}
          </select>
        )}
      </div>

      {/* Period Cards Grid for Selected Day */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {daySlots.length === 0 ? (
          <div className="col-span-full py-16 text-center text-slate-400 text-xs bg-white rounded-2xl border border-slate-200/80">
            {isStudent || isParent
              ? `No classes scheduled for your enrolled section on ${activeDay}.`
              : isTeacher
                ? `No teaching periods assigned to you on ${activeDay}.`
                : `No class periods scheduled for ${activeDay}. Click "Add Class Period" to register a slot.`}
          </div>
        ) : (
          daySlots.map((slot) => {
            const course = state.courses.find((c) => c.id === slot.courseId);
            const teacher = state.teachers.find((t) => t.id === slot.teacherId);
            const sem = state.semesters.find((s) => s.id === slot.semesterId);
            const sec = state.sections.find((s) => s.id === slot.sectionId);
            const prog = state.programs.find((p) => p.id === slot.programId);
            const dept = state.departments.find((d) => d.id === slot.departmentId);

            return (
              <div
                key={slot.id}
                className="bg-white rounded-2xl p-5 shadow-sm border border-slate-200/80 flex flex-col justify-between hover:shadow-md transition-shadow relative"
              >
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <span className="px-2.5 py-1 rounded-lg bg-indigo-50 border border-indigo-100 text-indigo-700 font-mono text-xs font-black flex items-center gap-1.5">
                      <Clock size={13} /> {slot.startTime} – {slot.endTime}
                    </span>

                    <span
                      className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase ${
                        slot.slotType === 'Theory'
                          ? 'bg-blue-50 text-blue-700'
                          : slot.slotType === 'Practical'
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-amber-50 text-amber-700'
                      }`}
                    >
                      {slot.slotType}
                    </span>
                  </div>

                  <h3 className="font-bold text-slate-900 text-sm mb-1 leading-snug">
                    {course ? `${course.code} — ${course.name}` : 'Course Slot'}
                  </h3>

                  <div className="text-xs text-slate-600 space-y-1 mb-4">
                    <div className="font-semibold text-slate-700">Faculty: {teacher?.name || 'Unassigned'}</div>
                    <div className="text-slate-500 text-[11px]">
                      Room / Lab: <strong>{slot.className || 'General Room'}</strong>
                    </div>
                    <div className="text-slate-400 text-[11px]">
                      {prog?.code}
                      {dept ? ` · ${dept.name}` : ''} · {sem?.name} {sec ? `(Sec ${sec.name})` : ''}
                    </div>
                  </div>
                </div>

                {can('timetable.manage') && (
                  <div className="flex items-center justify-end gap-1.5 pt-3 border-t border-slate-100">
                    <button
                      onClick={() => openEditModal(slot)}
                      className="p-1.5 rounded-lg text-slate-500 hover:text-indigo-600 hover:bg-indigo-50"
                      title="Edit Slot"
                    >
                      <Edit size={14} />
                    </button>
                    <button
                      onClick={() => setSlotToDelete(slot)}
                      className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50"
                      title="Delete Slot"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full p-6 space-y-4">
            <h2 className="font-bold text-slate-900 text-sm">
              {editingSlot ? 'Edit Timetable Period' : 'Add Class Slot to Timetable'}
            </h2>

            <form onSubmit={handleSubmit} className="space-y-3 text-xs">
              {errorMsg && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 font-medium leading-relaxed">
                  {errorMsg}
                </div>
              )}

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Day of Week</label>
                  <select
                    value={formData.day}
                    onChange={(e) => setFormData({ ...formData, day: e.target.value as any })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200"
                  >
                    {DAYS.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Start Time (HH:MM)</label>
                  <input
                    type="time"
                    required
                    value={formData.startTime}
                    onChange={(e) => setFormData({ ...formData, startTime: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">End Time (HH:MM)</label>
                  <input
                    type="time"
                    required
                    value={formData.endTime}
                    onChange={(e) => setFormData({ ...formData, endTime: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Program *</label>
                  <select
                    value={formData.programId}
                    onChange={(e) => {
                      const pid = e.target.value;
                      const nextDepts = state.departments.filter((d) => d.programId === pid);
                      const nextSems = state.semesters.filter((s) => s.programId === pid);
                      const nextSemId = nextSems[0]?.id || '';
                      const nextSecId =
                        state.sections.find((sec) => sec.semesterId === nextSemId)?.id || '';
                      const nextDeptId = nextDepts[0]?.id || '';
                      const nextCourse =
                        state.courses.find(
                          (c) =>
                            c.programId === pid &&
                            (!nextDeptId || !c.departmentId || c.departmentId === nextDeptId) &&
                            (!nextSemId || !c.semesterId || c.semesterId === nextSemId)
                        ) || state.courses.find((c) => c.programId === pid);
                      setFormData({
                        ...formData,
                        programId: pid,
                        departmentId: nextDeptId,
                        semesterId: nextSemId,
                        sectionId: nextSecId,
                        courseId: nextCourse?.id || formData.courseId,
                      });
                    }}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200"
                  >
                    {state.programs
                      .filter((p) => scope.unrestricted || scope.programIds.length === 0 || scope.programIds.includes(p.id))
                      .map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.code} — {p.name}
                        </option>
                      ))}
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Department *</label>
                  <select
                    value={formData.departmentId}
                    onChange={(e) => {
                      const did = e.target.value;
                      const nextCourse = state.courses.find(
                        (c) =>
                          (!formData.programId || c.programId === formData.programId) &&
                          (!did || !c.departmentId || c.departmentId === did) &&
                          (!formData.semesterId || !c.semesterId || c.semesterId === formData.semesterId)
                      );
                      const nextTeacher = state.teachers.find(
                        (t) => !did || !t.departmentId || t.departmentId === did
                      );
                      setFormData({
                        ...formData,
                        departmentId: did,
                        courseId: nextCourse?.id || formData.courseId,
                        teacherId: nextTeacher?.id || formData.teacherId,
                      });
                    }}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200"
                  >
                    <option value="">All / General Department</option>
                    {modalDepartments.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Semester *</label>
                  <select
                    value={formData.semesterId}
                    onChange={(e) => {
                      const sid = e.target.value;
                      const nextSec = state.sections.find((sec) => sec.semesterId === sid);
                      const nextCourse = state.courses.find(
                        (c) =>
                          (!formData.programId || c.programId === formData.programId) &&
                          (!formData.departmentId || !c.departmentId || c.departmentId === formData.departmentId) &&
                          c.semesterId === sid
                      );
                      setFormData({
                        ...formData,
                        semesterId: sid,
                        sectionId: nextSec?.id || '',
                        courseId: nextCourse?.id || formData.courseId,
                      });
                    }}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200"
                  >
                    {modalSemesters.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Section *</label>
                  <select
                    value={formData.sectionId}
                    onChange={(e) => setFormData({ ...formData, sectionId: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200"
                  >
                    {modalSections.map((sec) => (
                      <option key={sec.id} value={sec.id}>
                        Section {sec.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Subject / Course *</label>
                <select
                  value={formData.courseId}
                  onChange={(e) => setFormData({ ...formData, courseId: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200"
                >
                  {effectiveModalCourses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.code} — {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Assigned Teacher *</label>
                <select
                  value={formData.teacherId}
                  onChange={(e) => setFormData({ ...formData, teacherId: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200"
                >
                  {effectiveModalTeachers.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name} ({t.designation})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Classroom / Hall Name</label>
                  <input
                    type="text"
                    value={formData.className}
                    onChange={(e) => setFormData({ ...formData, className: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Slot Type</label>
                  <select
                    value={formData.slotType}
                    onChange={(e) => setFormData({ ...formData, slotType: e.target.value as any })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200"
                  >
                    <option value="Theory">Theory Lecture</option>
                    <option value="Practical">Practical Lab</option>
                    <option value="Lab">Workshop</option>
                  </select>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3">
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
                  {editingSlot ? 'Save Changes' : 'Confirm Slot'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Slot Confirmation Modal */}
      <ConfirmModal
        isOpen={!!slotToDelete}
        title="Delete Timetable Period Slot"
        message={`Are you sure you want to remove the ${slotToDelete?.day} slot (${slotToDelete?.startTime} - ${slotToDelete?.endTime})? Any scheduled live class sessions for this slot will be cancelled.`}
        confirmLabel="Yes, Delete Slot"
        onConfirm={() => {
          if (slotToDelete) {
            deleteSlot(slotToDelete.id);
            setSlotToDelete(null);
          }
        }}
        onCancel={() => setSlotToDelete(null)}
      />
    </div>
  );
};
