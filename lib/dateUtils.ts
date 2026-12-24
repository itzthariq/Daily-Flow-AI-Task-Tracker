import { Task } from './types';

export function pad2(n: number): string {
  return n < 10 ? `0${n}` : `${n}`;
}

export function toISODate(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

export function getTodayISO(): string {
  return toISODate(new Date());
}

export function parseISODate(iso: string): Date {
  const parts = iso.split('-').map(Number);
  if (parts.length !== 3 || parts.some(isNaN)) {
    return new Date();
  }
  return new Date(parts[0], parts[1] - 1, parts[2]);
}

export function addDaysISO(iso: string, days: number): string {
  const d = parseISODate(iso);
  d.setDate(d.getDate() + days);
  return toISODate(d);
}

export function formatDateShort(iso: string): string {
  if (!iso) return '—';
  const today = getTodayISO();
  if (iso === today) return 'Today';
  if (iso === addDaysISO(today, 1)) return 'Tomorrow';
  if (iso === addDaysISO(today, -1)) return 'Yesterday';
  const d = parseISODate(iso);
  return d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: d.getFullYear() !== new Date().getFullYear() ? 'numeric' : undefined,
  });
}

export function formatDateLong(iso: string): string {
  if (!iso) return '—';
  const d = parseISODate(iso);
  return d.toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });
}

export function formatTimeDisplay(timeStr: string): string {
  if (!timeStr) return '';
  const [hStr, mStr] = timeStr.split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  if (isNaN(h) || isNaN(m)) return timeStr;
  const suffix = h >= 12 ? 'PM' : 'AM';
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  return `${hour12}:${pad2(m)} ${suffix}`;
}

export function formatTimestampRelative(isoTs: string): string {
  const date = new Date(isoTs);
  if (isNaN(date.getTime())) return isoTs;
  const diffMs = Date.now() - date.getTime();
  const diffMin = Math.floor(diffMs / 60000);
  if (diffMin < 1) return 'Just now';
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7) return `${diffDay}d ago`;
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export function formatTimestampFull(isoTs: string): string {
  const date = new Date(isoTs);
  if (isNaN(date.getTime())) return isoTs;
  return date.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function isTaskOverdue(task: Task, todayISO = getTodayISO()): boolean {
  if (task.status === 'Completed') return false;
  if (!task.due_date) return false;
  return task.due_date < todayISO;
}

export function sortTasksChronologically(tasks: Task[]): Task[] {
  return [...tasks].sort((a, b) => {
    const da = a.due_date || '9999-99-99';
    const db = b.due_date || '9999-99-99';
    if (da !== db) {
      return da.localeCompare(db);
    }
    const ta = a.due_time || '99:99';
    const tb = b.due_time || '99:99';
    if (ta !== tb) return ta.localeCompare(tb);
    return b.created_at.localeCompare(a.created_at);
  });
}

export function computeReminderISO(
  dueDate: string,
  dueTime: string,
  offsetMinutes = 0
): string | null {
  if (!dueDate) return null;
  const baseDate = parseISODate(dueDate);
  if (dueTime && /^\d{1,2}:\d{2}$/.test(dueTime.trim())) {
    const [h, m] = dueTime.trim().split(':').map(Number);
    if (!isNaN(h) && !isNaN(m) && h >= 0 && h < 24 && m >= 0 && m < 60) {
      baseDate.setHours(h, m, 0, 0);
    } else {
      baseDate.setHours(9, 0, 0, 0);
    }
  } else {
    baseDate.setHours(9, 0, 0, 0);
  }
  if (offsetMinutes > 0) {
    baseDate.setMinutes(baseDate.getMinutes() - offsetMinutes);
  }
  return baseDate.toISOString();
}

export function getGreeting(): string {
  const hr = new Date().getHours();
  if (hr < 12) return 'Good morning';
  if (hr < 17) return 'Good afternoon';
  return 'Good evening';
}

export function getWeekStartISO(iso: string): string {
  const d = parseISODate(iso);
  const day = d.getDay(); // 0 Sun .. 6 Sat
  const diff = day === 0 ? -6 : 1 - day; // Monday start
  d.setDate(d.getDate() + diff);
  return toISODate(d);
}

export function getWeekDates(anchorISO: string): string[] {
  const start = getWeekStartISO(anchorISO);
  return Array.from({ length: 7 }, (_, i) => addDaysISO(start, i));
}

export function getMonthGrid(year: number, monthIndex: number): (string | null)[] {
  const firstDay = new Date(year, monthIndex, 1);
  const lastDay = new Date(year, monthIndex + 1, 0);
  const startWeekday = (firstDay.getDay() + 6) % 7; // Mon = 0 .. Sun = 6
  const cells: (string | null)[] = [];
  for (let i = 0; i < startWeekday; i++) {
    cells.push(null);
  }
  for (let day = 1; day <= lastDay.getDate(); day++) {
    cells.push(`${year}-${pad2(monthIndex + 1)}-${pad2(day)}`);
  }
  while (cells.length % 7 !== 0) {
    cells.push(null);
  }
  return cells;
}

export function generateId(prefix = 'id'): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}
