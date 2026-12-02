import { Injectable } from '@nestjs/common';
import * as crypto from 'node:crypto';

export interface DrawInput<T> {
  items: T[];
  seed?: string;
}

export interface DrawResult<T> {
  seed: string;
  ordered: T[];
}

@Injectable()
export class DrawService {
  /**
   * Tirage auditable : utilise une graine publique (HMAC-SHA256) pour générer un ordre pseudo-aléatoire.
   * Un tiers peut revérifier l'ordre à partir de la seed stockée dans l'AuditLog.
   */
  shuffle<T>({ items, seed }: DrawInput<T>): DrawResult<T> {
    const finalSeed = seed ?? crypto.randomBytes(16).toString('hex');
    const scored = items.map((item, idx) => {
      const h = crypto.createHmac('sha256', finalSeed).update(String(idx)).digest('hex');
      return { item, score: BigInt('0x' + h.slice(0, 16)) };
    });
    scored.sort((a, b) => (a.score < b.score ? -1 : a.score > b.score ? 1 : 0));
    return { seed: finalSeed, ordered: scored.map((s) => s.item) };
  }
}
