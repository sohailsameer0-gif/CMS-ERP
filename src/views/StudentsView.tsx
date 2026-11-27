import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Award,
  Ban,
  Banknote,
  Building2,
  Calendar,
  Camera,
  CheckCircle2,
  Clock,
  Edit,
  Eye,
  FileText,
  GraduationCap,
  Link as LinkIcon,
  Loader2,
  Mail,
  MessageCircle,
  Phone,
  Plus,
  Printer,
  RotateCcw,
  Search,
  ShieldAlert,
  Sparkles,
  Trash2,
  Upload,
  UserMinus,
  UserPlus,
  Users,
  X,
  ZoomIn,
} from 'lucide-react';
import { useERP } from '../context/ERPContext';
import {
  calculateAttendanceSummary,
  escapeHtml,
  formatDate,
  formatDateTime,
  formatTime,
  openPrintDocument,
  waLink,
} from '../services/calculations';
import { isHttpImageUrl, uploadPortraitImage } from '../services/imageUpload';
import { Student } from '../types/erp';
import { ConfirmModal } from '../components/common/ConfirmModal';

type StudentsViewMode = 'list' | 'form' | 'detail';
type DetailTab = 'attendance' | 'fines' | 'history';

export const StudentsView: React.FC = () => {
  const {
    state,
    session,
    can,
    getScope,
    createStudent,
    updateStudent,
    deleteStudent,
    strikeOffStudent,
    reinstateStudent,
    cancelStudentAdmission,
  } = useERP();

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedProgram, setSelectedProgram] = useState('');
  const [selectedDepartment, setSelectedDepartment] = useState('');
  const [selectedStatus, setSelectedStatus] = useState('');

  // Full-page Navigation State (replaces popup form & adds website-like detail page)
  const [viewMode, setViewMode] = useState<StudentsViewMode>('list');
  const [editingStudent, setEditingStudent] = useState<Student | null>(null);
  const [detailStudentId, setDetailStudentId] = useState<string | null>(null);
  const [detailTab, setDetailTab] = useState<DetailTab>('attendance');
  const [sessionSavedStudents, setSessionSavedStudents] = useState<Student[]>([]);
  const [lastSavedNotice, setLastSavedNotice] = useState<string>('');
  const nameInputRef = useRef<HTMLInputElement | null>(null);

  // Disciplinary / Status Action Modals
  const [strikeModalStudent, setStrikeModalStudent] = useState<Student | null>(null);
  const [strikeReason, setStrikeReason] = useState('Continuous attendance shortage below mandatory 70% threshold.');
  const [cancelModalStudent, setCancelModalStudent] = useState<Student | null>(null);
  const [cancelReason, setCancelReason] = useState('Admission cancelled on formal application / college order.');
  const [reinstateModalStudent, setReinstateModalStudent] = useState<Student | null>(null);
  const [reinstateRemarks, setReinstateRemarks] = useState('Pardon granted by Chairman Directorate upon submitted undertaking.');
  const [studentToDelete, setStudentToDelete] = useState<Student | null>(null);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [enlargedPhoto, setEnlargedPhoto] = useState<{ url: string; name: string; adm: string } | null>(null);

  const scope = getScope();

  // Scoped programs and departments based on user credentials
  const allowedPrograms = scope.unrestricted
    ? state.programs
    : scope.programIds.length > 0
      ? state.programs.filter((p) => scope.programIds.includes(p.id))
      : state.programs;

  const allowedDepartments = scope.unrestricted
    ? state.departments
    : scope.departmentIds.length > 0
      ? state.departments.filter((d) => scope.departmentIds.includes(d.id))
      : scope.programIds.length > 0
        ? state.departments.filter((d) => scope.programIds.includes(d.programId))
        : state.departments;

  const buildEmptyFormData = (
    keepPlacement?: {
      programId: string;
      departmentId: string;
      currentSemesterId: string;
      currentSectionId: string;
      batch: string;
      session: string;
      admissionDate: string;
    }
  ) => {
    const initialProg = keepPlacement?.programId || allowedPrograms[0]?.id || state.programs[0]?.id || '';
    const initialDepts = allowedDepartments.filter((d) => d.programId === initialProg);
    const initialDept = keepPlacement?.departmentId || initialDepts[0]?.id || allowedDepartments[0]?.id || '';
    const initialSems = state.semesters.filter((s) => s.programId === initialProg);
    const initialSem = keepPlacement?.currentSemesterId || initialSems[0]?.id || state.semesters[0]?.id || '';
    const initialSecs = state.sections.filter((sec) => sec.semesterId === initialSem);
    const initialSec = keepPlacement?.currentSectionId || initialSecs[0]?.id || state.sections[0]?.id || '';

    return {
      name: '',
      fatherName: '',
      admissionNumber: '',
      registrationNumber: '',
      classNumber: '',
      studentMobile: '',
      fatherMobile: '',
      cnic: '',
      dob: '',
      email: '',
      programId: initialProg,
      departmentId: initialDept,
      currentSemesterId: initialSem,
      currentSectionId: initialSec,
      batch: keepPlacement?.batch || '2026-2030',
      session: keepPlacement?.session || state.settings.currentTerm || 'Spring',
      status: 'Active' as Student['status'],
      admissionDate: keepPlacement?.admissionDate || new Date().toISOString().slice(0, 10),
      photoDataUrl: '',
    };
  };

  // Form Fields
  const [formData, setFormData] = useState(() => buildEmptyFormData());
  const [formError, setFormError] = useState('');

  const populateFormFromStudent = (stu: Student) => {
    setEditingStudent(stu);
    setFormData({
      name: stu.name,
      fatherName: stu.fatherName,
      admissionNumber: stu.admissionNumber,
      registrationNumber: stu.registrationNumber || '',
      classNumber: stu.classNumber,
      studentMobile: stu.studentMobile,
      fatherMobile: stu.fatherMobile || '',
      cnic: stu.cnic,
      dob: stu.dob,
      email: stu.email,
      programId: stu.programId,
      departmentId: stu.departmentId,
      currentSemesterId: stu.currentSemesterId,
      currentSectionId: stu.currentSectionId,
      batch: stu.batch || '2026-2030',
      session: stu.session || 'Spring',
      status: stu.status,
      admissionDate: stu.admissionDate,
      photoDataUrl: stu.photoDataUrl || '',
    });
    setFormError('');
    setLastSavedNotice('');
  };

  // Sync URL hash (?id=..., ?mode=edit, ?action=new) for dedicated View/Edit window & browser Back support
  useEffect(() => {
    const syncFromHash = () => {
      const hash = window.location.hash || '#/app/students';
      const queryPart = hash.includes('?') ? hash.split('?')[1] : '';
      const params = new URLSearchParams(queryPart);
      const id = params.get('id');
      const mode = params.get('mode');
      const action = params.get('action');

      if (action === 'new') {
        setEditingStudent(null);
        setDetailStudentId(null);
        setFormError('');
        setViewMode('form');
        return;
      }

      if (id) {
        const stu = state.students.find((s) => s.id === id);
        if (stu) {
          const inDept =
            scope.unrestricted ||
            ((scope.departmentIds.length === 0 || scope.departmentIds.includes(stu.departmentId)) &&
              (scope.programIds.length === 0 || scope.programIds.includes(stu.programId)));
          if (inDept) {
            if (mode === 'edit' && can('students.update')) {
              populateFormFromStudent(stu);
              setDetailStudentId(stu.id);
              setViewMode('form');
            } else {
              setDetailStudentId(stu.id);
              setEditingStudent(null);
              setDetailTab('attendance');
              setViewMode('detail');
            }
            return;
          }
        }
      }

      setViewMode('list');
      setEditingStudent(null);
    };

    syncFromHash();
    window.addEventListener('hashchange', syncFromHash);
    return () => window.removeEventListener('hashchange', syncFromHash);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.students.length, session?.userId]);

  const scrollToPageTop = () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openCreatePage = () => {
    setEditingStudent(null);
    setDetailStudentId(null);
    setFormData(buildEmptyFormData());
    setFormError('');
    setLastSavedNotice('');
    setViewMode('form');
    if (window.location.hash !== '#/app/students?action=new') {
      window.location.hash = '#/app/students?action=new';
    }
    scrollToPageTop();
    setTimeout(() => nameInputRef.current?.focus(), 60);
  };

  const openEditPage = (stu: Student) => {
    populateFormFromStudent(stu);
    setDetailStudentId(stu.id);
    setViewMode('form');
    const targetHash = `#/app/students?id=${encodeURIComponent(stu.id)}&mode=edit`;
    if (window.location.hash !== targetHash) {
      window.location.hash = targetHash;
    }
    scrollToPageTop();
  };

  const openDetailPage = (stu: Student) => {
    setDetailStudentId(stu.id);
    setEditingStudent(null);
    setDetailTab('attendance');
    setViewMode('detail');
    const targetHash = `#/app/students?id=${encodeURIComponent(stu.id)}`;
    if (window.location.hash !== targetHash) {
      window.location.hash = targetHash;
    }
    scrollToPageTop();
  };

  const backToDirectory = () => {
    setViewMode('list');
    setEditingStudent(null);
    setDetailStudentId(null);
    setFormError('');
    setLastSavedNotice('');
    if (window.location.hash !== '#/app/students') {
      window.location.hash = '#/app/students';
    }
    scrollToPageTop();
  };

  const handleStudentPhotoFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setUploadingPhoto(true);
    setFormError('');
    try {
      const result = await uploadPortraitImage({
        file,
        category: 'students',
        recordId: editingStudent?.id || formData.admissionNumber || `stu_${Date.now()}`,
        collegeId: state.settings.collegeId,
      });
      setFormData((prev) => ({ ...prev, photoDataUrl: result.url }));
    } catch (err: any) {
      setFormError(err?.message || 'Failed to upload student photograph.');
    } finally {
      setUploadingPhoto(false);
    }
  };

  const saveStudentForm = (afterSave: 'add_next' | 'go_list' | 'go_detail') => {
    setFormError('');
    setLastSavedNotice('');

    if (!formData.photoDataUrl.trim()) {
      return setFormError(
        'Student photograph is mandatory. Please upload a clear front-facing face photo or paste an image URL before saving.'
      );
    }
    if (!formData.name.trim()) return setFormError('Student full name is required');
    if (!formData.fatherName.trim()) return setFormError("Father's name is required");
    if (!formData.admissionNumber.trim()) return setFormError('Admission number is required');
    const cleanCnic = formData.cnic.replace(/\D/g, '');
    if (!cleanCnic || cleanCnic.length !== 13) {
      return setFormError('Valid 13-digit Pakistani CNIC is required (e.g., 1730112345671)');
    }
    const cleanMobile = formData.studentMobile.replace(/\D/g, '');
    if (!cleanMobile || cleanMobile.length !== 11 || !cleanMobile.startsWith('03')) {
      return setFormError('Student mobile must be an 11-digit number starting with 03');
    }

    const email =
      formData.email.trim() ||
      `stu_${formData.admissionNumber.toLowerCase().replace(/[^a-z0-9]/g, '')}@gct.edu.pk`;

    const payload = {
      ...formData,
      name: formData.name.trim(),
      fatherName: formData.fatherName.trim(),
      admissionNumber: formData.admissionNumber.trim(),
      registrationNumber: formData.registrationNumber.trim(),
      classNumber: formData.classNumber.trim(),
      studentMobile: cleanMobile,
      fatherMobile: formData.fatherMobile.replace(/\D/g, ''),
      cnic: cleanCnic,
      dob: formData.dob || '2005-01-01',
      email,
      photoDataUrl: formData.photoDataUrl.trim(),
    };

    try {
      if (editingStudent) {
        updateStudent(editingStudent.id, payload);
        if (afterSave === 'go_detail') {
          const targetHash = `#/app/students?id=${encodeURIComponent(editingStudent.id)}`;
          setDetailStudentId(editingStudent.id);
          setDetailTab('attendance');
          setViewMode('detail');
          setEditingStudent(null);
          if (window.location.hash !== targetHash) {
            window.location.hash = targetHash;
          }
          scrollToPageTop();
        } else if (afterSave === 'go_list') {
          backToDirectory();
        } else {
          setLastSavedNotice(`Updated ${payload.name} (${payload.admissionNumber}) successfully.`);
        }
      } else {
        const created = createStudent(payload);
        setSessionSavedStudents((prev) => [created, ...prev]);

        if (afterSave === 'go_list') {
          backToDirectory();
        } else if (afterSave === 'go_detail') {
          const targetHash = `#/app/students?id=${encodeURIComponent(created.id)}`;
          setDetailStudentId(created.id);
          setDetailTab('attendance');
          setViewMode('detail');
          if (window.location.hash !== targetHash) {
            window.location.hash = targetHash;
          }
          scrollToPageTop();
        } else {
          // Clear personal fields for immediate next entry while preserving selected Program/Dept/Sem/Section
          setFormData(
            buildEmptyFormData({
              programId: formData.programId,
              departmentId: formData.departmentId,
              currentSemesterId: formData.currentSemesterId,
              currentSectionId: formData.currentSectionId,
              batch: formData.batch,
              session: formData.session,
              admissionDate: formData.admissionDate,
            })
          );
          setLastSavedNotice(
            `${created.name} (${created.admissionNumber}) has been saved! Form cleared and ready for the next student.`
          );
          setTimeout(() => nameInputRef.current?.focus(), 60);
        }
      }
    } catch (err: any) {
      setFormError(err.message || 'Operation failed');
    }
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    saveStudentForm(editingStudent ? 'go_detail' : 'add_next');
  };

  // Filter students strictly by user's department/program scope
  const hasScopedAccess =
    scope.unrestricted || scope.departmentIds.length > 0 || scope.programIds.length > 0;

  const filteredStudents = state.students.filter((s) => {
    if (!hasScopedAccess) return false;
    if (!scope.unrestricted) {
      if (scope.departmentIds.length > 0 && !scope.departmentIds.includes(s.departmentId)) return false;
      if (scope.programIds.length > 0 && !scope.programIds.includes(s.programId)) return false;
    }
    if (selectedProgram && s.programId !== selectedProgram) return false;
    if (selectedDepartment && s.departmentId !== selectedDepartment) return false;
    if (selectedStatus && s.status !== selectedStatus) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const haystack = `${s.name} ${s.fatherName} ${s.registrationNumber || ''} ${s.admissionNumber} ${s.cnic} ${s.studentMobile}`.toLowerCase();
      if (!haystack.includes(q)) return false;
    }
    return true;
  });

  if (session?.role === 'principal') {
    return (
      <div className="bg-white rounded-2xl p-10 border border-slate-200 text-center space-y-2 shadow-sm">
        <ShieldAlert className="mx-auto text-amber-500" size={32} />
        <h2 className="text-base font-black text-slate-800">Department-Only Module</h2>
        <p className="text-xs text-slate-500 max-w-md mx-auto">
          Student admissions and individual student directories are strictly managed inside each Department Portal by its Chairman / HOD and departmental staff.
        </p>
      </div>
    );
  }

  const handlePrintDirectory = () => {
    const rowsHtml = filteredStudents
      .map((stu, idx) => {
        const prog = state.programs.find((p) => p.id === stu.programId);
        const dept = state.departments.find((d) => d.id === stu.departmentId);
        const sem = state.semesters.find((s) => s.id === stu.currentSemesterId);
        const summary = calculateAttendanceSummary(stu.id, state);
        return `
          <tr>
            <td style="text-align:center;">${idx + 1}</td>
            <td class="mono"><strong>${escapeHtml(stu.admissionNumber)}</strong><br/><span style="font-size:10px;color:#64748b;">${escapeHtml(stu.registrationNumber || 'Pending (1st Sem)')}</span></td>
            <td><strong>${escapeHtml(stu.name)}</strong></td>
            <td>${escapeHtml(stu.fatherName)}</td>
            <td>${escapeHtml(prog?.code || '')} — ${escapeHtml(dept?.name || '')}</td>
            <td>${escapeHtml(sem?.name || '—')}</td>
            <td class="mono" style="text-align:center;">${summary.adjustedPercentage.toFixed(1)}%</td>
            <td class="mono">${escapeHtml(stu.studentMobile)}</td>
            <td>${escapeHtml(stu.status)}</td>
          </tr>
        `;
      })
      .join('');
    openPrintDocument(
      'Students & Admissions Directory',
      `<table><thead><tr><th style="text-align:center;">#</th><th>Adm / Reg #</th><th>Student Name</th><th>Father Name</th><th>Program &amp; Dept</th><th>Semester</th><th style="text-align:center;">Attendance</th><th>Mobile</th><th>Status</th></tr></thead><tbody>${rowsHtml || '<tr><td colspan="9" style="text-align:center;padding:18px;">No matching students found.</td></tr>'}</tbody></table>`,
      `Total Shown: ${filteredStudents.length} Students`
    );
  };

  const activeDetailStudent = detailStudentId
    ? state.students.find((s) => s.id === detailStudentId) || null
    : null;

  const handlePrintStudentDossier = (stu: Student) => {
    const prog = state.programs.find((p) => p.id === stu.programId);
    const dept = state.departments.find((d) => d.id === stu.departmentId);
    const sem = state.semesters.find((s) => s.id === stu.currentSemesterId);
    const sec = state.sections.find((s) => s.id === stu.currentSectionId);
    const summary = calculateAttendanceSummary(stu.id, state);
    const fineRate = state.settings.absenteeFinePerDay ?? 10;
    const stuFines = (state.fineRecords || []).filter((f) => f.studentId === stu.id);
    const paidFines = stuFines
      .filter((f) => f.status === 'Received')
      .reduce((acc, f) => acc + (f.totalAmount || 0), 0);
    const collectedIds = new Set<string>();
    stuFines.forEach((f) => (f.absentRecordIds || []).forEach((id) => collectedIds.add(id)));
    const pendingAbsents = state.attendanceRecords.filter(
      (r) => r.studentId === stu.id && r.status === 'absent' && !collectedIds.has(r.id)
    ).length;

    const portraitBlock = stu.photoDataUrl
      ? `<div style="display:flex;align-items:center;gap:16px;padding:12px;border:1px solid #cbd5e1;border-radius:8px;margin-bottom:14px;">
           <img src="${escapeHtml(stu.photoDataUrl)}" alt="${escapeHtml(stu.name)}" style="width:92px;height:106px;object-fit:cover;object-position:top;border-radius:8px;border:1px solid #94a3b8;" />
           <div>
             <div style="font-size:16px;font-weight:700;color:#0f172a;">${escapeHtml(stu.name)}</div>
             <div style="font-size:12px;color:#475569;margin-top:2px;">S/O ${escapeHtml(stu.fatherName)} · ${escapeHtml(prog?.code || '')} — ${escapeHtml(dept?.name || '')}</div>
             <div style="font-size:11px;color:#334155;margin-top:4px;">Adm #: ${escapeHtml(stu.admissionNumber)} · Roll #: ${escapeHtml(stu.classNumber || '—')}</div>
           </div>
         </div>`
      : '';

    const html = `
      ${portraitBlock}
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-bottom:16px;">
        <div style="padding:12px;border:1px solid #cbd5e1;border-radius:8px;">
          <h3 style="margin:0 0 8px 0;font-size:13px;">Personal &amp; Contact Information</h3>
          <p style="margin:4px 0;font-size:12px;"><strong>Student Name:</strong> ${escapeHtml(stu.name)}</p>
          <p style="margin:4px 0;font-size:12px;"><strong>Father's Name:</strong> ${escapeHtml(stu.fatherName)}</p>
          <p style="margin:4px 0;font-size:12px;"><strong>CNIC:</strong> ${escapeHtml(stu.cnic)}</p>
          <p style="margin:4px 0;font-size:12px;"><strong>Date of Birth:</strong> ${escapeHtml(formatDate(stu.dob))}</p>
          <p style="margin:4px 0;font-size:12px;"><strong>Student Mobile:</strong> ${escapeHtml(stu.studentMobile)}</p>
          <p style="margin:4px 0;font-size:12px;"><strong>Father Mobile:</strong> ${escapeHtml(stu.fatherMobile || '—')}</p>
          <p style="margin:4px 0;font-size:12px;"><strong>Portal Email:</strong> ${escapeHtml(stu.email)}</p>
        </div>
        <div style="padding:12px;border:1px solid #cbd5e1;border-radius:8px;">
          <h3 style="margin:0 0 8px 0;font-size:13px;">Academic &amp; Attendance Summary</h3>
          <p style="margin:4px 0;font-size:12px;"><strong>Admission #:</strong> ${escapeHtml(stu.admissionNumber)}</p>
          <p style="margin:4px 0;font-size:12px;"><strong>Registration #:</strong> ${escapeHtml(stu.registrationNumber || 'Pending (1st Sem)')}</p>
          <p style="margin:4px 0;font-size:12px;"><strong>Class Roll #:</strong> ${escapeHtml(stu.classNumber || '—')}</p>
          <p style="margin:4px 0;font-size:12px;"><strong>Program / Dept:</strong> ${escapeHtml(prog?.code || '')} — ${escapeHtml(dept?.name || '')}</p>
          <p style="margin:4px 0;font-size:12px;"><strong>Semester / Section:</strong> ${escapeHtml(sem?.name || '—')} (${escapeHtml(sec?.name || '—')})</p>
          <p style="margin:4px 0;font-size:12px;"><strong>Standing:</strong> ${escapeHtml(stu.status)} · <strong>Attendance:</strong> ${summary.adjustedPercentage.toFixed(1)}%</p>
          <p style="margin:4px 0;font-size:12px;"><strong>Absentee Fines:</strong> Rs. ${paidFines.toLocaleString()} Paid · Rs. ${(pendingAbsents * fineRate).toLocaleString()} Pending</p>
        </div>
      </div>
    `;
    openPrintDocument(
      `Student Profile Dossier — ${stu.name}`,
      html,
      `Adm # ${stu.admissionNumber} · Admitted ${formatDate(stu.admissionDate)}`
    );
  };

  return (
    <div className="space-y-6">
      {/* ============================================================== */}
      {/* FULL-PAGE VIEW 1: ADMIT NEW STUDENT / EDIT ENROLLED STUDENT    */}
      {/* ============================================================== */}
      {viewMode === 'form' && (
        <div className="space-y-5">
          {/* Top Full-Page Navigation Bar */}
          <div className="bg-white rounded-2xl p-5 shadow-sm border border-slate-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={backToDirectory}
                className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs flex items-center gap-1.5 transition-colors shrink-0"
              >
                <ArrowLeft size={15} />
                <span>Back to Students</span>
              </button>
              <div>
                <div className="text-[11px] font-semibold text-indigo-600 uppercase tracking-wider">
                  Students Directory / {editingStudent ? 'Edit Enrolled Student' : 'New Admission Form'}
                </div>
                <h1 className="text-lg sm:text-xl font-black text-slate-800 tracking-tight font-sans">
                  {editingStudent
                    ? `Edit Student Profile — ${editingStudent.name}`
                    : 'Student Admission Window'}
                </h1>
              </div>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              {!editingStudent && (
                <span className="px-3 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-[11px] font-bold flex items-center gap-1.5">
                  <Sparkles size={13} />
                  Auto-clears on save for rapid entry
                </span>
              )}
              {editingStudent && (
                <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 text-xs font-bold">
                  <button
                    type="button"
                    onClick={() => openDetailPage(editingStudent)}
                    className="px-3 py-1.5 rounded-lg text-slate-600 hover:text-slate-900 flex items-center gap-1.5"
                  >
                    <Eye size={13} />
                    <span>View Profile</span>
                  </button>
                  <button
                    type="button"
                    className="px-3 py-1.5 rounded-lg bg-white text-indigo-700 shadow-xs flex items-center gap-1.5"
                  >
                    <Edit size={13} />
                    <span>Edit Record</span>
                  </button>
                </div>
              )}
            </div>
          </div>

          {lastSavedNotice && (
            <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-900 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
              <div className="flex items-center gap-2.5 text-xs font-bold">
                <CheckCircle2 size={18} className="text-emerald-600 shrink-0" />
                <span>{lastSavedNotice}</span>
              </div>
              {sessionSavedStudents[0] && (
                <button
                  type="button"
                  onClick={() => openDetailPage(sessionSavedStudents[0])}
                  className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold flex items-center gap-1 self-start sm:self-auto"
                >
                  <Eye size={13} />
                  <span>Open {sessionSavedStudents[0].name} Detail</span>
                </button>
              )}
            </div>
          )}

          {formError && (
            <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold flex items-center gap-2">
              <AlertCircle size={16} className="shrink-0" />
              <span>{formError}</span>
            </div>
          )}

          {/* Full-Page Admission / Edit Form */}
          <form onSubmit={handleFormSubmit} className="space-y-5 text-xs">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {/* Card 1: Personal & Contact Details */}
              <div className="bg-white rounded-2xl p-6 shadow-sm border border-slate-200/80 space-y-4">
                <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                  <div>
                    <h2 className="text-sm font-black text-slate-800">
                      1. Personal & Contact Information
                    </h2>
                    <p className="text-[11px] text-slate-500">
                      Student identity, CNIC, and family mobile numbers
                    </p>
                  </div>
                  <UserPlus size={18} className="text-indigo-600" />
                </div>

                {/* Mandatory Student Portrait Photo Uploader */}
                <div className={`p-4 rounded-2xl border-2 flex flex-col sm:flex-row items-center sm:items-start gap-4 ${formData.photoDataUrl ? 'bg-slate-50 border-slate-200' : 'bg-amber-50/60 border-amber-300'}`}>
                  <div className="relative w-32 h-36 rounded-2xl overflow-hidden bg-white border border-slate-200 shadow-xs flex items-center justify-center shrink-0">
                    {uploadingPhoto ? (
                      <div className="flex flex-col items-center gap-1.5 text-indigo-600">
                        <Loader2 size={24} className="animate-spin" />
                        <span className="text-[10px] font-bold">Uploading...</span>
                      </div>
                    ) : formData.photoDataUrl ? (
                      <>
                        <img
                          src={formData.photoDataUrl}
                          alt={formData.name || 'Student Portrait'}
                          className="w-full h-full object-cover object-top"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setEnlargedPhoto({
                              url: formData.photoDataUrl,
                              name: formData.name || 'Student Portrait Preview',
                              adm: formData.admissionNumber || 'New Admission',
                            })
                          }
                          className="absolute bottom-1.5 right-1.5 p-1.5 rounded-lg bg-slate-900/75 text-white hover:bg-slate-900 transition-colors"
                          title="Inspect full-size portrait"
                        >
                          <ZoomIn size={13} />
                        </button>
                      </>
                    ) : (
                      <div className="text-center px-2 space-y-1">
                        <Camera size={26} className="mx-auto text-amber-500" />
                        <div className="text-[10px] font-bold text-amber-800">Photo Required *</div>
                      </div>
                    )}
                  </div>

                  <div className="flex-1 w-full space-y-2.5 text-center sm:text-left">
                    <div>
                      <div className="flex items-center justify-center sm:justify-start gap-2 flex-wrap">
                        <span className="font-black text-slate-800 text-xs">
                          Student Face Photograph * (Mandatory)
                        </span>
                        {formData.photoDataUrl ? (
                          <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 text-[10px] font-bold">
                            {isHttpImageUrl(formData.photoDataUrl) ? 'Cloud URL Ready' : 'Portrait Attached'}
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-700 text-[10px] font-bold">
                            Required Before Saving
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        Upload a clear front-facing portrait so the student&apos;s face is easily identifiable in attendance &amp; enrollment records. Saved as a compact storage URL.
                      </p>
                    </div>

                    <div className="flex items-center justify-center sm:justify-start gap-2 flex-wrap">
                      <label className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-[11px] cursor-pointer inline-flex items-center gap-1.5 shadow-xs transition-colors">
                        <Upload size={13} />
                        <span>{uploadingPhoto ? 'Uploading...' : formData.photoDataUrl ? 'Replace Photo' : 'Upload Student Photo *'}</span>
                        <input
                          type="file"
                          accept="image/*"
                          onChange={handleStudentPhotoFile}
                          disabled={uploadingPhoto}
                          className="hidden"
                        />
                      </label>
                      {formData.photoDataUrl && (
                        <button
                          type="button"
                          onClick={() => setFormData({ ...formData, photoDataUrl: '' })}
                          className="px-3 py-2 rounded-xl bg-white border border-rose-200 hover:bg-rose-50 text-rose-700 font-bold text-[11px]"
                        >
                          Remove
                        </button>
                      )}
                    </div>

                    <div className="relative">
                      <LinkIcon size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                      <input
                        type="text"
                        placeholder="Or paste direct photo URL (https://...)"
                        value={
                          isHttpImageUrl(formData.photoDataUrl)
                            ? formData.photoDataUrl
                            : formData.photoDataUrl
                            ? '[Compact portrait ready]'
                            : ''
                        }
                        onChange={(e) => setFormData({ ...formData, photoDataUrl: e.target.value })}
                        className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-white border border-slate-200 text-[11px] font-mono text-slate-700 focus:border-indigo-500 focus:outline-hidden"
                      />
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Full Student Name *</label>
                    <input
                      ref={nameInputRef}
                      type="text"
                      required
                      placeholder="e.g., Muhammad Bilal"
                      value={formData.name}
                      onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 focus:bg-white focus:border-indigo-500 focus:outline-hidden"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Father's Name *</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g., Tariq Mahmood"
                      value={formData.fatherName}
                      onChange={(e) => setFormData({ ...formData, fatherName: e.target.value })}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 focus:bg-white focus:border-indigo-500 focus:outline-hidden"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      Pakistani CNIC (13 digits) *
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="e.g., 1730112345671"
                      maxLength={15}
                      value={formData.cnic}
                      onChange={(e) => setFormData({ ...formData, cnic: e.target.value })}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 focus:bg-white focus:border-indigo-500 focus:outline-hidden font-mono"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Date of Birth</label>
                    <input
                      type="date"
                      value={formData.dob}
                      onChange={(e) => setFormData({ ...formData, dob: e.target.value })}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 focus:bg-white focus:border-indigo-500 focus:outline-hidden"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      Student Mobile (03xxxxxxxxx) *
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="e.g., 03001234567"
                      maxLength={11}
                      value={formData.studentMobile}
                      onChange={(e) => setFormData({ ...formData, studentMobile: e.target.value })}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 focus:bg-white focus:border-indigo-500 focus:outline-hidden font-mono"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      Father / Guardian Mobile
                    </label>
                    <input
                      type="text"
                      placeholder="e.g., 03007654321"
                      maxLength={11}
                      value={formData.fatherMobile}
                      onChange={(e) => setFormData({ ...formData, fatherMobile: e.target.value })}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 focus:bg-white focus:border-indigo-500 focus:outline-hidden font-mono"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block font-bold text-slate-700 mb-1">
                      Email Address <span className="font-normal text-slate-400">(Optional — auto-generated if blank)</span>
                    </label>
                    <input
                      type="email"
                      placeholder="student@gct.edu.pk"
                      value={formData.email}
                      onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 focus:bg-white focus:border-indigo-500 focus:outline-hidden"
                    />
                  </div>
                </div>
              </div>

              {/* Card 2: Academic Enrollment & Placement */}
              <div className="bg-white rounded-2xl p-6 shadow-sm border border-slate-200/80 space-y-4">
                <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                  <div>
                    <h2 className="text-sm font-black text-slate-800">
                      2. Academic Enrollment & Placement
                    </h2>
                    <p className="text-[11px] text-slate-500">
                      Program, department, semester & official numbers
                    </p>
                  </div>
                  <GraduationCap size={18} className="text-indigo-600" />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Admission Number *</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g., GCT-ADM-2026-01"
                      value={formData.admissionNumber}
                      onChange={(e) => setFormData({ ...formData, admissionNumber: e.target.value })}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 focus:bg-white focus:border-indigo-500 focus:outline-hidden font-mono"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Class Roll Number</label>
                    <input
                      type="text"
                      placeholder="e.g., MECH-26-01"
                      value={formData.classNumber}
                      onChange={(e) => setFormData({ ...formData, classNumber: e.target.value })}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 focus:bg-white focus:border-indigo-500 focus:outline-hidden font-mono"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block font-bold text-slate-700 mb-1">
                      Registration Number <span className="font-normal text-slate-400">(Optional)</span>
                    </label>
                    <input
                      type="text"
                      placeholder="Optional for 1st Sem (assigned after 4–5 months)"
                      value={formData.registrationNumber}
                      onChange={(e) =>
                        setFormData({ ...formData, registrationNumber: e.target.value })
                      }
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 focus:bg-white focus:border-indigo-500 focus:outline-hidden font-mono"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Academic Program *</label>
                    <select
                      value={formData.programId}
                      onChange={(e) => {
                        const pid = e.target.value;
                        const relatedDepts = allowedDepartments.filter((d) => d.programId === pid);
                        const relatedSems = state.semesters.filter((s) => s.programId === pid);
                        const firstSem = relatedSems[0]?.id || '';
                        const relatedSecs = state.sections.filter((sec) => sec.semesterId === firstSem);
                        setFormData({
                          ...formData,
                          programId: pid,
                          departmentId: relatedDepts[0]?.id || '',
                          currentSemesterId: firstSem,
                          currentSectionId: relatedSecs[0]?.id || '',
                        });
                      }}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 focus:bg-white focus:outline-hidden"
                    >
                      {allowedPrograms.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.code} — {p.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      Department / Technology *
                    </label>
                    <select
                      value={formData.departmentId}
                      onChange={(e) => setFormData({ ...formData, departmentId: e.target.value })}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 focus:bg-white focus:outline-hidden"
                    >
                      {allowedDepartments
                        .filter((d) => d.programId === formData.programId)
                        .map((d) => (
                          <option key={d.id} value={d.id}>
                            {d.name}
                          </option>
                        ))}
                    </select>
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Semester *</label>
                    <select
                      value={formData.currentSemesterId}
                      onChange={(e) => {
                        const sid = e.target.value;
                        const relatedSecs = state.sections.filter((sec) => sec.semesterId === sid);
                        setFormData({
                          ...formData,
                          currentSemesterId: sid,
                          currentSectionId: relatedSecs[0]?.id || '',
                        });
                      }}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 focus:bg-white focus:outline-hidden"
                    >
                      {state.semesters
                        .filter((s) => s.programId === formData.programId)
                        .map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name}
                          </option>
                        ))}
                    </select>
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Section</label>
                    <select
                      value={formData.currentSectionId}
                      onChange={(e) =>
                        setFormData({ ...formData, currentSectionId: e.target.value })
                      }
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 focus:bg-white focus:outline-hidden"
                    >
                      {state.sections
                        .filter((sec) => sec.semesterId === formData.currentSemesterId)
                        .map((sec) => (
                          <option key={sec.id} value={sec.id}>
                            Section {sec.name}
                          </option>
                        ))}
                    </select>
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Batch</label>
                    <input
                      type="text"
                      placeholder="e.g., 2026-2030"
                      value={formData.batch}
                      onChange={(e) => setFormData({ ...formData, batch: e.target.value })}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 focus:bg-white focus:outline-hidden"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Admission Date</label>
                    <input
                      type="date"
                      value={formData.admissionDate}
                      onChange={(e) => setFormData({ ...formData, admissionDate: e.target.value })}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 focus:bg-white focus:outline-hidden"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Status</label>
                    <select
                      value={formData.status}
                      onChange={(e) =>
                        setFormData({ ...formData, status: e.target.value as Student['status'] })
                      }
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 focus:bg-white focus:outline-hidden"
                    >
                      <option value="Active">Active Standing</option>
                      <option value="StruckOff">Struck Off (خارج شدہ - Shortage / Disciplinary)</option>
                      <option value="Cancelled">Admission Cancelled (منسوخ)</option>
                      <option value="Suspended">Suspended</option>
                      <option value="Graduated">Graduated</option>
                      <option value="Left">Left / Migrated</option>
                    </select>
                  </div>
                </div>
              </div>
            </div>

            {/* Bottom Form Action Bar */}
            <div className="bg-white rounded-2xl p-5 shadow-sm border border-slate-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={backToDirectory}
                  className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 font-bold text-slate-700 transition-colors"
                >
                  Back to Directory
                </button>
                {!editingStudent && (
                  <button
                    type="button"
                    onClick={() => {
                      setFormData(buildEmptyFormData());
                      setFormError('');
                      setLastSavedNotice('');
                      nameInputRef.current?.focus();
                    }}
                    className="px-4 py-2.5 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 font-bold text-slate-600 transition-colors"
                  >
                    Clear All Fields
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2.5 flex-wrap">
                {editingStudent ? (
                  <>
                    <button
                      type="button"
                      onClick={() => saveStudentForm('go_list')}
                      className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-900 font-bold text-white transition-colors"
                    >
                      Save &amp; Back to List
                    </button>
                    <button
                      type="submit"
                      className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 font-bold text-white shadow-md shadow-indigo-600/20"
                    >
                      Save &amp; View Profile
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => saveStudentForm('go_list')}
                      className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-900 font-bold text-white transition-colors"
                    >
                      Save &amp; Back to List
                    </button>
                    <button
                      type="submit"
                      className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-indigo-600 to-indigo-700 hover:from-indigo-700 hover:to-indigo-800 font-bold text-white shadow-md shadow-indigo-600/20 flex items-center gap-2"
                    >
                      <CheckCircle2 size={15} />
                      <span>Save Student &amp; Add Next</span>
                    </button>
                  </>
                )}
              </div>
            </div>
          </form>

          {/* Recently Saved Students in This Session */}
          {!editingStudent && sessionSavedStudents.length > 0 && (
            <div className="bg-white rounded-2xl p-5 shadow-sm border border-slate-200/80 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-black uppercase tracking-wider text-slate-600">
                  Saved in This Session ({sessionSavedStudents.length})
                </h3>
                <span className="text-[11px] text-slate-400">
                  Click any student to open their full detail window
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {sessionSavedStudents.map((stu) => {
                  const dept = state.departments.find((d) => d.id === stu.departmentId);
                  return (
                    <div
                      key={stu.id}
                      className="p-3 rounded-xl bg-slate-50 border border-slate-200/70 flex items-center justify-between gap-2"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-10 h-10 rounded-xl overflow-hidden bg-indigo-100 border border-slate-200 flex items-center justify-center font-bold text-indigo-700 shrink-0">
                          {stu.photoDataUrl ? (
                            <img src={stu.photoDataUrl} alt={stu.name} className="w-full h-full object-cover object-top" />
                          ) : (
                            stu.name.charAt(0).toUpperCase()
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-slate-800 truncate">{stu.name}</div>
                          <div className="text-[11px] text-slate-500 font-mono truncate">
                            {stu.admissionNumber} · {dept?.code || ''}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => openDetailPage(stu)}
                          className="px-2.5 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-bold text-[11px]"
                        >
                          View
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditPage(stu)}
                          className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 font-bold text-[11px]"
                        >
                          Edit
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ============================================================== */}
      {/* FULL-PAGE VIEW 2: STUDENT FULL DETAIL PROFILE WINDOW           */}
      {/* ============================================================== */}
      {viewMode === 'detail' && activeDetailStudent && (() => {
        const stu = activeDetailStudent;
        const prog = state.programs.find((p) => p.id === stu.programId);
        const dept = state.departments.find((d) => d.id === stu.departmentId);
        const sem = state.semesters.find((s) => s.id === stu.currentSemesterId);
        const sec = state.sections.find((s) => s.id === stu.currentSectionId);
        const summary = calculateAttendanceSummary(stu.id, state);
        const fineRate = state.settings.absenteeFinePerDay ?? 10;

        const stuAttendance = state.attendanceRecords
          .filter((r) => r.studentId === stu.id)
          .sort((a, b) => (b.date + (b.markedAt || '')).localeCompare(a.date + (a.markedAt || '')));

        const stuFines = (state.fineRecords || [])
          .filter((f) => f.studentId === stu.id)
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

        const collectedAbsentIds = new Set<string>();
        stuFines.forEach((f) => (f.absentRecordIds || []).forEach((id) => collectedAbsentIds.add(id)));
        const uncollectedAbsences = stuAttendance.filter(
          (r) => r.status === 'absent' && !collectedAbsentIds.has(r.id)
        );
        const paidFineTotal = stuFines
          .filter((f) => f.status === 'Received')
          .reduce((sum, f) => sum + (f.totalAmount || 0), 0);
        const pendingFineTotal = uncollectedAbsences.length * fineRate;

        const stuLeaves = state.leaveApplications
          .filter((l) => l.studentId === stu.id)
          .sort((a, b) => b.submittedAt.localeCompare(a.submittedAt));

        const stuWarnings = state.warnings
          .filter((w) => w.studentId === stu.id)
          .sort((a, b) => b.issuedAt.localeCompare(a.issuedAt));

        const stuExits = state.exitRecords
          .filter((e) => e.studentId === stu.id)
          .sort((a, b) => b.date.localeCompare(a.date));

        const stuPromotions = (state.promotions || [])
          .filter((p) => p.studentId === stu.id)
          .sort((a, b) => b.promotedAt.localeCompare(a.promotedAt));

        const linkedParents = state.parentLinks
          .filter((l) => l.studentId === stu.id)
          .map((l) => ({
            link: l,
            parent: state.parents.find((p) => p.id === l.parentId),
          }));

        const stuWa = waLink(
          stu.studentMobile,
          `Hello ${stu.name}, official communication from ${state.settings.collegeName}.`
        );
        const fatherWa = stu.fatherMobile
          ? waLink(
              stu.fatherMobile,
              `Respected ${stu.fatherName}, update regarding ${stu.name} (${stu.admissionNumber}).`
            )
          : null;

        return (
          <div className="space-y-6">
            {/* Sticky Website-Style Detail Top Bar */}
            <div className="bg-white rounded-2xl p-4 sm:p-5 shadow-sm border border-slate-200/80 flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={backToDirectory}
                  className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs flex items-center gap-1.5 transition-colors shrink-0"
                >
                  <ArrowLeft size={15} />
                  <span>Back to Directory</span>
                </button>
                <div className="min-w-0">
                  <div className="text-[11px] font-semibold text-indigo-600 uppercase tracking-wider truncate">
                    Students Directory / {stu.admissionNumber}
                  </div>
                  <h1 className="text-lg font-black text-slate-800 truncate">{stu.name}</h1>
                </div>
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                {can('students.update') && (
                  <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 text-xs font-bold">
                    <button
                      type="button"
                      className="px-3 py-1.5 rounded-lg bg-white text-indigo-700 shadow-xs flex items-center gap-1.5"
                    >
                      <Eye size={13} />
                      <span>View Profile</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditPage(stu)}
                      className="px-3 py-1.5 rounded-lg text-slate-600 hover:text-slate-900 flex items-center gap-1.5"
                    >
                      <Edit size={13} />
                      <span>Edit Record</span>
                    </button>
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => handlePrintStudentDossier(stu)}
                  className="px-3.5 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 font-bold text-xs flex items-center gap-1.5"
                >
                  <Printer size={14} />
                  <span>Print / PDF Dossier</span>
                </button>
                {['principal', 'chairman', 'sysadmin', 'hod'].includes(session?.role || '') && (
                  <>
                    {stu.status === 'Active' ? (
                      <button
                        type="button"
                        onClick={() => {
                          setStrikeModalStudent(stu);
                          setStrikeReason('Continuous attendance shortage below mandatory 70% threshold.');
                        }}
                        className="px-3 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-bold text-xs flex items-center gap-1.5"
                      >
                        <UserMinus size={14} />
                        <span>Strike Off</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setReinstateModalStudent(stu);
                          setReinstateRemarks('Restored to active rolls upon Chairman clearance.');
                        }}
                        className="px-3 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 font-bold text-xs flex items-center gap-1.5"
                      >
                        <RotateCcw size={14} />
                        <span>Reinstate</span>
                      </button>
                    )}
                  </>
                )}
              </div>
            </div>

            {/* Missing Photo Warning Banner for Legacy Records */}
            {!stu.photoDataUrl && can('students.update') && (
              <div className="p-4 rounded-2xl bg-amber-50 border border-amber-300 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 text-xs text-amber-900 font-bold">
                  <Camera size={18} className="text-amber-600 shrink-0" />
                  <span>
                    This enrolled student does not have a mandatory portrait photograph yet. Please upload a clear face photo.
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => openEditPage(stu)}
                  className="px-3.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs shrink-0 self-start sm:self-auto"
                >
                  Upload Mandatory Photo
                </button>
              </div>
            )}

            {/* Hero Profile Banner */}
            <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 rounded-2xl p-6 text-white shadow-xl border border-indigo-900/40">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-5">
                <div className="flex flex-col sm:flex-row items-start sm:items-center gap-5">
                  <div className="relative w-28 h-32 sm:w-32 sm:h-36 rounded-2xl bg-gradient-to-br from-indigo-500 to-cyan-500 border-2 border-white/25 flex items-center justify-center font-black text-3xl shadow-xl overflow-hidden shrink-0">
                    {stu.photoDataUrl ? (
                      <>
                        <img
                          src={stu.photoDataUrl}
                          alt={stu.name}
                          onClick={() =>
                            setEnlargedPhoto({
                              url: stu.photoDataUrl!,
                              name: stu.name,
                              adm: stu.admissionNumber,
                            })
                          }
                          className="w-full h-full object-cover object-top cursor-pointer"
                          title="Click to enlarge portrait"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setEnlargedPhoto({
                              url: stu.photoDataUrl!,
                              name: stu.name,
                              adm: stu.admissionNumber,
                            })
                          }
                          className="absolute bottom-1.5 right-1.5 p-1.5 rounded-lg bg-slate-950/75 hover:bg-slate-950 text-white transition-colors"
                          title="Enlarge Face Portrait"
                        >
                          <ZoomIn size={14} />
                        </button>
                      </>
                    ) : (
                      <div className="flex flex-col items-center justify-center text-white/90 gap-1">
                        <span>{stu.name.charAt(0).toUpperCase()}</span>
                        <span className="text-[10px] font-semibold uppercase tracking-wider opacity-80">
                          No Photo
                        </span>
                      </div>
                    )}
                  </div>
                  <div>
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <h2 className="text-xl sm:text-2xl font-black tracking-tight">{stu.name}</h2>
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[11px] font-black ${
                          stu.status === 'Active'
                            ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/40'
                            : stu.status === 'StruckOff'
                            ? 'bg-rose-500/20 text-rose-300 border border-rose-400/40'
                            : 'bg-slate-700 text-slate-200 border border-slate-500/40'
                        }`}
                      >
                        {stu.status}
                      </span>
                    </div>
                    <p className="text-xs text-indigo-200 mt-1">
                      S/O {stu.fatherName} · {prog?.code || 'Program'} — {dept?.name || 'Department'}
                    </p>
                    <div className="flex items-center gap-3 flex-wrap mt-2 text-[11px] font-mono text-slate-300">
                      <span>Adm #: {stu.admissionNumber}</span>
                      <span>·</span>
                      <span>Reg #: {stu.registrationNumber || 'Pending (1st Sem)'}</span>
                      <span>·</span>
                      <span>Roll #: {stu.classNumber || '—'}</span>
                    </div>
                  </div>
                </div>

                <div className="bg-white/10 rounded-xl p-3.5 text-xs space-y-1 backdrop-blur-xs shrink-0">
                  <div className="text-indigo-200 font-semibold">Current Academic Placement</div>
                  <div className="font-bold text-white">
                    {sem ? sem.name : 'Semester —'} · {sec ? `Section ${sec.name}` : 'Section —'}
                  </div>
                  <div className="text-[11px] text-slate-300">
                    Batch {stu.batch || '—'} · Admitted {formatDate(stu.admissionDate)}
                  </div>
                </div>
              </div>
            </div>

            {/* 4 Key Standing Metrics */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-xs">
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Attendance Standing
                </div>
                <div
                  className={`text-2xl font-black mt-1 tabular-nums ${
                    summary.isShortage ? 'text-rose-600' : 'text-emerald-600'
                  }`}
                >
                  {summary.adjustedPercentage.toFixed(1)}%
                </div>
                <div className="text-[11px] text-slate-500 mt-1">
                  P: {summary.present} · L: {summary.late} · A: {summary.absent} · Leave: {summary.leave}
                </div>
              </div>

              <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-xs">
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Absentee Fines (Rs. {fineRate}/day)
                </div>
                <div className="text-2xl font-black mt-1 text-slate-800 tabular-nums">
                  Rs. {pendingFineTotal.toLocaleString()}
                </div>
                <div className="text-[11px] text-slate-500 mt-1 tabular-nums">
                  Pending ({uncollectedAbsences.length} days) · Rs. {paidFineTotal.toLocaleString()} Paid
                </div>
              </div>

              <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-xs">
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Leaves &amp; Warnings
                </div>
                <div className="text-2xl font-black mt-1 text-slate-800 tabular-nums">
                  {stuLeaves.length} / {stuWarnings.length}
                </div>
                <div className="text-[11px] text-slate-500 mt-1">
                  {stuLeaves.length} Leave Apps · {stuWarnings.length} Formal Warnings
                </div>
              </div>

              <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-xs">
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Gate &amp; Class Exits
                </div>
                <div className="text-2xl font-black mt-1 text-slate-800 tabular-nums">
                  {stuExits.length}
                </div>
                <div className="text-[11px] text-slate-500 mt-1">
                  {stuExits.filter((e) => e.isEarlyOut).length} Early-out with reason logged
                </div>
              </div>
            </div>

            {/* Personal, Family & Portal Credentials Cards */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
              <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-xs space-y-3 text-xs">
                <h3 className="text-sm font-black text-slate-800 border-b border-slate-100 pb-2">
                  Identity &amp; Contact Details
                </h3>
                <div className="space-y-2">
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-500">CNIC</span>
                    <span className="font-mono font-bold text-slate-800">{stu.cnic}</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-500">Date of Birth</span>
                    <span className="font-semibold text-slate-800">{formatDate(stu.dob)}</span>
                  </div>
                  <div className="flex justify-between gap-2 items-center">
                    <span className="text-slate-500">Student Mobile</span>
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold text-slate-800">{stu.studentMobile}</span>
                      {stuWa && (
                        <a
                          href={stuWa}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-emerald-600 hover:text-emerald-700"
                          title="Message on WhatsApp"
                        >
                          <MessageCircle size={14} />
                        </a>
                      )}
                    </div>
                  </div>
                  <div className="flex justify-between gap-2 items-center">
                    <span className="text-slate-500">Father Mobile</span>
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold text-slate-800">
                        {stu.fatherMobile || '—'}
                      </span>
                      {fatherWa && (
                        <a
                          href={fatherWa}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-emerald-600 hover:text-emerald-700"
                          title="Message Father on WhatsApp"
                        >
                          <MessageCircle size={14} />
                        </a>
                      )}
                    </div>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-500">Portal Email</span>
                    <span className="font-mono text-slate-700 truncate max-w-[200px]">{stu.email}</span>
                  </div>
                </div>

                {linkedParents.length > 0 && (
                  <div className="pt-3 border-t border-slate-100 space-y-1.5">
                    <div className="text-[11px] font-bold text-slate-500 uppercase">
                      Linked Parent Accounts
                    </div>
                    {linkedParents.map(({ link, parent }) => (
                      <div
                        key={link.id}
                        className="p-2 rounded-lg bg-slate-50 border border-slate-200/60 flex items-center justify-between"
                      >
                        <div>
                          <div className="font-bold text-slate-800">
                            {parent?.name || 'Parent'} ({link.relation})
                          </div>
                          <div className="text-[10px] text-slate-500 font-mono">
                            {parent?.mobile || parent?.email || ''}
                          </div>
                        </div>
                        <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 text-[10px] font-bold">
                          {link.verified ? 'Verified' : 'Pending'}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Right 2 Columns: Tabbed Academic Logs */}
              <div className="lg:col-span-2 bg-white rounded-2xl p-5 border border-slate-200/80 shadow-xs space-y-4">
                <div className="flex items-center gap-2 border-b border-slate-100 pb-3 flex-wrap">
                  <button
                    type="button"
                    onClick={() => setDetailTab('attendance')}
                    className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-colors ${
                      detailTab === 'attendance'
                        ? 'bg-indigo-600 text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    Attendance &amp; Punch IN/OUT ({stuAttendance.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setDetailTab('fines')}
                    className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-colors ${
                      detailTab === 'fines'
                        ? 'bg-indigo-600 text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    Absentee Fines ({stuFines.length + (uncollectedAbsences.length > 0 ? 1 : 0)})
                  </button>
                  <button
                    type="button"
                    onClick={() => setDetailTab('history')}
                    className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-colors ${
                      detailTab === 'history'
                        ? 'bg-indigo-600 text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    Leaves, Warnings &amp; Exits ({stuLeaves.length + stuWarnings.length + stuExits.length})
                  </button>
                </div>

                {detailTab === 'attendance' && (
                  <div className="overflow-x-auto max-h-[420px]">
                    {stuAttendance.length === 0 ? (
                      <div className="py-10 text-center text-slate-400 text-xs">
                        No attendance logs recorded for this student yet.
                      </div>
                    ) : (
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="border-b border-slate-200 text-[11px] font-bold uppercase text-slate-500">
                            <th className="py-2 pr-3">Date</th>
                            <th className="py-2 px-3">Course</th>
                            <th className="py-2 px-3">Punch IN</th>
                            <th className="py-2 px-3">Punch OUT</th>
                            <th className="py-2 pl-3 text-right">Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {stuAttendance.slice(0, 40).map((rec) => {
                            const course = state.courses.find((c) => c.id === rec.courseId);
                            return (
                              <tr key={rec.id} className="hover:bg-slate-50/70">
                                <td className="py-2.5 pr-3 font-mono text-slate-700">
                                  {formatDate(rec.date)}
                                </td>
                                <td className="py-2.5 px-3 font-semibold text-slate-800">
                                  {course ? `${course.code} — ${course.name}` : 'Class Session'}
                                  {rec.isEarlyOut && rec.earlyOutReason && (
                                    <div className="text-[10px] text-amber-700 font-medium mt-0.5">
                                      Early OUT: {rec.earlyOutReason}
                                    </div>
                                  )}
                                </td>
                                <td className="py-2.5 px-3 font-mono text-slate-600">
                                  {rec.arrivalTime ? formatTime(rec.arrivalTime) : '—'}
                                  {rec.lateMinutes > 0 && (
                                    <span className="ml-1 text-[10px] text-amber-600 font-bold">
                                      (+{rec.lateMinutes}m)
                                    </span>
                                  )}
                                </td>
                                <td className="py-2.5 px-3 font-mono text-slate-600">
                                  {rec.exitTime ? formatTime(rec.exitTime) : '—'}
                                </td>
                                <td className="py-2.5 pl-3 text-right">
                                  <span
                                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                                      rec.status === 'present'
                                        ? 'bg-emerald-100 text-emerald-700'
                                        : rec.status === 'late'
                                        ? 'bg-amber-100 text-amber-700'
                                        : rec.status === 'approved_leave'
                                        ? 'bg-sky-100 text-sky-700'
                                        : 'bg-rose-100 text-rose-700'
                                    }`}
                                  >
                                    {rec.status.replace('_', ' ')}
                                  </span>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    )}
                  </div>
                )}

                {detailTab === 'fines' && (
                  <div className="space-y-3 text-xs">
                    {uncollectedAbsences.length > 0 && (
                      <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 flex items-center justify-between gap-3">
                        <div>
                          <div className="font-bold text-rose-900">
                            Uncollected Absentee Fines ({uncollectedAbsences.length} absent day
                            {uncollectedAbsences.length > 1 ? 's' : ''})
                          </div>
                          <div className="text-[11px] text-rose-700 mt-0.5">
                            Dates: {uncollectedAbsences.slice(0, 6).map((r) => formatDate(r.date)).join(', ')}
                            {uncollectedAbsences.length > 6 ? '...' : ''}
                          </div>
                        </div>
                        <div className="text-right font-black text-rose-700 text-sm tabular-nums shrink-0">
                          Rs. {pendingFineTotal.toLocaleString()}
                        </div>
                      </div>
                    )}

                    {stuFines.length === 0 && uncollectedAbsences.length === 0 ? (
                      <div className="py-10 text-center text-slate-400">
                        No absentee fine records for this student.
                      </div>
                    ) : (
                      stuFines.map((fr) => (
                        <div
                          key={fr.id}
                          className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                        >
                          <div>
                            <div className="font-bold text-slate-800">
                              {fr.absenteeDates.length} Absentee Day(s) · Teacher: {fr.teacherName}
                            </div>
                            <div className="text-[11px] text-slate-500">
                              Received by: {fr.receivedByName || '—'} (
                              {fr.receivedByDesignation || '—'}) · {formatDate(fr.receivedDate)}
                            </div>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <span className="font-black text-slate-800 tabular-nums">
                              Rs. {fr.totalAmount.toLocaleString()}
                            </span>
                            <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 text-[10px] font-bold">
                              {fr.status}
                            </span>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                )}

                {detailTab === 'history' && (
                  <div className="space-y-4 text-xs max-h-[420px] overflow-y-auto">
                    <div>
                      <h4 className="font-bold text-slate-700 mb-2">Leave Applications ({stuLeaves.length})</h4>
                      {stuLeaves.length === 0 ? (
                        <p className="text-slate-400 text-[11px]">No leave applications.</p>
                      ) : (
                        <div className="space-y-2">
                          {stuLeaves.map((lv) => (
                            <div
                              key={lv.id}
                              className="p-3 rounded-xl bg-slate-50 border border-slate-200/70 flex items-center justify-between gap-2"
                            >
                              <div>
                                <div className="font-bold text-slate-800">
                                  {lv.leaveType} ({lv.days} day{lv.days > 1 ? 's' : ''})
                                </div>
                                <div className="text-[11px] text-slate-500">
                                  {formatDate(lv.startDate)} – {formatDate(lv.endDate)} · {lv.reason}
                                </div>
                              </div>
                              <span className="px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-700 text-[10px] font-bold uppercase shrink-0">
                                {lv.status.replace('_', ' ')}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    <div>
                      <h4 className="font-bold text-slate-700 mb-2">Formal Warnings ({stuWarnings.length})</h4>
                      {stuWarnings.length === 0 ? (
                        <p className="text-slate-400 text-[11px]">No disciplinary or shortage warnings.</p>
                      ) : (
                        <div className="space-y-2">
                          {stuWarnings.map((w) => (
                            <div
                              key={w.id}
                              className="p-3 rounded-xl bg-rose-50/70 border border-rose-200/70"
                            >
                              <div className="font-bold text-rose-800">
                                {w.severity} · {formatDate(w.issuedAt)}
                              </div>
                              <div className="text-[11px] text-rose-700 mt-0.5">{w.reason}</div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {stuPromotions.length > 0 && (
                      <div>
                        <h4 className="font-bold text-slate-700 mb-2">
                          Semester Promotions ({stuPromotions.length})
                        </h4>
                        <div className="space-y-2">
                          {stuPromotions.map((pr) => {
                            const fromS = state.semesters.find((s) => s.id === pr.fromSemesterId);
                            const toS = state.semesters.find((s) => s.id === pr.toSemesterId);
                            return (
                              <div
                                key={pr.id}
                                className="p-3 rounded-xl bg-emerald-50/60 border border-emerald-200/70"
                              >
                                <div className="font-bold text-emerald-900">
                                  {fromS?.name || 'Prev'} → {toS?.name || 'Next'} ({formatDate(pr.promotedAt)})
                                </div>
                                {pr.remarks && (
                                  <div className="text-[11px] text-emerald-700">{pr.remarks}</div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        );
      })()}

      {/* ============================================================== */}
      {/* FULL-PAGE VIEW 3: STUDENTS & ADMISSIONS DIRECTORY LIST         */}
      {/* ============================================================== */}
      {viewMode === 'list' && (
        <>
          {/* Top Header */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h1 className="text-xl font-bold text-slate-800 tracking-tight font-sans">
                Department Students Directory
              </h1>
              <p className="text-xs text-slate-500">
                Showing {filteredStudents.length} department student(s){allowedDepartments.length === 1 ? ` · Scoped strictly to ${allowedDepartments[0].name}` : ''} · Click any student row to open View/Edit Window
              </p>
            </div>

            <div className="flex items-center gap-2 self-start sm:self-auto">
              <button
                type="button"
                onClick={handlePrintDirectory}
                className="px-3.5 py-2.5 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 font-bold text-xs flex items-center gap-2 transition-colors whitespace-nowrap shrink-0"
              >
                <Printer size={15} />
                <span>Print / PDF List</span>
              </button>
              {can('students.create') && (
                <button
                  onClick={openCreatePage}
                  className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-indigo-600 to-indigo-700 hover:from-indigo-700 hover:to-indigo-800 text-white font-bold text-xs shadow-md shadow-indigo-600/20 flex items-center gap-2 transition-all whitespace-nowrap shrink-0"
                >
                  <Plus size={16} />
                  <span>Admit New Student</span>
                </button>
              )}
            </div>
          </div>

      {/* Filter Toolbar */}
      <div className="bg-white p-4 rounded-2xl shadow-sm border border-slate-200/80 flex flex-col md:flex-row gap-3">
        <div className="flex-1 relative">
          <Search size={16} className="absolute left-3.5 top-3 text-slate-400" />
          <input
            type="text"
            placeholder="Search by name, roll#, CNIC, mobile..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-4 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-800 focus:bg-white focus:border-indigo-500 focus:outline-hidden transition-all"
          />
        </div>

        <select
          value={selectedProgram}
          onChange={(e) => {
            setSelectedProgram(e.target.value);
            setSelectedDepartment('');
          }}
          className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-700 focus:bg-white focus:outline-hidden"
        >
          <option value="">All Scoped Programs</option>
          {allowedPrograms.map((p) => (
            <option key={p.id} value={p.id}>
              {p.code} — {p.name}
            </option>
          ))}
        </select>

        <select
          value={selectedDepartment}
          onChange={(e) => setSelectedDepartment(e.target.value)}
          className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-700 focus:bg-white focus:outline-hidden"
        >
          <option value="">All Scoped Departments</option>
          {allowedDepartments
            .filter((d) => !selectedProgram || d.programId === selectedProgram)
            .map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
        </select>

        <select
          value={selectedStatus}
          onChange={(e) => setSelectedStatus(e.target.value)}
          className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-700 focus:bg-white focus:outline-hidden"
        >
          <option value="">All Statuses</option>
          <option value="Active">Active Standing</option>
          <option value="StruckOff">Struck Off (خارج شدہ)</option>
          <option value="Cancelled">Admission Cancelled (منسوخ)</option>
          <option value="Suspended">Suspended</option>
          <option value="Graduated">Graduated</option>
          <option value="Left">Left / Migrated</option>
        </select>
      </div>

      {/* Students Data Table */}
      <div className="bg-white rounded-2xl shadow-sm border border-slate-200/80 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50/80 border-b border-slate-200/80 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                <th className="py-3.5 px-4">Adm # / Reg #</th>
                <th className="py-3.5 px-4">Student Name</th>
                <th className="py-3.5 px-4">Program & Dept</th>
                <th className="py-3.5 px-4">Semester</th>
                <th className="py-3.5 px-4">Attendance %</th>
                <th className="py-3.5 px-4">Contact</th>
                <th className="py-3.5 px-4">Status</th>
                <th className="py-3.5 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {filteredStudents.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-400">
                    No students match your filter criteria.
                  </td>
                </tr>
              ) : (
                filteredStudents.map((stu) => {
                  const program = state.programs.find((p) => p.id === stu.programId);
                  const department = state.departments.find((d) => d.id === stu.departmentId);
                  const semester = state.semesters.find((s) => s.id === stu.currentSemesterId);
                  const section = state.sections.find((s) => s.id === stu.currentSectionId);
                  const summary = calculateAttendanceSummary(stu.id, state);

                  const waChatLink = waLink(
                    stu.studentMobile,
                    `Hello ${stu.name}, this is an official message from Government College of Technology Peshawar regarding your academic standing.`
                  );

                  return (
                    <tr
                      key={stu.id}
                      onClick={() => openDetailPage(stu)}
                      className="hover:bg-indigo-50/40 transition-colors cursor-pointer"
                    >
                      <td className="py-3 px-4 font-mono">
                        <span className="font-bold text-indigo-700 hover:underline">
                          {stu.admissionNumber}
                        </span>
                        <div className="text-[10px] text-slate-500">
                          {stu.registrationNumber ? stu.registrationNumber : 'Pending (1st Sem)'}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-3">
                          <div className="w-11 h-11 rounded-xl overflow-hidden bg-slate-100 border border-slate-200 flex items-center justify-center font-bold text-indigo-700 shrink-0 shadow-xs">
                            {stu.photoDataUrl ? (
                              <img
                                src={stu.photoDataUrl}
                                alt={stu.name}
                                className="w-full h-full object-cover object-top"
                              />
                            ) : (
                              <span className="text-sm">{stu.name.charAt(0).toUpperCase()}</span>
                            )}
                          </div>
                          <div className="min-w-0">
                            <div className="font-bold text-slate-800 flex items-center gap-1.5">
                              <span className="truncate">{stu.name}</span>
                              {!stu.photoDataUrl && (
                                <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[9px] font-bold shrink-0">
                                  No Photo
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-slate-500">S/O {stu.fatherName}</div>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-700">{program?.code}</div>
                        <div className="text-[11px] text-slate-500 truncate max-w-[150px]">
                          {department?.name}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <span className="font-semibold text-slate-700">{semester ? `Sem ${semester.number}` : '—'}</span>
                        <span className="text-[10px] text-slate-400 ml-1">({section ? `Sec ${section.name}` : ''})</span>
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`font-black text-xs px-2 py-0.5 rounded-md ${
                            summary.isShortage
                              ? 'bg-rose-100 text-rose-700'
                              : 'bg-emerald-100 text-emerald-700'
                          }`}
                        >
                          {summary.adjustedPercentage.toFixed(1)}%
                        </span>
                        {summary.isShortage && (
                          <div className="text-[10px] font-bold text-rose-500 mt-0.5">Shortage!</div>
                        )}
                      </td>
                      <td className="py-3 px-4 font-mono text-slate-600" onClick={(e) => e.stopPropagation()}>
                        <div>{stu.studentMobile}</div>
                        {waChatLink && (
                          <a
                            href={waChatLink}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-600 hover:text-emerald-700 mt-0.5"
                          >
                            <MessageCircle size={11} /> WhatsApp
                          </a>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[10px] font-black inline-flex items-center gap-1 ${
                            stu.status === 'Active'
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : stu.status === 'StruckOff'
                              ? 'bg-rose-100 text-rose-800 border border-rose-300 animate-pulse'
                              : stu.status === 'Cancelled'
                              ? 'bg-slate-200 text-slate-800 border border-slate-300'
                              : 'bg-amber-50 text-amber-700 border border-amber-200'
                          }`}
                        >
                          {stu.status === 'StruckOff' && <AlertCircle size={10} />}
                          {stu.status === 'Cancelled' && <Ban size={10} />}
                          {stu.status === 'Active'
                            ? 'Active'
                            : stu.status === 'StruckOff'
                            ? 'Struck Off (خارج)'
                            : stu.status === 'Cancelled'
                            ? 'Cancelled (منسوخ)'
                            : stu.status}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right" onClick={(e) => e.stopPropagation()}>
                        <div className="flex items-center justify-end gap-1.5">
                          {/* Strike Off / Reinstate Quick Action */}
                          {['chairman', 'sysadmin', 'hod'].includes(session?.role || '') && (
                            <>
                              {stu.status === 'Active' ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setStrikeModalStudent(stu);
                                    setStrikeReason('Continuous attendance shortage below mandatory 70% threshold.');
                                  }}
                                  className="px-2 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold text-[11px] border border-rose-200 flex items-center gap-1 transition-colors"
                                  title="Strike Off Student from Rolls"
                                >
                                  <UserMinus size={13} />
                                  <span>Strike Off</span>
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setReinstateModalStudent(stu);
                                    setReinstateRemarks('Restored to active rolls upon Chairman clearance.');
                                  }}
                                  className="px-2 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 font-bold text-[11px] border border-emerald-200 flex items-center gap-1 transition-colors"
                                  title="Reinstate Student to Active Standing"
                                >
                                  <RotateCcw size={13} />
                                  <span>Reinstate</span>
                                </button>
                              )}

                              {stu.status !== 'Cancelled' && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setCancelModalStudent(stu);
                                    setCancelReason('Admission cancelled on formal application / college order.');
                                  }}
                                  className="p-1.5 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition-colors"
                                  title="Cancel Admission"
                                >
                                  <Ban size={14} />
                                </button>
                              )}
                            </>
                          )}

                          <button
                            type="button"
                            onClick={() => openDetailPage(stu)}
                            className="px-2 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-bold text-[11px] border border-indigo-200 flex items-center gap-1 transition-colors"
                            title="Open View / Edit Student Window"
                          >
                            <Eye size={13} />
                            <span>View / Edit</span>
                          </button>

                          {can('students.delete') && (
                            <button
                              onClick={() => setStudentToDelete(stu)}
                              className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50 transition-colors"
                              title="Delete Student"
                            >
                              <Trash2 size={15} />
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
        </>
      )}

      {/* ============================================================== */}
      {/* 2. STRIKE OFF STUDENT MODAL                                   */}
      {/* ============================================================== */}
      {strikeModalStudent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-2xl border border-rose-200 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-rose-100">
              <div className="flex items-center gap-2.5 text-rose-700 font-black text-base">
                <div className="p-2 rounded-xl bg-rose-100 text-rose-700">
                  <UserMinus size={20} />
                </div>
                <span>Strike Off Student from College Rolls</span>
              </div>
              <button
                type="button"
                onClick={() => setStrikeModalStudent(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-4 rounded-2xl bg-rose-50/70 border border-rose-200 text-xs text-rose-950 space-y-1.5">
              <div className="font-bold">Student: {strikeModalStudent.name}</div>
              <div className="font-mono text-rose-800">
                Admission: {strikeModalStudent.admissionNumber} · Roll: {strikeModalStudent.classNumber}
              </div>
              <p className="text-[11px] text-rose-700">
                Striking off removes the student from active college rolls and immediately dispatches an urgent formal notice to both the student and their parent portal with an audio alert.
              </p>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Official Reason / Board Order:
              </label>
              <textarea
                rows={3}
                required
                value={strikeReason}
                onChange={(e) => setStrikeReason(e.target.value)}
                className="w-full p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs font-medium text-slate-900 focus:bg-white focus:border-rose-500 focus:outline-none"
                placeholder="e.g., Continuous attendance shortage (<70%) or disciplinary order..."
              />
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setStrikeModalStudent(null)}
                className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  strikeOffStudent(strikeModalStudent.id, strikeReason);
                  setStrikeModalStudent(null);
                }}
                className="px-5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs shadow-md shadow-rose-600/20 flex items-center gap-1.5"
              >
                <UserMinus size={15} />
                <span>Confirm Strike Off & Notify Parent</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* 3. CANCEL ADMISSION MODAL                                     */}
      {/* ============================================================== */}
      {cancelModalStudent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-2xl border border-slate-300 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2.5 text-slate-900 font-black text-base">
                <div className="p-2 rounded-xl bg-slate-100 text-slate-800">
                  <Ban size={20} />
                </div>
                <span>Cancel Student Admission</span>
              </div>
              <button
                type="button"
                onClick={() => setCancelModalStudent(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-4 rounded-2xl bg-slate-100 border border-slate-200 text-xs text-slate-900 space-y-1">
              <div className="font-bold">Student: {cancelModalStudent.name}</div>
              <div className="font-mono text-slate-600">
                Admission: {cancelModalStudent.admissionNumber} · Roll: {cancelModalStudent.classNumber}
              </div>
              <p className="text-[11px] text-slate-500">
                Cancelling admission officially voids the student seat at GCT Peshawar and alerts both student and parent portals.
              </p>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Cancellation Reason / Order Details:
              </label>
              <textarea
                rows={3}
                required
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                className="w-full p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs font-medium text-slate-900 focus:bg-white focus:border-slate-800 focus:outline-none"
                placeholder="e.g. Student self-request, dual admission detected, or migration..."
              />
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setCancelModalStudent(null)}
                className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  cancelStudentAdmission(cancelModalStudent.id, cancelReason);
                  setCancelModalStudent(null);
                }}
                className="px-5 py-2 rounded-xl bg-slate-900 hover:bg-black text-white font-bold text-xs shadow-md shadow-black/20 flex items-center gap-1.5"
              >
                <Ban size={15} />
                <span>Confirm Admission Cancellation</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* 4. REINSTATE STUDENT MODAL                                    */}
      {/* ============================================================== */}
      {reinstateModalStudent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-2xl border border-emerald-200 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-emerald-100">
              <div className="flex items-center gap-2.5 text-emerald-800 font-black text-base">
                <div className="p-2 rounded-xl bg-emerald-100 text-emerald-700">
                  <RotateCcw size={20} />
                </div>
                <span>Reinstate Student to Active Standing</span>
              </div>
              <button
                type="button"
                onClick={() => setReinstateModalStudent(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-4 rounded-2xl bg-emerald-50/70 border border-emerald-200 text-xs text-emerald-950 space-y-1">
              <div className="font-bold">Student: {reinstateModalStudent.name}</div>
              <div className="font-mono text-emerald-800">
                Current Status: {reinstateModalStudent.status} · Roll: {reinstateModalStudent.classNumber}
              </div>
              <p className="text-[11px] text-emerald-700">
                Reinstating restores the student to Active rolls, permitting QR attendance scans and examination entry.
              </p>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Restoration Remarks / Chairman Clearance:
              </label>
              <textarea
                rows={3}
                required
                value={reinstateRemarks}
                onChange={(e) => setReinstateRemarks(e.target.value)}
                className="w-full p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs font-medium text-slate-900 focus:bg-white focus:border-emerald-500 focus:outline-none"
                placeholder="e.g. Fine deposited, undertaking signed, or medical grounds accepted..."
              />
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setReinstateModalStudent(null)}
                className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  reinstateStudent(reinstateModalStudent.id, reinstateRemarks);
                  setReinstateModalStudent(null);
                }}
                className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-md shadow-emerald-600/20 flex items-center gap-1.5"
              >
                <RotateCcw size={15} />
                <span>Confirm Reinstatement & Notify</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Student Confirmation Modal */}
      <ConfirmModal
        isOpen={!!studentToDelete}
        title="Permanently Delete Student Record"
        message={`Are you sure you want to permanently delete student ${studentToDelete?.name} (${studentToDelete?.admissionNumber})? All attendance history, warning logs, and portal credentials will be removed.`}
        confirmLabel="Yes, Delete Student"
        onConfirm={() => {
          if (studentToDelete) {
            const deletedId = studentToDelete.id;
            deleteStudent(deletedId);
            setStudentToDelete(null);
            if (detailStudentId === deletedId) {
              backToDirectory();
            }
          }
        }}
        onCancel={() => setStudentToDelete(null)}
      />

      {/* Enlarged Full-Face Portrait Modal */}
      {enlargedPhoto && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-xs"
          onClick={() => setEnlargedPhoto(null)}
        >
          <div
            className="bg-white rounded-3xl max-w-md w-full overflow-hidden shadow-2xl border border-slate-200"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h3 className="font-bold text-slate-900 text-sm">{enlargedPhoto.name}</h3>
                <p className="text-[11px] text-slate-500 font-mono">{enlargedPhoto.adm}</p>
              </div>
              <button
                type="button"
                onClick={() => setEnlargedPhoto(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
              >
                <X size={18} />
              </button>
            </div>
            <div className="p-5 bg-slate-50 flex items-center justify-center">
              <img
                src={enlargedPhoto.url}
                alt={enlargedPhoto.name}
                className="max-h-[70vh] w-auto rounded-2xl object-contain border border-slate-200 shadow-md"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
