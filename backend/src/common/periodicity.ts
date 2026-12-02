import { Periodicity } from '@prisma/client';

export function addPeriods(date: Date, periodicity: Periodicity, count: number): Date {
  const d = new Date(date);
  switch (periodicity) {
    case 'WEEKLY':
      d.setDate(d.getDate() + 7 * count);
      break;
    case 'BIWEEKLY':
      d.setDate(d.getDate() + 14 * count);
      break;
    case 'MONTHLY':
      d.setMonth(d.getMonth() + count);
      break;
    case 'QUARTERLY':
      d.setMonth(d.getMonth() + 3 * count);
      break;
  }
  return d;
}

export function buildCycleDates(
  startDate: Date,
  periodicity: Periodicity,
  plannedCycles: number,
): { startDate: Date; endDate: Date; number: number }[] {
  const cycles: { startDate: Date; endDate: Date; number: number }[] = [];
  for (let i = 0; i < plannedCycles; i++) {
    const start = addPeriods(startDate, periodicity, i);
    const end = addPeriods(startDate, periodicity, i + 1);
    cycles.push({ startDate: start, endDate: end, number: i + 1 });
  }
  return cycles;
}
