import React, { useEffect, useState } from 'react';
import { Bell, Check, Save, Send, Server } from 'lucide-react';
import type { NotificationPermState } from '../hooks/useMorningNotification';
import { FIELD_LIMITS, type LineFormat, type WorkspaceSettingsDoc } from '../types/roster';

interface NotificationSettingsViewProps {
  profile: WorkspaceSettingsDoc;
  permission: NotificationPermState;
  lastTriggeredDate: string;
  onRequestPermission: () => Promise<NotificationPermState>;
  onTriggerTest: () => Promise<boolean>;
  onSaveSettings: (updates: {
    morningNotifyEnabled: boolean;
    morningNotifyTime: string;
    lineFormat: LineFormat;
    lineHeader: string;
    lineFooter: string;
  }) => Promise<void>;
}

export const NotificationSettingsView: React.FC<NotificationSettingsViewProps> = ({
  profile,
  permission,
  lastTriggeredDate,
  onRequestPermission,
  onTriggerTest,
  onSaveSettings,
}) => {
  const [enabled, setEnabled] = useState(profile.morningNotifyEnabled);
  const [notifyTime, setNotifyTime] = useState(profile.morningNotifyTime);
  const [lineFormat, setLineFormat] = useState<LineFormat>(profile.lineFormat);
  const [lineHeader, setLineHeader] = useState(profile.lineHeader);
  const [lineFooter, setLineFooter] = useState(profile.lineFooter);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [testFeedback, setTestFeedback] = useState<string | null>(null);

  useEffect(() => {
    setEnabled(profile.morningNotifyEnabled);
    setNotifyTime(profile.morningNotifyTime);
    setLineFormat(profile.lineFormat);
    setLineHeader(profile.lineHeader);
    setLineFooter(profile.lineFooter);
  }, [profile]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const validTime = FIELD_LIMITS.TIME_REGEX.test(notifyTime) ? notifyTime : '07:30';
      await onSaveSettings({
        morningNotifyEnabled: enabled,
        morningNotifyTime: validTime,
        lineFormat,
        lineHeader: lineHeader.trim().slice(0, FIELD_LIMITS.LINE_HEADER_MAX),
        lineFooter: lineFooter.trim().slice(0, FIELD_LIMITS.LINE_FOOTER_MAX),
      });
      setFeedback('บันทึกการตั้งค่าการแจ้งเตือนและรูปแบบ LINE แล้ว');
      window.setTimeout(() => setFeedback(null), 3000);
    } finally {
      setSaving(false);
    }
  };

  const handleTest = async () => {
    if (permission !== 'granted') {
      const perm = await onRequestPermission();
      if (perm !== 'granted') {
        setTestFeedback('เบราว์เซอร์ยังไม่อนุญาตการแจ้งเตือน กรุณาเปิดสิทธิ์แจ้งเตือนของเว็บไซต์');
        return;
      }
    }
    const ok = await onTriggerTest();
    setTestFeedback(
      ok
        ? 'ส่งการแจ้งเตือนทดสอบเรียบร้อยแล้ว'
        : 'ไม่สามารถแสดงการแจ้งเตือนบนอุปกรณ์นี้ได้'
    );
    window.setTimeout(() => setTestFeedback(null), 4000);
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <form onSubmit={(e) => void handleSave(e)} className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 space-y-6">
        <div>
          <h2 className="text-lg font-bold text-slate-900">การแจ้งเตือนอัตโนมัติทุกเช้า</h2>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            ตั้งเวลาแจ้งเตือนบนมือถือและเบราว์เซอร์ทุกเช้า เพื่อเตือนลงข้อมูลและคัดลอกส่งลงกลุ่ม LINE
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="border border-slate-200 rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-semibold text-slate-900">เปิดการแจ้งเตือนทุกเช้า</span>
              <button
                type="button"
                role="switch"
                aria-checked={enabled}
                onClick={() => setEnabled((prev) => !prev)}
                className={`relative inline-flex h-7 w-12 items-center rounded-full transition-colors cursor-pointer ${
                  enabled ? 'bg-blue-900' : 'bg-slate-300'
                }`}
              >
                <span
                  className={`inline-block h-5 w-5 transform rounded-full bg-white transition-transform ${
                    enabled ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                เวลาแจ้งเตือน (เวลาประเทศไทย)
              </label>
              <input
                type="time"
                value={notifyTime}
                onChange={(e) => setNotifyTime(e.target.value)}
                className="w-full min-h-[42px] rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 tabular-nums focus:border-blue-800 focus:outline-none"
              />
            </div>

            <p className="text-xs text-slate-500 tabular-nums">
              {lastTriggeredDate
                ? `แจ้งเตือนล่าสุดวันที่: ${lastTriggeredDate}`
                : 'ยังไม่มีประวัติแจ้งเตือนในอุปกรณ์นี้'}
            </p>
          </div>

          <div className="border border-slate-200 rounded-xl p-4 space-y-3">
            <div className="text-sm font-semibold text-slate-900">สิทธิ์แจ้งเตือนบนอุปกรณ์</div>
            <p className="text-xs text-slate-600 leading-relaxed">
              สถานะปัจจุบัน:{' '}
              <strong className="text-slate-900">
                {permission === 'granted'
                  ? 'อนุญาตแล้ว'
                  : permission === 'denied'
                  ? 'ถูกปิดกั้นในเบราว์เซอร์'
                  : permission === 'unsupported'
                  ? 'อุปกรณ์นี้ไม่รองรับ Web Notification'
                  : 'ยังไม่ได้ขออนุญาต'}
              </strong>
            </p>
            <div className="flex flex-wrap gap-2">
              {permission !== 'granted' && permission !== 'unsupported' && (
                <button
                  type="button"
                  onClick={() => void onRequestPermission()}
                  className="min-h-[40px] inline-flex items-center gap-1.5 rounded-lg bg-blue-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-800 cursor-pointer"
                >
                  <Bell className="w-4 h-4" />
                  อนุญาตการแจ้งเตือน
                </button>
              )}
              <button
                type="button"
                onClick={() => void handleTest()}
                className="min-h-[40px] inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
              >
                <Send className="w-4 h-4 text-[#06C755]" />
                ทดสอบแจ้งเตือนทันที
              </button>
            </div>
            {testFeedback && (
              <p className="text-xs font-medium text-blue-900">{testFeedback}</p>
            )}
          </div>
        </div>

        {/* LINE Template Settings */}
        <div className="pt-4 border-t border-slate-200 space-y-4">
          <h3 className="text-base font-bold text-slate-900">ตั้งค่ารูปแบบข้อความสำหรับวางลง LINE</h3>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">รูปแบบเริ่มต้น</label>
              <select
                value={lineFormat}
                onChange={(e) => setLineFormat(e.target.value as LineFormat)}
                className="w-full min-h-[42px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-800 focus:outline-none"
              >
                <option value="standard">มาตรฐาน (อ่านง่ายบนมือถือ)</option>
                <option value="table">ตารางย่อ (เรียงคอลัมน์)</option>
                <option value="compact">บรรทัดเดียวต่อท่าน</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">หัวข้อข้อความ (บรรทัดบน)</label>
              <input
                type="text"
                value={lineHeader}
                maxLength={FIELD_LIMITS.LINE_HEADER_MAX}
                onChange={(e) => setLineHeader(e.target.value)}
                placeholder="📋 รายงานการปฏิบัติงานผู้บริหาร"
                className="w-full min-h-[42px] rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-800 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">ข้อความท้าย (บรรทัดล่าง)</label>
              <input
                type="text"
                value={lineFooter}
                maxLength={FIELD_LIMITS.LINE_FOOTER_MAX}
                onChange={(e) => setLineFooter(e.target.value)}
                placeholder="เช่น จึงเรียนมาเพื่อโปรดทราบ"
                className="w-full min-h-[42px] rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-800 focus:outline-none"
              />
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
          <div>
            {feedback && (
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                <Check className="w-4 h-4" />
                {feedback}
              </span>
            )}
          </div>
          <button
            type="submit"
            disabled={saving}
            className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-blue-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-60 cursor-pointer"
          >
            <Save className="w-4 h-4" />
            {saving ? 'กำลังบันทึก...' : 'บันทึกการตั้งค่า'}
          </button>
        </div>
      </form>

      {/* Vercel Cron Guide */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 space-y-3">
        <div className="flex items-center gap-2 text-slate-900">
          <Server className="w-5 h-5 text-blue-900" />
          <h3 className="text-base font-bold">การแจ้งเตือนอัตโนมัติผ่าน Vercel Cron (07:00 น. ทุกวัน)</h3>
        </div>
        <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
          โปรเจกต์นี้เตรียมไฟล์ <code className="font-mono bg-slate-100 px-1.5 py-0.5 rounded">vercel.json</code> และ{' '}
          <code className="font-mono bg-slate-100 px-1.5 py-0.5 rounded">/api/morning-notify</code> ไว้พร้อมสำหรับ Deploy ขึ้น Vercel แล้ว
          เมื่อตั้งค่า Environment Variables บน Vercel ระบบจะยิงข้อความแจ้งเตือนเข้ากลุ่ม LINE โดยอัตโนมัติทุกเช้าเวลา 07:00 น. แม้ไม่ได้เปิดหน้าเว็บค้างไว้:
        </p>
        <ul className="text-xs text-slate-700 space-y-1.5 list-disc list-inside font-mono bg-slate-50 border border-slate-200 rounded-xl p-3.5">
          <li>LINE_CHANNEL_ACCESS_TOKEN = (โทเคนจาก LINE Official Account)</li>
          <li>LINE_TARGET_ID = (Group ID หรือ User ID ปลายทาง)</li>
          <li>MORNING_WEBHOOK_URL = (หรือใช้ Webhook URL แทนได้)</li>
        </ul>
      </div>

      {/* Shareable Read-Only Page URL */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 space-y-3">
        <h3 className="text-base font-bold text-slate-900">ลิงก์สำหรับเปิดดูอย่างเดียว (Read-Only)</h3>
        <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
          ใช้ลิงก์นี้ส่งให้ผู้บริหารหรือเจ้าหน้าที่เปิดดูปฏิทินและตารางปฏิบัติงานอย่างเดียวโดยไม่สามารถแก้ไขหรือลบข้อมูลได้:
        </p>
        <div className="flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            readOnly
            value={typeof window !== 'undefined' ? `${window.location.origin}/view` : '/view'}
            onClick={(e) => (e.target as HTMLInputElement).select()}
            className="flex-1 min-h-[42px] rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-mono text-slate-800 focus:outline-none"
          />
          <button
            type="button"
            onClick={() => {
              if (typeof window !== 'undefined') {
                void navigator.clipboard.writeText(`${window.location.origin}/view`);
                setFeedback('คัดลอกลิงก์หน้าดูอย่างเดียวแล้ว');
                window.setTimeout(() => setFeedback(null), 3000);
              }
            }}
            className="min-h-[42px] inline-flex items-center justify-center gap-2 rounded-lg bg-blue-900 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 whitespace-nowrap cursor-pointer"
          >
            คัดลอกลิงก์
          </button>
        </div>
      </div>
    </div>
  );
};
