import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { Observable, map } from 'rxjs';

/**
 * Convertit récursivement tous les `Prisma.Decimal` d'une réponse en `number`.
 * Sans ça, NestJS sérialise un Decimal sous forme `{s, e, d}` (état interne de
 * decimal.js) ce qui casse `formatMoney` et `Number(...)` côté frontend.
 */
@Injectable()
export class DecimalSerializerInterceptor implements NestInterceptor {
  intercept(_ctx: ExecutionContext, next: CallHandler): Observable<unknown> {
    return next.handle().pipe(map((data) => transform(data)));
  }
}

function isDecimalLike(value: unknown): boolean {
  if (!value || typeof value !== 'object') return false;
  if (value instanceof Prisma.Decimal) return true;
  const v = value as Record<string, unknown>;
  return (
    typeof v.s === 'number' &&
    typeof v.e === 'number' &&
    Array.isArray(v.d) &&
    Object.keys(v).length <= 4
  );
}

function transform(value: unknown): unknown {
  if (value == null) return value;
  if (isDecimalLike(value)) return decimalLikeToNumber(value);
  if (value instanceof Date) return value;
  if (Array.isArray(value)) return value.map(transform);
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      out[k] = transform(v);
    }
    return out;
  }
  return value;
}

/**
 * Convertit la représentation interne de decimal.js (`{s, e, d[]}`) en `number`.
 * - `s`  : signe (+1 ou -1)
 * - `e`  : exposant base-10 du chiffre le plus significatif
 * - `d`  : tableau de "chunks" base-1e7 (chaque chunk = jusqu'à 7 chiffres)
 *
 * Si l'objet est encore une instance Prisma.Decimal, on utilise toString() directement.
 */
function decimalLikeToNumber(value: unknown): number {
  if (value instanceof Prisma.Decimal) return Number(value.toString());
  const v = value as { s: number; e: number; d: number[] };
  if (typeof (value as any).toString === 'function' && (value as any).toString !== Object.prototype.toString) {
    return Number((value as any).toString());
  }
  // Reconstruction manuelle à partir des chunks base-1e7.
  const digitsStr = v.d
    .map((chunk, i) => (i === 0 ? String(chunk) : String(chunk).padStart(7, '0')))
    .join('');
  const intPos = v.e + 1;
  let str: string;
  if (intPos <= 0) {
    str = '0.' + '0'.repeat(-intPos) + digitsStr;
  } else if (intPos >= digitsStr.length) {
    str = digitsStr + '0'.repeat(intPos - digitsStr.length);
  } else {
    str = digitsStr.slice(0, intPos) + '.' + digitsStr.slice(intPos);
  }
  return v.s * Number(str);
}
