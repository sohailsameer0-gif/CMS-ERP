import QRCode from 'qrcode';
import jsQR from 'jsqr';
import { AttendanceSession } from '../types/erp';
import { formatTime, getDeviceFingerprint, QREngine } from './calculations';

export interface ParsedQrPayload {
  token: string;
  collegeId?: string;
  sessionId?: string;
  courseCode?: string;
  courseName?: string;
  teacherName?: string;
  sectionId?: string;
  sectionName?: string;
  programId?: string;
  departmentId?: string;
  departmentName?: string;
  semesterId?: string;
  semesterName?: string;
  className?: string;
  date?: string;
  scheduledStart?: string;
  scheduledEnd?: string;
  actualStartTime?: string;
  gracePeriodMinutes?: number;
  raw: string;
}

export function buildStudentLookupKey(rawCode: string): string {
  const cleaned = (rawCode || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  if (!cleaned) return '';
  return `k_${cleaned}`.slice(0, 64);
}

export function normalizePersonName(name: string): string {
  return (name || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

export interface GuestDevicePunchEntry {
  sessionId: string;
  token: string;
  collegeId: string;
  studentId: string;
  admissionNumber: string;
  studentName: string;
  courseCode?: string;
  courseName?: string;
  teacherName?: string;
  scheduledStart?: string;
  scheduledEnd?: string;
  actualStartTime?: string;
  gracePeriodMinutes?: number;
  inAt: string;
  status: 'present' | 'late';
  lateMinutes: number;
  outAt?: string;
  isEarlyOut?: boolean;
  earlyOutReason?: string;
  earlyOutStatus?: 'with_teacher' | 'with_chairman' | 'approved' | 'rejected';
  deviceFingerprint: string;
  outDeviceFingerprint?: string;
}

export interface GuestDeviceBinding {
  deviceFingerprint: string;
  collegeId: string;
  studentId?: string;
  admissionNumber: string;
  classNumber?: string;
  studentName: string;
  fatherName?: string;
  mobile?: string;
  boundAt: string;
  punchedSessions: Record<string, GuestDevicePunchEntry>;
}

const GUEST_DEVICE_BINDING_KEY = 'gct_qr_device_binding_v1';

export function buildSessionQrUrl(
  session: AttendanceSession,
  collegeId: string,
  meta?: {
    courseCode?: string;
    courseName?: string;
    teacherName?: string;
    sectionName?: string;
    departmentName?: string;
    semesterName?: string;
  }
): string {
  const origin =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : 'https://college-erp.local';

  const params = new URLSearchParams();
  params.set('c', collegeId || 'col_gct_peshawar');
  params.set('s', session.id);
  params.set('t', session.qrToken);
  if (meta?.courseCode) params.set('cn', meta.courseCode);
  if (meta?.courseName) params.set('ct', meta.courseName.slice(0, 64));
  if (meta?.teacherName) params.set('tn', meta.teacherName.slice(0, 48));
  if (session.programId) params.set('pid', session.programId.slice(0, 48));
  if (session.departmentId) params.set('did', session.departmentId.slice(0, 48));
  if (meta?.departmentName) params.set('dept', meta.departmentName.slice(0, 64));
  if (session.semesterId) params.set('sid', session.semesterId.slice(0, 48));
  if (meta?.semesterName) params.set('sem', meta.semesterName.slice(0, 40));
  if (session.sectionId) params.set('secid', session.sectionId.slice(0, 48));
  if (meta?.sectionName) params.set('sec', meta.sectionName);
  if (session.className) params.set('rm', session.className.slice(0, 32));
  params.set('dt', session.date);
  params.set('st', session.scheduledStart);
  params.set('et', session.scheduledEnd);
  params.set('as', session.actualStartTime || formatTime(session.actualStart));
  params.set('gp', String(session.gracePeriodMinutes || 15));

  return `${origin}/#/qr-scan?${params.toString()}`;
}

export function parseQrScanInput(rawInput: string): ParsedQrPayload {
  const raw = (rawInput || '').trim();
  if (!raw) {
    return { token: '', raw: '' };
  }

  // Handle full URLs or hash URLs like https://host/#/qr-scan?c=...&t=7K9M
  const queryStart = raw.indexOf('?');
  if (queryStart !== -1 && (raw.includes('qr-scan') || raw.includes('t=') || raw.includes('token='))) {
    const queryStr = raw.slice(queryStart + 1).split('#')[0];
    const sp = new URLSearchParams(queryStr);
    const token = (sp.get('t') || sp.get('token') || '').trim().toUpperCase();
    const gpRaw = sp.get('gp');
    const grace = gpRaw ? Number(gpRaw) : undefined;
    return {
      token,
      collegeId: sp.get('c') || undefined,
      sessionId: sp.get('s') || undefined,
      courseCode: sp.get('cn') || undefined,
      courseName: sp.get('ct') || undefined,
      teacherName: sp.get('tn') || undefined,
      programId: sp.get('pid') || undefined,
      departmentId: sp.get('did') || undefined,
      departmentName: sp.get('dept') || undefined,
      semesterId: sp.get('sid') || undefined,
      semesterName: sp.get('sem') || undefined,
      sectionId: sp.get('secid') || undefined,
      sectionName: sp.get('sec') || undefined,
      className: sp.get('rm') || undefined,
      date: sp.get('dt') || undefined,
      scheduledStart: sp.get('st') || undefined,
      scheduledEnd: sp.get('et') || undefined,
      actualStartTime: sp.get('as') || undefined,
      gracePeriodMinutes: grace && !Number.isNaN(grace) ? grace : undefined,
      raw,
    };
  }

  return {
    token: raw.toUpperCase(),
    raw,
  };
}

export async function drawRealQrToCanvas(
  canvas: HTMLCanvasElement,
  text: string,
  width = 260
): Promise<boolean> {
  try {
    await QRCode.toCanvas(canvas, text, {
      width,
      margin: 4,
      errorCorrectionLevel: 'M',
      color: {
        dark: '#0f172a',
        light: '#ffffff',
      },
    });
    return true;
  } catch (err) {
    console.warn('Primary QR render failed, falling back to matrix drawer:', err);
    return QREngine.drawToCanvas(canvas, text);
  }
}

export async function generateQrDataUrl(text: string, width = 280): Promise<string> {
  try {
    return await QRCode.toDataURL(text, {
      width,
      margin: 4,
      errorCorrectionLevel: 'M',
      color: {
        dark: '#0f172a',
        light: '#ffffff',
      },
    });
  } catch (err) {
    console.warn('QR toDataURL failed:', err);
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = width;
    QREngine.drawToCanvas(canvas, text);
    return canvas.toDataURL('image/png');
  }
}

export function decodeQrFromCanvasImageData(imgData: ImageData): string | null {
  try {
    const code = jsQR(imgData.data, imgData.width, imgData.height, {
      inversionAttempts: 'attemptBoth',
    });
    return code?.data?.trim() || null;
  } catch {
    return null;
  }
}

export async function decodeQrFromImageElement(img: HTMLImageElement): Promise<string | null> {
  try {
    const maxDim = 1024;
    const w = img.naturalWidth || img.width || 400;
    const h = img.naturalHeight || img.height || 400;
    const scale = Math.min(1, maxDim / Math.max(w, h));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(w * scale));
    canvas.height = Math.max(1, Math.round(h * scale));
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (ctx) {
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const decoded = decodeQrFromCanvasImageData(imgData);
      if (decoded) return decoded;
    }
  } catch {}

  const BarcodeDetectorClass = (window as any).BarcodeDetector;
  if (BarcodeDetectorClass) {
    try {
      const detector = new BarcodeDetectorClass({ formats: ['qr_code'] });
      const codes = await detector.detect(img);
      if (codes && codes.length > 0 && codes[0]?.rawValue) {
        return String(codes[0].rawValue).trim();
      }
    } catch {}
  }

  return null;
}

export function getGuestDeviceBinding(): GuestDeviceBinding | null {
  try {
    const raw = localStorage.getItem(GUEST_DEVICE_BINDING_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as GuestDeviceBinding;
    if (!parsed || !parsed.admissionNumber) return null;
    return {
      ...parsed,
      deviceFingerprint: parsed.deviceFingerprint || getDeviceFingerprint(),
      punchedSessions: parsed.punchedSessions || {},
    };
  } catch {
    return null;
  }
}

export function saveGuestDeviceBinding(binding: GuestDeviceBinding): void {
  try {
    localStorage.setItem(GUEST_DEVICE_BINDING_KEY, JSON.stringify(binding));
  } catch (e) {
    console.warn('Failed to persist guest QR device binding:', e);
  }
}

export function clearGuestDeviceBinding(): void {
  try {
    localStorage.removeItem(GUEST_DEVICE_BINDING_KEY);
  } catch {}
}
