import React, { useState } from 'react';
import { useERP } from '../context/ERPContext';
import {
  DoorOpen,
  Search,
  Filter,
  Clock,
  CheckCircle,
  AlertTriangle,
  UserCheck,
  Calendar,
  Building,
  Printer,
} from 'lucide-react';
import { escapeHtml, formatDate, openPrintDocument } from '../services/calculations';
import { ExitRecord } from '../types/erp';

export const ExitRecordsView: React.FC = () => {
  const { state, punchOutQr, decideEarlyOutRequest, addToast, session } = useERP();
  const [searchTerm, setSearchTerm] = useState('');
  const [dateFilter, setDateFilter] = useState('');
  const [manualStudentId, setManualStudentId] = useState('');
  const [manualReason, setManualReason] = useState('');

  const exitCutoff = '16:00';

  // Gather all records from state.exitRecords
  const exitRecords = state.exitRecords || [];

  const filteredExits = exitRecords.filter((rec) => {
    const student = state.students.find((s) => s.id === rec.studentId);
    const searchMatch =
      !searchTerm ||
      (student?.name || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (student?.classNumber || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (student?.registrationNumber || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (rec.reason || '').toLowerCase().includes(searchTerm.toLowerCase());

    const dateMatch = !dateFilter || rec.date === dateFilter;
    return searchMatch && dateMatch;
  });

  const handleManualExit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualStudentId) {
      addToast('Please select a student for gate exit logging', 'error');
      return;
    }

    try {
      punchOutQr(manualStudentId, manualReason.trim() || undefined);
      setManualStudentId('');
      setManualReason('');
    } catch (err: any) {
      addToast(err?.message || 'Failed to record gate exit', 'error');
    }
  };

  const isEarlyExit = (rec: ExitRecord) => {
    if (typeof rec.isEarlyOut === 'boolean') return rec.isEarlyOut;
    if (!rec.exitTime) return false;
    return rec.scheduledEnd ? rec.exitTime < rec.scheduledEnd : rec.exitTime < exitCutoff;
  };

  const canGateDispatch =
    session?.role === 'principal' ||
    session?.role === 'sysadmin' ||
    session?.role === 'assistant' ||
    session?.role === 'clerk';

  const handlePrintExits = () => {
    const rowsHtml = filteredExits
      .map((rec, idx) => {
        const student = state.students.find((s) => s.id === rec.studentId);
        const dept = state.departments.find((d) => d.id === student?.departmentId);
        const early = isEarlyExit(rec);
        return `
          <tr>
            <td style="text-align:center;">${idx + 1}</td>
            <td class="mono">${escapeHtml(student?.classNumber || student?.admissionNumber || 'N/A')}</td>
            <td><strong>${escapeHtml(student?.name || 'Student')}</strong></td>
            <td>${escapeHtml(dept?.name || 'N/A')}</td>
            <td class="mono">${escapeHtml(formatDate(rec.date))}</td>
            <td class="mono">${escapeHtml(rec.entryTime || '—')}</td>
            <td class="mono">${escapeHtml(rec.exitTime || '—')}</td>
            <td class="${early ? 'badge-warn' : 'badge-ok'}">${early ? 'Early OUT' : 'Standard Exit'}</td>
            <td>${escapeHtml(rec.reason || '—')}</td>
          </tr>
        `;
      })
      .join('');
    openPrintDocument(
      'Campus Gate Exit & Punch-Out Register',
      `<table><thead><tr><th style="text-align:center;">#</th><th>Roll No</th><th>Student Name</th><th>Department</th><th>Date</th><th>Entry (IN)</th><th>Exit (OUT)</th><th>Status</th><th>Reason</th></tr></thead><tbody>${rowsHtml || '<tr><td colspan="9" style="text-align:center;padding:18px;">No records found.</td></tr>'}</tbody></table>`,
      `Entries: ${filteredExits.length}`
    );
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-800 flex items-center gap-2">
            <DoorOpen className="w-7 h-7 text-indigo-600" />
            Campus Gate Exit Pass & Punch-Out Log
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Real-time security gate dispatch registry and early student departure tracking
          </p>
        </div>

        <button
          type="button"
          onClick={handlePrintExits}
          className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs flex items-center gap-2 transition-colors self-start sm:self-auto whitespace-nowrap shrink-0"
        >
          <Printer size={15} />
          <span>Print / Save PDF</span>
        </button>
      </div>

      {/* KPI Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs flex items-center gap-4">
          <div className="w-12 h-12 rounded-lg bg-indigo-50 flex items-center justify-center text-indigo-600">
            <DoorOpen className="w-6 h-6" />
          </div>
          <div>
            <div className="text-2xl font-bold text-slate-800">{exitRecords.length}</div>
            <div className="text-xs font-medium text-slate-500">Total Recorded Gate Exits</div>
          </div>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs flex items-center gap-4">
          <div className="w-12 h-12 rounded-lg bg-emerald-50 flex items-center justify-center text-emerald-600">
            <CheckCircle className="w-6 h-6" />
          </div>
          <div>
            <div className="text-2xl font-bold text-emerald-700">
              {exitRecords.filter((r) => !isEarlyExit(r)).length}
            </div>
            <div className="text-xs font-medium text-slate-500">Standard Scheduled Exits (After {exitCutoff})</div>
          </div>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs flex items-center gap-4">
          <div className="w-12 h-12 rounded-lg bg-amber-50 flex items-center justify-center text-amber-600">
            <AlertTriangle className="w-6 h-6" />
          </div>
          <div>
            <div className="text-2xl font-bold text-amber-700">
              {exitRecords.filter((r) => isEarlyExit(r)).length}
            </div>
            <div className="text-xs font-medium text-slate-500">Early Departures (Before Class/Day End)</div>
          </div>
        </div>
      </div>

      {/* Manual Gate Dispatch Box for Security / Gate Staff */}
      {canGateDispatch && (
        <div className="bg-gradient-to-r from-slate-900 to-indigo-950 text-white p-5 rounded-xl shadow-md border border-indigo-900 flex flex-col md:flex-row items-center justify-between gap-4">
          <div>
            <h3 className="text-base font-bold flex items-center gap-2">
              <UserCheck className="w-5 h-5 text-indigo-400" />
              Security Gatekeeper Quick Punch-Out
            </h3>
            <p className="text-xs text-slate-300 mt-0.5">
              Instantly log departure for students leaving via main security gate without QR scanner
            </p>
          </div>

          <form onSubmit={handleManualExit} className="flex flex-wrap items-center gap-2 w-full md:w-auto">
            <select
              value={manualStudentId}
              onChange={(e) => setManualStudentId(e.target.value)}
              className="px-3 py-2 bg-slate-800 text-white border border-slate-700 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-indigo-400 min-w-52"
            >
              <option value="">-- Choose Student to Dispatch --</option>
              {state.students.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.classNumber})
                </option>
              ))}
            </select>
            <input
              type="text"
              value={manualReason}
              onChange={(e) => setManualReason(e.target.value)}
              placeholder="Early exit reason (if before end)..."
              className="px-3 py-2 bg-slate-800 text-white border border-slate-700 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-indigo-400 min-w-52"
            />
            <button
              type="submit"
              className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-xs rounded-lg transition-colors whitespace-nowrap shadow-xs"
            >
              Confirm Exit
            </button>
          </form>
        </div>
      )}

      {/* Search & Filter */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex flex-col sm:flex-row gap-3 items-center justify-between">
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search by student, class no, reg no..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-3 py-2 border border-slate-200 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <Calendar className="w-4 h-4 text-slate-400" />
          <input
            type="date"
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value)}
            className="px-3 py-2 border border-slate-200 rounded-lg text-xs bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
          {dateFilter && (
            <button
              onClick={() => setDateFilter('')}
              className="text-xs text-indigo-600 hover:underline"
            >
              Clear
            </button>
          )}
        </div>
      </div>

      {/* Gate Exit Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm text-slate-600">
            <thead className="bg-slate-50 text-xs uppercase font-semibold text-slate-500 border-b border-slate-200">
              <tr>
                <th className="p-3.5">Roll No (Class No)</th>
                <th className="p-3.5">Student Name</th>
                <th className="p-3.5">Department</th>
                <th className="p-3.5">Date</th>
                <th className="p-3.5">Entry (IN)</th>
                <th className="p-3.5">Exit (OUT)</th>
                <th className="p-3.5">Reason / Notes</th>
                <th className="p-3.5 text-right">Gate Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredExits.length === 0 ? (
                <tr>
                  <td colSpan={8} className="p-8 text-center text-slate-400">
                    <DoorOpen className="w-10 h-10 mx-auto text-slate-300 mb-2" />
                    No campus exit punch-outs recorded for the selected criteria.
                  </td>
                </tr>
              ) : (
                filteredExits.map((rec) => {
                  const student = state.students.find((s) => s.id === rec.studentId);
                  const dept = state.departments.find((d) => d.id === student?.departmentId);
                  const early = isEarlyExit(rec);
                  const linkedReq = (state.earlyOutRequests || []).find(
                    (r) => r.studentId === rec.studentId && r.date === rec.date && r.exitTime === rec.exitTime
                  );
                  const eoStatus = linkedReq?.status || rec.earlyOutStatus;
                  const canChairmanDecide =
                    early &&
                    eoStatus === 'with_chairman' &&
                    ['chairman', 'hod', 'deputy_chairman', 'deputy_hod', 'principal'].includes(session?.role || '');

                  return (
                    <tr key={rec.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="p-3.5 font-mono font-bold text-slate-800">{student?.classNumber || 'N/A'}</td>
                      <td className="p-3.5 font-semibold text-slate-800">{student?.name || 'Student'}</td>
                      <td className="p-3.5 text-xs text-slate-600">{dept?.name || 'N/A'}</td>
                      <td className="p-3.5 text-xs text-slate-500 font-mono tabular-nums">{rec.date}</td>
                      <td className="p-3.5 text-xs font-mono tabular-nums text-emerald-700">
                        {rec.entryTime || '—'}
                      </td>
                      <td className="p-3.5 text-xs font-mono tabular-nums font-bold text-indigo-700">
                        {rec.exitTime || '—'}
                      </td>
                      <td className="p-3.5 text-xs text-slate-600 max-w-xs">
                        {rec.reason || '—'}
                      </td>
                      <td className="p-3.5 text-right space-y-1">
                        <div>
                          <span
                            className={`px-2 py-0.5 rounded text-xs font-semibold ${
                              early
                                ? eoStatus === 'approved'
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : eoStatus === 'rejected'
                                    ? 'bg-rose-100 text-rose-800'
                                    : eoStatus === 'with_chairman'
                                      ? 'bg-indigo-100 text-indigo-800'
                                      : 'bg-amber-100 text-amber-800'
                                : 'bg-emerald-100 text-emerald-800'
                            }`}
                          >
                            {early
                              ? eoStatus === 'approved'
                                ? 'Early OUT · Approved'
                                : eoStatus === 'rejected'
                                  ? 'Early OUT · Rejected'
                                  : eoStatus === 'with_chairman'
                                    ? 'Early OUT · With Chairman'
                                    : eoStatus === 'with_teacher'
                                      ? 'Early OUT · With Teacher'
                                      : 'Early OUT'
                              : 'Standard Departure'}
                          </span>
                        </div>
                        {canChairmanDecide && linkedReq && (
                          <div className="flex items-center justify-end gap-1.5 pt-1">
                            <button
                              type="button"
                              onClick={() => decideEarlyOutRequest(linkedReq.id, 'chairman', 'approve', 'Approved by Chairman')}
                              className="px-2 py-0.5 rounded bg-emerald-600 text-white text-[10px] font-bold"
                            >
                              Approve → Parent
                            </button>
                            <button
                              type="button"
                              onClick={() => decideEarlyOutRequest(linkedReq.id, 'chairman', 'reject', 'Rejected by Chairman')}
                              className="px-2 py-0.5 rounded bg-rose-100 text-rose-700 text-[10px] font-bold"
                            >
                              Reject
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
