import { DayOfWeek } from '../types';

export const DAY_LABELS_KO: Record<DayOfWeek, string> = {
  0: '일',
  1: '월',
  2: '화',
  3: '수',
  4: '목',
  5: '금',
  6: '토',
};

export const ORDERED_WEEK_DAYS: DayOfWeek[] = [1, 2, 3, 4, 5, 6, 0];

export function formatDateKey(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function parseDateKey(dateKey: string): Date {
  const [y, m, d] = dateKey.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function addDays(dateKey: string, delta: number): string {
  const d = parseDateKey(dateKey);
  d.setDate(d.getDate() + delta);
  return formatDateKey(d);
}

export function getDayOfWeek(dateKey: string): DayOfWeek {
  return parseDateKey(dateKey).getDay() as DayOfWeek;
}

export function formatKoreanDate(dateKey: string): string {
  const d = parseDateKey(dateKey);
  const dow = DAY_LABELS_KO[d.getDay() as DayOfWeek];
  return `${d.getMonth() + 1}월 ${d.getDate()}일 (${dow})`;
}

export function getCurrentWeekRange(anchorDateKey: string = formatDateKey()): {
  start: string;
  end: string;
  dates: string[];
} {
  const d = parseDateKey(anchorDateKey);
  // Start week on Monday
  const diffToMonday = d.getDay() === 0 ? -6 : 1 - d.getDay();
  const monday = new Date(d);
  monday.setDate(d.getDate() + diffToMonday);

  const dates: string[] = [];
  for (let i = 0; i < 7; i++) {
    const cur = new Date(monday);
    cur.setDate(monday.getDate() + i);
    dates.push(formatDateKey(cur));
  }

  return {
    start: dates[0],
    end: dates[6],
    dates,
  };
}

/**
 * Generates an array of date keys covering the last `weeks` weeks ending today,
 * aligned to Monday-Sunday columns for a GitHub-style contribution heatmap.
 */
export function getGrassGridDates(weeks: number = 12, todayKey: string = formatDateKey()): string[][] {
  const today = parseDateKey(todayKey);
  const dayFromMonday = today.getDay() === 0 ? 6 : today.getDay() - 1;
  const totalDays = (weeks - 1) * 7 + dayFromMonday + 1;
  const start = new Date(today);
  start.setDate(today.getDate() - (totalDays - 1));

  const columns: string[][] = [];
  let currentCol: string[] = [];
  for (let i = 0; i < weeks * 7; i++) {
    const d = new Date(start);
    d.setDate(start.getDate() + i);
    const key = formatDateKey(d);
    currentCol.push(key <= todayKey ? key : '');
    if (currentCol.length === 7) {
      columns.push(currentCol);
      currentCol = [];
    }
  }
  return columns;
}

export function createId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}
