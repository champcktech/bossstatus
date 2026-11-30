import React, { useEffect, useState } from 'react';
import { Bell, Check, Plus, Save, Send, Server, ShieldCheck, Trash2, Users } from 'lucide-react';
import type { NotificationPermState } from '../hooks/useMorningNotification';
import { ROOT_ADMIN_EMAIL } from '../lib/firebase';
import {
  FIELD_LIMITS,
  type AccessRole,
  type AdminUserDoc,
  type LineFormat,
  type WorkspaceSettingsDoc,
} from '../types/roster';

interface NotificationSettingsViewProps {
  profile: WorkspaceSettingsDoc;
  permission: NotificationPermState;
  lastTriggeredDate: string;
  currentUserEmail: string | null;
  isRootAdmin: boolean;
  admins: AdminUserDoc[];
  onAddAdmin: (email: string, label: string, role: AccessRole) => Promise<void>;
  onDeleteAdmin: (email: string) => Promise<void>;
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
  currentUserEmail,
  isRootAdmin,
  admins,
  onAddAdmin,
  onDeleteAdmin,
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
  const [newAdminEmail, setNewAdminEmail] = useState('');
  const [newAdminLabel, setNewAdminLabel] = useState('');
  const [newAdminRole, setNewAdminRole] = useState<AccessRole>('editor');
  const [adminBusy, setAdminBusy] = useState(false);
  const [adminFeedback, setAdminFeedback] = useState<string | null>(null);
  const [adminError, setAdminError] = useState<string | null>(null);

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

  const handleAddAdminSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdminError(null);
    setAdminFeedback(null);
    const normalized = newAdminEmail.trim().toLowerCase();
    if (!normalized || !FIELD_LIMITS.ADMIN_EMAIL_REGEX.test(normalized)) {
      setAdminError('กรุณาระบุอีเมล Google ที่ถูกต้อง (เช่น user@gmail.com)');
      return;
    }
    if (normalized === ROOT_ADMIN_EMAIL) {
      setAdminError('อีเมลนี้เป็นผู้ดูแลระบบหลักอยู่แล้ว');
      return;
    }
    setAdminBusy(true);
    try {
      await onAddAdmin(
        normalized,
        newAdminLabel.trim().slice(0, FIELD_LIMITS.ADMIN_LABEL_MAX),
        newAdminRole
      );
      setNewAdminEmail('');
      setNewAdminLabel('');
      setAdminFeedback(
        `เพิ่มสิทธิ์${newAdminRole === 'editor' ? 'ผู้ช่วยลงข้อมูล' : 'ผู้ดูแลระบบร่วม'}ให้ ${normalized} แล้ว`
      );
      window.setTimeout(() => setAdminFeedback(null), 3500);
    } finally {
      setAdminBusy(false);
    }
  };

  const handleChangeMemberRole = async (member: AdminUserDoc, role: AccessRole) => {
    setAdminError(null);
    setAdminBusy(true);
    try {
      await onAddAdmin(member.email, member.label, role);
      setAdminFeedback(`อัปเดตสิทธิ์ของ ${member.email} แล้ว`);
      window.setTimeout(() => setAdminFeedback(null), 3000);
    } finally {
      setAdminBusy(false);
    }
  };

  const handleRemoveAdmin = async (email: string) => {
    setAdminError(null);
    setAdminBusy(true);
    try {
      await onDeleteAdmin(email);
      setAdminFeedback(`ถอนสิทธิ์ของ ${email} แล้ว`);
      window.setTimeout(() => setAdminFeedback(null), 3500);
    } finally {
      setAdminBusy(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      {/* Helpers & Admin Access Management (Placed at top for visibility) */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 space-y-4">
        <div className="flex items-start gap-2.5 text-slate-900">
          <Users className="w-5 h-5 text-blue-900 shrink-0 mt-0.5" />
          <div>
            <h2 className="text-lg font-bold">คนช่วยลงข้อมูล & สิทธิ์ผู้ดูแลระบบ (Google Sign-In)</h2>
            <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
              เพิ่มอีเมล Google ของผู้ช่วยหรือผู้ดูแลร่วมโดยไม่ต้องสมัครสมาชิก ผู้ที่ไม่ได้อยู่ในรายชื่อจะเปิดดูได้อย่างเดียว
            </p>
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between gap-3 rounded-xl border border-blue-200 bg-blue-50/70 px-3.5 py-2.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <ShieldCheck className="w-4 h-4 text-blue-900 shrink-0" />
              <div className="min-w-0">
                <div className="text-xs sm:text-sm font-semibold text-slate-900 truncate">
                  {ROOT_ADMIN_EMAIL}
                </div>
                <div className="text-[11px] text-blue-900 font-medium">
                  ผู้ดูแลระบบหลัก (Root Admin · จัดการได้ทุกส่วน)
                </div>
              </div>
            </div>
            {currentUserEmail?.toLowerCase() === ROOT_ADMIN_EMAIL && (
              <span className="text-[11px] font-semibold text-emerald-700 shrink-0">
                บัญชีปัจจุบัน
              </span>
            )}
          </div>

          {isRootAdmin &&
            admins.map((member) => {
              const memberRole: AccessRole = member.role === 'admin' ? 'admin' : 'editor';
              return (
                <div
                  key={member.email}
                  className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-slate-200 bg-slate-50/60 px-3.5 py-2.5"
                >
                  <div className="min-w-0 flex-1">
                    <div className="text-xs sm:text-sm font-semibold text-slate-900 truncate">
                      {member.email}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {member.label || (memberRole === 'editor' ? 'ผู้ช่วยลงข้อมูล' : 'ผู้ดูแลระบบร่วม')}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <select
                      aria-label={`สิทธิ์ของ ${member.email}`}
                      disabled={adminBusy}
                      value={memberRole}
                      onChange={(e) => void handleChangeMemberRole(member, e.target.value as AccessRole)}
                      className="min-h-[36px] rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-800 focus:border-blue-800 focus:outline-none cursor-pointer"
                    >
                      <option value="editor">ผู้ช่วยลงข้อมูล</option>
                      <option value="admin">ผู้ดูแลระบบร่วม</option>
                    </select>
                    <button
                      type="button"
                      disabled={adminBusy}
                      onClick={() => void handleRemoveAdmin(member.email)}
                      className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-rose-600 hover:bg-rose-50 disabled:opacity-50 cursor-pointer"
                      aria-label={`ลบสิทธิ์ ${member.email}`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
        </div>

        {isRootAdmin ? (
          <form onSubmit={(e) => void handleAddAdminSubmit(e)} className="pt-3 border-t border-slate-200 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
              <div className="sm:col-span-5">
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  อีเมล Google ของผู้ช่วย / Admin
                </label>
                <input
                  type="email"
                  value={newAdminEmail}
                  maxLength={FIELD_LIMITS.ADMIN_EMAIL_MAX}
                  onChange={(e) => setNewAdminEmail(e.target.value)}
                  placeholder="helper@gmail.com"
                  className="w-full min-h-[42px] rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-800 focus:outline-none"
                />
              </div>
              <div className="sm:col-span-3">
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  ชื่อเรียก / ตำแหน่ง
                </label>
                <input
                  type="text"
                  value={newAdminLabel}
                  maxLength={FIELD_LIMITS.ADMIN_LABEL_MAX}
                  onChange={(e) => setNewAdminLabel(e.target.value)}
                  placeholder="เช่น เลขาฯ ผจก."
                  className="w-full min-h-[42px] rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-800 focus:outline-none"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  ระดับสิทธิ์
                </label>
                <select
                  value={newAdminRole}
                  onChange={(e) => setNewAdminRole(e.target.value as AccessRole)}
                  className="w-full min-h-[42px] rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs sm:text-sm text-slate-900 focus:border-blue-800 focus:outline-none cursor-pointer"
                >
                  <option value="editor">ผู้ช่วยลงข้อมูล</option>
                  <option value="admin">ผู้ดูแลระบบร่วม</option>
                </select>
              </div>
              <div className="sm:col-span-2 flex items-end">
                <button
                  type="submit"
                  disabled={adminBusy}
                  className="w-full min-h-[42px] inline-flex items-center justify-center gap-1.5 rounded-lg bg-blue-900 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-60 whitespace-nowrap cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  เพิ่มสิทธิ์
                </button>
              </div>
            </div>
            <p className="text-[11px] text-slate-500 leading-relaxed">
              • <strong>ผู้ช่วยลงข้อมูล:</strong> ลงข้อมูลปฏิบัติงานรายวัน ตารางประชุม และคัดลอกส่ง LINE ได้ (ไม่สามารถแก้รายชื่อผู้บริหารหลักหรือตั้งค่าระบบ)<br />
              • <strong>ผู้ดูแลระบบร่วม:</strong> จัดการข้อมูลรายวัน รายชื่อผู้บริหารหลัก และตั้งค่าการแจ้งเตือนได้ทั้งหมด
            </p>
            {adminError && <p className="text-xs font-medium text-rose-700">{adminError}</p>}
            {adminFeedback && <p className="text-xs font-medium text-emerald-700">{adminFeedback}</p>}
          </form>
        ) : (
          <p className="text-xs text-slate-500">
            กำลังเข้าใช้งานด้วยบัญชีผู้ดูแลระบบร่วม: <strong className="text-slate-800">{currentUserEmail}</strong> (การเพิ่ม/ลบผู้ช่วยลงข้อมูลดำเนินการได้โดยผู้ดูแลระบบหลัก)
          </p>
        )}
      </div>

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

      {/* Shareable Read-Only Page URLs */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 space-y-4">
        <div>
          <h3 className="text-base font-bold text-slate-900">ลิงก์สำหรับเปิดดูอย่างเดียว (แยกหน้าแสดงผล)</h3>
          <p className="text-xs sm:text-sm text-slate-600 leading-relaxed mt-0.5">
            ลิงก์ที่แนบในข้อความ LINE จะแยกหน้าแสดงผลระหว่างการปฏิบัติงานและตารางการประชุมโดยอัตโนมัติ (ไม่สามารถแก้ไขข้อมูลได้):
          </p>
        </div>

        <div className="space-y-3">
          {[
            {
              label: '1. หน้าดูการปฏิบัติงานผู้บริหารอย่างเดียว (แนบใน LINE ปฏิบัติงาน)',
              path: '/view/roster',
              feedbackText: 'คัดลอกลิงก์หน้าการปฏิบัติงานแล้ว',
            },
            {
              label: '2. หน้าดูตารางการประชุมอย่างเดียว (แนบใน LINE ประชุม)',
              path: '/view/meetings',
              feedbackText: 'คัดลอกลิงก์หน้าตารางประชุมแล้ว',
            },
            {
              label: '3. หน้ารวมทั้ง 2 ตาราง (ดูได้ทั้งปฏิบัติงานและประชุม)',
              path: '/view',
              feedbackText: 'คัดลอกลิงก์หน้ารวมแล้ว',
            },
          ].map((item) => {
            const fullUrl =
              typeof window !== 'undefined' ? `${window.location.origin}${item.path}` : item.path;
            return (
              <div key={item.path} className="space-y-1">
                <span className="block text-xs font-medium text-slate-700">{item.label}</span>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    readOnly
                    value={fullUrl}
                    onClick={(e) => (e.target as HTMLInputElement).select()}
                    className="flex-1 min-h-[42px] rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-mono text-slate-800 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (typeof window !== 'undefined') {
                        void navigator.clipboard.writeText(fullUrl);
                        setFeedback(item.feedbackText);
                        window.setTimeout(() => setFeedback(null), 3000);
                      }
                    }}
                    className="min-h-[42px] inline-flex items-center justify-center gap-2 rounded-lg bg-blue-900 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 whitespace-nowrap cursor-pointer"
                  >
                    คัดลอกลิงก์
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
