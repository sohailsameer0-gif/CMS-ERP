import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Camera,
  CameraOff,
  CheckCircle2,
  Clock,
  DoorOpen,
  Lock,
  LogIn,
  QrCode,
  ShieldAlert,
  ShieldCheck,
  Upload,
  UserCheck,
  X,
} from 'lucide-react';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  formatTime,
  getDeviceFingerprint,
  nowIso,
  timeToMinutes,
  todayIso,
  uid,
} from '../services/calculations';
import {
  buildStudentLookupKey,
  clearGuestDeviceBinding,
  decodeQrFromCanvasImageData,
  decodeQrFromImageElement,
  getGuestDeviceBinding,
  GuestDeviceBinding,
  GuestDevicePunchEntry,
  normalizePersonName,
  ParsedQrPayload,
  parseQrScanInput,
  saveGuestDeviceBinding,
} from '../services/qrService';
import { DEFAULT_COLLEGE_ID, loadERPState, saveERPState } from '../services/storage';
import { AttendanceRecord, EarlyOutRequest } from '../types/erp';

interface GuestQRScanViewProps {
  onGoToLogin: () => void;
}

export const GuestQRScanView: React.FC<GuestQRScanViewProps> = ({ onGoToLogin }) => {
  const deviceFingerprint = useMemo(() => getDeviceFingerprint(), []);

  const initialQrPayload = useMemo(() => parseQrScanInput(window.location.hash), []);
  const [parsedQr, setParsedQr] = useState<ParsedQrPayload>(initialQrPayload);
  const [manualInput, setManualInput] = useState<string>(initialQrPayload.token || '');

  const [binding, setBinding] = useState<GuestDeviceBinding | null>(() => getGuestDeviceBinding());

  // Student identification inputs (shown when device not yet bound or verifying)
  const [admissionNumber, setAdmissionNumber] = useState<string>(binding?.admissionNumber || '');
  const [studentName, setStudentName] = useState<string>(binding?.studentName || '');
  const [fatherName, setFatherName] = useState<string>(binding?.fatherName || '');
  const [mobile, setMobile] = useState<string>(binding?.mobile || '');

  const [statusBanner, setStatusBanner] = useState<{
    type: 'success' | 'warn' | 'error' | 'info';
    title: string;
    message: string;
  } | null>(null);

  // Popups
  const [lateAlertInfo, setLateAlertInfo] = useState<{
    arrivalTime: string;
    startTime: string;
    scheduledStart?: string;
    graceMinutes: number;
    lateMinutes: number;
    courseLabel: string;
  } | null>(null);

  const [showEarlyOutModal, setShowEarlyOutModal] = useState<boolean>(false);
  const [earlyOutReason, setEarlyOutReason] = useState<string>('');
  const [requiresLoginForOut, setRequiresLoginForOut] = useState<boolean>(false);

  // Camera scanner refs & state
  const [isCameraActive, setIsCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const scanActiveRef = useRef<boolean>(false);

  const collegeId = parsedQr.collegeId || binding?.collegeId || DEFAULT_COLLEGE_ID;
  const punchDocId = useMemo(
    () => `p_${deviceFingerprint.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 96)}`,
    [deviceFingerprint]
  );

  // Read live local college ERP state (if available on this browser)
  const [erpSnapshot, setErpSnapshot] = useState(() => loadERPState(collegeId));
  const [remoteSession, setRemoteSession] = useState<any | null>(null);
  const [remotePunch, setRemotePunch] = useState<any | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const refreshErpSnapshot = () => {
    setErpSnapshot(loadERPState(collegeId));
  };

  useEffect(() => {
    refreshErpSnapshot();
  }, [collegeId]);

  // Listen to hash changes (e.g. external scan updates URL)
  useEffect(() => {
    const onHashChange = () => {
      const next = parseQrScanInput(window.location.hash);
      if (next.token || next.sessionId) {
        setParsedQr(next);
        if (next.token) setManualInput(next.token);
      }
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  // Resolve matching live session from local state OR URL params
  const matchedSession = useMemo(() => {
    const cleanTok = (parsedQr.token || '').trim().toUpperCase();
    return (
      (parsedQr.sessionId
        ? erpSnapshot.attendanceSessions.find((s) => s.id === parsedQr.sessionId)
        : undefined) ||
      (cleanTok
        ? erpSnapshot.attendanceSessions.find(
            (s) =>
              s.qrToken.trim().toUpperCase() === cleanTok ||
              cleanTok.endsWith(s.qrToken.trim().toUpperCase())
          )
        : undefined)
    );
  }, [erpSnapshot.attendanceSessions, parsedQr.sessionId, parsedQr.token]);

  const activeRemoteSessionId = parsedQr.sessionId || matchedSession?.id || '';

  // Subscribe via Firestore to live QR session & device punch status (cross-device real-time sync)
  useEffect(() => {
    if (!activeRemoteSessionId || !collegeId) {
      setRemoteSession(null);
      setRemotePunch(null);
      return;
    }

    const sessRef = doc(db, 'colleges', collegeId, 'qr_sessions', activeRemoteSessionId);
    const unsubSess = onSnapshot(
      sessRef,
      (snap) => {
        if (snap.exists()) {
          setRemoteSession({ id: snap.id, ...snap.data() });
        }
      },
      (err) => {
        handleFirestoreError(err, OperationType.GET, `colleges/${collegeId}/qr_sessions/${activeRemoteSessionId}`);
      }
    );

    const punchRef = doc(db, 'colleges', collegeId, 'qr_sessions', activeRemoteSessionId, 'punches', punchDocId);
    const unsubPunch = onSnapshot(
      punchRef,
      (snap) => {
        if (snap.exists()) {
          setRemotePunch({ id: snap.id, ...snap.data() });
        } else {
          setRemotePunch(null);
        }
      },
      (err) => {
        handleFirestoreError(
          err,
          OperationType.GET,
          `colleges/${collegeId}/qr_sessions/${activeRemoteSessionId}/punches/${punchDocId}`
        );
      }
    );

    return () => {
      unsubSess();
      unsubPunch();
    };
  }, [activeRemoteSessionId, collegeId, punchDocId]);

  const resolvedSessionMeta = useMemo(() => {
    if (matchedSession) {
      const course = erpSnapshot.courses.find((c) => c.id === matchedSession.courseId);
      const teacher = erpSnapshot.teachers.find((t) => t.id === matchedSession.teacherId);
      const sec = erpSnapshot.sections.find((s) => s.id === matchedSession.sectionId);
      const dept = erpSnapshot.departments.find(
        (d) => d.id === (matchedSession.departmentId || course?.departmentId)
      );
      const sem = erpSnapshot.semesters.find(
        (s) => s.id === (matchedSession.semesterId || course?.semesterId)
      );
      return {
        isSessionVerified: true,
        sessionId: matchedSession.id,
        token: remoteSession?.qrToken || matchedSession.qrToken,
        status: (remoteSession?.status || matchedSession.status) as 'open' | 'closed',
        courseId: matchedSession.courseId,
        courseCode: course?.code || remoteSession?.courseCode || parsedQr.courseCode || 'CLASS',
        courseName: course?.name || remoteSession?.courseName || parsedQr.courseName || 'Live Lecture',
        teacherId: matchedSession.teacherId,
        teacherName: teacher?.name || remoteSession?.teacherName || parsedQr.teacherName || 'Class Instructor',
        programId: matchedSession.programId || course?.programId || remoteSession?.programId || parsedQr.programId || '',
        departmentId: matchedSession.departmentId || course?.departmentId || remoteSession?.departmentId || parsedQr.departmentId || '',
        departmentName: dept?.name || remoteSession?.departmentName || parsedQr.departmentName || '',
        semesterId: matchedSession.semesterId || course?.semesterId || remoteSession?.semesterId || parsedQr.semesterId || '',
        semesterName: sem?.name || remoteSession?.semesterName || parsedQr.semesterName || '',
        sectionId: matchedSession.sectionId || remoteSession?.sectionId || parsedQr.sectionId || '',
        sectionName: sec?.name || remoteSession?.sectionName || parsedQr.sectionName || '',
        className: matchedSession.className || remoteSession?.className || parsedQr.className || 'Lecture Hall',
        date: matchedSession.date,
        scheduledStart: matchedSession.scheduledStart,
        scheduledEnd: matchedSession.scheduledEnd,
        actualStartTime: matchedSession.actualStartTime || formatTime(matchedSession.actualStart),
        gracePeriodMinutes: matchedSession.gracePeriodMinutes || 15,
        qrExpiresAt: remoteSession?.qrExpiresAt || matchedSession.qrExpiresAt,
      };
    }

    if (remoteSession) {
      return {
        isSessionVerified: true,
        sessionId: remoteSession.id,
        token: remoteSession.qrToken || parsedQr.token,
        status: (remoteSession.status === 'closed' ? 'closed' : 'open') as 'open' | 'closed',
        courseId: remoteSession.courseId || 'course_default',
        courseCode: remoteSession.courseCode || parsedQr.courseCode || 'CLASS',
        courseName: remoteSession.courseName || parsedQr.courseName || 'Live Class Lecture',
        teacherId: remoteSession.teacherId || '',
        teacherName: remoteSession.teacherName || parsedQr.teacherName || 'Class Instructor',
        programId: remoteSession.programId || parsedQr.programId || '',
        departmentId: remoteSession.departmentId || parsedQr.departmentId || '',
        departmentName: remoteSession.departmentName || parsedQr.departmentName || '',
        semesterId: remoteSession.semesterId || parsedQr.semesterId || '',
        semesterName: remoteSession.semesterName || parsedQr.semesterName || '',
        sectionId: remoteSession.sectionId || parsedQr.sectionId || '',
        sectionName: remoteSession.sectionName || parsedQr.sectionName || '',
        className: remoteSession.className || parsedQr.className || 'Lecture Hall',
        date: remoteSession.date || todayIso(),
        scheduledStart: remoteSession.scheduledStart || '',
        scheduledEnd: remoteSession.scheduledEnd || '',
        actualStartTime: remoteSession.actualStartTime || remoteSession.scheduledStart || '',
        gracePeriodMinutes: Number(remoteSession.gracePeriodMinutes || 15),
        qrExpiresAt: remoteSession.qrExpiresAt || '',
      };
    }

    if (parsedQr.sessionId || parsedQr.token) {
      return {
        isSessionVerified: false,
        sessionId: parsedQr.sessionId || '',
        token: parsedQr.token,
        status: 'open' as const,
        courseId: '',
        courseCode: parsedQr.courseCode || 'CLASS',
        courseName: parsedQr.courseName || 'Class Attendance Terminal',
        teacherId: '',
        teacherName: parsedQr.teacherName || 'Class Instructor',
        programId: parsedQr.programId || '',
        departmentId: parsedQr.departmentId || '',
        departmentName: parsedQr.departmentName || '',
        semesterId: parsedQr.semesterId || '',
        semesterName: parsedQr.semesterName || '',
        sectionId: parsedQr.sectionId || '',
        sectionName: parsedQr.sectionName || '',
        className: parsedQr.className || 'Classroom',
        date: parsedQr.date || todayIso(),
        scheduledStart: parsedQr.scheduledStart || '',
        scheduledEnd: parsedQr.scheduledEnd || '',
        actualStartTime: parsedQr.actualStartTime || parsedQr.scheduledStart || '',
        gracePeriodMinutes: parsedQr.gracePeriodMinutes || 15,
        qrExpiresAt: '',
      };
    }

    return null;
  }, [
    matchedSession,
    remoteSession,
    erpSnapshot.courses,
    erpSnapshot.teachers,
    erpSnapshot.sections,
    erpSnapshot.departments,
    erpSnapshot.semesters,
    parsedQr,
  ]);

  // Determine current session punch entry for this bound device (registered students only)
  const currentPunchEntry: (GuestDevicePunchEntry & { teacherRemarks?: string; chairmanRemarks?: string }) | null = useMemo(() => {
    if (!resolvedSessionMeta || !resolvedSessionMeta.sessionId) return null;
    const sessKey = resolvedSessionMeta.sessionId;
    const isRegisteredPunch = (sid?: string) => Boolean(sid && !sid.startsWith('guest_'));

    if (remotePunch && isRegisteredPunch(remotePunch.studentId)) {
      return {
        sessionId: sessKey,
        token: resolvedSessionMeta.token,
        collegeId,
        studentId: remotePunch.studentId,
        admissionNumber: remotePunch.admissionNumber,
        studentName: remotePunch.studentName,
        courseCode: resolvedSessionMeta.courseCode,
        courseName: resolvedSessionMeta.courseName,
        teacherName: resolvedSessionMeta.teacherName,
        scheduledStart: resolvedSessionMeta.scheduledStart,
        scheduledEnd: resolvedSessionMeta.scheduledEnd,
        actualStartTime: resolvedSessionMeta.actualStartTime,
        gracePeriodMinutes: resolvedSessionMeta.gracePeriodMinutes,
        inAt: remotePunch.arrivalTime || '—',
        status: remotePunch.status === 'late' ? 'late' : 'present',
        lateMinutes: Number(remotePunch.lateMinutes || 0),
        outAt: remotePunch.exitTime || undefined,
        isEarlyOut: Boolean(remotePunch.isEarlyOut),
        earlyOutReason: remotePunch.earlyOutReason || undefined,
        earlyOutStatus:
          remotePunch.earlyOutStatus && remotePunch.earlyOutStatus !== 'none'
            ? remotePunch.earlyOutStatus
            : undefined,
        deviceFingerprint: remotePunch.deviceFingerprint || deviceFingerprint,
        outDeviceFingerprint: remotePunch.outDeviceFingerprint || undefined,
        teacherRemarks: remotePunch.teacherRemarks || undefined,
        chairmanRemarks: remotePunch.chairmanRemarks || undefined,
      };
    }
    const boundPunch = binding?.punchedSessions?.[sessKey];
    if (boundPunch && isRegisteredPunch(boundPunch.studentId)) {
      return boundPunch;
    }
    if (binding?.studentId && isRegisteredPunch(binding.studentId)) {
      const rec = erpSnapshot.attendanceRecords.find(
        (r) => r.sessionId === sessKey && r.studentId === binding.studentId
      );
      if (rec) {
        return {
          sessionId: sessKey,
          token: resolvedSessionMeta.token,
          collegeId,
          studentId: rec.studentId,
          admissionNumber: binding.admissionNumber,
          studentName: binding.studentName,
          courseCode: resolvedSessionMeta.courseCode,
          courseName: resolvedSessionMeta.courseName,
          teacherName: resolvedSessionMeta.teacherName,
          scheduledStart: rec.scheduledStart || resolvedSessionMeta.scheduledStart,
          scheduledEnd: rec.scheduledEnd || resolvedSessionMeta.scheduledEnd,
          actualStartTime: rec.actualStartTime || resolvedSessionMeta.actualStartTime,
          gracePeriodMinutes: rec.gracePeriodUsed || resolvedSessionMeta.gracePeriodMinutes,
          inAt: rec.arrivalTime || '—',
          status: rec.status === 'late' ? 'late' : 'present',
          lateMinutes: rec.lateMinutes || 0,
          outAt: rec.exitTime || undefined,
          isEarlyOut: rec.isEarlyOut,
          earlyOutReason: rec.earlyOutReason,
          earlyOutStatus: rec.earlyOutStatus,
          deviceFingerprint: rec.deviceFingerprint || deviceFingerprint,
          outDeviceFingerprint: rec.outDeviceFingerprint,
        };
      }
    }
    return null;
  }, [resolvedSessionMeta, remotePunch, binding, erpSnapshot.attendanceRecords, collegeId, deviceFingerprint]);

  // Also detect if THIS device already punched another student in this same session
  const sameDeviceCollision = useMemo(() => {
    if (!resolvedSessionMeta) return null;
    if (remotePunch && remotePunch.deviceFingerprint === deviceFingerprint && binding?.studentId && remotePunch.studentId !== binding.studentId) {
      return remotePunch;
    }
    return (
      erpSnapshot.attendanceRecords.find(
        (r) =>
          r.sessionId === resolvedSessionMeta.sessionId &&
          r.deviceFingerprint === deviceFingerprint &&
          (!binding?.studentId || r.studentId !== binding.studentId)
      ) || null
    );
  }, [resolvedSessionMeta, remotePunch, erpSnapshot.attendanceRecords, deviceFingerprint, binding?.studentId]);

  const stopCamera = () => {
    scanActiveRef.current = false;
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setIsCameraActive(false);
  };

  useEffect(() => {
    return () => stopCamera();
  }, []);

  const handleDecodedQrString = async (rawVal: string) => {
    const parsed = parseQrScanInput(rawVal);
    if (!parsed.token && !parsed.sessionId) {
      setStatusBanner({
        type: 'warn',
        title: 'Unrecognized QR Payload',
        message: 'Scanned QR code does not contain a valid class attendance token.',
      });
      return;
    }

    let resolvedPayload = { ...parsed };
    const cleanTok = (parsed.token || '').trim().toUpperCase().replace(/[^a-zA-Z0-9_-]/g, '');
    if (cleanTok && !resolvedPayload.sessionId) {
      const targetCol = parsed.collegeId || collegeId;
      try {
        const tokSnap = await getDoc(doc(db, 'colleges', targetCol, 'qr_tokens', cleanTok));
        if (tokSnap.exists()) {
          const d = tokSnap.data();
          if (d?.sessionId) {
            resolvedPayload.sessionId = String(d.sessionId);
            resolvedPayload.collegeId = String(d.collegeId || targetCol);
          }
        }
      } catch {}
    }

    setParsedQr(resolvedPayload);
    if (resolvedPayload.token) setManualInput(resolvedPayload.token);
    setRequiresLoginForOut(false);
    setStatusBanner({
      type: 'info',
      title: 'Class QR Detected',
      message: `QR verified (${resolvedPayload.courseCode || 'Class'} · Code ${resolvedPayload.token || 'LINKED'}). Confirm your details below to Punch IN or Punch OUT.`,
    });
  };

  const startCamera = async () => {
    setCameraError(null);
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraError('Camera access is not supported on this browser.');
        return;
      }
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
      });
      streamRef.current = stream;
      setIsCameraActive(true);
      scanActiveRef.current = true;

      window.setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      }, 60);

      const scanCanvas = document.createElement('canvas');
      const scanCtx = scanCanvas.getContext('2d', { willReadFrequently: true });
      const BarcodeDetectorClass = (window as any).BarcodeDetector;
      const detector = BarcodeDetectorClass ? new BarcodeDetectorClass({ formats: ['qr_code'] }) : null;

      const loop = async () => {
        if (!scanActiveRef.current) return;
        const vid = videoRef.current;
        if (vid && vid.readyState >= 2 && vid.videoWidth > 0 && vid.videoHeight > 0) {
          try {
            if (scanCtx) {
              scanCanvas.width = vid.videoWidth;
              scanCanvas.height = vid.videoHeight;
              scanCtx.drawImage(vid, 0, 0, scanCanvas.width, scanCanvas.height);
              const imgData = scanCtx.getImageData(0, 0, scanCanvas.width, scanCanvas.height);
              const decoded = decodeQrFromCanvasImageData(imgData);
              if (decoded) {
                stopCamera();
                handleDecodedQrString(decoded);
                return;
              }
            }
            if (detector) {
              const codes = await detector.detect(vid);
              if (codes && codes.length > 0 && codes[0]?.rawValue) {
                stopCamera();
                handleDecodedQrString(String(codes[0].rawValue));
                return;
              }
            }
          } catch {}
        }
        if (scanActiveRef.current) requestAnimationFrame(loop);
      };

      requestAnimationFrame(loop);
    } catch (err: any) {
      setCameraError(err?.message || 'Camera permission denied.');
      setIsCameraActive(false);
      scanActiveRef.current = false;
    }
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = async () => {
        const decoded = await decodeQrFromImageElement(img);
        if (decoded) {
          handleDecodedQrString(decoded);
        } else {
          setStatusBanner({
            type: 'warn',
            title: 'QR Not Detected in Image',
            message: 'Could not read QR code from that photo. Please try a clearer image or enter the 4-character code.',
          });
        }
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  };

  const handleApplyManualToken = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualInput.trim()) return;
    handleDecodedQrString(manualInput.trim());
  };

  const handleGuestPunchIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusBanner(null);

    if (!resolvedSessionMeta) {
      setStatusBanner({
        type: 'error',
        title: 'No Class QR Loaded',
        message: 'Pehle Teacher ka QR code scan karein ya 4-character code darj karein.',
      });
      return;
    }

    if (resolvedSessionMeta.status !== 'open') {
      setStatusBanner({
        type: 'warn',
        title: 'Class Session Ended',
        message: 'Yeh class session khatam ho chuki hai. Agar ap ne Punch IN kiya tha to Punch Out use karein.',
      });
      return;
    }

    if (
      resolvedSessionMeta.qrExpiresAt &&
      remoteSession?.status !== 'open' &&
      new Date(resolvedSessionMeta.qrExpiresAt).getTime() + 60000 < Date.now()
    ) {
      setStatusBanner({
        type: 'error',
        title: 'QR Code Expired',
        message: 'Yeh QR code expire ho chuka hai. Teacher se latest QR code scan karein.',
      });
      return;
    }

    const cleanAdm = admissionNumber.trim();
    const cleanName = studentName.trim();
    const cleanFather = fatherName.trim();
    if (!cleanAdm || !cleanName) {
      setStatusBanner({
        type: 'warn',
        title: 'Student Details Required',
        message: 'Without login attendance ke liye apna Roll/Admission Number aur Full Name lazmi darj karein.',
      });
      return;
    }

    // Privacy & anti-proxy check: has this device ALREADY punched for this session?
    if (currentPunchEntry) {
      setStatusBanner({
        type: 'info',
        title: 'Already Punched IN on This Device',
        message: `Ap ka attendance already punch IN ho chuka hai (IN: ${currentPunchEntry.inAt}). Out punch ap ki class khatam hone par (${resolvedSessionMeta.scheduledEnd || 'class end'}) ho ga.`,
      });
      return;
    }

    if (sameDeviceCollision) {
      setStatusBanner({
        type: 'error',
        title: 'Device Privacy & Proxy Lock',
        message: 'Security Alert: Is device se is class session mein kisi aur student ka attendance pehle hi lag chuka hai. Aik device se sirf aik student ka punch allowed hai.',
      });
      return;
    }

    if (!resolvedSessionMeta.sessionId || !resolvedSessionMeta.isSessionVerified) {
      setStatusBanner({
        type: 'error',
        title: 'Live Class Session Not Active',
        message: 'Yeh QR session database mein active nahi hai ya expire ho chuki hai. Teacher se naya live QR code scan karein.',
      });
      return;
    }

    const latestErp = loadERPState(collegeId);
    const admLower = cleanAdm.toLowerCase();
    const matchedStudent =
      latestErp.students.find(
        (s) =>
          s.admissionNumber.trim().toLowerCase() === admLower ||
          s.classNumber.trim().toLowerCase() === admLower ||
          (s.registrationNumber || '').trim().toLowerCase() === admLower
      ) || null;

    let verifiedStudent: {
      studentId: string;
      admissionNumber: string;
      classNumber?: string;
      studentDisplayName: string;
      nameNormalized: string;
      fatherNormalized: string;
      status: string;
      programId: string;
      departmentId: string;
      departmentName: string;
      semesterId: string;
      semesterName: string;
      sectionId: string;
      sectionName: string;
      fatherName?: string;
      mobile?: string;
    } | null = null;

    if (matchedStudent) {
      const sDept = latestErp.departments.find((d) => d.id === matchedStudent.departmentId);
      const sSem = latestErp.semesters.find((s) => s.id === matchedStudent.currentSemesterId);
      const sSec = latestErp.sections.find((s) => s.id === matchedStudent.currentSectionId);
      verifiedStudent = {
        studentId: matchedStudent.id,
        admissionNumber: matchedStudent.admissionNumber,
        classNumber: matchedStudent.classNumber,
        studentDisplayName: matchedStudent.name,
        nameNormalized: normalizePersonName(matchedStudent.name),
        fatherNormalized: normalizePersonName(matchedStudent.fatherName || ''),
        status: matchedStudent.status,
        programId: matchedStudent.programId,
        departmentId: matchedStudent.departmentId || '',
        departmentName: sDept?.name || '',
        semesterId: matchedStudent.currentSemesterId || '',
        semesterName: sSem?.name || '',
        sectionId: matchedStudent.currentSectionId || '',
        sectionName: sSec?.name || '',
        fatherName: matchedStudent.fatherName,
        mobile: matchedStudent.studentMobile,
      };
    } else {
      // Cross-device verification: query exact PII-free lookup key in Firestore qr_student_index
      const lookupKey = buildStudentLookupKey(cleanAdm);
      if (lookupKey) {
        setIsSubmitting(true);
        try {
          const idxSnap = await getDoc(doc(db, 'colleges', collegeId, 'qr_student_index', lookupKey));
          if (idxSnap.exists()) {
            const d = idxSnap.data();
            verifiedStudent = {
              studentId: String(d.studentId || ''),
              admissionNumber: String(d.admissionNumber || cleanAdm),
              classNumber: d.classNumber ? String(d.classNumber) : undefined,
              studentDisplayName: String(d.studentDisplayName || cleanName),
              nameNormalized: String(d.nameNormalized || ''),
              fatherNormalized: String(d.fatherNormalized || ''),
              status: String(d.status || 'Active'),
              programId: String(d.programId || ''),
              departmentId: String(d.departmentId || ''),
              departmentName: String(d.departmentName || ''),
              semesterId: String(d.semesterId || ''),
              semesterName: String(d.semesterName || ''),
              sectionId: String(d.sectionId || ''),
              sectionName: String(d.sectionName || ''),
            };
          }
        } catch (err) {
          handleFirestoreError(err, OperationType.GET, `colleges/${collegeId}/qr_student_index/${lookupKey}`);
        } finally {
          setIsSubmitting(false);
        }
      }
    }

    if (!verifiedStudent || !verifiedStudent.studentId) {
      if (binding?.studentId?.startsWith('guest_')) {
        clearGuestDeviceBinding();
        setBinding(null);
      }
      setStatusBanner({
        type: 'error',
        title: 'Record Not Found in Database / Portal',
        message: `Ap ka Roll / Admission Number (${cleanAdm}) college database ya portal mein maujood nahi hai. Unregistered ya unknown student ko QR attendance mark karne ki ijazat nahi hai.`,
      });
      return;
    }

    if (verifiedStudent.status !== 'Active') {
      setStatusBanner({
        type: 'error',
        title: 'Student Standing Inactive',
        message: `Ap ka student status "${verifiedStudent.status}" hai. Office / Department Chairman se rabta karein.`,
      });
      return;
    }

    // Verify Student Full Name & Father Name against database record
    const normInputName = normalizePersonName(cleanName);
    const normTrueName = verifiedStudent.nameNormalized;
    const isNameMatch =
      normInputName.length >= 2 &&
      normTrueName.length >= 2 &&
      (normTrueName === normInputName ||
        (normInputName.length >= 3 && (normTrueName.includes(normInputName) || normInputName.includes(normTrueName))));

    if (!isNameMatch) {
      setStatusBanner({
        type: 'error',
        title: 'Student Identity Verification Failed',
        message: `Roll / Admission Number (${verifiedStudent.admissionNumber}) ke sath diya gaya naam database record se match nahi kar raha. Apna sahih registered naam darj karein.`,
      });
      return;
    }

    if (cleanFather && verifiedStudent.fatherNormalized) {
      const normFatherIn = normalizePersonName(cleanFather);
      const normFatherTrue = verifiedStudent.fatherNormalized;
      const isFatherMatch =
        normFatherTrue === normFatherIn ||
        (normFatherIn.length >= 3 && (normFatherTrue.includes(normFatherIn) || normFatherIn.includes(normFatherTrue)));
      if (!isFatherMatch) {
        setStatusBanner({
          type: 'error',
          title: 'Father Name Verification Failed',
          message: 'Diya gaya Father Name hamare student database record se match nahi kar raha. Sahih maloomat darj karein.',
        });
        return;
      }
    }

    // Strict Department, Program, Semester, and Section verification against QR Session
    if (
      resolvedSessionMeta.departmentId &&
      verifiedStudent.departmentId &&
      verifiedStudent.departmentId !== resolvedSessionMeta.departmentId
    ) {
      setStatusBanner({
        type: 'error',
        title: 'Department Verification Mismatch',
        message: `Ap ka data ${resolvedSessionMeta.departmentName || 'is department'} mein maujood nahi hai. Ap ${verifiedStudent.departmentName || 'kisi doosre department'} mein enrolled hain.`,
      });
      return;
    }

    if (
      resolvedSessionMeta.programId &&
      verifiedStudent.programId &&
      verifiedStudent.programId !== resolvedSessionMeta.programId
    ) {
      setStatusBanner({
        type: 'error',
        title: 'Wrong Academic Program',
        message: 'Ap is class ke program mein enrolled nahi hain. Sirf concerned class ke students punch IN kar sakte hain.',
      });
      return;
    }

    if (
      resolvedSessionMeta.semesterId &&
      verifiedStudent.semesterId &&
      verifiedStudent.semesterId !== resolvedSessionMeta.semesterId
    ) {
      setStatusBanner({
        type: 'error',
        title: 'Semester Mismatch',
        message: `Yeh QR code ${resolvedSessionMeta.semesterName || 'doosre semester'} ki class ke liye hai, jabke ap ${verifiedStudent.semesterName || 'kisi aur semester'} mein enrolled hain.`,
      });
      return;
    }

    if (
      resolvedSessionMeta.sectionId &&
      verifiedStudent.sectionId &&
      verifiedStudent.sectionId !== resolvedSessionMeta.sectionId
    ) {
      setStatusBanner({
        type: 'error',
        title: 'Section Mismatch',
        message: `Yeh QR code Section ${resolvedSessionMeta.sectionName || ''} ke liye hai, jabke ap Section ${verifiedStudent.sectionName || 'doosre section'} mein enrolled hain.`,
      });
      return;
    }

    const resolvedStudentId = verifiedStudent.studentId;

    // Duplicate check in shared college state (even from another device!)
    const alreadyInRecord = latestErp.attendanceRecords.find(
      (r) => r.sessionId === resolvedSessionMeta.sessionId && r.studentId === resolvedStudentId
    );
    if (alreadyInRecord) {
      if (alreadyInRecord.deviceFingerprint && alreadyInRecord.deviceFingerprint !== deviceFingerprint) {
        setRequiresLoginForOut(true);
        setStatusBanner({
          type: 'error',
          title: 'Already Punched From Another Device',
          message: `Ap ka attendance already punch IN ho chuka hai (IN: ${alreadyInRecord.arrivalTime || 'Recorded'}) kisi doosri device se. Out punch ke liye usi device se scan karein ya Student Portal Login karein.`,
        });
        return;
      }
      setStatusBanner({
        type: 'info',
        title: 'Already Punched IN',
        message: `Ap ka attendance already punch IN ho chuka hai (IN: ${alreadyInRecord.arrivalTime || 'Recorded'}). Out punch ap ki class khatam hone par (${resolvedSessionMeta.scheduledEnd || 'class end'}) ho ga.`,
      });
      return;
    }

    // Cross-device duplicate check in Firestore punches collection
    setIsSubmitting(true);
    try {
      const existingPunchQ = query(
        collection(db, 'colleges', collegeId, 'qr_sessions', resolvedSessionMeta.sessionId, 'punches'),
        where('collegeId', '==', collegeId),
        where('sessionId', '==', resolvedSessionMeta.sessionId),
        where('studentId', '==', resolvedStudentId)
      );
      const existingSnap = await getDocs(existingPunchQ);
      if (!existingSnap.empty) {
        const prevDoc = existingSnap.docs[0].data();
        if (prevDoc?.deviceFingerprint && prevDoc.deviceFingerprint !== deviceFingerprint) {
          setRequiresLoginForOut(true);
          setStatusBanner({
            type: 'error',
            title: 'Already Punched From Another Device',
            message: `Ap ka attendance already punch IN ho chuka hai (IN: ${prevDoc.arrivalTime || 'Recorded'}) kisi doosri device se. Out punch ke liye usi device se scan karein ya Student Portal Login karein.`,
          });
          return;
        }
      }
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.LIST,
        `colleges/${collegeId}/qr_sessions/${resolvedSessionMeta.sessionId}/punches`
      );
    } finally {
      setIsSubmitting(false);
    }

    const now = new Date();
    const arrivalTime = now.toTimeString().slice(0, 5);
    const baselineStart = resolvedSessionMeta.actualStartTime || resolvedSessionMeta.scheduledStart || arrivalTime;
    const startM = timeToMinutes(baselineStart);
    const arrivalM = timeToMinutes(arrivalTime);
    const grace = resolvedSessionMeta.gracePeriodMinutes || 15;
    const isLate = arrivalM > startM + grace;
    const lateMinutes = isLate ? arrivalM - startM : 0;

    setIsSubmitting(true);
    try {
      // 1. Write punch-in to Firestore so Teacher QR screen & Dashboard update live on ALL devices!
      const punchPayload: Record<string, unknown> = {
        id: punchDocId,
        collegeId: collegeId.slice(0, 64),
        sessionId: resolvedSessionMeta.sessionId,
        studentId: resolvedStudentId.slice(0, 128),
        admissionNumber: verifiedStudent.admissionNumber.slice(0, 64),
        studentName: verifiedStudent.studentDisplayName.slice(0, 120),
        deviceFingerprint: deviceFingerprint.slice(0, 100),
        arrivalTime: arrivalTime.slice(0, 16),
        status: isLate ? 'late' : 'present',
        lateMinutes: Math.min(600, Math.max(0, lateMinutes)),
        exitTime: '',
        isEarlyOut: false,
        earlyOutStatus: 'none',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (verifiedStudent.fatherName || cleanFather) {
        punchPayload.fatherName = (verifiedStudent.fatherName || cleanFather).slice(0, 120);
      }
      if (verifiedStudent.mobile || mobile.trim()) {
        punchPayload.mobile = (verifiedStudent.mobile || mobile.trim()).slice(0, 32);
      }
      if (resolvedSessionMeta.token || parsedQr.token) {
        punchPayload.tokenUsed = (resolvedSessionMeta.token || parsedQr.token).slice(0, 24);
      }

      if (remoteSession || resolvedSessionMeta.isSessionVerified) {
        try {
          await setDoc(
            doc(db, 'colleges', collegeId, 'qr_sessions', resolvedSessionMeta.sessionId, 'punches', punchDocId),
            punchPayload
          );
        } catch (err) {
          handleFirestoreError(
            err,
            OperationType.CREATE,
            `colleges/${collegeId}/qr_sessions/${resolvedSessionMeta.sessionId}/punches/${punchDocId}`
          );
        }
      }

      // 2. Also update local college ERP state if session exists in this browser (cross-tab instant sync)
      if (matchedSession) {
        const record: AttendanceRecord = {
          id: punchDocId,
          sessionId: matchedSession.id,
          studentId: matchedStudent?.id || resolvedStudentId,
          courseId: matchedSession.courseId,
          teacherId: matchedSession.teacherId,
          semesterId: matchedStudent?.currentSemesterId || matchedSession.semesterId,
          sectionId: matchedStudent?.currentSectionId || matchedSession.sectionId,
          date: matchedSession.date,
          scheduledStart: matchedSession.scheduledStart,
          scheduledEnd: matchedSession.scheduledEnd,
          actualStart: matchedSession.actualStart,
          actualStartTime: matchedSession.actualStartTime || formatTime(matchedSession.actualStart),
          arrivalTime,
          deviceFingerprint,
          guestName: matchedStudent?.name || cleanName,
          guestAdmissionNumber: matchedStudent?.admissionNumber || cleanAdm,
          status: isLate ? 'late' : 'present',
          lateMinutes,
          markedBy: 'guest_qr_device',
          markedAt: nowIso(),
          gracePeriodUsed: grace,
          programId: matchedStudent?.programId || matchedSession.programId,
          departmentId: matchedStudent?.departmentId || matchedSession.departmentId || undefined,
        };

        const teacherNotif = {
          id: uid('ntf'),
          recipientId: matchedSession.teacherId || undefined,
          recipientRole: 'teacher' as const,
          title: `QR Punch-IN: ${matchedStudent?.name || cleanName} (${isLate ? 'LATE' : 'PRESENT'})`,
          message: `${matchedStudent?.name || cleanName} (${matchedStudent?.admissionNumber || cleanAdm}) punched IN at ${arrivalTime} for ${resolvedSessionMeta.courseCode}.`,
          type: isLate ? ('warn' as const) : ('success' as const),
          relatedRoute: '#/app/qr/start',
          relatedRecordId: `qr_in_${punchDocId}`,
          programId: matchedStudent?.programId || matchedSession.programId,
          departmentId: matchedStudent?.departmentId || matchedSession.departmentId || undefined,
          read: false,
          createdAt: nowIso(),
        };

        const parentNotif = {
          id: uid('ntf'),
          recipientId: matchedStudent?.id || resolvedStudentId,
          recipientRole: 'parent' as const,
          title: `Ward Punch-In (QR): ${matchedStudent?.name || cleanName} (${isLate ? 'LATE' : 'PRESENT'})`,
          message: `${matchedStudent?.name || cleanName} punched IN at ${arrivalTime} for ${resolvedSessionMeta.courseCode} (${resolvedSessionMeta.courseName}) with ${resolvedSessionMeta.teacherName}. Start time: ${baselineStart}.`,
          type: isLate ? ('warn' as const) : ('success' as const),
          relatedRoute: '#/app/attendance',
          relatedRecordId: `par_qr_in_${punchDocId}`,
          programId: matchedStudent?.programId || matchedSession.programId,
          departmentId: matchedStudent?.departmentId || matchedSession.departmentId || undefined,
          read: false,
          createdAt: nowIso(),
        };

        const nextErp = {
          ...latestErp,
          attendanceRecords: [
            ...latestErp.attendanceRecords.filter((r) => !(r.sessionId === matchedSession.id && r.id === punchDocId)),
            record,
          ],
          notifications: [teacherNotif, parentNotif, ...latestErp.notifications],
        };
        saveERPState(nextErp, collegeId);
        setErpSnapshot(nextErp);
      }

      // 3. Save Guest Device Binding for security, privacy & same-device Punch-OUT
      const newPunchEntry: GuestDevicePunchEntry = {
        sessionId: resolvedSessionMeta.sessionId,
        token: resolvedSessionMeta.token,
        collegeId,
        studentId: resolvedStudentId,
        admissionNumber: verifiedStudent.admissionNumber,
        studentName: verifiedStudent.studentDisplayName,
        courseCode: resolvedSessionMeta.courseCode,
        courseName: resolvedSessionMeta.courseName,
        teacherName: resolvedSessionMeta.teacherName,
        scheduledStart: resolvedSessionMeta.scheduledStart,
        scheduledEnd: resolvedSessionMeta.scheduledEnd,
        actualStartTime: resolvedSessionMeta.actualStartTime,
        gracePeriodMinutes: grace,
        inAt: arrivalTime,
        status: isLate ? 'late' : 'present',
        lateMinutes,
        deviceFingerprint,
      };

      const nextBinding: GuestDeviceBinding = {
        deviceFingerprint,
        collegeId,
        studentId: resolvedStudentId,
        admissionNumber: verifiedStudent.admissionNumber,
        classNumber: verifiedStudent.classNumber,
        studentName: verifiedStudent.studentDisplayName,
        fatherName: verifiedStudent.fatherName || cleanFather,
        mobile: verifiedStudent.mobile || mobile.trim(),
        boundAt: binding?.boundAt || nowIso(),
        punchedSessions: {
          ...(binding?.punchedSessions || {}),
          [resolvedSessionMeta.sessionId]: newPunchEntry,
        },
      };
      saveGuestDeviceBinding(nextBinding);
      setBinding(nextBinding);

      if (isLate) {
        setLateAlertInfo({
          arrivalTime,
          startTime: baselineStart,
          scheduledStart: resolvedSessionMeta.scheduledStart,
          graceMinutes: grace,
          lateMinutes,
          courseLabel: `${resolvedSessionMeta.courseCode} — ${resolvedSessionMeta.courseName}`,
        });
      }

      setStatusBanner({
        type: isLate ? 'warn' : 'success',
        title: isLate ? `Late Punch-IN Recorded (+${lateMinutes}m)` : 'Punch-IN Attendance Marked!',
        message: isLate
          ? `IN: ${arrivalTime}. Ap class start (${baselineStart}) se ${grace} minute ke baad aye hain is liye LATE mark hua hai. Out punch class khatam hone (${resolvedSessionMeta.scheduledEnd || 'end'}) par ho ga.`
          : `IN: ${arrivalTime} · ${resolvedSessionMeta.courseCode}. Teacher terminal par ap ka status live update ho gaya hai. Out punch class khatam hone (${resolvedSessionMeta.scheduledEnd || 'end'}) par ho ga.`,
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const executeGuestPunchOut = async (earlyReason?: string) => {
    if (!resolvedSessionMeta || !currentPunchEntry) return;

    // Security Check: Without student login, Punch-OUT is ONLY allowed from the exact same device!
    const isSameBoundDevice =
      currentPunchEntry.deviceFingerprint === deviceFingerprint ||
      binding?.deviceFingerprint === deviceFingerprint;

    if (!isSameBoundDevice) {
      setRequiresLoginForOut(true);
      setStatusBanner({
        type: 'error',
        title: 'Student Login Required for Punch-Out',
        message:
          'Security Rule: Doosri device se Punch-OUT karne ke liye Student Portal Login lazmi hai (sirf usi device se without login OUT ho sakta hai jis se IN/OUT kiya gaya ho).',
      });
      return;
    }

    const exitTime = new Date().toTimeString().slice(0, 5);
    const schedEnd = currentPunchEntry.scheduledEnd || resolvedSessionMeta.scheduledEnd || '';
    const isClassStillRunning =
      resolvedSessionMeta.status === 'open' ||
      (schedEnd ? timeToMinutes(exitTime) < timeToMinutes(schedEnd) : false);

    if (isClassStillRunning && !(earlyReason || '').trim()) {
      setEarlyOutReason('');
      setShowEarlyOutModal(true);
      return;
    }

    const trimmedReason = (earlyReason || '').trim();
    const isEarlyOut = Boolean(isClassStillRunning);
    const latestErp = loadERPState(collegeId);

    const existingRec = latestErp.attendanceRecords.find(
      (r) =>
        r.sessionId === resolvedSessionMeta.sessionId &&
        (r.studentId === currentPunchEntry.studentId || r.id === punchDocId)
    );

    if (existingRec && existingRec.deviceFingerprint && existingRec.deviceFingerprint !== deviceFingerprint) {
      setRequiresLoginForOut(true);
      setStatusBanner({
        type: 'error',
        title: 'Student Login Required for Punch-Out',
        message: 'Punch-IN doosri device se hua tha. Punch-OUT karne ke liye Student Login karein.',
      });
      return;
    }

    setIsSubmitting(true);
    try {
      // 1. Update Firestore punch doc so Teacher receives live Early-Out message notification & dashboard alert
      if (!resolvedSessionMeta.sessionId.startsWith('guest_sess_')) {
        try {
          const punchPatch: Record<string, unknown> = {
            exitTime: exitTime.slice(0, 16),
            outDeviceFingerprint: deviceFingerprint.slice(0, 100),
            isEarlyOut,
            earlyOutStatus: isEarlyOut ? 'with_teacher' : 'none',
            updatedAt: serverTimestamp(),
          };
          if (isEarlyOut && trimmedReason) {
            punchPatch.earlyOutReason = trimmedReason.slice(0, 500);
          }
          await updateDoc(
            doc(db, 'colleges', collegeId, 'qr_sessions', resolvedSessionMeta.sessionId, 'punches', punchDocId),
            punchPatch
          );
        } catch (err) {
          handleFirestoreError(
            err,
            OperationType.UPDATE,
            `colleges/${collegeId}/qr_sessions/${resolvedSessionMeta.sessionId}/punches/${punchDocId}`
          );
        }
      }

      // 2. Also update local college ERP state if available in this browser
      if (existingRec) {
        const stu = latestErp.students.find((s) => s.id === existingRec.studentId);
        const course = latestErp.courses.find((c) => c.id === existingRec.courseId);
        const teacher = latestErp.teachers.find((t) => t.id === existingRec.teacherId);
        const exitLabel = isEarlyOut
          ? `Early OUT (${trimmedReason})`
          : 'Class completed — Standard same-device punch-out';

        const earlyOutReq: EarlyOutRequest | null = isEarlyOut
          ? {
              id: `eor_${existingRec.id}`,
              attendanceRecordId: existingRec.id,
              sessionId: existingRec.sessionId,
              studentId: existingRec.studentId,
              studentName: stu?.name || currentPunchEntry.studentName,
              admissionNumber: stu?.admissionNumber || currentPunchEntry.admissionNumber,
              classNumber: stu?.classNumber,
              courseId: existingRec.courseId,
              courseName: course ? `${course.code} — ${course.name}` : resolvedSessionMeta.courseName,
              teacherId: existingRec.teacherId,
              teacherName: teacher?.name || resolvedSessionMeta.teacherName,
              date: existingRec.date,
              arrivalTime: existingRec.arrivalTime || currentPunchEntry.inAt,
              exitTime,
              scheduledEnd: schedEnd || undefined,
              reason: trimmedReason,
              status: 'with_teacher',
              programId: stu?.programId || existingRec.programId,
              departmentId: stu?.departmentId || existingRec.departmentId,
              requestedAt: nowIso(),
            }
          : null;

        const newNotifications = [...latestErp.notifications];
        newNotifications.unshift({
          id: uid('ntf'),
          recipientId: existingRec.studentId,
          recipientRole: 'parent',
          title: isEarlyOut
            ? `EARLY OUT SUBMITTED: ${stu?.name || currentPunchEntry.studentName}`
            : `Ward Punch-Out: ${stu?.name || currentPunchEntry.studentName}`,
          message: isEarlyOut
            ? `${stu?.name || currentPunchEntry.studentName} punched OUT early at ${exitTime} (IN: ${currentPunchEntry.inAt}). Reason: "${trimmedReason}". Sent to Teacher → Chairman → Parent.`
            : `${stu?.name || currentPunchEntry.studentName} punched OUT at ${exitTime} (IN: ${currentPunchEntry.inAt}) after ${resolvedSessionMeta.courseCode}.`,
          type: isEarlyOut ? 'warn' : 'info',
          relatedRoute: '#/app/attendance',
          relatedRecordId: `par_qr_out_${punchDocId}`,
          programId: stu?.programId,
          departmentId: stu?.departmentId,
          read: false,
          createdAt: nowIso(),
        });

        if (isEarlyOut && earlyOutReq) {
          newNotifications.unshift({
            id: uid('ntf'),
            recipientId: existingRec.teacherId || undefined,
            recipientRole: 'teacher',
            title: `Early Out Message: ${earlyOutReq.studentName}`,
            message: `${earlyOutReq.studentName} (${earlyOutReq.admissionNumber || ''}) punched OUT early at ${exitTime} (IN: ${currentPunchEntry.inAt}). Message: "${trimmedReason}". Please approve & forward to Chairman.`,
            type: 'warn',
            relatedRoute: '#/app/qr/start',
            relatedRecordId: `qr_out_${punchDocId}`,
            programId: stu?.programId,
            departmentId: stu?.departmentId,
            read: false,
            createdAt: nowIso(),
          });
        }

        const nextErp = {
          ...latestErp,
          attendanceRecords: latestErp.attendanceRecords.map((r) =>
            r.id === existingRec.id
              ? {
                  ...r,
                  exitTime,
                  outDeviceFingerprint: deviceFingerprint,
                  scheduledEnd: schedEnd || r.scheduledEnd,
                  isEarlyOut,
                  earlyOutReason: isEarlyOut ? trimmedReason : undefined,
                  earlyOutStatus: isEarlyOut ? ('with_teacher' as const) : undefined,
                  remarks: isEarlyOut ? `Early OUT: ${trimmedReason}` : 'Class completed — Standard punch-out',
                }
              : r
          ),
          exitRecords: [
            ...latestErp.exitRecords,
            {
              id: `ex_${punchDocId}`,
              studentId: existingRec.studentId,
              courseId: existingRec.courseId,
              date: existingRec.date,
              entryTime: existingRec.arrivalTime || currentPunchEntry.inAt,
              exitTime,
              scheduledEnd: schedEnd || undefined,
              isEarlyOut,
              earlyOutStatus: isEarlyOut ? ('with_teacher' as const) : undefined,
              reason: exitLabel,
              recordedBy: 'guest_same_device',
              auto: true,
            },
          ],
          earlyOutRequests: earlyOutReq
            ? [
                earlyOutReq,
                ...(latestErp.earlyOutRequests || []).filter((e) => e.id !== earlyOutReq.id),
              ]
            : latestErp.earlyOutRequests || [],
          notifications: newNotifications,
        };
        saveERPState(nextErp, collegeId);
        setErpSnapshot(nextErp);
      }

      if (binding) {
        const updatedBinding: GuestDeviceBinding = {
          ...binding,
          punchedSessions: {
            ...binding.punchedSessions,
            [resolvedSessionMeta.sessionId]: {
              ...currentPunchEntry,
              outAt: exitTime,
              isEarlyOut,
              earlyOutReason: isEarlyOut ? trimmedReason : undefined,
              earlyOutStatus: isEarlyOut ? 'with_teacher' : undefined,
              outDeviceFingerprint: deviceFingerprint,
            },
          },
        };
        saveGuestDeviceBinding(updatedBinding);
        setBinding(updatedBinding);
      }

      setShowEarlyOutModal(false);
      setEarlyOutReason('');
      setStatusBanner({
        type: isEarlyOut ? 'warn' : 'success',
        title: isEarlyOut ? `Early Punch-OUT Submitted (${exitTime})` : `Punch-OUT Recorded (${exitTime})`,
        message: isEarlyOut
          ? `Early Out reason "${trimmedReason}" Teacher ko bhej diya gaya hai. Teacher approval ke baad Chairman & Parent ko notification jaye ga.`
          : `Same-device Punch-OUT (${exitTime}) mukammal ho gaya hai. Parent ko update bhej diya gaya hai.`,
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-100 py-6 px-4 sm:px-6 flex flex-col justify-between">
      <div className="max-w-xl w-full mx-auto space-y-5">
        {/* Top Bar */}
        <div className="flex items-center justify-between gap-3 bg-white px-4 py-3 rounded-2xl border border-slate-200 shadow-xs">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0">
              <QrCode size={18} />
            </div>
            <div>
              <h1 className="text-sm font-extrabold text-slate-900">Quick QR Attendance Terminal</h1>
              <p className="text-[11px] text-slate-500">Device-Secured Scan (No Student Login Required for IN)</p>
            </div>
          </div>

          <button
            type="button"
            onClick={onGoToLogin}
            className="px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center gap-1.5 transition-colors shrink-0 cursor-pointer"
          >
            <ArrowLeft size={13} />
            <span>Portal Login</span>
          </button>
        </div>

        {/* Status Banner */}
        {statusBanner && (
          <div
            className={`p-4 rounded-2xl border text-xs flex items-start gap-3 shadow-xs ${
              statusBanner.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : statusBanner.type === 'warn'
                ? 'bg-amber-50 border-amber-200 text-amber-950'
                : statusBanner.type === 'error'
                ? 'bg-rose-50 border-rose-200 text-rose-900'
                : 'bg-indigo-50 border-indigo-200 text-indigo-900'
            }`}
          >
            <div className="shrink-0 mt-0.5">
              {statusBanner.type === 'success' ? (
                <CheckCircle2 size={18} className="text-emerald-600" />
              ) : statusBanner.type === 'error' ? (
                <ShieldAlert size={18} className="text-rose-600" />
              ) : (
                <AlertTriangle size={18} className="text-amber-600" />
              )}
            </div>
            <div className="space-y-1 flex-1">
              <div className="font-extrabold">{statusBanner.title}</div>
              <p className="leading-relaxed">{statusBanner.message}</p>
              {requiresLoginForOut && (
                <button
                  type="button"
                  onClick={onGoToLogin}
                  className="mt-2 px-3.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <LogIn size={13} />
                  <span>Open Student Login to Punch Out</span>
                </button>
              )}
            </div>
          </div>
        )}

        {/* Active Scanned Class Info Card */}
        {resolvedSessionMeta ? (
          <div className="bg-gradient-to-br from-slate-900 to-indigo-950 text-white p-5 rounded-3xl shadow-md space-y-3 border border-indigo-900">
            <div className="flex items-center justify-between gap-2">
              <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-400/30 text-[10px] font-black uppercase tracking-wider">
                {resolvedSessionMeta.status === 'open' ? '● Live Class Session' : 'Class Session Closed'}
              </span>
              <span className="font-mono text-xs text-amber-300 font-bold">
                Code: {resolvedSessionMeta.token || 'LINKED'}
              </span>
            </div>

            <div>
              <h2 className="text-lg font-extrabold">
                {resolvedSessionMeta.courseCode} — {resolvedSessionMeta.courseName}
              </h2>
              <p className="text-xs text-slate-300 mt-0.5">
                Instructor: {resolvedSessionMeta.teacherName}
                {resolvedSessionMeta.departmentName ? ` · ${resolvedSessionMeta.departmentName}` : ''}
                {resolvedSessionMeta.semesterName ? ` · ${resolvedSessionMeta.semesterName}` : ''}
                {resolvedSessionMeta.sectionName ? ` · Section ${resolvedSessionMeta.sectionName}` : ''} ·{' '}
                {resolvedSessionMeta.className}
              </p>
            </div>

            <div className="grid grid-cols-3 gap-2 p-2.5 rounded-xl bg-white/10 text-[11px] font-mono tabular-nums">
              <div>
                <span className="block text-[10px] text-slate-400 font-sans">Timetable</span>
                <span className="font-bold">
                  {resolvedSessionMeta.scheduledStart || '—'}–{resolvedSessionMeta.scheduledEnd || '—'}
                </span>
              </div>
              <div>
                <span className="block text-[10px] text-slate-400 font-sans">Class Started</span>
                <span className="font-bold text-indigo-200">{resolvedSessionMeta.actualStartTime || '—'}</span>
              </div>
              <div>
                <span className="block text-[10px] text-slate-400 font-sans">Late Threshold</span>
                <span className="font-bold text-amber-300">+{resolvedSessionMeta.gracePeriodMinutes} min</span>
              </div>
            </div>
          </div>
        ) : null}

        {/* Camera / Image / Token Scanner Box */}
        <div className="bg-white p-5 rounded-3xl border border-slate-200 shadow-xs space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2 font-bold text-slate-800 text-sm">
              <Camera size={17} className="text-indigo-600" />
              <span>Scan Projector QR Code</span>
            </div>
            {isCameraActive ? (
              <button
                type="button"
                onClick={stopCamera}
                className="px-3 py-1.5 rounded-xl bg-rose-50 text-rose-700 font-bold text-xs flex items-center gap-1.5 cursor-pointer"
              >
                <CameraOff size={14} />
                <span>Stop Camera</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={startCamera}
                className="px-3.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer"
              >
                <Camera size={14} />
                <span>Open Camera</span>
              </button>
            )}
          </div>

          {isCameraActive && (
            <div className="relative mx-auto max-w-xs rounded-2xl overflow-hidden bg-black aspect-square border-2 border-indigo-500">
              <video ref={videoRef} playsInline autoPlay muted className="w-full h-full object-cover" />
              <div className="absolute inset-8 border-2 border-dashed border-emerald-400 rounded-2xl pointer-events-none" />
            </div>
          )}

          {cameraError && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700">{cameraError}</div>
          )}

          <div className="flex flex-col sm:flex-row gap-2">
            <form onSubmit={handleApplyManualToken} className="flex-1 flex gap-2">
              <input
                type="text"
                value={manualInput}
                onChange={(e) => setManualInput(e.target.value)}
                placeholder="4-char code (e.g. 7K9M) or paste QR link"
                className="flex-1 px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-mono font-bold uppercase focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
              <button
                type="submit"
                className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold whitespace-nowrap cursor-pointer"
              >
                Load QR
              </button>
            </form>

            <label className="cursor-pointer px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs flex items-center justify-center gap-1.5 whitespace-nowrap">
              <Upload size={14} />
              <span>Upload QR Image</span>
              <input type="file" accept="image/*" onChange={handleImageUpload} className="hidden" />
            </label>
          </div>
        </div>

        {/* Already Punched IN Status OR Guest Details Entry */}
        {currentPunchEntry ? (
          <div className="bg-white p-6 rounded-3xl border-2 border-emerald-500/40 shadow-sm space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                  <ShieldCheck size={22} />
                </div>
                <div>
                  <h3 className="text-sm font-extrabold text-slate-900">
                    Attendance Already Punched IN!
                  </h3>
                  <p className="text-xs text-slate-600">
                    {currentPunchEntry.studentName} · Roll/Adm: <strong>{currentPunchEntry.admissionNumber}</strong>
                  </p>
                </div>
              </div>
              <span
                className={`px-2.5 py-1 rounded-lg text-[11px] font-black uppercase ${
                  currentPunchEntry.status === 'late'
                    ? 'bg-amber-100 text-amber-800'
                    : 'bg-emerald-100 text-emerald-800'
                }`}
              >
                {currentPunchEntry.status}
              </span>
            </div>

            <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 text-xs space-y-1.5">
              <div className="flex items-center justify-between font-mono tabular-nums">
                <span>
                  Punch IN: <strong className="text-emerald-700">{currentPunchEntry.inAt}</strong>
                </span>
                <span>
                  Punch OUT: <strong className="text-indigo-700">{currentPunchEntry.outAt || 'Pending Class End'}</strong>
                </span>
              </div>
              {!currentPunchEntry.outAt ? (
                <p className="text-slate-600 pt-1 border-t border-slate-200/70">
                  Ap ka attendance already punch IN ho chuka hai. Out punch ap ki class khatam hone par (
                  <strong>{currentPunchEntry.scheduledEnd || resolvedSessionMeta?.scheduledEnd || 'Class End'}</strong>) ho ga.
                </p>
              ) : currentPunchEntry.isEarlyOut ? (
                <div className="pt-1.5 border-t border-slate-200/70 space-y-1">
                  <p className="text-amber-800 font-semibold">
                    Early OUT Message ({currentPunchEntry.earlyOutReason}) · Status:{' '}
                    <span className="uppercase font-black">
                      {currentPunchEntry.earlyOutStatus === 'with_teacher'
                        ? 'With Teacher'
                        : currentPunchEntry.earlyOutStatus === 'with_chairman'
                          ? 'Forwarded to Chairman'
                          : currentPunchEntry.earlyOutStatus || 'with_teacher'}
                    </span>
                  </p>
                  {currentPunchEntry.teacherRemarks && (
                    <p className="text-[11px] text-indigo-800">Teacher Note: {currentPunchEntry.teacherRemarks}</p>
                  )}
                  {currentPunchEntry.chairmanRemarks && (
                    <p className="text-[11px] text-emerald-800">Chairman Note: {currentPunchEntry.chairmanRemarks}</p>
                  )}
                </div>
              ) : (
                <p className="text-emerald-700 font-semibold pt-1 border-t border-slate-200/70">
                  Standard Class Punch-OUT Completed!
                </p>
              )}
            </div>

            {!currentPunchEntry.outAt && (
              <div className="space-y-2">
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => executeGuestPunchOut()}
                  className="w-full py-3 rounded-2xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white font-bold text-xs flex items-center justify-center gap-2 shadow-md shadow-indigo-600/20 cursor-pointer"
                >
                  <DoorOpen size={15} />
                  <span>
                    {resolvedSessionMeta?.status === 'closed'
                      ? 'Punch Out Attendance (Same Device Verified)'
                      : 'Early Punch Out / Leave Class Early'}
                  </span>
                </button>
                <p className="text-[11px] text-center text-slate-500 flex items-center justify-center gap-1">
                  <Lock size={11} />
                  <span>
                    Verified same device bound to your record. Early punch-out during class requires Teacher → Chairman approval.
                  </span>
                </p>
              </div>
            )}

            <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
              <span className="text-[11px] text-slate-500">Registered Student Portal Access</span>
              <button
                type="button"
                onClick={onGoToLogin}
                className="px-3.5 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-[11px] flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <LogIn size={13} />
                <span>View Full Details in Student Portal</span>
              </button>
            </div>
          </div>
        ) : (
          <form
            onSubmit={handleGuestPunchIn}
            className="bg-white p-6 rounded-3xl border border-slate-200 shadow-xs space-y-4"
          >
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
              <div>
                <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                  <UserCheck size={16} className="text-indigo-600" />
                  <span>Student Verification Details</span>
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Bina login ke attendance lagane ke liye apna Roll/Admission Number aur Name darj karein. Yeh device ap ke naam par lock ho gi.
                </p>
              </div>
              {binding && (
                <button
                  type="button"
                  onClick={() => {
                    clearGuestDeviceBinding();
                    setBinding(null);
                    setAdmissionNumber('');
                    setStudentName('');
                    setFatherName('');
                    setMobile('');
                  }}
                  className="text-[11px] text-slate-400 hover:text-rose-600 underline shrink-0 cursor-pointer"
                >
                  Reset Device Info
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Admission / Roll No *</label>
                <input
                  type="text"
                  required
                  value={admissionNumber}
                  onChange={(e) => setAdmissionNumber(e.target.value)}
                  placeholder="e.g. BT-MECH-2026-01 or MECH-01"
                  className="w-full px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-200 font-mono focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Student Full Name *</label>
                <input
                  type="text"
                  required
                  value={studentName}
                  onChange={(e) => setStudentName(e.target.value)}
                  placeholder="e.g. Kashif Ali"
                  className="w-full px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-200 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Father Name *</label>
                <input
                  type="text"
                  required
                  value={fatherName}
                  onChange={(e) => setFatherName(e.target.value)}
                  placeholder="Father Name"
                  className="w-full px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-200 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Mobile Number</label>
                <input
                  type="text"
                  value={mobile}
                  onChange={(e) => setMobile(e.target.value)}
                  placeholder="0300-1234567"
                  className="w-full px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-200 font-mono focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={!resolvedSessionMeta || isSubmitting}
              className="w-full py-3 rounded-2xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white font-bold text-xs shadow-md shadow-indigo-600/20 flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <CheckCircle2 size={16} />
              <span>{isSubmitting ? 'Syncing Punch-IN...' : 'Verify Details & Punch IN Attendance'}</span>
            </button>
          </form>
        )}
      </div>

      {/* 15-Minute Late Rule Popup */}
      {lateAlertInfo && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/65 backdrop-blur-xs">
          <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-start justify-between gap-2 pb-2 border-b border-slate-100">
              <div className="flex items-center gap-2 text-amber-700 font-extrabold text-sm">
                <Clock size={18} />
                <span>15-Minute Late Arrival Notice</span>
              </div>
              <button
                type="button"
                onClick={() => setLateAlertInfo(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700"
              >
                <X size={16} />
              </button>
            </div>
            <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-950 space-y-1.5">
              <p className="font-bold">{lateAlertInfo.courseLabel}</p>
              <p>
                Class started at <strong>{lateAlertInfo.startTime}</strong>
                {lateAlertInfo.scheduledStart ? ` (Timetable: ${lateAlertInfo.scheduledStart})` : ''}. Your scan time is{' '}
                <strong>{lateAlertInfo.arrivalTime}</strong> (<strong>+{lateAlertInfo.lateMinutes} minutes late</strong>).
              </p>
              <p>
                Because arrival exceeded the <strong>{lateAlertInfo.graceMinutes}-minute</strong> grace window, your status is marked <strong>LATE</strong> (3 Late punches = 1 Absent).
              </p>
            </div>
            <button
              type="button"
              onClick={() => setLateAlertInfo(null)}
              className="w-full py-2.5 rounded-xl bg-slate-900 text-white font-bold text-xs cursor-pointer"
            >
              Understood
            </button>
          </div>
        </div>
      )}

      {/* Early Out Reason Popup */}
      {showEarlyOutModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/65 backdrop-blur-xs">
          <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <h3 className="font-bold text-slate-900 text-sm">Early Class Punch-Out Reason Required</h3>
              <button
                type="button"
                onClick={() => setShowEarlyOutModal(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700"
              >
                <X size={16} />
              </button>
            </div>

            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-950">
              Class abhi chal rahi hai
              {resolvedSessionMeta?.scheduledEnd ? ` (End Time: ${resolvedSessionMeta.scheduledEnd})` : ''}. Class ke darmiyan OUT punch karne ke liye reason darj karein — yeh request <strong>Class Teacher</strong> ke paas approval ke liye jaye gi, phir <strong>Chairman</strong> approve kar ke ap ke <strong>Parent</strong> ko send karein ge.
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!earlyOutReason.trim()) return;
                executeGuestPunchOut(earlyOutReason.trim());
              }}
              className="space-y-3 text-xs"
            >
              <div>
                <label className="block font-bold text-slate-700 mb-1">Early Out Reason *</label>
                <textarea
                  rows={3}
                  required
                  value={earlyOutReason}
                  onChange={(e) => setEarlyOutReason(e.target.value)}
                  placeholder="e.g. Medical emergency, Chairman office call, family urgent work..."
                  className="w-full p-2.5 rounded-xl bg-slate-50 border border-slate-200 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowEarlyOutModal(false)}
                  className="px-4 py-2 rounded-xl bg-slate-100 font-semibold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 font-bold text-white cursor-pointer"
                >
                  Submit Early Out for Teacher Approval
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <footer className="text-center text-xs text-slate-500 mt-8 pt-4">
        © {new Date().getFullYear()} College Management ERP ·{' '}
        <span className="font-semibold text-slate-700">Powered by Sohail&apos;s Digital Solution</span>
      </footer>
    </div>
  );
};
