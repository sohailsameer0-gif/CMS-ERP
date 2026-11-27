import React, { useMemo, useState } from 'react';
import {
  Banknote,
  CheckCircle2,
  Clock,
  Download,
  Edit,
  Printer,
  Receipt,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { useERP } from '../context/ERPContext';
import {
  escapeHtml,
  formatDate,
  getUserDesignation,
  openPrintDocument,
  todayIso,
} from '../services/calculations';
import { FineRecord } from '../types/erp';
import { ConfirmModal } from '../components/common/ConfirmModal';

interface UnifiedFineRow {
  rowKey: string;
  kind: 'pending' | 'received';
  studentId: string;
  studentName: string;
  admissionNumber: string;
  classNumber: string;
  fatherName: string;
  semesterId: string;
  semesterName: string;
  programId: string;
  departmentId: string;
  absenteeDates: string[];
  absentRecordIds: string[];
  teacherId: string;
  teacherName: string;
  ratePerAbsentee: number;
  totalAmount: number;
  status: 'Pending' | 'Received';
  receivedByName: string;
  receivedByDesignation: string;
  receivedDate: string;
  remarks: string;
  fineRecord?: FineRecord;
}

export const FinesView: React.FC = () => {
  const {
    state,
    session,
    getScope,
    collectAbsenteeFine,
    updateFineRecord,
    deleteFineRecord,
    addToast,
  } = useERP();

  const [tab, setTab] = useState<'all' | 'pending' | 'received'>('all');
  const [search, setSearch] = useState('');
  const [filterSemester, setFilterSemester] = useState('');
  const [filterTeacher, setFilterTeacher] = useState('');

  // Collect Fine Modal State
  const [collectingRow, setCollectingRow] = useState<UnifiedFineRow | null>(null);
  const [collectDate, setCollectDate] = useState(todayIso());
  const [collectAmount, setCollectAmount] = useState<number>(10);
  const [collectRemarks, setCollectRemarks] = useState('');

  // Edit Fine Receipt Modal State
  const [editingFine, setEditingFine] = useState<FineRecord | null>(null);
  const [editDate, setEditDate] = useState('');
  const [editAmount, setEditAmount] = useState<number>(10);
  const [editRemarks, setEditRemarks] = useState('');

  // Delete Confirmation Modal State
  const [fineToDelete, setFineToDelete] = useState<FineRecord | null>(null);

  if (!session) return null;

  const scope = getScope();
  const fineRate = state.settings.absenteeFinePerDay ?? 10;
  const role = session.role;

  // Access tier definitions
  const hasFullAccess = [
    'principal',
    'sysadmin',
    'chairman',
    'hod',
    'deputy_chairman',
    'deputy_hod',
    'assistant',
    'clerk',
    'accountant_morning',
    'accountant_2nd_shift',
    'hostel_accountant',
    'superintendent',
  ].includes(role);
  const isTeacherReview = role === 'teacher';
  const isStudent = role === 'student';
  const isParent = role === 'parent';

  const parentLink = isParent
    ? state.parentLinks.find((l) => l.parentId === session.linkedId && l.verified)
    : null;
  const effectiveStudentId = isStudent
    ? session.linkedId ||
      state.students.find((s) => s.email.toLowerCase() === session.email.toLowerCase())?.id ||
      null
    : isParent
      ? parentLink?.studentId || state.students[0]?.id || null
      : null;

  const teacherLinkedId =
    isTeacherReview
      ? session.linkedId ||
        state.teachers.find((t) => t.email.toLowerCase() === session.email.toLowerCase())?.id ||
        session.userId
      : null;

  const currentUserDesignation = getUserDesignation(session, state);

  // Build unified ledger rows: pending uncollected absentee groups + recorded FineRecords
  const allRows: UnifiedFineRow[] = useMemo(() => {
    const collectedRecordIds = new Set<string>();
    (state.fineRecords || []).forEach((fr) => {
      (fr.absentRecordIds || []).forEach((id) => collectedRecordIds.add(id));
    });

    // Group uncollected absent attendanceRecords by studentId + teacherId + semesterId
    const pendingGroups = new Map<
      string,
      {
        studentId: string;
        teacherId: string;
        semesterId: string;
        dates: string[];
        recordIds: string[];
      }
    >();

    state.attendanceRecords.forEach((rec) => {
      if (rec.status !== 'absent') return;
      if (collectedRecordIds.has(rec.id)) return;
      const stu = state.students.find((s) => s.id === rec.studentId);
      if (!stu) return;
      const semId = rec.semesterId || stu.currentSemesterId || '';
      const tId = rec.teacherId || 'unassigned';
      const key = `${rec.studentId}__${tId}__${semId}`;
      const existing = pendingGroups.get(key);
      if (existing) {
        if (!existing.dates.includes(rec.date)) {
          existing.dates.push(rec.date);
        }
        existing.recordIds.push(rec.id);
      } else {
        pendingGroups.set(key, {
          studentId: rec.studentId,
          teacherId: tId,
          semesterId: semId,
          dates: [rec.date],
          recordIds: [rec.id],
        });
      }
    });

    const pendingRows: UnifiedFineRow[] = [];
    pendingGroups.forEach((grp, key) => {
      const stu = state.students.find((s) => s.id === grp.studentId);
      if (!stu) return;
      const sem = state.semesters.find((s) => s.id === grp.semesterId);
      const tch = state.teachers.find((t) => t.id === grp.teacherId);
      const sortedDates = [...grp.dates].sort();
      const amount = grp.recordIds.length * fineRate;

      pendingRows.push({
        rowKey: `pending_${key}`,
        kind: 'pending',
        studentId: stu.id,
        studentName: stu.name,
        admissionNumber: stu.admissionNumber,
        classNumber: stu.classNumber,
        fatherName: stu.fatherName,
        semesterId: grp.semesterId,
        semesterName: sem?.name || `Sem ${sem?.number || '1'}`,
        programId: stu.programId,
        departmentId: stu.departmentId,
        absenteeDates: sortedDates,
        absentRecordIds: grp.recordIds,
        teacherId: grp.teacherId,
        teacherName: tch?.name || 'Class Teacher',
        ratePerAbsentee: fineRate,
        totalAmount: amount,
        status: 'Pending',
        receivedByName: 'Pending Collection',
        receivedByDesignation: '',
        receivedDate: '',
        remarks: `${grp.recordIds.length} absentee(s) × Rs. ${fineRate}`,
      });
    });

    const receivedRows: UnifiedFineRow[] = (state.fineRecords || []).map((fr) => {
      const stu = state.students.find((s) => s.id === fr.studentId);
      const sem = state.semesters.find((s) => s.id === (fr.semesterId || stu?.currentSemesterId));
      const tch = state.teachers.find((t) => t.id === fr.teacherId);

      return {
        rowKey: fr.id,
        kind: fr.status === 'Pending' ? 'pending' : 'received',
        studentId: fr.studentId,
        studentName: stu?.name || 'Student',
        admissionNumber: stu?.admissionNumber || '',
        classNumber: stu?.classNumber || '',
        fatherName: stu?.fatherName || '—',
        semesterId: fr.semesterId || stu?.currentSemesterId || '',
        semesterName: sem?.name || '—',
        programId: fr.programId || stu?.programId || '',
        departmentId: fr.departmentId || stu?.departmentId || '',
        absenteeDates: fr.absenteeDates || [],
        absentRecordIds: fr.absentRecordIds || [],
        teacherId: fr.teacherId,
        teacherName: fr.teacherName || tch?.name || 'Class Teacher',
        ratePerAbsentee: fr.ratePerAbsentee || fineRate,
        totalAmount: fr.totalAmount,
        status: fr.status,
        receivedByName: fr.receivedByName || 'Pending Collection',
        receivedByDesignation: fr.receivedByDesignation || '',
        receivedDate: fr.receivedDate || '',
        remarks: fr.remarks || '',
        fineRecord: fr,
      };
    });

    return [...pendingRows, ...receivedRows];
  }, [state.attendanceRecords, state.fineRecords, state.students, state.semesters, state.teachers, fineRate]);

  // Role-based scoping
  const roleScopedRows = useMemo(() => {
    return allRows.filter((row) => {
      if (isStudent || isParent) {
        return effectiveStudentId ? row.studentId === effectiveStudentId : false;
      }
      if (isTeacherReview) {
        return row.teacherId === teacherLinkedId;
      }
      if (!scope.unrestricted) {
        if (scope.programIds.length > 0 && row.programId && !scope.programIds.includes(row.programId)) {
          return false;
        }
        if (
          scope.departmentIds.length > 0 &&
          row.departmentId &&
          !scope.departmentIds.includes(row.departmentId)
        ) {
          return false;
        }
      }
      return true;
    });
  }, [allRows, isStudent, isParent, effectiveStudentId, isTeacherReview, teacherLinkedId, scope]);

  // Apply UI filters
  const filteredRows = useMemo(() => {
    return roleScopedRows.filter((row) => {
      if (tab === 'pending' && row.status !== 'Pending') return false;
      if (tab === 'received' && row.status !== 'Received') return false;
      if (filterSemester && row.semesterId !== filterSemester) return false;
      if (filterTeacher && row.teacherId !== filterTeacher) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        const hay = `${row.studentName} ${row.fatherName} ${row.admissionNumber} ${row.classNumber} ${row.teacherName} ${row.receivedByName} ${row.absenteeDates.join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [roleScopedRows, tab, filterSemester, filterTeacher, search]);

  // Summary metrics
  const totalPendingAmount = roleScopedRows
    .filter((r) => r.status === 'Pending')
    .reduce((sum, r) => sum + r.totalAmount, 0);
  const totalCollectedAmount = roleScopedRows
    .filter((r) => r.status === 'Received')
    .reduce((sum, r) => sum + r.totalAmount, 0);
  const totalAbsenteeCount = roleScopedRows.reduce(
    (sum, r) => sum + Math.max(r.absentRecordIds.length, r.absenteeDates.length),
    0
  );

  const openCollectModal = (row: UnifiedFineRow) => {
    setCollectingRow(row);
    setCollectDate(todayIso());
    setCollectAmount(row.totalAmount);
    setCollectRemarks(`Absentee fine (${row.absentRecordIds.length || row.absenteeDates.length} day(s) × Rs. ${fineRate})`);
  };

  const handleConfirmCollection = (e: React.FormEvent) => {
    e.preventDefault();
    if (!collectingRow) return;
    try {
      collectAbsenteeFine({
        studentId: collectingRow.studentId,
        teacherId: collectingRow.teacherId,
        teacherName: collectingRow.teacherName,
        semesterId: collectingRow.semesterId,
        absenteeDates: collectingRow.absenteeDates,
        absentRecordIds: collectingRow.absentRecordIds,
        totalAmount: Number(collectAmount),
        receivedDate: collectDate,
        remarks: collectRemarks,
      });
      setCollectingRow(null);
    } catch (err: any) {
      addToast(err?.message || 'Failed to record fine collection', 'error');
    }
  };

  const openEditModal = (fr: FineRecord) => {
    setEditingFine(fr);
    setEditDate(fr.receivedDate || todayIso());
    setEditAmount(fr.totalAmount);
    setEditRemarks(fr.remarks || '');
  };

  const handleConfirmEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingFine) return;
    updateFineRecord(editingFine.id, {
      receivedDate: editDate,
      totalAmount: Number(editAmount),
      remarks: editRemarks,
    });
    setEditingFine(null);
  };

  const handlePrintSummary = () => {
    const rowsHtml = filteredRows
      .map(
        (r, idx) => `
      <tr>
        <td style="text-align:center;">${idx + 1}</td>
        <td><strong>${escapeHtml(r.studentName)}</strong><br/><span class="mono" style="font-size:10px;color:#64748b;">${escapeHtml(r.classNumber || r.admissionNumber)}</span></td>
        <td>${escapeHtml(r.fatherName)}</td>
        <td>${escapeHtml(r.semesterName)}</td>
        <td>${r.absenteeDates.map((d) => escapeHtml(formatDate(d))).join(', ')} <span style="color:#475569;">(${r.absentRecordIds.length || r.absenteeDates.length})</span></td>
        <td>${escapeHtml(r.teacherName)}</td>
        <td>${
          r.status === 'Received'
            ? `<strong>${escapeHtml(r.receivedByName)}</strong><br/><span style="font-size:10px;color:#475569;">${escapeHtml(r.receivedByDesignation)}</span>`
            : '<span class="badge-warn">Pending Collection</span>'
        }</td>
        <td class="mono" style="text-align:right;font-weight:700;">Rs. ${r.totalAmount}</td>
        <td class="mono">${r.receivedDate ? escapeHtml(formatDate(r.receivedDate)) : '—'}</td>
        <td class="${r.status === 'Received' ? 'badge-ok' : 'badge-warn'}">${escapeHtml(r.status)}</td>
      </tr>
    `
      )
      .join('');

    const html = `
      <div style="margin-bottom:14px;font-size:12px;color:#334155;display:flex;justify-content:space-between;flex-wrap:wrap;gap:8px;">
        <div><strong>Fine Rate:</strong> Rs. ${fineRate} per absentee</div>
        <div><strong>Pending Dues:</strong> Rs. ${totalPendingAmount} &nbsp;|&nbsp; <strong>Collected Total:</strong> Rs. ${totalCollectedAmount}</div>
      </div>
      <table>
        <thead>
          <tr>
            <th style="text-align:center;">Sr. No</th>
            <th>Student Name</th>
            <th>Father Name</th>
            <th>Semester</th>
            <th>Absentee Dates</th>
            <th>Class Teacher</th>
            <th>Received By (Name &amp; Designation)</th>
            <th style="text-align:right;">Total Amount</th>
            <th>Received Date</th>
            <th>Status</th>
          </tr>
        </thead>
        <tbody>
          ${rowsHtml || '<tr><td colspan="10" style="text-align:center;padding:18px;">No absentee fine records found for selected filter.</td></tr>'}
        </tbody>
      </table>
    `;
    openPrintDocument('Absentee Fine Summary & Collection Register', html, `Rate: Rs. ${fineRate} / Absentee`);
  };

  const handlePrintSingleReceipt = (row: UnifiedFineRow) => {
    const html = `
      <div style="border:1px solid #cbd5e1;padding:18px;border-radius:8px;max-width:680px;margin:0 auto;">
        <div style="display:flex;justify-content:space-between;margin-bottom:12px;font-size:12px;">
          <div><strong>Receipt / Ref ID:</strong> <span class="mono">${escapeHtml(row.fineRecord?.id || row.rowKey)}</span></div>
          <div><strong>Status:</strong> <span class="${row.status === 'Received' ? 'badge-ok' : 'badge-warn'}">${escapeHtml(row.status.toUpperCase())}</span></div>
        </div>
        <table>
          <tbody>
            <tr><th style="width:36%;">Student Name</th><td><strong>${escapeHtml(row.studentName)}</strong> (${escapeHtml(row.classNumber || row.admissionNumber)})</td></tr>
            <tr><th>Father Name</th><td>${escapeHtml(row.fatherName)}</td></tr>
            <tr><th>Semester</th><td>${escapeHtml(row.semesterName)}</td></tr>
            <tr><th>Class Teacher</th><td>${escapeHtml(row.teacherName)}</td></tr>
            <tr><th>Absentee Dates (${row.absentRecordIds.length || row.absenteeDates.length})</th><td>${row.absenteeDates.map((d) => escapeHtml(formatDate(d))).join(', ')}</td></tr>
            <tr><th>Rate Per Absentee</th><td class="mono">Rs. ${row.ratePerAbsentee}</td></tr>
            <tr><th>Total Fine Amount</th><td class="mono" style="font-size:14px;font-weight:800;">Rs. ${row.totalAmount}</td></tr>
            <tr><th>Received By (Name &amp; Designation)</th><td>${row.status === 'Received' ? `${escapeHtml(row.receivedByName)} — ${escapeHtml(row.receivedByDesignation)}` : 'Pending Collection'}</td></tr>
            <tr><th>Received Date</th><td class="mono">${row.receivedDate ? escapeHtml(formatDate(row.receivedDate)) : '—'}</td></tr>
            ${row.remarks ? `<tr><th>Remarks</th><td>${escapeHtml(row.remarks)}</td></tr>` : ''}
          </tbody>
        </table>
      </div>
    `;
    openPrintDocument(`Absentee Fine Receipt — ${row.studentName}`, html, 'Student / Accounts Copy');
  };

  const handleExportCsv = () => {
    const headers = [
      'Sr. No',
      'Student Name',
      'Roll / Adm #',
      'Father Name',
      'Semester',
      'Absentee Dates',
      'Class Teacher',
      'Received By Name',
      'Received By Designation',
      'Total Amount (PKR)',
      'Received Date',
      'Status',
    ];
    const rows = filteredRows.map((r, idx) => [
      idx + 1,
      r.studentName,
      r.classNumber || r.admissionNumber,
      r.fatherName,
      r.semesterName,
      r.absenteeDates.join(' | '),
      r.teacherName,
      r.receivedByName,
      r.receivedByDesignation,
      r.totalAmount,
      r.receivedDate || '',
      r.status,
    ]);
    const csvContent = [headers, ...rows]
      .map((row) => row.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `GCT_Absentee_Fines_${todayIso()}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    addToast('Absentee fine summary exported to CSV', 'success');
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 tracking-tight font-sans flex items-center gap-2">
            <Banknote size={22} className="text-indigo-600" />
            <span>
              {isStudent
                ? 'My Absentee Fine Summary'
                : isParent
                  ? 'Ward Absentee Fine Ledger'
                  : isTeacherReview
                    ? 'Class Absentee Fines (Review)'
                    : 'Absentee Fine Summary & Collection'}
            </span>
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Rs. {fineRate} per absentee ·{' '}
            {hasFullAccess
              ? 'Full collection & ledger access (Chairman / Assistant)'
              : isTeacherReview
                ? 'Faculty review access for classes you conducted'
                : 'View-only ledger synced across Student, Parent, Teacher & Chairman portals'}
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={handleExportCsv}
            className="px-3.5 py-2 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 font-semibold text-xs flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
          >
            <Download size={14} />
            <span>Export CSV</span>
          </button>
          <button
            type="button"
            onClick={handlePrintSummary}
            className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
          >
            <Printer size={14} />
            <span>Print / Save PDF</span>
          </button>
        </div>
      </div>

      {/* KPI Metrics Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-5 flex items-center justify-between">
          <div>
            <div className="text-xs font-semibold text-slate-500">Pending Fine Dues</div>
            <div className="text-2xl font-bold text-amber-700 font-mono tabular-nums mt-1">
              Rs. {totalPendingAmount.toLocaleString()}
            </div>
            <div className="text-[11px] text-slate-400 mt-0.5">
              {roleScopedRows.filter((r) => r.status === 'Pending').length} pending entries
            </div>
          </div>
          <div className="w-11 h-11 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
            <Clock size={20} />
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5 flex items-center justify-between">
          <div>
            <div className="text-xs font-semibold text-slate-500">Collected / Received</div>
            <div className="text-2xl font-bold text-emerald-700 font-mono tabular-nums mt-1">
              Rs. {totalCollectedAmount.toLocaleString()}
            </div>
            <div className="text-[11px] text-slate-400 mt-0.5">
              {roleScopedRows.filter((r) => r.status === 'Received').length} paid receipts
            </div>
          </div>
          <div className="w-11 h-11 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
            <CheckCircle2 size={20} />
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5 flex items-center justify-between">
          <div>
            <div className="text-xs font-semibold text-slate-500">Total Absentees Logged</div>
            <div className="text-2xl font-bold text-slate-900 font-mono tabular-nums mt-1">
              {totalAbsenteeCount}
            </div>
            <div className="text-[11px] text-slate-400 mt-0.5">
              Standard rate Rs. {fineRate} / absentee
            </div>
          </div>
          <div className="w-11 h-11 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
            <Receipt size={20} />
          </div>
        </div>
      </div>

      {/* Filter Toolbar */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl w-fit">
          {(['all', 'pending', 'received'] as const).map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap ${
                tab === key
                  ? 'bg-white text-indigo-700 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {key === 'all'
                ? `All Summary (${roleScopedRows.length})`
                : key === 'pending'
                  ? `Pending (${roleScopedRows.filter((r) => r.status === 'Pending').length})`
                  : `Received (${roleScopedRows.filter((r) => r.status === 'Received').length})`}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2.5 flex-1 lg:justify-end">
          <div className="relative w-full sm:w-64">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search student, father, teacher, receiver..."
              className="w-full pl-8 pr-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          {!isStudent && !isParent && (
            <>
              <select
                value={filterSemester}
                onChange={(e) => setFilterSemester(e.target.value)}
                className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-700 focus:bg-white focus:outline-none"
              >
                <option value="">All Semesters</option>
                {state.semesters.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>

              {!isTeacherReview && (
                <select
                  value={filterTeacher}
                  onChange={(e) => setFilterTeacher(e.target.value)}
                  className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-700 focus:bg-white focus:outline-none"
                >
                  <option value="">All Class Teachers</option>
                  {state.teachers.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
              )}
            </>
          )}
        </div>
      </div>

      {/* Required Summary Table */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold text-slate-600 uppercase tracking-wider">
                <th className="py-3.5 px-3 text-center">Sr. No</th>
                <th className="py-3.5 px-3">Student Name</th>
                <th className="py-3.5 px-3">Father Name</th>
                <th className="py-3.5 px-3">Semester</th>
                <th className="py-3.5 px-3">Absentee Dates</th>
                <th className="py-3.5 px-3">Class Teacher</th>
                <th className="py-3.5 px-3">Received By (Name &amp; Designation)</th>
                <th className="py-3.5 px-3 text-right">Total Amount</th>
                <th className="py-3.5 px-3">Received Date</th>
                <th className="py-3.5 px-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredRows.length === 0 ? (
                <tr>
                  <td colSpan={10} className="py-12 text-center text-slate-400">
                    No absentee fine records match the current filter criteria.
                  </td>
                </tr>
              ) : (
                filteredRows.map((row, index) => (
                  <tr key={row.rowKey} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3 px-3 text-center font-mono tabular-nums text-slate-500 font-semibold">
                      {index + 1}
                    </td>
                    <td className="py-3 px-3">
                      <div className="font-bold text-slate-900">{row.studentName}</div>
                      <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                        {row.classNumber || row.admissionNumber}
                      </div>
                    </td>
                    <td className="py-3 px-3 text-slate-700 font-medium">{row.fatherName}</td>
                    <td className="py-3 px-3 text-slate-700">{row.semesterName}</td>
                    <td className="py-3 px-3">
                      <div className="font-mono tabular-nums text-slate-800">
                        {row.absenteeDates.map((d) => formatDate(d)).join(', ')}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {row.absentRecordIds.length || row.absenteeDates.length} absentee(s) · Rs. {row.ratePerAbsentee}/day
                      </div>
                    </td>
                    <td className="py-3 px-3 font-medium text-slate-800">{row.teacherName}</td>
                    <td className="py-3 px-3">
                      {row.status === 'Received' ? (
                        <div>
                          <div className="font-bold text-slate-900">{row.receivedByName}</div>
                          <div className="text-[11px] text-slate-500">{row.receivedByDesignation}</div>
                        </div>
                      ) : (
                        <span className="text-amber-700 font-semibold">Pending Collection</span>
                      )}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums font-bold text-slate-900">
                      Rs. {row.totalAmount}
                    </td>
                    <td className="py-3 px-3 font-mono tabular-nums text-slate-600">
                      {row.receivedDate ? formatDate(row.receivedDate) : '—'}
                    </td>
                    <td className="py-3 px-3 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        {hasFullAccess && row.status === 'Pending' && (
                          <button
                            type="button"
                            onClick={() => openCollectModal(row)}
                            className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px] transition-colors whitespace-nowrap"
                          >
                            Receive Fine
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handlePrintSingleReceipt(row)}
                          className="p-1.5 rounded-lg text-slate-500 hover:text-indigo-700 hover:bg-indigo-50 transition-colors"
                          title="Print / Save Receipt as PDF"
                        >
                          <Printer size={14} />
                        </button>
                        {hasFullAccess && row.fineRecord && (
                          <>
                            <button
                              type="button"
                              onClick={() => openEditModal(row.fineRecord!)}
                              className="p-1.5 rounded-lg text-slate-500 hover:text-indigo-700 hover:bg-indigo-50 transition-colors"
                              title="Edit Receipt"
                            >
                              <Edit size={14} />
                            </button>
                            <button
                              type="button"
                              onClick={() => setFineToDelete(row.fineRecord!)}
                              className="p-1.5 rounded-lg text-slate-500 hover:text-rose-700 hover:bg-rose-50 transition-colors"
                              title="Delete Receipt"
                            >
                              <Trash2 size={14} />
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Collect / Receive Fine Modal (Chairman & Assistant) */}
      {collectingRow && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h2 className="font-bold text-slate-900 text-sm">Record Absentee Fine Payment</h2>
              <button
                type="button"
                onClick={() => setCollectingRow(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700"
              >
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleConfirmCollection} className="space-y-3.5 text-xs">
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                <div className="font-bold text-slate-900">
                  {collectingRow.studentName} · S/O {collectingRow.fatherName}
                </div>
                <div className="text-slate-600">
                  {collectingRow.semesterName} · Class Teacher: {collectingRow.teacherName}
                </div>
                <div className="text-slate-500 font-mono">
                  Absent Dates: {collectingRow.absenteeDates.map((d) => formatDate(d)).join(', ')}
                </div>
              </div>

              <div className="p-3 rounded-xl bg-indigo-50/70 border border-indigo-200 text-indigo-950">
                <div className="text-[11px] font-semibold text-indigo-700">
                  Receiving Officer (Auto-captured from Active Portal Session)
                </div>
                <div className="font-bold text-xs mt-0.5">
                  {session.displayName} — {currentUserDesignation}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Total Amount (PKR) *</label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={collectAmount}
                    onChange={(e) => setCollectAmount(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 font-mono font-bold text-slate-900 focus:bg-white focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Received Date *</label>
                  <input
                    type="date"
                    required
                    value={collectDate}
                    onChange={(e) => setCollectDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 font-mono text-slate-900 focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Receipt Remarks</label>
                <input
                  type="text"
                  value={collectRemarks}
                  onChange={(e) => setCollectRemarks(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 focus:bg-white focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setCollectingRow(null)}
                  className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 font-semibold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 font-bold text-white transition-colors"
                >
                  Confirm &amp; Sync Receipt
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Fine Receipt Modal */}
      {editingFine && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h2 className="font-bold text-slate-900 text-sm">Edit Absentee Fine Receipt</h2>
              <button
                type="button"
                onClick={() => setEditingFine(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700"
              >
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleConfirmEdit} className="space-y-3.5 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Total Amount (PKR)</label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={editAmount}
                    onChange={(e) => setEditAmount(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 font-mono font-bold"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Received Date</label>
                  <input
                    type="date"
                    required
                    value={editDate}
                    onChange={(e) => setEditDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Remarks</label>
                <input
                  type="text"
                  value={editRemarks}
                  onChange={(e) => setEditRemarks(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setEditingFine(null)}
                  className="px-4 py-2 rounded-xl bg-slate-100 font-semibold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 font-bold text-white"
                >
                  Save Receipt Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Receipt Confirmation */}
      <ConfirmModal
        isOpen={!!fineToDelete}
        title="Delete Fine Receipt Record"
        message="Removing this receipt will return those absentee dates back to Pending Collection status. Proceed?"
        confirmLabel="Delete Receipt"
        onConfirm={() => {
          if (fineToDelete) {
            deleteFineRecord(fineToDelete.id);
            setFineToDelete(null);
          }
        }}
        onCancel={() => setFineToDelete(null)}
      />
    </div>
  );
};
