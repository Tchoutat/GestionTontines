import { format, parseISO } from 'date-fns';
import { fr } from 'date-fns/locale';

export function formatDate(value: string | Date | null | undefined): string {
  if (!value) return '—';
  const date = typeof value === 'string' ? parseISO(value) : value;
  return format(date, 'd MMM yyyy', { locale: fr });
}

export function formatDateTime(value: string | Date | null | undefined): string {
  if (!value) return '—';
  const date = typeof value === 'string' ? parseISO(value) : value;
  return format(date, 'd MMM yyyy à HH:mm', { locale: fr });
}

export function formatMoney(amount: unknown, currency = 'EUR'): string {
  let value: number;
  if (amount == null) value = 0;
  else if (typeof amount === 'number') value = amount;
  else if (typeof amount === 'string') value = parseFloat(amount);
  else value = Number(amount);
  if (!Number.isFinite(value)) value = 0;
  return new Intl.NumberFormat('fr-FR', {
    style: 'currency',
    currency,
    maximumFractionDigits: 2,
  }).format(value);
}

const PERIODICITY_LABELS: Record<string, string> = {
  WEEKLY: 'hebdomadaire',
  BIWEEKLY: 'bimensuelle',
  MONTHLY: 'mensuel',
};

export function summarizeGroup(group: {
  _count?: { members: number };
  members?: unknown[];
  contributionAmount: unknown;
  currency: string;
  periodicity: string;
  plannedCycles: number;
}): string {
  const memberCount = group._count?.members ?? group.members?.length ?? 0;
  const periodLabel = PERIODICITY_LABELS[group.periodicity] ?? group.periodicity.toLowerCase();
  return `${memberCount} membre${memberCount > 1 ? 's' : ''}, ${formatMoney(group.contributionAmount, group.currency)} ${periodLabel}, ${group.plannedCycles} cycle${group.plannedCycles > 1 ? 's' : ''}.`;
}
