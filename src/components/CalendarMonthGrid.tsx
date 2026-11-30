import React from 'react';
import { ChevronLeft, ChevronRight, Check, Copy, Paperclip } from 'lucide-react';
import {
  formatThaiMonthYear,
  getMonthGridCells,
  THAI_DAYS_SHORT,
} from '../lib/thaiCalendar';
import type { AttachmentDoc, DailyMeetingsDoc, DailyRosterDoc } from '../types/roster';

interface CalendarMonthGridProps {
  viewYear: number;
  viewMonth: number; // 0-11
  selectedDate: string;
  todayISO: string;
  rostersByDate: Record<string, DailyRosterDoc>;
  meetingsByDate?: Record<string, DailyMeetingsDoc>;
  attachmentsByDate?: Record<string, AttachmentDoc[]>;
  copiedDateFeedback: string | null;
  onChangeMonth: (year: number, month: number) => void;
  onSelectDate: (dateStr: string) => void;
  onQuickCopyDate: (dateStr: string) => void;
  readOnly?: boolean;
  sectionMode?: 'all' | 'roster' | 'meetings';
}

export const CalendarMonthGrid: React.FC<CalendarMonthGridProps> = ({
  viewYear,
  viewMonth,
  selectedDate,
  todayISO,
  rostersByDate,
  meetingsByDate = {},
  attachmentsByDate = {},
  copiedDateFeedback,
  onChangeMonth,
  onSelectDate,
  onQuickCopyDate,
  readOnly = false,
  sectionMode = 'all',
}) => {
  const cells = getMonthGridCells(viewYear, viewMonth);

  const handlePrevMonth = () => {
    if (viewMonth === 0) {
      onChangeMonth(viewYear - 1, 11);
    } else {
      onChangeMonth(viewYear, viewMonth - 1);
    }
  };

  const handleNextMonth = () => {
    if (viewMonth === 11) {
      onChangeMonth(viewYear + 1, 0);
    } else {
      onChangeMonth(viewYear, viewMonth + 1);
    }
  };

  const handleGoToday = () => {
    const [y, m] = todayISO.split('-').map(Number);
    onChangeMonth(y, m - 1);
    onSelectDate(todayISO);
  };

  const monthPrefix = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}-`;
  const recordedDaysInMonth =
    sectionMode === 'meetings'
      ? Object.keys(meetingsByDate).filter(
          (d) => d.startsWith(monthPrefix) && meetingsByDate[d].meetings.length > 0
        ).length
      : Object.keys(rostersByDate).filter(
          (d) => d.startsWith(monthPrefix) && rostersByDate[d].entries.length > 0
        ).length;

  return (
    <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
      {/* Calendar Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-6 py-4 border-b border-slate-200">
        <div>
          <h2 className="text-lg sm:text-xl font-bold text-slate-900 tabular-nums">
            {formatThaiMonthYear(viewYear, viewMonth)}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
            {sectionMode === 'meetings'
              ? `มีกำหนดการประชุม ${recordedDaysInMonth} วันในเดือนนี้ · แตะวันที่เพื่อดูตารางการประชุม`
              : sectionMode === 'roster'
              ? `บันทึกแล้ว ${recordedDaysInMonth} วันในเดือนนี้ · แตะวันที่เพื่อดูตารางการปฏิบัติงาน`
              : readOnly
              ? `บันทึกแล้ว ${recordedDaysInMonth} วันในเดือนนี้ · แตะวันที่เพื่อดูข้อมูล`
              : `บันทึกแล้ว ${recordedDaysInMonth} วันในเดือนนี้ · แตะวันที่เพื่อลงข้อมูลหรือคัดลอกลง LINE`}
          </p>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handlePrevMonth}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
            aria-label="เดือนก่อนหน้า"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={handleGoToday}
            className="min-h-[40px] px-3 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap cursor-pointer"
          >
            วันนี้
          </button>
          <button
            type="button"
            onClick={handleNextMonth}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
            aria-label="เดือนถัดไป"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Day of Week Headers */}
      <div className="grid grid-cols-7 border-b border-slate-200 bg-slate-50/70">
        {THAI_DAYS_SHORT.map((dayLabel, idx) => (
          <div
            key={dayLabel}
            className={`py-2.5 text-center text-xs font-semibold ${
              idx === 0
                ? 'text-rose-600'
                : idx === 6
                ? 'text-indigo-700'
                : 'text-slate-600'
            }`}
          >
            {dayLabel}
          </div>
        ))}
      </div>

      {/* Calendar Cells */}
      <div className="grid grid-cols-7 divide-x divide-y divide-slate-100">
        {cells.map((cell) => {
          const roster = rostersByDate[cell.dateStr];
          const meetingDoc = meetingsByDate[cell.dateStr];
          const dayAttachments = attachmentsByDate[cell.dateStr] ?? [];
          const attachmentCount =
            sectionMode === 'all'
              ? dayAttachments.length
              : dayAttachments.filter((a) => a.section === sectionMode).length;
          const entryCount = sectionMode === 'meetings' ? 0 : (roster?.entries.length ?? 0);
          const meetingCount = sectionMode === 'roster' ? 0 : (meetingDoc?.meetings.length ?? 0);
          const workingCount =
            roster?.entries.filter((e) => e.remark.includes('มาปฏิบัติงาน')).length ?? 0;
          const otherCount = entryCount - workingCount;
          const isSelected = cell.dateStr === selectedDate;
          const isToday = cell.dateStr === todayISO;
          const isCopiedToLine =
            sectionMode === 'meetings'
              ? Boolean(meetingDoc?.copiedToLineAt)
              : Boolean(roster?.copiedToLineAt);
          const isJustCopied = copiedDateFeedback === cell.dateStr;

          return (
            <div
              key={cell.dateStr}
              role="button"
              tabIndex={0}
              onClick={() => onSelectDate(cell.dateStr)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onSelectDate(cell.dateStr);
                }
              }}
              className={`group relative min-h-[58px] sm:min-h-[96px] p-1.5 sm:p-2.5 text-left transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-800 focus-visible:ring-inset ${
                isSelected
                  ? 'bg-blue-50/80 ring-2 ring-inset ring-blue-800'
                  : cell.isCurrentMonth
                  ? 'bg-white hover:bg-slate-50/90'
                  : 'bg-slate-50/40 text-slate-400 hover:bg-slate-50'
              }`}
            >
              <div className="flex items-start justify-between gap-1">
                <span
                  className={`inline-flex items-center justify-center w-6 h-6 sm:w-7 sm:h-7 rounded-full text-xs sm:text-sm font-semibold tabular-nums ${
                    isToday
                      ? 'bg-blue-900 text-white'
                      : !cell.isCurrentMonth
                      ? 'text-slate-400'
                      : cell.weekday === 0
                      ? 'text-rose-600'
                      : cell.weekday === 6
                      ? 'text-indigo-700'
                      : 'text-slate-800'
                  }`}
                >
                  {cell.dayNumber}
                </span>

                {(entryCount > 0 || meetingCount > 0) && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onQuickCopyDate(cell.dateStr);
                    }}
                    title="คัดลอกส่ง LINE"
                    className={`hidden sm:inline-flex items-center justify-center w-6 h-6 rounded-md transition-opacity ${
                      isJustCopied
                        ? 'opacity-100 bg-[#06C755] text-white'
                        : 'opacity-0 group-hover:opacity-100 text-slate-500 hover:bg-slate-200/70 hover:text-slate-900'
                    }`}
                  >
                    {isJustCopied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  </button>
                )}
              </div>

              {(entryCount > 0 || meetingCount > 0 || attachmentCount > 0) && (
                <div className="mt-1 sm:mt-2">
                  {/* Mobile compact summary */}
                  <div className="sm:hidden flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold tabular-nums leading-tight">
                    {entryCount > 0 && (
                      <span className="inline-flex items-center gap-0.5 text-emerald-700">
                        <span>{entryCount}</span>
                        {isCopiedToLine && <Check className="w-2.5 h-2.5 text-[#06C755]" />}
                      </span>
                    )}
                    {meetingCount > 0 && (
                      <span className="text-indigo-700">ป.{meetingCount}</span>
                    )}
                    {attachmentCount > 0 && (
                      <span className="inline-flex items-center gap-0.5 text-slate-500">
                        <Paperclip className="w-2.5 h-2.5" />
                        <span>{attachmentCount}</span>
                      </span>
                    )}
                  </div>

                  {/* Desktop crisp unboxed text summary */}
                  <div className="hidden sm:block space-y-0.5 text-[11px] leading-tight">
                    {entryCount > 0 && (
                      <>
                        <div className="font-semibold text-slate-800 tabular-nums truncate">
                          มา {workingCount}/{entryCount}
                          {otherCount > 0 ? ` · อื่น ${otherCount}` : ''}
                        </div>
                        {isCopiedToLine && (
                          <div className="inline-flex items-center gap-1 text-[10px] font-medium text-[#059640]">
                            <Check className="w-3 h-3" />
                            <span>ส่ง LINE แล้ว</span>
                          </div>
                        )}
                      </>
                    )}
                    {meetingCount > 0 && (
                      <div className="font-medium text-indigo-700 tabular-nums truncate">
                        ประชุม {meetingCount} วาระ
                      </div>
                    )}
                    {attachmentCount > 0 && (
                      <div className="inline-flex items-center gap-1 text-[10px] font-medium text-slate-500 tabular-nums">
                        <Paperclip className="w-3 h-3" />
                        <span>ไฟล์แนบ {attachmentCount}</span>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
};
