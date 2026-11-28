import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  Download,
  ExternalLink,
  Eye,
  FileText,
  Image as ImageIcon,
  Loader2,
  Paperclip,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { formatFileSize, loadAttachmentBlobUrl } from '../lib/attachments';
import {
  FIELD_LIMITS,
  type AttachmentDoc,
  type AttachmentSection,
} from '../types/roster';

interface AttachmentsSectionProps {
  date: string;
  section: AttachmentSection;
  attachments: AttachmentDoc[];
  readOnly?: boolean;
  onUploadFiles?: (
    dateStr: string,
    section: AttachmentSection,
    files: FileList
  ) => Promise<void>;
  onDeleteAttachment?: (attachment: AttachmentDoc) => Promise<void>;
}

export const AttachmentsSection: React.FC<AttachmentsSectionProps> = ({
  date,
  section,
  attachments,
  readOnly = false,
  onUploadFiles,
  onDeleteAttachment,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [uploading, setUploading] = useState(false);
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [previewItem, setPreviewItem] = useState<{
    doc: AttachmentDoc;
    blobUrl: string;
  } | null>(null);

  const sectionAttachments = attachments.filter((a) => a.section === section);
  const maxReached = sectionAttachments.length >= FIELD_LIMITS.ATTACHMENT_MAX_PER_SECTION;

  if (readOnly && sectionAttachments.length === 0) {
    return null;
  }

  const handleFilesSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0 || !onUploadFiles) return;

    setErrorMsg(null);
    const remainingSlots =
      FIELD_LIMITS.ATTACHMENT_MAX_PER_SECTION - sectionAttachments.length;
    if (remainingSlots <= 0) {
      setErrorMsg(
        `แนบได้สูงสุด ${FIELD_LIMITS.ATTACHMENT_MAX_PER_SECTION} ไฟล์ต่อรายการต่อวัน`
      );
      e.target.value = '';
      return;
    }

    setUploading(true);
    try {
      await onUploadFiles(date, section, files);
    } catch (err: unknown) {
      const message =
        err instanceof Error
          ? err.message
          : 'ไม่สามารถอัปโหลดไฟล์แนบได้ กรุณาลองใหม่อีกครั้ง';
      setErrorMsg(message);
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleOpenPreview = async (att: AttachmentDoc) => {
    setErrorMsg(null);
    setLoadingId(att.id);
    try {
      const blobUrl = await loadAttachmentBlobUrl(att);
      setPreviewItem({ doc: att, blobUrl });
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error ? err.message : 'ไม่สามารถเปิดไฟล์แนบได้'
      );
    } finally {
      setLoadingId(null);
    }
  };

  const handleDownload = async (att: AttachmentDoc) => {
    setErrorMsg(null);
    setLoadingId(att.id);
    try {
      const blobUrl = await loadAttachmentBlobUrl(att);
      const a = document.createElement('a');
      a.href = blobUrl;
      a.download = att.fileName;
      a.click();
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error ? err.message : 'ไม่สามารถดาวน์โหลดไฟล์แนบได้'
      );
    } finally {
      setLoadingId(null);
    }
  };

  const handleDelete = async (att: AttachmentDoc) => {
    if (!onDeleteAttachment) return;
    setErrorMsg(null);
    setDeletingId(att.id);
    try {
      await onDeleteAttachment(att);
      if (previewItem?.doc.id === att.id) {
        setPreviewItem(null);
      }
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error ? err.message : 'ไม่สามารถลบไฟล์แนบได้'
      );
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="border border-slate-200 rounded-xl bg-slate-50/60 p-3.5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Paperclip className="w-4 h-4 text-slate-600 shrink-0" />
          <div>
            <h3 className="text-xs sm:text-sm font-semibold text-slate-800 tabular-nums">
              ไฟล์แนบ PDF / รูปภาพ ({sectionAttachments.length})
            </h3>
            {!readOnly && (
              <p className="text-[11px] text-slate-500">
                รองรับ PDF และรูปภาพ (.jpg, .png, .webp) สูงสุดไฟล์ละ 4.5 MB (ไม่เกิน {FIELD_LIMITS.ATTACHMENT_MAX_PER_SECTION} ไฟล์)
              </p>
            )}
          </div>
        </div>

        {!readOnly && onUploadFiles && (
          <div>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/pdf,image/jpeg,image/png,image/webp,image/gif"
              multiple
              onChange={(e) => void handleFilesSelected(e)}
              className="sr-only"
              aria-label="เลือกไฟล์ PDF หรือรูปภาพ"
            />
            <button
              type="button"
              disabled={uploading || maxReached}
              onClick={() => fileInputRef.current?.click()}
              className="min-h-[40px] inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-100 disabled:opacity-50 transition-colors cursor-pointer"
            >
              {uploading ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-900" />
                  กำลังอัปโหลด...
                </>
              ) : (
                <>
                  <Upload className="w-3.5 h-3.5 text-blue-900" />
                  เพิ่มไฟล์แนบ
                </>
              )}
            </button>
          </div>
        )}
      </div>

      {errorMsg && (
        <div className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-900">
          <AlertCircle className="w-4 h-4 text-rose-700 shrink-0 mt-0.5" />
          <span className="flex-1">{errorMsg}</span>
          <button
            type="button"
            onClick={() => setErrorMsg(null)}
            className="text-rose-700 hover:text-rose-900 cursor-pointer"
            aria-label="ปิดข้อความผิดพลาด"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {sectionAttachments.length > 0 && (
        <div className="space-y-2">
          {sectionAttachments.map((att) => {
            const isPdf = att.mimeType === 'application/pdf';
            const isBusy = loadingId === att.id || deletingId === att.id;
            return (
              <div
                key={att.id}
                className="flex items-center justify-between gap-2.5 rounded-lg border border-slate-200 bg-white p-2.5"
              >
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => void handleOpenPreview(att)}
                  className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer group"
                >
                  {isPdf ? (
                    <div className="w-10 h-10 rounded-lg bg-rose-50 border border-rose-200 flex items-center justify-center shrink-0">
                      <FileText className="w-5 h-5 text-rose-700" />
                    </div>
                  ) : att.previewDataUrl ? (
                    <img
                      src={att.previewDataUrl}
                      alt={att.fileName}
                      className="w-10 h-10 rounded-lg object-cover border border-slate-200 shrink-0"
                    />
                  ) : (
                    <div className="w-10 h-10 rounded-lg bg-blue-50 border border-blue-200 flex items-center justify-center shrink-0">
                      <ImageIcon className="w-5 h-5 text-blue-800" />
                    </div>
                  )}

                  <div className="min-w-0 flex-1">
                    <p className="text-xs sm:text-sm font-medium text-slate-900 truncate group-hover:text-blue-900">
                      {att.fileName}
                    </p>
                    <p className="text-[11px] text-slate-500 tabular-nums">
                      {isPdf ? 'เอกสาร PDF' : 'รูปภาพ'} · {formatFileSize(att.fileSize)}
                    </p>
                  </div>
                </button>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void handleOpenPreview(att)}
                    className="min-h-[36px] inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50 cursor-pointer"
                    title="เปิดดูไฟล์"
                  >
                    {loadingId === att.id ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Eye className="w-3.5 h-3.5 text-blue-900" />
                    )}
                    <span className="hidden sm:inline">เปิดดู</span>
                  </button>

                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void handleDownload(att)}
                    className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 disabled:opacity-50 cursor-pointer"
                    title="ดาวน์โหลดไฟล์"
                    aria-label="ดาวน์โหลดไฟล์"
                  >
                    <Download className="w-3.5 h-3.5" />
                  </button>

                  {!readOnly && onDeleteAttachment && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleDelete(att)}
                      className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-rose-600 hover:bg-rose-50 disabled:opacity-50 cursor-pointer"
                      title="ลบไฟล์แนบ"
                      aria-label="ลบไฟล์แนบ"
                    >
                      {deletingId === att.id ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Trash2 className="w-3.5 h-3.5" />
                      )}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* In-App Preview Modal for PDF & Images */}
      {previewItem && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-label={previewItem.doc.fileName}
        >
          <div className="bg-white rounded-2xl border border-slate-200 w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden">
            <div className="px-4 sm:px-5 py-3 border-b border-slate-200 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-slate-900 truncate">
                  {previewItem.doc.fileName}
                </p>
                <p className="text-xs text-slate-500 tabular-nums">
                  {previewItem.doc.mimeType === 'application/pdf' ? 'PDF' : 'รูปภาพ'} ·{' '}
                  {formatFileSize(previewItem.doc.fileSize)}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <a
                  href={previewItem.blobUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[36px] inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">เปิดแท็บใหม่</span>
                </a>
                <a
                  href={previewItem.blobUrl}
                  download={previewItem.doc.fileName}
                  className="min-h-[36px] inline-flex items-center gap-1.5 rounded-lg bg-blue-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-800"
                >
                  <Download className="w-3.5 h-3.5" />
                  ดาวน์โหลด
                </a>
                <button
                  type="button"
                  onClick={() => setPreviewItem(null)}
                  className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100 cursor-pointer"
                  aria-label="ปิดหน้าต่างแสดงตัวอย่าง"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 bg-slate-100 overflow-auto flex items-center justify-center p-3 sm:p-4 min-h-[320px]">
              {previewItem.doc.mimeType === 'application/pdf' ? (
                <iframe
                  src={previewItem.blobUrl}
                  title={previewItem.doc.fileName}
                  className="w-full h-[72vh] rounded-lg border border-slate-200 bg-white"
                />
              ) : (
                <img
                  src={previewItem.blobUrl}
                  alt={previewItem.doc.fileName}
                  className="max-w-full max-h-[75vh] object-contain rounded-lg shadow-xs bg-white"
                />
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
