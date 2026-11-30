import React, { useState } from 'react';
import {
  AlertCircle,
  Check,
  Copy,
  Download,
  ExternalLink,
  Eye,
  Image as ImageIcon,
  LogIn,
  LogOut,
  ShieldCheck,
  X,
} from 'lucide-react';
import { AttachmentsSection } from './AttachmentsSection';
import { CalendarMonthGrid } from './CalendarMonthGrid';
import { OfflineIndicator } from './OfflineIndicator';
import { PWAInstallButton } from './PWAInstallButton';
import {
  formatLineMessage,
  formatMeetingLineMessage,
  formatThaiFullDate,
  renderMeetingsTablePngBlob,
  renderRosterTablePngBlob,
} from '../lib/thaiCalendar';
import {
  sanitizeEntries,
  sanitizeMeetings,
  type AttachmentDoc,
  type DailyMeetingsDoc,
  type DailyRosterDoc,
  type WorkspaceSettingsDoc,
} from '../types/roster';

interface ReadOnlyViewerProps {
  viewYear: number;
  viewMonth: number;
  selectedDate: string;
  todayISO: string;
  rostersByDate: Record<string, DailyRosterDoc>;
  meetingsByDate: Record<string, DailyMeetingsDoc>;
  attachmentsByDate: Record<string, AttachmentDoc[]>;
  settings: WorkspaceSettingsDoc;
  dataLoading: boolean;
  lockedSection?: SectionTab | null;
  userEmail?: string | null;
  isAdmin?: boolean;
  authChecking?: boolean;
  authError?: string | null;
  onGoogleLogin?: () => Promise<void>;
  onLogout?: () => Promise<void>;
  onEnterAdmin?: () => void;
  onDismissAuthError?: () => void;
  onChangeMonth: (year: number, month: number) => void;
  onSelectDate: (dateStr: string) => void;
}

type SectionTab = 'roster' | 'meetings';
type ViewTab = 'table' | 'line';

export const ReadOnlyViewer: React.FC<ReadOnlyViewerProps> = ({
  viewYear,
  viewMonth,
  selectedDate,
  todayISO,
  rostersByDate,
  meetingsByDate,
  attachmentsByDate,
  settings,
  dataLoading,
  lockedSection = null,
  userEmail = null,
  isAdmin = false,
  authChecking = false,
  authError = null,
  onGoogleLogin,
  onLogout,
  onEnterAdmin,
  onDismissAuthError,
  onChangeMonth,
  onSelectDate,
}) => {
  const [sectionTab, setSectionTab] = useState<SectionTab>(lockedSection ?? 'roster');
  const [panelTab, setPanelTab] = useState<ViewTab>('table');
  const [copiedDateFeedback, setCopiedDateFeedback] = useState<string | null>(null);
  const [copyFeedback, setCopyFeedback] = useState<string | null>(null);
  const [imageFeedback, setImageFeedback] = useState<string | null>(null);

  const activeSection: SectionTab = lockedSection ?? sectionTab;

  const selectedRoster = rostersByDate[selectedDate];
  const entries = selectedRoster?.entries ?? [];
  const dayNote = selectedRoster?.dayNote ?? '';
  const workingCount = entries.filter((e) => e.remark.includes('มาปฏิบัติงาน')).length;

  const selectedMeetingsDoc = meetingsByDate[selectedDate];
  const meetings = selectedMeetingsDoc?.meetings ?? [];

  const rosterLineText = formatLineMessage(
    selectedDate,
    entries,
    dayNote,
    settings.lineFormat,
    settings.lineHeader,
    settings.lineFooter
  );

  const meetingLineText = formatMeetingLineMessage(
    selectedDate,
    meetings,
    settings.lineFooter
  );

  const activeLineText = activeSection === 'roster' ? rosterLineText : meetingLineText;

  const handleCopyText = async (dateStr: string, targetSection: SectionTab = activeSection) => {
    const targetText =
      targetSection === 'roster'
        ? formatLineMessage(
            dateStr,
            rostersByDate[dateStr]?.entries ?? [],
            rostersByDate[dateStr]?.dayNote ?? '',
            settings.lineFormat,
            settings.lineHeader,
            settings.lineFooter
          )
        : formatMeetingLineMessage(
            dateStr,
            meetingsByDate[dateStr]?.meetings ?? [],
            settings.lineFooter
          );

    try {
      await navigator.clipboard.writeText(targetText);
      setCopiedDateFeedback(dateStr);
      setCopyFeedback(
        targetSection === 'roster'
          ? 'คัดลอกข้อความปฏิบัติงานลง LINE แล้ว'
          : 'คัดลอกข้อความตารางประชุมลง LINE แล้ว'
      );
      window.setTimeout(() => {
        setCopiedDateFeedback(null);
        setCopyFeedback(null);
      }, 3000);
    } catch {
      setPanelTab('line');
    }
  };

  const handleCopyImage = async () => {
    const blob =
      activeSection === 'roster'
        ? await renderRosterTablePngBlob(selectedDate, sanitizeEntries(entries))
        : await renderMeetingsTablePngBlob(selectedDate, sanitizeMeetings(meetings));
    if (!blob) return;
    try {
      if (typeof ClipboardItem !== 'undefined' && navigator.clipboard?.write) {
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
        setImageFeedback('คัดลอกรูปตารางแล้ว สามารถวางใน LINE ได้ทันที');
        window.setTimeout(() => setImageFeedback(null), 3500);
        return;
      }
    } catch {
      // Fallback to download
    }
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeSection === 'roster' ? 'roster' : 'meetings'}-${selectedDate}.png`;
    a.click();
    URL.revokeObjectURL(url);
    setImageFeedback('ดาวน์โหลดรูปตาราง PNG แล้ว');
    window.setTimeout(() => setImageFeedback(null), 3500);
  };

  const handleDownloadImage = async () => {
    const blob =
      activeSection === 'roster'
        ? await renderRosterTablePngBlob(selectedDate, sanitizeEntries(entries))
        : await renderMeetingsTablePngBlob(selectedDate, sanitizeMeetings(meetings));
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeSection === 'roster' ? 'roster' : 'meetings'}-${selectedDate}.png`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const lineShareUrl = `https://line.me/R/share?text=${encodeURIComponent(activeLineText)}`;
  const hasActiveItems = activeSection === 'roster' ? entries.length > 0 : meetings.length > 0;
  const pageTitle =
    lockedSection === 'meetings'
      ? 'ตารางกำหนดการประชุม'
      : lockedSection === 'roster'
      ? 'ตารางการปฏิบัติงานผู้บริหาร'
      : 'ปฏิทินปฏิบัติงานผู้บริหาร';
  const pageSubtitle =
    lockedSection === 'meetings'
      ? 'หน้าแสดงผลตารางการประชุมอย่างเดียว · อัปเดตข้อมูลอัตโนมัติ'
      : lockedSection === 'roster'
      ? 'หน้าแสดงผลการปฏิบัติงานอย่างเดียว · อัปเดตข้อมูลอัตโนมัติ'
      : 'หน้าแสดงผลอย่างเดียว · อัปเดตข้อมูลอัตโนมัติ';

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 pb-10">
      {/* Desktop Top Bar (3-zone contract) */}
      <header className="hidden lg:flex items-center justify-between gap-8 px-8 h-16 bg-white border-b border-slate-200 sticky top-0 z-30">
        <span className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
          {pageTitle}
        </span>

        <div className="flex items-center gap-2 text-sm text-slate-500 whitespace-nowrap">
          <Eye className="w-4 h-4 text-blue-900 shrink-0" />
          <span>{pageSubtitle}</span>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <PWAInstallButton />
          {isAdmin && onEnterAdmin ? (
            <button
              type="button"
              onClick={onEnterAdmin}
              className="min-h-[40px] inline-flex items-center gap-1.5 rounded-lg border border-blue-900/20 bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-900 hover:bg-blue-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ShieldCheck className="w-4 h-4" />
              เข้าหน้าลงข้อมูล
            </button>
          ) : (
            onGoogleLogin && (
              <button
                type="button"
                disabled={authChecking}
                onClick={() => void onGoogleLogin()}
                className="min-h-[40px] inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <LogIn className="w-4 h-4 text-blue-900" />
                {authChecking
                  ? 'กำลังตรวจสอบ...'
                  : userEmail
                  ? 'เปลี่ยนบัญชี Google'
                  : 'เข้าสู่ระบบลงข้อมูล'}
              </button>
            )
          )}
          <button
            type="button"
            onClick={() => void handleCopyText(todayISO, lockedSection ?? 'roster')}
            className="min-h-[40px] inline-flex items-center gap-2 rounded-lg bg-[#06C755] px-4 py-2 text-xs font-semibold text-white hover:bg-[#05B34C] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {copiedDateFeedback === todayISO ? (
              <>
                <Check className="w-4 h-4" />
                คัดลอกวันนี้แล้ว
              </>
            ) : (
              <>
                <Copy className="w-4 h-4" />
                {lockedSection === 'meetings' ? 'คัดลอกประชุมวันนี้ลง LINE' : 'คัดลอกวันนี้ลง LINE'}
              </>
            )}
          </button>
        </div>
      </header>

      {/* Mobile Compact Top Bar */}
      <header className="lg:hidden sticky top-0 z-30 h-14 bg-white/95 backdrop-blur-md border-b border-slate-200 px-4 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Eye className="w-4 h-4 text-blue-900 shrink-0" />
          <span className="text-sm font-bold text-slate-900 truncate">
            {lockedSection === 'meetings'
              ? 'ตารางกำหนดการประชุม'
              : lockedSection === 'roster'
              ? 'การปฏิบัติงานผู้บริหาร'
              : 'ปฏิทินปฏิบัติงาน (ดูอย่างเดียว)'}
          </span>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {isAdmin && onEnterAdmin ? (
            <button
              type="button"
              onClick={onEnterAdmin}
              className="min-h-[38px] inline-flex items-center gap-1 rounded-lg bg-blue-900 px-2.5 py-1.5 text-xs font-semibold text-white whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              ลงข้อมูล
            </button>
          ) : (
            onGoogleLogin && (
              <button
                type="button"
                disabled={authChecking}
                onClick={() => void onGoogleLogin()}
                className="min-h-[38px] inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <LogIn className="w-3.5 h-3.5 text-blue-900" />
                เข้าสู่ระบบ
              </button>
            )
          )}
          <PWAInstallButton />
        </div>
      </header>

      {/* Non-admin or Auth error notice */}
      {((userEmail && !isAdmin && !authChecking) || authError) && (
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-4">
          {authError ? (
            <div className="bg-rose-50 border border-rose-200 rounded-xl px-4 py-3 flex items-start justify-between gap-3 text-xs sm:text-sm text-rose-900">
              <div className="flex items-start gap-2.5 min-w-0">
                <AlertCircle className="w-4 h-4 text-rose-700 shrink-0 mt-0.5" />
                <div className="space-y-2 min-w-0">
                  <p className="leading-relaxed break-words">{authError}</p>
                  {typeof window !== 'undefined' && (
                    <button
                      type="button"
                      onClick={() => {
                        void navigator.clipboard.writeText(window.location.href);
                      }}
                      className="min-h-[34px] inline-flex items-center gap-1.5 rounded-lg border border-rose-300 bg-white px-2.5 py-1 text-xs font-semibold text-rose-900 hover:bg-rose-100 cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      คัดลอกลิงก์หน้านี้
                    </button>
                  )}
                </div>
              </div>
              {onDismissAuthError && (
                <button
                  type="button"
                  onClick={onDismissAuthError}
                  aria-label="ปิดข้อความแจ้งเตือน"
                  className="min-h-[32px] min-w-[32px] flex items-center justify-center rounded-lg text-rose-700 hover:bg-rose-100 shrink-0 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          ) : (
            <div className="bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs sm:text-sm text-amber-950">
                <AlertCircle className="w-4 h-4 text-amber-700 shrink-0" />
                <span>
                  บัญชี <strong className="font-semibold">{userEmail}</strong> ยังไม่ได้รับสิทธิ์ลงข้อมูล — แสดงผลในโหมดดูอย่างเดียวเท่านั้น
                </span>
              </div>
              <div className="flex items-center gap-2">
                {onGoogleLogin && (
                  <button
                    type="button"
                    onClick={() => void onGoogleLogin()}
                    className="min-h-[36px] inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs font-semibold text-amber-950 hover:bg-amber-100 cursor-pointer"
                  >
                    <LogIn className="w-3.5 h-3.5" />
                    สลับบัญชี Google
                  </button>
                )}
                {onLogout && (
                  <button
                    type="button"
                    onClick={() => void onLogout()}
                    className="min-h-[36px] inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    ออกจากระบบ
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-6">
        {dataLoading ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 h-[440px] rounded-2xl bg-white border border-slate-200 animate-pulse" />
            <div className="lg:col-span-5 h-[440px] rounded-2xl bg-white border border-slate-200 animate-pulse" />
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-7">
              <CalendarMonthGrid
                viewYear={viewYear}
                viewMonth={viewMonth}
                selectedDate={selectedDate}
                todayISO={todayISO}
                rostersByDate={rostersByDate}
                meetingsByDate={meetingsByDate}
                attachmentsByDate={attachmentsByDate}
                copiedDateFeedback={copiedDateFeedback}
                onChangeMonth={onChangeMonth}
                onSelectDate={onSelectDate}
                onQuickCopyDate={(dateStr) => void handleCopyText(dateStr, activeSection)}
                readOnly
                sectionMode={lockedSection ?? 'all'}
              />
            </div>

            <div className="lg:col-span-5">
              <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
                <div className="px-4 sm:px-6 py-4 border-b border-slate-200">
                  <h2 className="text-base sm:text-lg font-bold text-slate-900">
                    {formatThaiFullDate(selectedDate)}
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                    {lockedSection === 'roster'
                      ? entries.length > 0
                        ? `การปฏิบัติงาน · ผู้บริหาร ${entries.length} ท่าน (มา ${workingCount})`
                        : 'การปฏิบัติงาน · ยังไม่มีข้อมูลผู้บริหาร'
                      : lockedSection === 'meetings'
                      ? meetings.length > 0
                        ? `ตารางการประชุม · ${meetings.length} วาระ`
                        : 'ตารางการประชุม · ยังไม่มีกำหนดการประชุม'
                      : `${
                          entries.length > 0
                            ? `ผู้บริหาร ${entries.length} ท่าน (มา ${workingCount})`
                            : 'ยังไม่มีข้อมูลผู้บริหาร'
                        } · ประชุม ${meetings.length} วาระ`}
                  </p>

                  {/* Top-level Section Tabs: shown only in combined /view mode */}
                  {lockedSection === null && (
                    <div className="mt-3 grid grid-cols-2 gap-1.5 border-b border-slate-200 -mb-4">
                      <button
                        type="button"
                        onClick={() => setSectionTab('roster')}
                        className={`pb-2.5 text-xs sm:text-sm font-semibold border-b-2 transition-colors whitespace-nowrap cursor-pointer tabular-nums ${
                          activeSection === 'roster'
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
                          activeSection === 'meetings'
                            ? 'border-indigo-700 text-indigo-800'
                            : 'border-transparent text-slate-500 hover:text-slate-900'
                        }`}
                      >
                        ตารางประชุม ({meetings.length})
                      </button>
                    </div>
                  )}
                </div>

                {/* View Mode Tabs */}
                <div className="px-4 sm:px-6 pt-3 pb-0">
                  <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-xl">
                    <button
                      type="button"
                      onClick={() => setPanelTab('table')}
                      className={`min-h-[38px] px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                        panelTab === 'table'
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      ตารางข้อมูล
                    </button>
                    <button
                      type="button"
                      onClick={() => setPanelTab('line')}
                      className={`min-h-[38px] px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                        panelTab === 'line'
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      ข้อความ LINE
                    </button>
                  </div>
                </div>

                <div className="p-4 sm:p-6 space-y-4">
                  {panelTab === 'table' ? (
                    <>
                      {activeSection === 'roster' ? (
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
                                    className="border border-slate-900 bg-[#FFFFDB] py-8 text-slate-500"
                                  >
                                    ยังไม่มีการบันทึกข้อมูลในวันนี้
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
                      ) : (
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
                                  <td
                                    colSpan={5}
                                    className="border border-slate-900 bg-amber-50 py-8 text-slate-500"
                                  >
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
                      )}

                      {activeSection === 'roster' && dayNote.trim() && (
                        <div className="rounded-xl bg-slate-50 border border-slate-200 px-3.5 py-2.5 text-xs text-slate-700 leading-relaxed">
                          <span className="font-semibold text-slate-900">หมายเหตุเพิ่มเติม: </span>
                          {dayNote}
                        </div>
                      )}

                      {hasActiveItems && (
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() => void handleCopyImage()}
                            className="min-h-[40px] inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 transition-colors cursor-pointer"
                          >
                            <ImageIcon className="w-4 h-4 text-blue-900" />
                            คัดลอกรูปตาราง
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDownloadImage()}
                            className="min-h-[40px] inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 transition-colors cursor-pointer"
                          >
                            <Download className="w-4 h-4 text-slate-700" />
                            บันทึกเป็นภาพ PNG
                          </button>
                        </div>
                      )}

                      {imageFeedback && (
                        <p className="text-xs font-medium text-emerald-700">{imageFeedback}</p>
                      )}

                      <AttachmentsSection
                        date={selectedDate}
                        section={activeSection}
                        attachments={attachmentsByDate[selectedDate] ?? []}
                        readOnly
                      />
                    </>
                  ) : (
                    <div className="space-y-3">
                      <textarea
                        readOnly
                        rows={10}
                        value={activeLineText}
                        onClick={(e) => (e.target as HTMLTextAreaElement).select()}
                        className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-sm text-slate-800 leading-relaxed focus:outline-none"
                      />
                      <a
                        href={lineShareUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="min-h-[40px] inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 transition-colors"
                      >
                        <ExternalLink className="w-4 h-4 text-[#06C755]" />
                        เปิดแอป LINE
                      </a>
                    </div>
                  )}
                </div>

                {hasActiveItems && (
                  <div className="px-4 sm:px-6 py-4 border-t border-slate-200 bg-slate-50/70 space-y-2">
                    {copyFeedback && (
                      <div className="flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                        <Check className="w-4 h-4 shrink-0" />
                        <span>{copyFeedback}</span>
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={() => void handleCopyText(selectedDate, activeSection)}
                      className="w-full min-h-[44px] flex items-center justify-center gap-2 rounded-xl bg-[#06C755] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#05B34C] transition-colors cursor-pointer"
                    >
                      <Copy className="w-4 h-4" />
                      {activeSection === 'roster'
                        ? 'คัดลอกข้อมูลปฏิบัติงานลง LINE'
                        : 'คัดลอกตารางประชุมลง LINE'}
                    </button>
                  </div>
                )}
              </section>
            </div>
          </div>
        )}
      </main>

      <OfflineIndicator />
    </div>
  );
};
