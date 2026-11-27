import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { auth, storage } from '../firebase';

export interface UploadedImageResult {
  url: string;
  storedAs: 'cloud_url' | 'compressed_fallback';
}

export function isHttpImageUrl(val?: string | null): boolean {
  return Boolean(val && /^https?:\/\/.+/i.test(val.trim()));
}

function loadImageElement(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = (err) => {
      URL.revokeObjectURL(objectUrl);
      reject(err);
    };
    img.src = objectUrl;
  });
}

async function compressPortraitToBlob(
  file: File,
  maxDimension: number,
  quality: number
): Promise<Blob> {
  const img = await loadImageElement(file);
  const scale = Math.min(1, maxDimension / Math.max(img.width, img.height));
  const targetW = Math.max(120, Math.round(img.width * scale));
  const targetH = Math.max(120, Math.round(img.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable');

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, targetW, targetH);
  ctx.drawImage(img, 0, 0, targetW, targetH);

  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) reject(new Error('Failed to encode portrait image'));
        else resolve(blob);
      },
      'image/jpeg',
      quality
    );
  });
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = (err) => reject(err);
    reader.readAsDataURL(blob);
  });
}

/**
 * Compresses an uploaded face/profile photo and uploads it to Firebase Storage
 * so the database stores a compact Download URL instead of large raw blobs.
 * Falls back cleanly to a compact compressed portrait only if Storage upload
 * is unavailable (e.g. offline/demo session).
 */
export async function uploadPortraitImage({
  file,
  category,
  recordId,
  collegeId,
}: {
  file: File;
  category: 'students' | 'profiles' | 'staff';
  recordId: string;
  collegeId?: string | null;
}): Promise<UploadedImageResult> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Please choose a valid image file (JPG, PNG, or WebP).');
  }
  if (file.size > 8 * 1024 * 1024) {
    throw new Error('Selected image is too large (max 8MB).');
  }

  // Produce crisp 480px portrait first for cloud storage
  const crispBlob = await compressPortraitToBlob(file, 480, 0.86);
  const safeCollege = (collegeId || 'default').replace(/[^a-zA-Z0-9_-]/g, '_');
  const safeId = (recordId || 'img').replace(/[^a-zA-Z0-9_-]/g, '_');

  if (auth.currentUser) {
    try {
      const storagePath = `colleges/${safeCollege}/${category}/${safeId}_${Date.now()}.jpg`;
      const storageRef = ref(storage, storagePath);
      await uploadBytes(storageRef, crispBlob, {
        contentType: 'image/jpeg',
        cacheControl: 'public,max-age=31536000',
      });
      const downloadUrl = await getDownloadURL(storageRef);
      return { url: downloadUrl, storedAs: 'cloud_url' };
    } catch (err) {
      console.warn('Cloud Storage upload fallback triggered:', err);
    }
  }

  // Lightweight fallback (280px, ~12-18KB) so Firestore doc limit is preserved
  const compactBlob = await compressPortraitToBlob(file, 280, 0.78);
  const compactDataUrl = await blobToDataUrl(compactBlob);
  return { url: compactDataUrl, storedAs: 'compressed_fallback' };
}
