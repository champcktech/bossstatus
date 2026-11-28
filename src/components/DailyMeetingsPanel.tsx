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
  Save,
  Trash2,
} from 'lucide-react';
import {
  formatMeetingLineMessage,
  formatThaiFullDate,
  renderMeetingsTablePngBlob,
} from '../lib/thaiCalendar';
import { AttachmentsSection } from './AttachmentsSection';
import {
  FIELD_LIMITS,
  MEETING_LOCATION_PRESETS,
  MEETING_TIME_PRESETS,
  sanitizeMeetings,
  type AttachmentDoc,
  type AttachmentSection,
  type DailyMeetingsDoc,
  type MeetingEntry,
  type WorkspaceSettingsDoc,
} from '../types/roster';

interface DailyMeetingsPanelProps {
  selectedDate: string;
  meetingsDoc: DailyMeetingsDoc | undefined;
  attachments: AttachmentDoc[];
  profile: WorkspaceSettingsDoc;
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

type MeetingMode = 'edit' | 'table' | 'line';

const ALL_DAY_VALUE = 'ตลอดวัน';
const ONWARDS_VALUE = 'เป็นต้นไป';

const TIME_SLOTS: string[] = (() => {
  const slots: string[] = [];
  for (let mins = 7 * 60; mins <= 21 * 60; mins += 15) {
    const h = String(Math.floor(mins / 60)).padStart(2, '0');
    const m = String(mins % 60).padStart(2, '0');
    slots.push(`${h}:${m}`);
  }
  return slots;
})();

function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

function normalizeHHMM(raw: string): string {
  const [h, m] = raw.split(':');
  return `${h.padStart(2, '0')}:${m.padStart(2, '0')}`;
}

function addMinutesToSlot(hhmm: string, deltaMinutes: number): string {
  const target = toMinutes(hhmm) + deltaMinutes;
  const clamped = Math.min(target, 21 * 60);
  if (clamped <= toMinutes(hhmm)) return ONWARDS_VALUE;
  const h = String(Math.floor(clamped / 60)).padStart(2, '0');
  const m = String(clamped % 60).padStart(2, '0');
  return `${h}:${m}`;
}

function parseMeetingTimeRange(timeStr: string): {
  start: string;
  end: string;
  isCustom: boolean;
} {
  const trimmed = timeStr.trim();
  if (!trimmed) {
    return { start: '09:30', end: '11:30', isCustom: false };
  }
  if (trimmed === ALL_DAY_VALUE) {
    return { start: ALL_DAY_VALUE, end: '', isCustom: false };
  }
  const onwardsMatch = trimmed.match(/^(\d{1,2}:\d{2})\s*(?:น\.?\s*)?เป็นต้นไป$/);
  if (onwardsMatch) {
    return {
      start: normalizeHHMM(onwardsMatch[1]),
      end: ONWARDS_VALUE,
      isCustom: false,
    };
  }
  const rangeMatch = trimmed.match(
    /^(\d{1,2}:\d{2})\s*(?:น\.?\s*)?(?:-|–|ถึง)\s*(\d{1,2}:\d{2})\s*(?:น\.?)?$/
  );
  if (rangeMatch) {
    return {
      start: normalizeHHMM(rangeMatch[1]),
      end: normalizeHHMM(rangeMatch[2]),
      isCustom: false,
    };
  }
  return { start: trimmed, end: '', isCustom: true };
}

function formatMeetingTimeRange(start: string, end: string): string {
  if (start === ALL_DAY_VALUE) return ALL_DAY_VALUE;
  if (end === ONWARDS_VALUE) return `${start} น. เป็นต้นไป`;
  if (!end) return `${start} น.`;
  return `${start} - ${end} น.`;
}

export const DailyMeetingsPanel: React.FC<DailyMeetingsPanelProps> = ({
  selectedDate,
  meetingsDoc,
  attachments,
  profile,
  onSaveMeetings,
  onMarkMeetingsCopiedToLine,
  onUploadAttachments,
  onDeleteAttachment,
}) => {
  const [mode, setMode] = useState<MeetingMode>('edit');
  const [meetings, setMeetings] = useState<MeetingEntry[]>([]);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveFeedback, setSaveFeedback] = useState<string | null>(null);
  const [copyFeedback, setCopyFeedback] = useState<string | null>(null);
  const [imageFeedback, setImageFeedback] = useState<string | null>(null);
  const [customLocationMap, setCustomLocationMap] = useState<Record<number, boolean>>({});

  useEffect(() => {
    if (meetingsDoc) {
      setMeetings(meetingsDoc.meetings.map((m, idx) => ({ ...m, order: idx + 1 })));
    } else {
      setMeetings([]);
    }
    setCustomLocationMap({});
    setDirty(false);
    setSaveFeedback(null);
  }, [selectedDate, meetingsDoc]);

  const handleAddMeeting = () => {
    if (meetings.length >= FIELD_LIMITS.MAX_ENTRIES) return;
    setMeetings((prev) => [
      ...prev,
      {
        order: prev.length + 1,
        time: '09:30 - 11:30 น.',
        title: '',
        location: '',
        attendees: '',
        note: '',
      },
    ]);
    setDirty(true);
  };

  const handleUpdateMeeting = (
    index: number,
    field: keyof MeetingEntry,
    value: string
  ) => {
    setMeetings((prev) =>
      prev.map((m, idx) => (idx === index ? { ...m, [field]: value } : m))
    );
    setDirty(true);
  };

  const handleMoveMeeting = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= meetings.length) return;
    setMeetings((prev) => {
      const next = [...prev];
      const temp = next[index];
      next[index] = next[target];
      next[target] = temp;
      return next.map((m, i) => ({ ...m, order: i + 1 }));
    });
    setCustomLocationMap({});
    setDirty(true);
  };

  const handleRemoveMeeting = (index: number) => {
    setMeetings((prev) =>
      prev.filter((_, idx) => idx !== index).map((m, i) => ({ ...m, order: i + 1 }))
    );
    setCustomLocationMap({});
    setDirty(true);
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const cleaned = sanitizeMeetings(meetings);
      setMeetings(cleaned);
      await onSaveMeetings(selectedDate, cleaned);
      setDirty(false);
      setSaveFeedback('บันทึกข้อมูลประชุมลง Firebase แล้ว');
      window.setTimeout(() => setSaveFeedback(null), 3000);
    } finally {
      setSaving(false);
    }
  };

  const lineText = formatMeetingLineMessage(
    selectedDate,
    sanitizeMeetings(meetings),
    profile.lineFooter
  );

  const handleCopyToLine = async () => {
    try {
      if (dirty) {
        const cleaned = sanitizeMeetings(meetings);
        setMeetings(cleaned);
        await onSaveMeetings(selectedDate, cleaned, new Date().toISOString());
        setDirty(false);
      } else if (meetingsDoc) {
        await onMarkMeetingsCopiedToLine(selectedDate);
      }
      await navigator.clipboard.writeText(lineText);
      setCopyFeedback('คัดลอกข้อความตารางประชุมลง LINE แล้ว');
      window.setTimeout(() => setCopyFeedback(null), 3500);
    } catch {
      setMode('line');
    }
  };

  const handleCopyTableImage = async () => {
    const blob = await renderMeetingsTablePngBlob(selectedDate, sanitizeMeetings(meetings));
    if (!blob) return;
    try {
      if (typeof ClipboardItem !== 'undefined' && navigator.clipboard?.write) {
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
        setImageFeedback('คัดลอกรูปตารางประชุมแล้ว สามารถวางใน LINE ได้ทันที');
        window.setTimeout(() => setImageFeedback(null), 3500);
        return;
      }
    } catch {
      // Fallback to download
    }
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `meetings-${selectedDate}.png`;
    a.click();
    URL.revokeObjectURL(url);
    setImageFeedback('ดาวน์โหลดรูปตารางประชุม PNG แล้ว');
    window.setTimeout(() => setImageFeedback(null), 3500);
  };

  const handleDownloadTableImage = async () => {
    const blob = await renderMeetingsTablePngBlob(selectedDate, sanitizeMeetings(meetings));
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `meetings-${selectedDate}.png`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const lineShareUrl = `https://line.me/R/share?text=${encodeURIComponent(lineText)}`;

  return (
    <div className="flex flex-col flex-1">
      {/* Sub-mode tabs */}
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
            ลงข้อมูลประชุม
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
            ตารางประชุม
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
            ข้อความ LINE ประชุม
          </button>
        </div>
      </div>

      {/* Body */}
      <div className="p-4 sm:p-6 space-y-4 flex-1">
        {mode === 'edit' && (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={handleAddMeeting}
                disabled={meetings.length >= FIELD_LIMITS.MAX_ENTRIES}
                className="min-h-[40px] inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-50 transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5 text-indigo-700" />
                เพิ่มการประชุม
              </button>
              {dirty && (
                <span className="text-xs font-medium text-amber-700">
                  มีการแก้ไขที่ยังไม่บันทึก
                </span>
              )}
            </div>

            {meetings.length === 0 ? (
              <div className="border border-dashed border-slate-300 rounded-xl p-6 text-center space-y-3">
                <p className="text-sm text-slate-600">
                  ยังไม่มีกำหนดการประชุมในวันนี้
                </p>
                <button
                  type="button"
                  onClick={handleAddMeeting}
                  className="min-h-[44px] inline-flex items-center gap-2 rounded-lg bg-indigo-700 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-600 transition-colors cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  เพิ่มกำหนดการประชุมแรก
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                {meetings.map((m, idx) => (
                  <div
                    key={idx}
                    className="border border-slate-200 rounded-xl p-3.5 space-y-2.5 bg-slate-50/40"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-indigo-900 tabular-nums">
                        วาระที่ {idx + 1}
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleMoveMeeting(idx, -1)}
                          disabled={idx === 0}
                          className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-md text-slate-500 hover:bg-slate-200/70 disabled:opacity-30 cursor-pointer"
                          aria-label="เลื่อนขึ้น"
                        >
                          <ArrowUp className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleMoveMeeting(idx, 1)}
                          disabled={idx === meetings.length - 1}
                          className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-md text-slate-500 hover:bg-slate-200/70 disabled:opacity-30 cursor-pointer"
                          aria-label="เลื่อนลง"
                        >
                          <ArrowDown className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRemoveMeeting(idx)}
                          className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-md text-rose-600 hover:bg-rose-50 cursor-pointer"
                          aria-label="ลบวาระ"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    <div>
                      <span className="block text-[11px] font-medium text-slate-600 mb-1">
                        เวลาประชุม
                      </span>
                      {(() => {
                        const parsed = parseMeetingTimeRange(m.time);
                        const startOptions = parsed.isCustom
                          ? [parsed.start, ...TIME_SLOTS.slice(0, -1), ALL_DAY_VALUE]
                          : parsed.start !== ALL_DAY_VALUE &&
                              !TIME_SLOTS.slice(0, -1).includes(parsed.start)
                            ? [parsed.start, ...TIME_SLOTS.slice(0, -1), ALL_DAY_VALUE]
                            : [...TIME_SLOTS.slice(0, -1), ALL_DAY_VALUE];

                        const isAllDay = parsed.start === ALL_DAY_VALUE;
                        const startMins =
                          !isAllDay && !parsed.isCustom ? toMinutes(parsed.start) : -1;
                        const baseEndSlots = TIME_SLOTS.filter(
                          (slot) => toMinutes(slot) > startMins
                        );
                        const endOptions =
                          parsed.end &&
                          parsed.end !== ONWARDS_VALUE &&
                          !baseEndSlots.includes(parsed.end)
                            ? [parsed.end, ...baseEndSlots, ONWARDS_VALUE]
                            : [...baseEndSlots, ONWARDS_VALUE];

                        const handleStartChange = (newStart: string) => {
                          if (newStart === ALL_DAY_VALUE) {
                            handleUpdateMeeting(idx, 'time', ALL_DAY_VALUE);
                            return;
                          }
                          const newStartMins = toMinutes(newStart);
                          let nextEnd = parsed.end;
                          if (
                            !nextEnd ||
                            parsed.isCustom ||
                            (nextEnd !== ONWARDS_VALUE && toMinutes(nextEnd) <= newStartMins)
                          ) {
                            nextEnd = addMinutesToSlot(newStart, 120);
                          }
                          handleUpdateMeeting(
                            idx,
                            'time',
                            formatMeetingTimeRange(newStart, nextEnd)
                          );
                        };

                        const handleEndChange = (newEnd: string) => {
                          const baseStart =
                            parsed.isCustom || isAllDay ? '09:30' : parsed.start;
                          handleUpdateMeeting(
                            idx,
                            'time',
                            formatMeetingTimeRange(baseStart, newEnd)
                          );
                        };

                        return (
                          <div className="grid grid-cols-2 gap-2.5">
                            <div>
                              <label
                                htmlFor={`meeting-start-${idx}`}
                                className="block text-[11px] font-medium text-slate-500 mb-1"
                              >
                                เริ่ม
                              </label>
                              <select
                                id={`meeting-start-${idx}`}
                                value={parsed.start}
                                onChange={(e) => handleStartChange(e.target.value)}
                                className="w-full min-h-[42px] rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-900 focus:border-indigo-700 focus:outline-none cursor-pointer"
                              >
                                {startOptions.map((opt) => (
                                  <option key={opt} value={opt}>
                                    {opt === ALL_DAY_VALUE || opt === parsed.start && parsed.isCustom
                                      ? opt
                                      : `${opt} น.`}
                                  </option>
                                ))}
                              </select>
                            </div>

                            <div>
                              <label
                                htmlFor={`meeting-end-${idx}`}
                                className="block text-[11px] font-medium text-slate-500 mb-1"
                              >
                                ถึง
                              </label>
                              {isAllDay ? (
                                <select
                                  id={`meeting-end-${idx}`}
                                  disabled
                                  value="ตลอดวัน"
                                  className="w-full min-h-[42px] rounded-lg border border-slate-200 bg-slate-100 px-2.5 py-1.5 text-sm text-slate-500 cursor-not-allowed"
                                >
                                  <option value="ตลอดวัน">ทั้งวัน</option>
                                </select>
                              ) : (
                                <select
                                  id={`meeting-end-${idx}`}
                                  value={parsed.isCustom ? ONWARDS_VALUE : parsed.end}
                                  disabled={parsed.isCustom}
                                  onChange={(e) => handleEndChange(e.target.value)}
                                  className="w-full min-h-[42px] rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-900 focus:border-indigo-700 focus:outline-none disabled:bg-slate-100 disabled:text-slate-500 cursor-pointer"
                                >
                                  {endOptions.map((opt) => (
                                    <option key={opt} value={opt}>
                                      {opt === ONWARDS_VALUE ? 'เป็นต้นไป' : `${opt} น.`}
                                    </option>
                                  ))}
                                </select>
                              )}
                            </div>
                          </div>
                        );
                      })()}
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {MEETING_TIME_PRESETS.map((preset) => (
                          <button
                            key={preset}
                            type="button"
                            onClick={() => handleUpdateMeeting(idx, 'time', preset)}
                            className={`px-2 py-0.5 rounded-md text-[11px] font-medium border transition-colors cursor-pointer ${
                              m.time === preset
                                ? 'border-indigo-700 bg-indigo-50 text-indigo-800'
                                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
                            }`}
                          >
                            {preset}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">
                        หัวข้อ / เรื่องการประชุม
                      </label>
                      <input
                        type="text"
                        value={m.title}
                        maxLength={FIELD_LIMITS.MEETING_TITLE_MAX}
                        onChange={(e) => handleUpdateMeeting(idx, 'title', e.target.value)}
                        placeholder="เช่น ประชุมคณะกรรมการบริหารประจำเดือน"
                        className="w-full min-h-[40px] rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-indigo-700 focus:outline-none"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div>
                        <label
                          htmlFor={`meeting-location-${idx}`}
                          className="block text-[11px] font-medium text-slate-600 mb-1"
                        >
                          สถานที่ / ห้องประชุม
                        </label>
                        {(() => {
                          const isPreset = (MEETING_LOCATION_PRESETS as readonly string[]).includes(
                            m.location
                          );
                          const isCustomMode =
                            Boolean(customLocationMap[idx]) ||
                            (m.location.trim().length > 0 && !isPreset);
                          const selectVal = isCustomMode
                            ? '__custom__'
                            : isPreset
                              ? m.location
                              : '';

                          return (
                            <div className="space-y-1.5">
                              <select
                                id={`meeting-location-${idx}`}
                                value={selectVal}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  if (val === '__custom__') {
                                    setCustomLocationMap((prev) => ({ ...prev, [idx]: true }));
                                    if (isPreset) {
                                      handleUpdateMeeting(idx, 'location', '');
                                    }
                                  } else {
                                    setCustomLocationMap((prev) => ({ ...prev, [idx]: false }));
                                    handleUpdateMeeting(idx, 'location', val);
                                  }
                                }}
                                className="w-full min-h-[40px] rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-900 focus:border-indigo-700 focus:outline-none cursor-pointer"
                              >
                                <option value="">-- เลือกสถานที่ประชุม --</option>
                                {MEETING_LOCATION_PRESETS.map((loc) => (
                                  <option key={loc} value={loc}>
                                    {loc}
                                  </option>
                                ))}
                                <option value="__custom__">อื่นๆ (ระบุเอง)</option>
                              </select>
                              {isCustomMode && (
                                <input
                                  type="text"
                                  value={m.location}
                                  maxLength={FIELD_LIMITS.MEETING_LOCATION_MAX}
                                  onChange={(e) =>
                                    handleUpdateMeeting(idx, 'location', e.target.value)
                                  }
                                  placeholder="ระบุสถานที่ประชุมอื่นๆ"
                                  className="w-full min-h-[40px] rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-indigo-700 focus:outline-none"
                                />
                              )}
                            </div>
                          );
                        })()}
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">
                          ผู้เข้าประชุม / ประธาน
                        </label>
                        <input
                          type="text"
                          value={m.attendees}
                          maxLength={FIELD_LIMITS.MEETING_ATTENDEES_MAX}
                          onChange={(e) => handleUpdateMeeting(idx, 'attendees', e.target.value)}
                          placeholder="เช่น ผจก., รจก.(ท)"
                          className="w-full min-h-[40px] rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-indigo-700 focus:outline-none"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">
                        หมายเหตุ (ถ้ามี)
                      </label>
                      <input
                        type="text"
                        value={m.note}
                        maxLength={FIELD_LIMITS.MEETING_NOTE_MAX}
                        onChange={(e) => handleUpdateMeeting(idx, 'note', e.target.value)}
                        placeholder="เช่น เตรียมเอกสารสรุปงบ"
                        className="w-full min-h-[40px] rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-indigo-700 focus:outline-none"
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}

            <AttachmentsSection
              date={selectedDate}
              section="meetings"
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
                      className="border border-slate-900 bg-indigo-100 py-2.5 px-3 font-semibold text-slate-900"
                    >
                      กำหนดการประชุม · {formatThaiFullDate(selectedDate)}
                    </th>
                  </tr>
                  <tr className="bg-pink-100 text-slate-900 font-semibold">
                    <th className="border border-slate-900 py-2 px-2">ลำดับ</th>
                    <th className="border border-slate-900 py-2 px-2">เวลา</th>
                    <th className="border border-slate-900 py-2 px-2">หัวข้อการประชุม</th>
                    <th className="border border-slate-900 py-2 px-2">สถานที่</th>
                    <th className="border border-slate-900 py-2 px-2">ผู้เข้าร่วม</th>
                  </tr>
                </thead>
                <tbody>
                  {meetings.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="border border-slate-900 bg-amber-50 py-6 text-slate-500">
                        ยังไม่มีกำหนดการประชุมในวันนี้
                      </td>
                    </tr>
                  ) : (
                    meetings.map((m, idx) => (
                      <tr key={idx}>
                        <td className="border border-slate-900 bg-indigo-50 py-2 px-2 tabular-nums">
                          {m.order || idx + 1}
                        </td>
                        <td className="border border-slate-900 bg-white py-2 px-2 whitespace-nowrap">
                          {m.time || '-'}
                        </td>
                        <td className="border border-slate-900 bg-amber-50 py-2 px-2 text-left">
                          {m.title || '-'}
                        </td>
                        <td className="border border-slate-900 bg-white py-2 px-2">
                          {m.location || '-'}
                        </td>
                        <td className="border border-slate-900 bg-emerald-50 py-2 px-2">
                          {m.attendees || '-'}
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
                <ImageIcon className="w-4 h-4 text-indigo-800" />
                คัดลอกรูปตารางประชุม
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
              section="meetings"
              attachments={attachments}
              readOnly
            />
          </div>
        )}

        {mode === 'line' && (
          <div className="space-y-3">
            <p className="text-xs font-medium text-slate-600">
              ข้อความตารางประชุมแยกต่างหาก (สำหรับวางลง LINE)
            </p>
            <textarea
              readOnly
              rows={10}
              value={lineText}
              onClick={(e) => (e.target as HTMLTextAreaElement).select()}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-sm text-slate-800 leading-relaxed focus:outline-none"
            />
            <a
              href={lineShareUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[42px] inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 transition-colors"
            >
              <ExternalLink className="w-4 h-4 text-[#06C755]" />
              เปิดแอป LINE เพื่อส่งตารางประชุม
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
            <Save className="w-4 h-4 text-indigo-800" />
            {saving ? 'กำลังบันทึก...' : 'บันทึกตารางประชุม'}
          </button>

          <button
            type="button"
            onClick={() => void handleCopyToLine()}
            disabled={saving}
            className="min-h-[44px] flex items-center justify-center gap-2 rounded-xl bg-[#06C755] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#05B34C] disabled:opacity-60 transition-colors cursor-pointer"
          >
            <Copy className="w-4 h-4" />
            คัดลอกตารางประชุมลง LINE
          </button>
        </div>
      </div>
    </div>
  );
};
