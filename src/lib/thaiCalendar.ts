import type { LineFormat, MeetingEntry, RosterEntry } from '../types/roster';

export const THAI_DAYS = [
  'อาทิตย์',
  'จันทร์',
  'อังคาร',
  'พุธ',
  'พฤหัสบดี',
  'ศุกร์',
  'เสาร์',
] as const;

export const THAI_DAYS_SHORT = ['อา.', 'จ.', 'อ.', 'พ.', 'พฤ.', 'ศ.', 'ส.'] as const;

export const THAI_MONTHS = [
  'มกราคม',
  'กุมภาพันธ์',
  'มีนาคม',
  'เมษายน',
  'พฤษภาคม',
  'มิถุนายน',
  'กรกฎาคม',
  'สิงหาคม',
  'กันยายน',
  'ตุลาคม',
  'พฤศจิกายน',
  'ธันวาคม',
] as const;

/**
 * Returns YYYY-MM-DD in Asia/Bangkok (UTC+7)
 */
export function getBangkokTodayISO(): string {
  const now = new Date();
  const bangkok = new Date(now.getTime() + 7 * 60 * 60 * 1000);
  const y = bangkok.getUTCFullYear();
  const m = String(bangkok.getUTCMonth() + 1).padStart(2, '0');
  const d = String(bangkok.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getBangkokTimeHHMM(): string {
  const now = new Date();
  const bangkok = new Date(now.getTime() + 7 * 60 * 60 * 1000);
  const hh = String(bangkok.getUTCHours()).padStart(2, '0');
  const mm = String(bangkok.getUTCMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

export function parseISODate(dateStr: string): { year: number; month: number; day: number; weekday: number } {
  const [y, m, d] = dateStr.split('-').map(Number);
  const utcDate = new Date(Date.UTC(y, m - 1, d));
  return {
    year: y,
    month: m - 1,
    day: d,
    weekday: utcDate.getUTCDay(),
  };
}

/**
 * Formats YYYY-MM-DD to exact screenshot style: "วันศุกร์ ที่ 27 พฤศจิกายน 2569"
 */
export function formatThaiFullDate(dateStr: string): string {
  const { year, month, day, weekday } = parseISODate(dateStr);
  const dayName = THAI_DAYS[weekday];
  const monthName = THAI_MONTHS[month];
  const beYear = year + 543;
  return `วัน${dayName} ที่ ${day} ${monthName} ${beYear}`;
}

export function formatThaiMonthYear(year: number, monthIndex: number): string {
  return `${THAI_MONTHS[monthIndex]} ${year + 543}`;
}

export interface CalendarCell {
  dateStr: string;
  dayNumber: number;
  isCurrentMonth: boolean;
  weekday: number;
}

export function getMonthGridCells(year: number, monthIndex: number): CalendarCell[] {
  const firstDayWeekday = new Date(Date.UTC(year, monthIndex, 1)).getUTCDay();
  const daysInMonth = new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
  const prevMonthDays = new Date(Date.UTC(year, monthIndex, 0)).getUTCDate();

  const cells: CalendarCell[] = [];

  for (let i = firstDayWeekday - 1; i >= 0; i--) {
    const d = prevMonthDays - i;
    const prevDate = new Date(Date.UTC(year, monthIndex - 1, d));
    const yStr = prevDate.getUTCFullYear();
    const mStr = String(prevDate.getUTCMonth() + 1).padStart(2, '0');
    const dStr = String(d).padStart(2, '0');
    cells.push({
      dateStr: `${yStr}-${mStr}-${dStr}`,
      dayNumber: d,
      isCurrentMonth: false,
      weekday: prevDate.getUTCDay(),
    });
  }

  for (let d = 1; d <= daysInMonth; d++) {
    const mStr = String(monthIndex + 1).padStart(2, '0');
    const dStr = String(d).padStart(2, '0');
    const weekday = new Date(Date.UTC(year, monthIndex, d)).getUTCDay();
    cells.push({
      dateStr: `${year}-${mStr}-${dStr}`,
      dayNumber: d,
      isCurrentMonth: true,
      weekday,
    });
  }

  const remaining = cells.length % 7 === 0 ? 0 : 7 - (cells.length % 7);
  for (let d = 1; d <= remaining; d++) {
    const nextDate = new Date(Date.UTC(year, monthIndex + 1, d));
    const yStr = nextDate.getUTCFullYear();
    const mStr = String(nextDate.getUTCMonth() + 1).padStart(2, '0');
    const dStr = String(d).padStart(2, '0');
    cells.push({
      dateStr: `${yStr}-${mStr}-${dStr}`,
      dayNumber: d,
      isCurrentMonth: false,
      weekday: nextDate.getUTCDay(),
    });
  }

  return cells;
}

export const PUBLIC_VIEW_URL = 'https://bossstatus.vercel.app/view';
export const PUBLIC_ROSTER_VIEW_URL = 'https://bossstatus.vercel.app/view/roster';
export const PUBLIC_MEETINGS_VIEW_URL = 'https://bossstatus.vercel.app/view/meetings';

export function getRemarkIcon(remark: string): string {
  const r = remark.trim();
  if (r.includes('มาปฏิบัติงาน') || r.includes('เข้าปฏิบัติงาน') || r.includes('เข้างาน')) {
    return '✅';
  }
  if (r.includes('ไปราชการ') || r.includes('ราชการ') || r.includes('เดินทาง')) {
    return '🚗';
  }
  if (r.includes('ประชุม') || r.includes('สัมมนา') || r.includes('อบรม')) {
    return '🗓️';
  }
  if (r.toLowerCase().includes('work from home') || r.toLowerCase().includes('wfh') || r.includes('ทำงานที่บ้าน')) {
    return '🏠';
  }
  if (r.includes('ลาป่วย')) {
    return '🤒';
  }
  if (r.includes('ลาพักผ่อน') || r.includes('ลากิจ') || r.includes('ลา')) {
    return '🏖️';
  }
  return '📌';
}

export function formatLineMessage(
  dateStr: string,
  entries: RosterEntry[],
  dayNote: string,
  format: LineFormat,
  header: string,
  footer: string
): string {
  const thaiDate = formatThaiFullDate(dateStr);
  const cleanHeader = header.trim();
  const cleanFooter = footer.trim();
  const hasViewUrlInFooter = cleanFooter.includes('bossstatus.vercel.app/view/roster');
  const viewLinkLine = hasViewUrlInFooter ? '' : `🔗 ดูตารางปฏิบัติงาน: ${PUBLIC_ROSTER_VIEW_URL}`;

  if (entries.length === 0) {
    return [cleanHeader, `📅 ${thaiDate}`, 'ℹ️ ยังไม่มีข้อมูลการปฏิบัติงาน', cleanFooter, viewLinkLine]
      .filter(Boolean)
      .join('\n');
  }

  const workingCount = entries.filter((e) => e.remark.includes('มาปฏิบัติงาน')).length;
  const lines: string[] = [];

  if (cleanHeader) lines.push(cleanHeader);
  lines.push(`📅 ${thaiDate}`);

  if (format === 'table') {
    lines.push('━━━━━━━━━━━━━━━━━━━━');
    lines.push('ลำดับ | ชื่อ - สกุล | ตำแหน่ง | หมายเหตุ');
    lines.push('────────────────────');
    entries.forEach((e, i) => {
      const fullName = [e.firstName, e.lastName].filter(Boolean).join(' ');
      const icon = getRemarkIcon(e.remark);
      lines.push(`${e.order || i + 1}. ${fullName} | ${e.position} | ${icon} ${e.remark}`);
    });
    lines.push('━━━━━━━━━━━━━━━━━━━━');
  } else if (format === 'compact') {
    lines.push('──────────────────');
    entries.forEach((e, i) => {
      const fullName = [e.firstName, e.lastName].filter(Boolean).join(' ');
      const icon = getRemarkIcon(e.remark);
      lines.push(`${e.order || i + 1}. ${fullName} (${e.position}) — ${icon} ${e.remark}`);
    });
    lines.push('──────────────────');
  } else {
    // standard
    lines.push('──────────────────');
    entries.forEach((e, i) => {
      const fullName = [e.firstName, e.lastName].filter(Boolean).join(' ');
      const icon = getRemarkIcon(e.remark);
      lines.push(`${e.order || i + 1}. ${fullName} (${e.position})`);
      lines.push(`   ${icon} ${e.remark}`);
    });
    lines.push('──────────────────');
    lines.push(`📊 สรุป: ทั้งหมด ${entries.length} ท่าน (✅ มาปฏิบัติงาน ${workingCount} ท่าน)`);
  }

  if (dayNote.trim()) {
    lines.push(`📝 หมายเหตุเพิ่มเติม: ${dayNote.trim()}`);
  }
  if (cleanFooter) {
    lines.push(cleanFooter);
  }
  if (viewLinkLine) {
    lines.push(viewLinkLine);
  }

  return lines.join('\n');
}

/**
 * Renders the exact pastel Thai table matching the user's reference image
 * onto an HTMLCanvasElement and returns a PNG Blob.
 */
export async function renderRosterTablePngBlob(
  dateStr: string,
  entries: RosterEntry[]
): Promise<Blob | null> {
  if (typeof document === 'undefined') return null;

  const thaiDate = formatThaiFullDate(dateStr);
  const rows = entries.length > 0 ? entries : [
    { order: 1, firstName: '-', lastName: '-', position: '-', remark: 'ไม่มีข้อมูล' },
  ];

  const colWidths = [74, 175, 175, 145, 195];
  const tableWidth = colWidths.reduce((a, b) => a + b, 0); // 764
  const bannerHeight = 52;
  const headerHeight = 48;
  const rowHeight = 46;
  const padding = 16;
  const totalWidth = tableWidth + padding * 2;
  const totalHeight = bannerHeight + headerHeight + rows.length * rowHeight + padding * 2;

  const canvas = document.createElement('canvas');
  const scale = 2;
  canvas.width = totalWidth * scale;
  canvas.height = totalHeight * scale;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.scale(scale, scale);
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, totalWidth, totalHeight);

  const ox = padding;
  const oy = padding;

  // Date banner (#D6FFFF)
  ctx.fillStyle = '#D6FFFF';
  ctx.fillRect(ox, oy, tableWidth, bannerHeight);
  ctx.strokeStyle = '#0F172A';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(ox, oy, tableWidth, bannerHeight);

  ctx.fillStyle = '#0F172A';
  ctx.font = '600 20px "Noto Sans Thai", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(thaiDate, ox + tableWidth / 2, oy + bannerHeight / 2);

  // Column header (#FFDAD6)
  const headers = ['ลำดับ', 'ชื่อ', 'สกุล', 'ตำแหน่ง', 'หมายเหตุ'];
  let curX = ox;
  const headerY = oy + bannerHeight;
  ctx.font = '600 18px "Noto Sans Thai", sans-serif';
  headers.forEach((h, idx) => {
    const w = colWidths[idx];
    ctx.fillStyle = '#FFDAD6';
    ctx.fillRect(curX, headerY, w, headerHeight);
    ctx.strokeStyle = '#0F172A';
    ctx.strokeRect(curX, headerY, w, headerHeight);
    ctx.fillStyle = '#0F172A';
    ctx.fillText(h, curX + w / 2, headerY + headerHeight / 2);
    curX += w;
  });

  // Data rows
  ctx.font = '400 17px "Noto Sans Thai", sans-serif';
  rows.forEach((entry, rIdx) => {
    const ry = headerY + headerHeight + rIdx * rowHeight;
    const cellValues = [
      String(entry.order || rIdx + 1),
      entry.firstName,
      entry.lastName,
      entry.position,
      entry.remark,
    ];
    const cellColors = ['#D6DCFF', '#FFFFDB', '#FFFFDB', '#FFFFDB', '#E2F9E4'];

    let cx = ox;
    cellValues.forEach((val, cIdx) => {
      const w = colWidths[cIdx];
      ctx.fillStyle = cellColors[cIdx];
      ctx.fillRect(cx, ry, w, rowHeight);
      ctx.strokeStyle = '#0F172A';
      ctx.strokeRect(cx, ry, w, rowHeight);
      ctx.fillStyle = '#0F172A';
      ctx.fillText(val, cx + w / 2, ry + rowHeight / 2, w - 12);
      cx += w;
    });
  });

  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), 'image/png');
  });
}

export function formatMeetingLineMessage(
  dateStr: string,
  meetings: MeetingEntry[],
  footer: string
): string {
  const thaiDate = formatThaiFullDate(dateStr);
  const cleanFooter = footer.trim();
  const hasViewUrlInFooter = cleanFooter.includes('bossstatus.vercel.app/view/meetings');
  const viewLinkLine = hasViewUrlInFooter ? '' : `🔗 ดูตารางประชุม: ${PUBLIC_MEETINGS_VIEW_URL}`;

  if (meetings.length === 0) {
    return ['🗓️ กำหนดการประชุม', `📅 ${thaiDate}`, 'ℹ️ ไม่มีกำหนดการประชุมในวันนี้', cleanFooter, viewLinkLine]
      .filter(Boolean)
      .join('\n');
  }

  const lines: string[] = [
    '🗓️ กำหนดการประชุมประจำวัน',
    `📅 ${thaiDate}`,
    '──────────────────',
  ];

  meetings.forEach((m, i) => {
    const num = m.order || i + 1;
    lines.push(`${num}. ⏰ ${m.time || 'ไม่ระบุเวลา'}`);
    lines.push(`   📌 ${m.title}`);
    if (m.location.trim()) {
      lines.push(`   📍 สถานที่: ${m.location.trim()}`);
    }
    if (m.attendees.trim()) {
      lines.push(`   👥 ผู้เข้าร่วม: ${m.attendees.trim()}`);
    }
    if (m.note.trim()) {
      lines.push(`   📝 หมายเหตุ: ${m.note.trim()}`);
    }
  });

  lines.push('──────────────────');
  lines.push(`📊 รวมทั้งหมด ${meetings.length} การประชุม`);

  if (cleanFooter) {
    lines.push(cleanFooter);
  }
  if (viewLinkLine) {
    lines.push(viewLinkLine);
  }

  return lines.join('\n');
}

export async function renderMeetingsTablePngBlob(
  dateStr: string,
  meetings: MeetingEntry[]
): Promise<Blob | null> {
  if (typeof document === 'undefined') return null;

  const thaiDate = formatThaiFullDate(dateStr);
  const rows =
    meetings.length > 0
      ? meetings
      : [{ order: 1, time: '-', title: 'ไม่มีกำหนดการประชุม', location: '-', attendees: '-', note: '-' }];

  const colWidths = [64, 145, 250, 165, 160];
  const tableWidth = colWidths.reduce((a, b) => a + b, 0); // 784
  const bannerHeight = 52;
  const headerHeight = 46;
  const rowHeight = 48;
  const padding = 16;
  const totalWidth = tableWidth + padding * 2;
  const totalHeight = bannerHeight + headerHeight + rows.length * rowHeight + padding * 2;

  const canvas = document.createElement('canvas');
  const scale = 2;
  canvas.width = totalWidth * scale;
  canvas.height = totalHeight * scale;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.scale(scale, scale);
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, totalWidth, totalHeight);

  const ox = padding;
  const oy = padding;

  ctx.fillStyle = '#E0E7FF';
  ctx.fillRect(ox, oy, tableWidth, bannerHeight);
  ctx.strokeStyle = '#0F172A';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(ox, oy, tableWidth, bannerHeight);

  ctx.fillStyle = '#0F172A';
  ctx.font = '600 19px "Noto Sans Thai", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`กำหนดการประชุม · ${thaiDate}`, ox + tableWidth / 2, oy + bannerHeight / 2);

  const headers = ['ลำดับ', 'เวลา', 'หัวข้อการประชุม', 'สถานที่', 'ผู้เข้าร่วม'];
  let curX = ox;
  const headerY = oy + bannerHeight;
  ctx.font = '600 16px "Noto Sans Thai", sans-serif';
  headers.forEach((h, idx) => {
    const w = colWidths[idx];
    ctx.fillStyle = '#FCE7F3';
    ctx.fillRect(curX, headerY, w, headerHeight);
    ctx.strokeStyle = '#0F172A';
    ctx.strokeRect(curX, headerY, w, headerHeight);
    ctx.fillStyle = '#0F172A';
    ctx.fillText(h, curX + w / 2, headerY + headerHeight / 2);
    curX += w;
  });

  ctx.font = '400 15px "Noto Sans Thai", sans-serif';
  rows.forEach((m, rIdx) => {
    const ry = headerY + headerHeight + rIdx * rowHeight;
    const cellValues = [
      String(m.order || rIdx + 1),
      m.time || '-',
      m.title || '-',
      m.location || '-',
      m.attendees || '-',
    ];
    const cellColors = ['#E0E7FF', '#FFFFFF', '#FFFBEB', '#FFFFFF', '#ECFDF5'];

    let cx = ox;
    cellValues.forEach((val, cIdx) => {
      const w = colWidths[cIdx];
      ctx.fillStyle = cellColors[cIdx];
      ctx.fillRect(cx, ry, w, rowHeight);
      ctx.strokeStyle = '#0F172A';
      ctx.strokeRect(cx, ry, w, rowHeight);
      ctx.fillStyle = '#0F172A';
      ctx.fillText(val, cx + w / 2, ry + rowHeight / 2, w - 12);
      cx += w;
    });
  });

  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), 'image/png');
  });
}

