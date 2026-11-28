import React, { useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Copy,
  Download,
  ExternalLink,
  Image as ImageIcon,
  Plus,
  RotateCcw,
  Save,
  Trash2,
  Users,
} from 'lucide-react';
import {
  formatLineMessage,
  formatThaiFullDate,
  renderRosterTablePngBlob,
} from '../lib/thaiCalendar';
import { AttachmentsSection } from './AttachmentsSection';
import { DailyMeetingsPanel } from './DailyMeetingsPanel';
import {
  FIELD_LIMITS,
  REMARK_PRESETS,
  sanitizeEntries,
  type AttachmentDoc,
  type AttachmentSection,
  type DailyMeetingsDoc,
  type DailyRosterDoc,
  type ExecutiveDoc,
  type LineFormat,
  type MeetingEntry,
  type RosterEntry,
  type WorkspaceSettingsDoc,
} from '../types/roster';

interface DailyRosterPanelProps {
  selectedDate: string;
  roster: DailyRosterDoc | undefined;
  meetingsDoc: DailyMeetingsDoc | undefined;
  attachments: AttachmentDoc[];
  executives: ExecutiveDoc[];
  profile: WorkspaceSettingsDoc;
  previousRoster: DailyRosterDoc | undefined;
  onSaveRoster: (
    dateStr: string,
    entries: RosterEntry[],
    dayNote: string,
    copiedToLineAt?: string
  ) => Promise<void>;
  onMarkCopiedToLine: (dateStr: string) => Promise<void>;
  onUpdateLineFormat: (format: LineFormat) => Promise<void>;
  onSaveMeetings: (
    dateStr: string,
    meetings: MeetingEntry[],
    copiedToLineAt?: string
  ) => Promise<void>;
  onMarkMeetingsCopiedToLine: (dateStr: string) => Promise<void>;
  onUploadAttachments: (
    dateStr: string,
    section: AttachmentSection,
    files: FileList
  ) => Promise<void>;
  onDeleteAttachment: (attachment: AttachmentDoc) => Promise<void>;
}

type PanelMode = 'edit' | 'table' | 'line';
type SectionTab = 'roster' | 'meetings';

export const DailyRosterPanel: React.FC<DailyRosterPanelProps> = ({
  selectedDate,
  roster,
  meetingsDoc,
  attachments,
  executives,
  profile,
  previousRoster,
  onSaveRoster,
  onMarkCopiedToLine,
  onUpdateLineFormat,
  onSaveMeetings,
  onMarkMeetingsCopiedToLine,
  onUploadAttachments,
  onDeleteAttachment,
}) => {
  const [sectionTab, setSectionTab] = useState<SectionTab>('roster');
  const [mode, setMode] = useState<PanelMode>('edit');
  const [entries, setEntries] = useState<RosterEntry[]>([]);
  const [dayNote, setDayNote] = useState('');
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveFeedback, setSaveFeedback] = useState<string | null>(null);
  const [copyFeedback, setCopyFeedback] = useState<string | null>(null);
  const [imageFeedback, setImageFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (roster) {
      setEntries(roster.entries.map((e, idx) => ({ ...e, order: idx + 1 })));
      setDayNote(roster.dayNote || '');
    } else {
      setEntries([]);
      setDayNote('');
    }
    setDirty(false);
    setSaveFeedback(null);
  }, [selectedDate, roster]);

  const handleLoadMaster = () => {
    const active = executives.filter((ex) => ex.isActive);
    const source = active.length > 0 ? active : executives;
    const loaded: RosterEntry[] = source.slice(0, FIELD_LIMITS.MAX_ENTRIES).map((ex, idx) => ({
      order: idx + 1,
      firstName: ex.firstName,
      lastName: ex.lastName,
      position: ex.position,
      remark: ex.defaultRemark || 'มาปฏิบัติงาน',
    }));
    setEntries(loaded);
    setDirty(true);
  };

  const handleCopyPreviousDay = () => {
    if (!previousRoster) return;
    setEntries(
      previousRoster.entries.map((e, idx) => ({
        ...e,
        order: idx + 1,
      }))
    );
    setDayNote(previousRoster.dayNote || '');
    setDirty(true);
  };

  const handleAddRow = () => {
    if (entries.length >= FIELD_LIMITS.MAX_ENTRIES) return;
    setEntries((prev) => [
      ...prev,
      {
        order: prev.length + 1,
        firstName: '',
        lastName: '',
        position: '',
        remark: 'มาปฏิบัติงาน',
      },
    ]);
    setDirty(true);
  };

  const handleUpdateRow = (index: number, field: keyof RosterEntry, value: string) => {
    setEntries((prev) =>
      prev.map((row, idx) => (idx === index ? { ...row, [field]: value } : row))
    );
    setDirty(true);
  };

  const handleMoveRow = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= entries.length) return;
    setEntries((prev) => {
      const next = [...prev];
      const temp = next[index];
      next[index] = next[target];
      next[target] = temp;
      return next.map((r, i) => ({ ...r, order: i + 1 }));
    });
    setDirty(true);
  };

  const handleRemoveRow = (index: number) => {
    setEntries((prev) =>
      prev.filter((_, idx) => idx !== index).map((r, i) => ({ ...r, order: i + 1 }))
    );
    setDirty(true);
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const cleaned = sanitizeEntries(entries);
      setEntries(cleaned);
      await onSaveRoster(
        selectedDate,
        cleaned,
        dayNote.trim().slice(0, FIELD_LIMITS.DAY_NOTE_MAX)
      );
      setDirty(false);
      setSaveFeedback('บันทึกข้อมูลลง Firebase แล้ว');
      window.setTimeout(() => setSaveFeedback(null), 3000);
    } finally {
      setSaving(false);
    }
  };

  const lineText = formatLineMessage(
    selectedDate,
    entries,
    dayNote,
    profile.lineFormat,
    profile.lineHeader,
    profile.lineFooter
  );

  const handleCopyToLine = async () => {
    try {
      if (dirty) {
        const cleaned = sanitizeEntries(entries);
        setEntries(cleaned);
        await onSaveRoster(
          selectedDate,
          cleaned,
          dayNote.trim().slice(0, FIELD_LIMITS.DAY_NOTE_MAX),
          new Date().toISOString()
        );
        setDirty(false);
      } else if (roster) {
        await onMarkCopiedToLine(selectedDate);
      }
      await navigator.clipboard.writeText(lineText);
      setCopyFeedback('คัดลอกข้อความลง LINE แล้ว พร้อมวางในแชทได้ทันที');
      window.setTimeout(() => setCopyFeedback(null), 3500);
    } catch {
      setCopyFeedback('กรุณากดค้างเพื่อคัดลอกข้อความในแท็บข้อความ LINE');
    }
  };

  const handleCopyTableImage = async () => {
    const blob = await renderRosterTablePngBlob(selectedDate, sanitizeEntries(entries));
    if (!blob) return;
    try {
      if (typeof ClipboardItem !== 'undefined' && navigator.clipboard?.write) {
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
        setImageFeedback('คัดลอกรูปตารางแล้ว สามารถกดวาง (Paste) ใน LINE ได้เลย');
        window.setTimeout(() => setImageFeedback(null), 3500);
        return;
      }
    } catch {
      // Fallback to download
    }
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `roster-${selectedDate}.png`;
    a.click();
    URL.revokeObjectURL(url);
    setImageFeedback('ดาวน์โหลดรูปตาราง PNG แล้ว');
    window.setTimeout(() => setImageFeedback(null), 3500);
  };

  const handleDownloadTableImage = async () => {
    const blob = await renderRosterTablePngBlob(selectedDate, sanitizeEntries(entries));
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `roster-${selectedDate}.png`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const workingCount = entries.filter((e) => e.remark.includes('มาปฏิบัติงาน')).length;
  const meetingCount = meetingsDoc?.meetings.length ?? 0;
  const lineShareUrl = `https://line.me/R/share?text=${encodeURIComponent(lineText)}`;

  return (
    <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden flex flex-col">
      {/* Header */}
      <div className="px-4 sm:px-6 py-4 border-b border-slate-200">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 className="text-base sm:text-lg font-bold text-slate-900">
              {formatThaiFullDate(selectedDate)}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
              {entries.length > 0
                ? `ผู้บริหาร ${entries.length} ท่าน (มา ${workingCount})`
                : 'ยังไม่มีข้อมูลผู้บริหาร'}
              {` · ประชุม ${meetingCount} วาระ`}
            </p>
          </div>

          {sectionTab === 'roster' && dirty && (
            <span className="text-xs font-medium text-amber-700">
              มีการแก้ไขที่ยังไม่บันทึก
            </span>
          )}
        </div>

        {/* Top-level Section Switcher: Roster vs Meetings */}
        <div className="mt-3 grid grid-cols-2 gap-1.5 border-b border-slate-200 -mb-4">
          <button
            type="button"
            onClick={() => setSectionTab('roster')}
            className={`pb-2.5 text-xs sm:text-sm font-semibold border-b-2 transition-colors whitespace-nowrap cursor-pointer tabular-nums ${
              sectionTab === 'roster'
                ? 'border-blue-900 text-blue-900'
                : 'border-transparent text-slate-500 hover:text-slate-900'
            }`}
          >
            การปฏิบัติงาน ({entries.length})
          </button>
          <button
            type="button"
            onClick={() => setSectionTab('meetings')}
            className={`pb-2.5 text-xs sm:text-sm font-semibold border-b-2 transition-colors whitespace-nowrap cursor-pointer tabular-nums ${
              sectionTab === 'meetings'
                ? 'border-indigo-700 text-indigo-800'
                : 'border-transparent text-slate-500 hover:text-slate-900'
            }`}
          >
            ข้อมูลประชุม ({meetingCount})
          </button>
        </div>
      </div>

      {sectionTab === 'meetings' ? (
        <DailyMeetingsPanel
          selectedDate={selectedDate}
          meetingsDoc={meetingsDoc}
          attachments={attachments}
          profile={profile}
          onSaveMeetings={onSaveMeetings}
          onMarkMeetingsCopiedToLine={onMarkMeetingsCopiedToLine}
          onUploadAttachments={onUploadAttachments}
          onDeleteAttachment={onDeleteAttachment}
        />
      ) : (
        <>
          {/* Mode Segmented Tabs */}
          <div className="px-4 sm:px-6 pt-3 pb-0">
            <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-xl">
              <button
                type="button"
                onClick={() => setMode('edit')}
                className={`min-h-[38px] px-2 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                  mode === 'edit'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                ลงข้อมูล
              </button>
              <button
                type="button"
                onClick={() => setMode('table')}
                className={`min-h-[38px] px-2 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                  mode === 'table'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                แบบฟอร์มตาราง
              </button>
              <button
                type="button"
                onClick={() => setMode('line')}
                className={`min-h-[38px] px-2 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                  mode === 'line'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                ข้อความ LINE
              </button>
            </div>
          </div>

      {/* Mode Body */}
      <div className="p-4 sm:p-6 space-y-4 flex-1">
        {mode === 'edit' && (
          <>
            {/* Quick Populate Bar */}
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleLoadMaster}
                className="min-h-[40px] inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-100 transition-colors cursor-pointer"
              >
                <Users className="w-3.5 h-3.5 text-blue-900" />
                ดึงจากรายชื่อหลัก
              </button>
              {previousRoster && (
                <button
                  type="button"
                  onClick={handleCopyPreviousDay}
                  className="min-h-[40px] inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-100 transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5 text-slate-600" />
                  คัดลอกจากวันก่อน ({previousRoster.date.slice(5)})
                </button>
              )}
              <button
                type="button"
                onClick={handleAddRow}
                disabled={entries.length >= FIELD_LIMITS.MAX_ENTRIES}
                className="min-h-[40px] inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-50 transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5 text-blue-900" />
                เพิ่มแถว
              </button>
            </div>

            {entries.length === 0 ? (
              <div className="border border-dashed border-slate-300 rounded-xl p-6 text-center space-y-3">
                <p className="text-sm text-slate-600">
                  ยังไม่มีรายชื่อผู้บริหารในวันนี้
                </p>
                <div className="flex flex-wrap justify-center gap-2">
                  <button
                    type="button"
                    onClick={handleLoadMaster}
                    className="min-h-[44px] inline-flex items-center gap-2 rounded-lg bg-blue-900 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 transition-colors cursor-pointer"
                  >
                    <Users className="w-4 h-4" />
                    โหลดรายชื่อหลัก ({executives.filter((e) => e.isActive).length} ท่าน)
                  </button>
                  <button
                    type="button"
                    onClick={handleAddRow}
                    className="min-h-[44px] inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    เพิ่มทีละรายชื่อ
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                {entries.map((entry, idx) => (
                  <div
                    key={idx}
                    className="border border-slate-200 rounded-xl p-3.5 space-y-3 bg-slate-50/40"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-700 tabular-nums">
                        ลำดับที่ {idx + 1}
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleMoveRow(idx, -1)}
                          disabled={idx === 0}
                          className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-md text-slate-500 hover:bg-slate-200/70 disabled:opacity-30 cursor-pointer"
                          aria-label="เลื่อนขึ้น"
                        >
                          <ArrowUp className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleMoveRow(idx, 1)}
                          disabled={idx === entries.length - 1}
                          className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-md text-slate-500 hover:bg-slate-200/70 disabled:opacity-30 cursor-pointer"
                          aria-label="เลื่อนลง"
                        >
                          <ArrowDown className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRemoveRow(idx)}
                          className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-md text-rose-600 hover:bg-rose-50 cursor-pointer"
                          aria-label="ลบแถว"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">
                          ชื่อ (คำนำหน้า+ชื่อ)
                        </label>
                        <input
                          type="text"
                          value={entry.firstName}
                          maxLength={FIELD_LIMITS.FIRST_NAME_MAX}
                          onChange={(e) => handleUpdateRow(idx, 'firstName', e.target.value)}
                          placeholder="เช่น นายไวยวิทย์"
                          className="w-full min-h-[40px] rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-blue-800 focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">
                          สกุล
                        </label>
                        <input
                          type="text"
                          value={entry.lastName}
                          maxLength={FIELD_LIMITS.LAST_NAME_MAX}
                          onChange={(e) => handleUpdateRow(idx, 'lastName', e.target.value)}
                          placeholder="เช่น ศรีบุญยวง"
                          className="w-full min-h-[40px] rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-blue-800 focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">
                          ตำแหน่ง
                        </label>
                        <input
                          type="text"
                          value={entry.position}
                          maxLength={FIELD_LIMITS.POSITION_MAX}
                          onChange={(e) => handleUpdateRow(idx, 'position', e.target.value)}
                          placeholder="เช่น ผจก."
                          className="w-full min-h-[40px] rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-blue-800 focus:outline-none"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">
                        หมายเหตุ / สถานะการปฏิบัติงาน
                      </label>
                      <input
                        type="text"
                        value={entry.remark}
                        maxLength={FIELD_LIMITS.REMARK_MAX}
                        onChange={(e) => handleUpdateRow(idx, 'remark', e.target.value)}
                        placeholder="มาปฏิบัติงาน"
                        className="w-full min-h-[40px] rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-blue-800 focus:outline-none"
                      />
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {REMARK_PRESETS.map((preset) => (
                          <button
                            key={preset}
                            type="button"
                            onClick={() => handleUpdateRow(idx, 'remark', preset)}
                            className={`px-2.5 py-1 rounded-md text-[11px] font-medium border transition-colors cursor-pointer ${
                              entry.remark === preset
                                ? 'border-emerald-700 bg-emerald-50 text-emerald-800'
                                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
                            }`}
                          >
                            {preset}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                หมายเหตุเพิ่มเติมประจำวัน (ถ้ามี)
              </label>
              <textarea
                rows={2}
                value={dayNote}
                maxLength={FIELD_LIMITS.DAY_NOTE_MAX}
                onChange={(e) => {
                  setDayNote(e.target.value);
                  setDirty(true);
                }}
                placeholder="เช่น ประชุมประจำเดือนเวลา 09.30 น. ห้องประชุม 1"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-800 focus:outline-none"
              />
            </div>

            <AttachmentsSection
              date={selectedDate}
              section="roster"
              attachments={attachments}
              onUploadFiles={onUploadAttachments}
              onDeleteAttachment={onDeleteAttachment}
            />
          </>
        )}

        {mode === 'table' && (
          <div className="space-y-4">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse border border-slate-900 text-xs sm:text-sm text-center">
                <thead>
                  <tr>
                    <th
                      colSpan={5}
                      className="border border-slate-900 bg-[#D6FFFF] py-2.5 px-3 font-semibold text-slate-900"
                    >
                      {formatThaiFullDate(selectedDate)}
                    </th>
                  </tr>
                  <tr className="bg-[#FFDAD6] text-slate-900 font-semibold">
                    <th className="border border-slate-900 py-2 px-2">ลำดับ</th>
                    <th className="border border-slate-900 py-2 px-2">ชื่อ</th>
                    <th className="border border-slate-900 py-2 px-2">สกุล</th>
                    <th className="border border-slate-900 py-2 px-2">ตำแหน่ง</th>
                    <th className="border border-slate-900 py-2 px-2">หมายเหตุ</th>
                  </tr>
                </thead>
                <tbody>
                  {entries.length === 0 ? (
                    <tr>
                      <td
                        colSpan={5}
                        className="border border-slate-900 bg-[#FFFFDB] py-6 text-slate-500"
                      >
                        ยังไม่มีข้อมูลในวันนี้
                      </td>
                    </tr>
                  ) : (
                    entries.map((entry, idx) => (
                      <tr key={idx}>
                        <td className="border border-slate-900 bg-[#D6DCFF] py-2 px-2 tabular-nums">
                          {entry.order || idx + 1}
                        </td>
                        <td className="border border-slate-900 bg-[#FFFFDB] py-2 px-2">
                          {entry.firstName}
                        </td>
                        <td className="border border-slate-900 bg-[#FFFFDB] py-2 px-2">
                          {entry.lastName}
                        </td>
                        <td className="border border-slate-900 bg-[#FFFFDB] py-2 px-2">
                          {entry.position}
                        </td>
                        <td className="border border-slate-900 bg-[#E2F9E4] py-2 px-2">
                          {entry.remark}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => void handleCopyTableImage()}
                className="min-h-[42px] inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 transition-colors cursor-pointer"
              >
                <ImageIcon className="w-4 h-4 text-blue-900" />
                คัดลอกรูปตาราง
              </button>
              <button
                type="button"
                onClick={() => void handleDownloadTableImage()}
                className="min-h-[42px] inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 transition-colors cursor-pointer"
              >
                <Download className="w-4 h-4 text-slate-700" />
                บันทึกเป็นภาพ PNG
              </button>
            </div>

            {imageFeedback && (
              <p className="text-xs font-medium text-emerald-700">{imageFeedback}</p>
            )}

            <AttachmentsSection
              date={selectedDate}
              section="roster"
              attachments={attachments}
              readOnly
            />
          </div>
        )}

        {mode === 'line' && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-medium text-slate-600">รูปแบบข้อความ LINE</span>
              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                {(
                  [
                    { id: 'standard', label: 'มาตรฐาน' },
                    { id: 'table', label: 'ตารางย่อ' },
                    { id: 'compact', label: 'บรรทัดเดียว' },
                  ] as const
                ).map((fmt) => (
                  <button
                    key={fmt.id}
                    type="button"
                    onClick={() => void onUpdateLineFormat(fmt.id)}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                      profile.lineFormat === fmt.id
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {fmt.label}
                  </button>
                ))}
              </div>
            </div>

            <textarea
              readOnly
              rows={10}
              value={lineText}
              onClick={(e) => (e.target as HTMLTextAreaElement).select()}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-sm text-slate-800 font-sans leading-relaxed focus:outline-none"
            />

            <a
              href={lineShareUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[42px] inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 transition-colors"
            >
              <ExternalLink className="w-4 h-4 text-[#06C755]" />
              เปิดแอป LINE เพื่อส่งข้อความนี้
            </a>
          </div>
        )}
      </div>

      {/* Action Footer */}
      <div className="px-4 sm:px-6 py-4 border-t border-slate-200 bg-slate-50/70 space-y-2.5">
        {(saveFeedback || copyFeedback) && (
          <div className="flex items-center gap-1.5 text-xs font-medium text-emerald-700">
            <Check className="w-4 h-4 shrink-0" />
            <span>{copyFeedback || saveFeedback}</span>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => void handleSave()}
            disabled={saving}
            className="min-h-[44px] flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-900 hover:bg-slate-100 disabled:opacity-60 transition-colors cursor-pointer"
          >
            <Save className="w-4 h-4 text-blue-900" />
            {saving ? 'กำลังบันทึก...' : 'บันทึกข้อมูลวันนี้'}
          </button>

          <button
            type="button"
            onClick={() => void handleCopyToLine()}
            disabled={saving}
            className="min-h-[44px] flex items-center justify-center gap-2 rounded-xl bg-[#06C755] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#05B34C] disabled:opacity-60 transition-colors cursor-pointer"
          >
            <Copy className="w-4 h-4" />
            คัดลอกวางลง LINE
          </button>
        </div>
      </div>
        </>
      )}
    </section>
  );
};
