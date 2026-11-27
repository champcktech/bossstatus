import React, { useState } from 'react';
import { ArrowDown, ArrowUp, Check, Plus, Save, Trash2 } from 'lucide-react';
import {
  FIELD_LIMITS,
  REMARK_PRESETS,
  type ExecutiveDoc,
} from '../types/roster';

interface MasterRosterViewProps {
  executives: ExecutiveDoc[];
  onAddExecutive: (data: {
    firstName: string;
    lastName: string;
    position: string;
    defaultRemark: string;
    sortOrder: number;
    isActive: boolean;
  }) => Promise<void>;
  onUpdateExecutive: (
    execId: string,
    data: Partial<Omit<ExecutiveDoc, 'id' | 'workspaceId' | 'createdAt' | 'updatedAt'>>
  ) => Promise<void>;
  onDeleteExecutive: (execId: string) => Promise<void>;
}

export const MasterRosterView: React.FC<MasterRosterViewProps> = ({
  executives,
  onAddExecutive,
  onUpdateExecutive,
  onDeleteExecutive,
}) => {
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [position, setPosition] = useState('');
  const [defaultRemark, setDefaultRemark] = useState('มาปฏิบัติงาน');
  const [adding, setAdding] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState({
    firstName: '',
    lastName: '',
    position: '',
    defaultRemark: '',
  });
  const [feedback, setFeedback] = useState<string | null>(null);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firstName.trim() || !lastName.trim() || !position.trim()) return;
    setAdding(true);
    try {
      const nextSort =
        executives.length > 0
          ? Math.max(...executives.map((ex) => ex.sortOrder)) + 1
          : 1;
      await onAddExecutive({
        firstName: firstName.trim().slice(0, FIELD_LIMITS.FIRST_NAME_MAX),
        lastName: lastName.trim().slice(0, FIELD_LIMITS.LAST_NAME_MAX),
        position: position.trim().slice(0, FIELD_LIMITS.POSITION_MAX),
        defaultRemark: defaultRemark.trim().slice(0, FIELD_LIMITS.REMARK_MAX) || 'มาปฏิบัติงาน',
        sortOrder: Math.min(nextSort, 1000),
        isActive: true,
      });
      setFirstName('');
      setLastName('');
      setPosition('');
      setDefaultRemark('มาปฏิบัติงาน');
      setFeedback('เพิ่มรายชื่อผู้บริหารหลักเรียบร้อยแล้ว');
      window.setTimeout(() => setFeedback(null), 3000);
    } finally {
      setAdding(false);
    }
  };

  const startEdit = (exec: ExecutiveDoc) => {
    setEditingId(exec.id);
    setEditForm({
      firstName: exec.firstName,
      lastName: exec.lastName,
      position: exec.position,
      defaultRemark: exec.defaultRemark,
    });
  };

  const saveEdit = async (execId: string) => {
    if (!editForm.firstName.trim() || !editForm.lastName.trim() || !editForm.position.trim()) {
      return;
    }
    await onUpdateExecutive(execId, {
      firstName: editForm.firstName.trim().slice(0, FIELD_LIMITS.FIRST_NAME_MAX),
      lastName: editForm.lastName.trim().slice(0, FIELD_LIMITS.LAST_NAME_MAX),
      position: editForm.position.trim().slice(0, FIELD_LIMITS.POSITION_MAX),
      defaultRemark: editForm.defaultRemark.trim().slice(0, FIELD_LIMITS.REMARK_MAX) || 'มาปฏิบัติงาน',
    });
    setEditingId(null);
    setFeedback('อัปเดตข้อมูลผู้บริหารแล้ว');
    window.setTimeout(() => setFeedback(null), 3000);
  };

  const handleSwapOrder = async (idx: number, direction: -1 | 1) => {
    const targetIdx = idx + direction;
    if (targetIdx < 0 || targetIdx >= executives.length) return;
    const current = executives[idx];
    const target = executives[targetIdx];
    await Promise.all([
      onUpdateExecutive(current.id, { sortOrder: target.sortOrder }),
      onUpdateExecutive(target.id, { sortOrder: current.sortOrder }),
    ]);
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6">
        <div className="mb-4">
          <h2 className="text-lg font-bold text-slate-900">รายชื่อผู้บริหารหลัก</h2>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            กำหนดรายชื่อและตำแหน่งตั้งต้น เพื่อดึงมาลงข้อมูลในแต่ละวันได้ทันทีโดยไม่ต้องพิมพ์ใหม่
          </p>
        </div>

        <form onSubmit={(e) => void handleAdd(e)} className="grid grid-cols-1 sm:grid-cols-12 gap-3 pb-6 border-b border-slate-200">
          <div className="sm:col-span-3">
            <label className="block text-xs font-medium text-slate-600 mb-1">ชื่อ</label>
            <input
              type="text"
              required
              value={firstName}
              maxLength={FIELD_LIMITS.FIRST_NAME_MAX}
              onChange={(e) => setFirstName(e.target.value)}
              placeholder="นายไวยวิทย์"
              className="w-full min-h-[42px] rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-800 focus:outline-none"
            />
          </div>
          <div className="sm:col-span-3">
            <label className="block text-xs font-medium text-slate-600 mb-1">สกุล</label>
            <input
              type="text"
              required
              value={lastName}
              maxLength={FIELD_LIMITS.LAST_NAME_MAX}
              onChange={(e) => setLastName(e.target.value)}
              placeholder="ศรีบุญยวง"
              className="w-full min-h-[42px] rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-800 focus:outline-none"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-slate-600 mb-1">ตำแหน่ง</label>
            <input
              type="text"
              required
              value={position}
              maxLength={FIELD_LIMITS.POSITION_MAX}
              onChange={(e) => setPosition(e.target.value)}
              placeholder="ผจก."
              className="w-full min-h-[42px] rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-800 focus:outline-none"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-slate-600 mb-1">หมายเหตุตั้งต้น</label>
            <select
              value={defaultRemark}
              onChange={(e) => setDefaultRemark(e.target.value)}
              className="w-full min-h-[42px] rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm text-slate-900 focus:border-blue-800 focus:outline-none"
            >
              {REMARK_PRESETS.map((preset) => (
                <option key={preset} value={preset}>
                  {preset}
                </option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-2 flex items-end">
            <button
              type="submit"
              disabled={adding}
              className="w-full min-h-[42px] inline-flex items-center justify-center gap-1.5 rounded-lg bg-blue-900 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-60 transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              เพิ่ม
            </button>
          </div>
        </form>

        {feedback && (
          <div className="mt-4 flex items-center gap-1.5 text-xs font-medium text-emerald-700">
            <Check className="w-4 h-4" />
            <span>{feedback}</span>
          </div>
        )}

        <div className="mt-4 divide-y divide-slate-100">
          {executives.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-500">
              ยังไม่มีรายชื่อผู้บริหารหลัก กรุณาเพิ่มรายชื่อด้านบน
            </p>
          ) : (
            executives.map((exec, idx) => {
              const isEditing = editingId === exec.id;
              return (
                <div key={exec.id} className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  {isEditing ? (
                    <div className="flex-1 grid grid-cols-1 sm:grid-cols-4 gap-2">
                      <input
                        type="text"
                        value={editForm.firstName}
                        maxLength={FIELD_LIMITS.FIRST_NAME_MAX}
                        onChange={(e) => setEditForm((p) => ({ ...p, firstName: e.target.value }))}
                        className="min-h-[38px] rounded-lg border border-slate-300 px-2.5 py-1 text-sm"
                      />
                      <input
                        type="text"
                        value={editForm.lastName}
                        maxLength={FIELD_LIMITS.LAST_NAME_MAX}
                        onChange={(e) => setEditForm((p) => ({ ...p, lastName: e.target.value }))}
                        className="min-h-[38px] rounded-lg border border-slate-300 px-2.5 py-1 text-sm"
                      />
                      <input
                        type="text"
                        value={editForm.position}
                        maxLength={FIELD_LIMITS.POSITION_MAX}
                        onChange={(e) => setEditForm((p) => ({ ...p, position: e.target.value }))}
                        className="min-h-[38px] rounded-lg border border-slate-300 px-2.5 py-1 text-sm"
                      />
                      <input
                        type="text"
                        value={editForm.defaultRemark}
                        maxLength={FIELD_LIMITS.REMARK_MAX}
                        onChange={(e) => setEditForm((p) => ({ ...p, defaultRemark: e.target.value }))}
                        className="min-h-[38px] rounded-lg border border-slate-300 px-2.5 py-1 text-sm"
                      />
                    </div>
                  ) : (
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="w-7 text-sm font-semibold text-slate-500 tabular-nums shrink-0">
                        {idx + 1}.
                      </span>
                      <div className="min-w-0">
                        <p className={`text-sm font-semibold truncate ${exec.isActive ? 'text-slate-900' : 'text-slate-400 line-through'}`}>
                          {exec.firstName} {exec.lastName}
                        </p>
                        <p className="text-xs text-slate-500 truncate">
                          ตำแหน่ง: {exec.position} · ค่าเริ่มต้น: {exec.defaultRemark}
                        </p>
                      </div>
                    </div>
                  )}

                  <div className="flex items-center gap-1.5 shrink-0">
                    {isEditing ? (
                      <>
                        <button
                          type="button"
                          onClick={() => void saveEdit(exec.id)}
                          className="min-h-[38px] inline-flex items-center gap-1 rounded-lg bg-blue-900 px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
                        >
                          <Save className="w-3.5 h-3.5" />
                          บันทึก
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          className="min-h-[38px] rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 cursor-pointer"
                        >
                          ยกเลิก
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() =>
                            void onUpdateExecutive(exec.id, { isActive: !exec.isActive })
                          }
                          className={`min-h-[38px] rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                            exec.isActive
                              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                              : 'border-slate-200 bg-slate-50 text-slate-500'
                          }`}
                        >
                          {exec.isActive ? 'ใช้งานอยู่' : 'ซ่อน'}
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleSwapOrder(idx, -1)}
                          disabled={idx === 0}
                          className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 disabled:opacity-30 cursor-pointer"
                          aria-label="เลื่อนขึ้น"
                        >
                          <ArrowUp className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleSwapOrder(idx, 1)}
                          disabled={idx === executives.length - 1}
                          className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 disabled:opacity-30 cursor-pointer"
                          aria-label="เลื่อนลง"
                        >
                          <ArrowDown className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => startEdit(exec)}
                          className="min-h-[38px] rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                        >
                          แก้ไข
                        </button>
                        <button
                          type="button"
                          onClick={() => void onDeleteExecutive(exec.id)}
                          className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer"
                          aria-label="ลบรายชื่อ"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
