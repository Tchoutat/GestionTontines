import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';

export type PenaltyRule =
  | { type: 'NONE' }
  | { type: 'FIXED'; value: number; perDay?: boolean }
  | { type: 'PERCENT'; value: number; perDay?: boolean }
  | { type: 'EXCLUDE_AFTER'; maxLates: number };

const ONE_DAY_MS = 24 * 60 * 60 * 1000;
// Une pénalité en pourcentage ne peut jamais dépasser cette fraction du
// montant dû, même cumulée sur de nombreux jours de retard (règle "par jour").
const MAX_PERCENT_PENALTY_RATIO = 0.5;

export interface PenaltyInput {
  amountDue: Prisma.Decimal | number;
  dueDate: Date;
  paidAt: Date | null;
  referenceDate?: Date;
  rule: PenaltyRule | null | undefined;
}

export interface PenaltyResult {
  penalty: number;
  isLate: boolean;
}

@Injectable()
export class PenaltyCalculator {
  compute(input: PenaltyInput): PenaltyResult {
    const reference = input.referenceDate ?? input.paidAt ?? new Date();
    const isLate = reference > input.dueDate && (input.paidAt == null || input.paidAt > input.dueDate);
    if (!isLate || !input.rule || input.rule.type === 'NONE') {
      return { penalty: 0, isLate };
    }

    const due = toNumber(input.amountDue);
    // Nombre de jours de retard, arrondi au jour entier supérieur (au moins 1
    // puisque isLate est vrai) — sert de multiplicateur pour les règles "par jour".
    const daysLate = Math.max(1, Math.ceil((reference.getTime() - input.dueDate.getTime()) / ONE_DAY_MS));

    switch (input.rule.type) {
      case 'FIXED': {
        const base = input.rule.value;
        return { penalty: round2(input.rule.perDay ? base * daysLate : base), isLate: true };
      }
      case 'PERCENT': {
        const base = (due * input.rule.value) / 100;
        const raw = input.rule.perDay ? base * daysLate : base;
        const capped = Math.min(raw, due * MAX_PERCENT_PENALTY_RATIO);
        return { penalty: round2(capped), isLate: true };
      }
      case 'EXCLUDE_AFTER':
        return { penalty: 0, isLate: true };
    }
  }

  /**
   * Pénalité à retenir lors de l'enregistrement d'un paiement.
   *
   * Les paiements couvrent d'abord le montant de la cotisation, puis la pénalité.
   * Règle : dès que la cotisation est intégralement payée, la pénalité est figée à
   * la valeur calculée à la date de ce paiement — elle n'est plus majorée ensuite,
   * même si la pénalité restante est réglée plus tard.
   *
   * Tant que la cotisation n'est pas soldée, la pénalité est recalculée à la date du
   * paiement et ne peut jamais diminuer.
   */
  penaltyAtPayment(input: {
    amountDue: Prisma.Decimal | number;
    amountPaidBefore: Prisma.Decimal | number;
    existingPenalty: Prisma.Decimal | number;
    dueDate: Date;
    paidAt: Date;
    rule: PenaltyRule | null | undefined;
  }): number {
    const existing = toNumber(input.existingPenalty);
    if (isPrincipalPaid(input.amountDue, input.amountPaidBefore)) return existing;
    const { penalty } = this.compute({
      amountDue: input.amountDue,
      dueDate: input.dueDate,
      paidAt: input.paidAt,
      rule: input.rule,
    });
    return Math.max(existing, penalty);
  }
}

/** Vrai si les paiements déjà reçus couvrent intégralement le montant de la cotisation. */
export function isPrincipalPaid(amountDue: Prisma.Decimal | number, amountPaid: Prisma.Decimal | number): boolean {
  return toNumber(amountPaid) + 0.005 >= toNumber(amountDue);
}

function toNumber(value: Prisma.Decimal | number): number {
  return typeof value === 'number' ? value : Number(value);
}
function round2(n: number): number {
  return Math.round(n * 100) / 100;
}
