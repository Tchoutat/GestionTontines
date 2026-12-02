import { DrawService } from './draw.service';

describe('DrawService', () => {
  const service = new DrawService();

  it('produces deterministic ordering from the same seed', () => {
    const items = ['a', 'b', 'c', 'd', 'e'];
    const first = service.shuffle({ items, seed: 'graine-test' });
    const second = service.shuffle({ items, seed: 'graine-test' });
    expect(first.ordered).toEqual(second.ordered);
    expect(first.seed).toBe('graine-test');
  });

  it('generates a seed when none provided', () => {
    const result = service.shuffle({ items: [1, 2, 3] });
    expect(result.seed).toMatch(/^[a-f0-9]{32}$/);
    expect(result.ordered).toHaveLength(3);
  });

  it('permutes items (ordering differs across seeds)', () => {
    const items = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
    const r1 = service.shuffle({ items, seed: 'alpha' });
    const r2 = service.shuffle({ items, seed: 'beta' });
    expect(r1.ordered).not.toEqual(r2.ordered);
    expect([...r1.ordered].sort()).toEqual([...items].sort());
  });
});
