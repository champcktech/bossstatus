import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import {
  FIELD_LIMITS,
  type AttachmentDoc,
  type AttachmentMimeType,
  type AttachmentSection,
} from '../types/roster';

const WORKSPACE_ID = 'default';

const ALLOWED_MIMES: readonly AttachmentMimeType[] = [
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
];

const blobUrlCache = new Map<string, string>();

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function resolveMimeType(file: File): AttachmentMimeType | null {
  const rawType = file.type.toLowerCase();
  if (rawType === 'image/jpg') return 'image/jpeg';
  if ((ALLOWED_MIMES as readonly string[]).includes(rawType)) {
    return rawType as AttachmentMimeType;
  }
  const lowerName = file.name.toLowerCase();
  if (lowerName.endsWith('.pdf')) return 'application/pdf';
  if (lowerName.endsWith('.jpg') || lowerName.endsWith('.jpeg')) return 'image/jpeg';
  if (lowerName.endsWith('.png')) return 'image/png';
  if (lowerName.endsWith('.webp')) return 'image/webp';
  if (lowerName.endsWith('.gif')) return 'image/gif';
  return null;
}

function loadImageElement(srcUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('ไม่สามารถอ่านไฟล์รูปภาพนี้ได้'));
    img.src = srcUrl;
  });
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  mimeType: string,
  quality: number
): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), mimeType, quality);
  });
}

async function createImageThumbnail(img: HTMLImageElement): Promise<string> {
  const maxThumbDim = 320;
  const scale = Math.min(1, maxThumbDim / Math.max(img.width, img.height, 1));
  const w = Math.max(1, Math.round(img.width * scale));
  const h = Math.max(1, Math.round(img.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(img, 0, 0, w, h);
  const dataUrl = canvas.toDataURL('image/jpeg', 0.72);
  if (dataUrl.length <= FIELD_LIMITS.ATTACHMENT_PREVIEW_MAX) {
    return dataUrl;
  }
  const smaller = canvas.toDataURL('image/jpeg', 0.45);
  return smaller.length <= FIELD_LIMITS.ATTACHMENT_PREVIEW_MAX ? smaller : '';
}

async function compressImageFile(
  file: File,
  mimeType: AttachmentMimeType
): Promise<{
  bytes: Uint8Array;
  finalMimeType: AttachmentMimeType;
  previewDataUrl: string;
}> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await loadImageElement(objectUrl);
    const previewDataUrl = await createImageThumbnail(img);

    // Keep animated GIFs or already-small non-huge images untouched
    if (
      (mimeType === 'image/gif' && file.size <= FIELD_LIMITS.ATTACHMENT_RAW_UPLOAD_MAX) ||
      (file.size <= 450 * 1024 && Math.max(img.width, img.height) <= 1600)
    ) {
      const buf = await file.arrayBuffer();
      return {
        bytes: new Uint8Array(buf),
        finalMimeType: mimeType,
        previewDataUrl,
      };
    }

    const maxDim = 1600;
    const scale = Math.min(1, maxDim / Math.max(img.width, img.height, 1));
    const w = Math.max(1, Math.round(img.width * scale));
    const h = Math.max(1, Math.round(img.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      const buf = await file.arrayBuffer();
      return { bytes: new Uint8Array(buf), finalMimeType: mimeType, previewDataUrl };
    }

    if (mimeType === 'image/png') {
      ctx.clearRect(0, 0, w, h);
      ctx.drawImage(img, 0, 0, w, h);
      const pngBlob = await canvasToBlob(canvas, 'image/png', 0.9);
      if (pngBlob && pngBlob.size <= 600 * 1024) {
        return {
          bytes: new Uint8Array(await pngBlob.arrayBuffer()),
          finalMimeType: 'image/png',
          previewDataUrl,
        };
      }
    }

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);
    const jpegBlob =
      (await canvasToBlob(canvas, 'image/jpeg', 0.82)) ||
      (await canvasToBlob(canvas, 'image/jpeg', 0.65));

    if (!jpegBlob) {
      const buf = await file.arrayBuffer();
      return { bytes: new Uint8Array(buf), finalMimeType: mimeType, previewDataUrl };
    }

    return {
      bytes: new Uint8Array(await jpegBlob.arrayBuffer()),
      finalMimeType: 'image/jpeg',
      previewDataUrl,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

function uint8ArrayToBase64Chunks(bytes: Uint8Array): string[] {
  // Use a block size divisible by 3 so base64 slices concatenate cleanly without mid-stream '=' padding
  const rawBlockSize = 480_000; // 480,000 bytes -> 640,000 base64 chars (< 750,000 rule limit)
  const chunks: string[] = [];

  for (let offset = 0; offset < bytes.length; offset += rawBlockSize) {
    const slice = bytes.subarray(offset, Math.min(offset + rawBlockSize, bytes.length));
    let binary = '';
    const subChunk = 0x8000;
    for (let i = 0; i < slice.length; i += subChunk) {
      binary += String.fromCharCode(...slice.subarray(i, Math.min(i + subChunk, slice.length)));
    }
    chunks.push(btoa(binary));
  }

  return chunks;
}

function base64ChunksToUint8Array(base64Chunks: string[]): Uint8Array {
  const decodedParts: Uint8Array[] = [];
  let totalLength = 0;

  for (const b64 of base64Chunks) {
    const binary = atob(b64);
    const part = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      part[i] = binary.charCodeAt(i);
    }
    decodedParts.push(part);
    totalLength += part.length;
  }

  const combined = new Uint8Array(totalLength);
  let pos = 0;
  for (const part of decodedParts) {
    combined.set(part, pos);
    pos += part.length;
  }
  return combined;
}

export async function uploadAttachmentToFirestore(
  dateStr: string,
  section: AttachmentSection,
  file: File
): Promise<void> {
  const detectedMime = resolveMimeType(file);
  if (!detectedMime) {
    throw new Error(`ไฟล์ "${file.name}" ไม่รองรับ — กรุณาเลือกไฟล์ PDF หรือรูปภาพ (.jpg, .png, .webp, .gif)`);
  }

  let bytes: Uint8Array;
  let finalMimeType: AttachmentMimeType = detectedMime;
  let previewDataUrl = '';

  if (detectedMime === 'application/pdf') {
    if (file.size === 0) {
      throw new Error(`ไฟล์ "${file.name}" มีขนาด 0 ไบต์`);
    }
    if (file.size > FIELD_LIMITS.ATTACHMENT_RAW_UPLOAD_MAX) {
      throw new Error(
        `ไฟล์ PDF "${file.name}" มีขนาด ${formatFileSize(file.size)} เกินกำหนดสูงสุด 4.5 MB`
      );
    }
    bytes = new Uint8Array(await file.arrayBuffer());
  } else {
    const compressed = await compressImageFile(file, detectedMime);
    bytes = compressed.bytes;
    finalMimeType = compressed.finalMimeType;
    previewDataUrl = compressed.previewDataUrl;

    if (bytes.byteLength > FIELD_LIMITS.ATTACHMENT_RAW_UPLOAD_MAX) {
      throw new Error(
        `ไฟล์รูปภาพ "${file.name}" หลังบีบอัดยังมีขนาด ${formatFileSize(bytes.byteLength)} เกินกำหนด 4.5 MB`
      );
    }
  }

  const chunks = uint8ArrayToBase64Chunks(bytes);
  if (chunks.length === 0 || chunks.length > FIELD_LIMITS.ATTACHMENT_MAX_CHUNKS) {
    throw new Error(`ไฟล์ "${file.name}" มีขนาดใหญ่เกินขอบเขตการบันทึก`);
  }

  const cleanFileName =
    file.name.trim().slice(0, FIELD_LIMITS.ATTACHMENT_FILE_NAME_MAX) ||
    (finalMimeType === 'application/pdf' ? 'document.pdf' : 'image.jpg');

  const attachmentId = `att_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const metaPath = `attachments/${attachmentId}`;

  try {
    await setDoc(doc(db, 'attachments', attachmentId), {
      workspaceId: WORKSPACE_ID,
      date: dateStr,
      section,
      fileName: cleanFileName,
      mimeType: finalMimeType,
      fileSize: bytes.byteLength,
      chunkCount: chunks.length,
      previewDataUrl,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, metaPath);
  }

  try {
    await Promise.all(
      chunks.map((chunkData, idx) =>
        setDoc(doc(db, 'attachments', attachmentId, 'chunks', `chunk_${idx}`), {
          workspaceId: WORKSPACE_ID,
          chunkIndex: idx,
          data: chunkData,
          createdAt: serverTimestamp(),
        })
      )
    );
  } catch (error) {
    // Clean up orphaned metadata document if any chunk fails
    await deleteDoc(doc(db, 'attachments', attachmentId)).catch(() => undefined);
    handleFirestoreError(error, OperationType.CREATE, `${metaPath}/chunks`);
  }
}

export async function loadAttachmentBlobUrl(attachment: AttachmentDoc): Promise<string> {
  const cached = blobUrlCache.get(attachment.id);
  if (cached) return cached;

  const chunksPath = `attachments/${attachment.id}/chunks`;
  try {
    const q = query(
      collection(db, 'attachments', attachment.id, 'chunks'),
      where('workspaceId', '==', WORKSPACE_ID)
    );
    const snap = await getDocs(q);
    const ordered = snap.docs
      .map((d) => d.data() as { chunkIndex: number; data: string })
      .sort((a, b) => a.chunkIndex - b.chunkIndex);

    if (ordered.length === 0) {
      throw new Error('ไม่พบข้อมูลไฟล์แนบในฐานข้อมูล');
    }

    const bytes = base64ChunksToUint8Array(ordered.map((c) => c.data));
    const blob = new Blob([bytes.buffer as ArrayBuffer], { type: attachment.mimeType });
    const url = URL.createObjectURL(blob);
    blobUrlCache.set(attachment.id, url);
    return url;
  } catch (error) {
    if (error instanceof Error && error.message === 'ไม่พบข้อมูลไฟล์แนบในฐานข้อมูล') {
      throw error;
    }
    handleFirestoreError(error, OperationType.LIST, chunksPath);
    throw error;
  }
}

export async function deleteAttachmentFromFirestore(attachment: AttachmentDoc): Promise<void> {
  const metaPath = `attachments/${attachment.id}`;
  const chunksPath = `${metaPath}/chunks`;

  try {
    const q = query(
      collection(db, 'attachments', attachment.id, 'chunks'),
      where('workspaceId', '==', WORKSPACE_ID)
    );
    const snap = await getDocs(q);
    await Promise.all(snap.docs.map((d) => deleteDoc(d.ref)));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, chunksPath);
  }

  try {
    await deleteDoc(doc(db, 'attachments', attachment.id));
    const cached = blobUrlCache.get(attachment.id);
    if (cached) {
      URL.revokeObjectURL(cached);
      blobUrlCache.delete(attachment.id);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, metaPath);
  }
}
