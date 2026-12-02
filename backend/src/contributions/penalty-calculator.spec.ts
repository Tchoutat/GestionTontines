import { PenaltyCalculator, isPrincipalPaid } from './penalty-calculator';

describe('PenaltyCalculator', () => {
  const calc = new PenaltyCalculator();
  const dueDate = new Date('2026-05-10T00:00:00Z');

  it('returns zero when no rule', () => {
    const res = calc.compute({ amountDue: 100, dueDate, paidAt: null, rule: null });
    expect(res.penalty).toBe(0);
  });

  it('returns zero when paid on time', () => {
    const res = calc.compute({
      amountDue: 100,
      dueDate,
      paidAt: new Date('2026-05-09T10:00:00Z'),
      rule: { type: 'FIXED', value: 5 },
    });
    expect(res.penalty).toBe(0);
    expect(res.isLate).toBe(false);
  });

  it('applies fixed penalty when late', () => {
    const res = calc.compute({
      amountDue: 100,
      dueDate,
      paidAt: new Date('2026-05-15T00:00:00Z'),
      rule: { type: 'FIXED', value: 5 },
    });
    expect(res.penalty).toBe(5);
    expect(res.isLate).toBe(true);
  });

  it('applies percentage penalty when late', () => {
    const res = calc.compute({
      amountDue: 100,
      dueDate,
      paidAt: new Date('2026-05-15T00:00:00Z'),
      rule: { type: 'PERCENT', value: 10 },
    });
    expect(res.penalty).toBe(10);
  });

  it('treats unpaid overdue contributions as late using reference date', () => {
    const res = calc.compute({
      amountDue: 200,
      dueDate,
      paidAt: null,
      referenceDate: new Date('2026-05-20T00:00:00Z'),
      rule: { type: 'PERCENT', value: 5 },
    });
    expect(res.isLate).toBe(true);
    expect(res.penalty).toBe(10);
  });

  it('caps a per-day percentage penalty at 50% of the amount due', () => {
    const res = calc.compute({
      amountDue: 100,
      dueDate,
      paidAt: null,
      referenceDate: new Date('2026-06-29T00:00:00Z'), // 50 jours de retard
      rule: { type: 'PERCENT', value: 5, perDay: true },
    });
    expect(res.isLate).toBe(true);
    // 5% * 50 jours = 250% du montant dû, plafonné à 50%.
    expect(res.penalty).toBe(50);
  });
});

describe('PenaltyCalculator.penaltyAtPayment — pénalité figée au paiement intégral', () => {
  const calc = new PenaltyCalculator();
  const dueDate = new Date('2026-05-10T00:00:00Z');
  const perDay = { type: 'FIXED' as const, value: 2, perDay: true };
  const day = (d: number) => new Date(Date.UTC(2026, 4, 10 + d));

  it('calcule la pénalité à la date du paiement qui solde la cotisation', () => {
    // 100 € payés 5 jours après l'échéance : 5 × 2 € = 10 €
    expect(
      calc.penaltyAtPayment({ amountDue: 100, amountPaidBefore: 0, existingPenalty: 0, dueDate, paidAt: day(5), rule: perDay }),
    ).toBe(10);
  });

  it('ne majore plus la pénalité une fois la cotisation intégralement payée', () => {
    // Cotisation soldée au jour 5 (pénalité 10 €), pénalité réglée au jour 30
    expect(
      calc.penaltyAtPayment({ amountDue: 100, amountPaidBefore: 100, existingPenalty: 10, dueDate, paidAt: day(30), rule: perDay }),
    ).toBe(10);
  });

  it('reste figée après un paiement partiel de la pénalité', () => {
    expect(
      calc.penaltyAtPayment({ amountDue: 100, amountPaidBefore: 104, existingPenalty: 10, dueDate, paidAt: day(60), rule: perDay }),
    ).toBe(10);
  });

  it('continue de courir tant que la cotisation n’est que partiellement payée', () => {
    // 40 € payés au jour 3 (pénalité 6 €), le solde payé au jour 8 : 16 €
    expect(
      calc.penaltyAtPayment({ amountDue: 100, amountPaidBefore: 40, existingPenalty: 6, dueDate, paidAt: day(8), rule: perDay }),
    ).toBe(16);
  });

  it('ne diminue jamais (paiement saisi avec une date antérieure)', () => {
    expect(
      calc.penaltyAtPayment({ amountDue: 100, amountPaidBefore: 40, existingPenalty: 16, dueDate, paidAt: day(2), rule: perDay }),
    ).toBe(16);
  });

  it('accepte les montants Decimal arrondis au centime', () => {
    expect(isPrincipalPaid(100, 99.999)).toBe(true);
    expect(isPrincipalPaid(100, 99.99)).toBe(false);
  });
});
