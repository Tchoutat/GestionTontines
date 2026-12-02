import { describe, expect, it } from 'vitest';
import { formatMoney, formatDate } from './format';

describe('format helpers', () => {
  it('formats EUR amounts in fr locale', () => {
    // Non-breaking space variants depending on Node ICU; tolerate any whitespace.
    expect(formatMoney(1234.5).replace(/\s/g, ' ')).toMatch(/1\s?234,50\s?€/);
  });

  it('formats XOF amounts with the local currency name', () => {
    const out = formatMoney(5000, 'XOF');
    // fr locale renders XOF as "F CFA"
    expect(out.replace(/\s/g, ' ')).toMatch(/5\s?000\s?(F\s?CFA|XOF)/);
  });

  it('returns em-dash for null dates', () => {
    expect(formatDate(null)).toBe('—');
    expect(formatDate(undefined)).toBe('—');
  });

  it('formats ISO date in French locale', () => {
    const out = formatDate('2026-04-24T00:00:00Z');
    expect(out).toMatch(/avr|avril/i);
    expect(out).toContain('2026');
  });
});
