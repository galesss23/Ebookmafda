import type { PageBlock } from '../types/ebook';

function isPlainObject(val: unknown): val is Record<string, any> {
  if (typeof val !== 'object' || val === null || Array.isArray(val)) return false;
  const proto = Object.getPrototypeOf(val);
  return proto === Object.prototype || proto === null;
}

/**
 * Checks recursively whether a value contains an array directly inside another array
 * (which Cloud Firestore rejects with "Nested arrays are not supported").
 */
export function hasDirectNestedArray(val: unknown): boolean {
  if (Array.isArray(val)) {
    for (const item of val) {
      if (Array.isArray(item)) return true;
      if (hasDirectNestedArray(item)) return true;
    }
    return false;
  }
  if (isPlainObject(val)) {
    for (const v of Object.values(val)) {
      if (hasDirectNestedArray(v)) return true;
    }
  }
  return false;
}

/**
 * Recursively prepares plain objects/arrays for Cloud Firestore writes:
 * - Preserves non-plain objects (Date, Timestamp, FieldValue / serverTimestamp()) intact.
 * - Strips undefined object properties.
 * - Wraps any array directly inside another array as `{ cells: [...] }`.
 */
export function sanitizeForFirestore<T>(val: T): T {
  if (Array.isArray(val)) {
    return val.map((item) => {
      if (Array.isArray(item)) {
        return { cells: sanitizeForFirestore(item) };
      }
      return sanitizeForFirestore(item);
    }) as unknown as T;
  }
  if (isPlainObject(val)) {
    const out: Record<string, any> = {};
    for (const [k, v] of Object.entries(val)) {
      if (v !== undefined) {
        out[k] = sanitizeForFirestore(v);
      }
    }
    return out as T;
  }
  return val;
}

/**
 * Serializes e-book PageBlock[] into Firestore-safe maps (converting table `rows: string[][]`
 * into `{ cells: string[] }[]` and removing any other nested arrays or undefined values).
 */
export function serializeBlocksForFirestore(blocks: unknown): any[] {
  if (!Array.isArray(blocks)) return [];
  return blocks.map((blk) => {
    if (!blk || typeof blk !== 'object') return sanitizeForFirestore(blk);
    const copy = { ...(blk as Record<string, any>) };
    if (copy.type === 'table' && copy.content && typeof copy.content === 'object') {
      const content = { ...copy.content };
      if (Array.isArray(content.rows)) {
        content.rows = content.rows.map((row: unknown) => {
          if (Array.isArray(row)) {
            return { cells: row.map((cell) => String(cell ?? '')) };
          }
          if (isPlainObject(row) && Array.isArray(row.cells)) {
            return { cells: row.cells.map((cell: unknown) => String(cell ?? '')) };
          }
          return { cells: [String(row ?? '')] };
        });
      }
      copy.content = content;
    }
    return sanitizeForFirestore(copy);
  });
}

/**
 * Restores Firestore-stored PageBlock[] back into client PageBlock[] (`table.content.rows: string[][]`).
 */
export function deserializeBlocksFromFirestore(blocks: unknown): PageBlock[] {
  if (!Array.isArray(blocks)) return [];
  return blocks.map((blk: any) => {
    if (!blk || typeof blk !== 'object') return blk;
    if (blk.type === 'table' && blk.content && Array.isArray(blk.content.rows)) {
      return {
        ...blk,
        content: {
          ...blk.content,
          rows: blk.content.rows.map((row: any) => {
            if (Array.isArray(row)) return row.map((c) => String(c ?? ''));
            if (row && typeof row === 'object' && Array.isArray(row.cells)) {
              return row.cells.map((c: unknown) => String(c ?? ''));
            }
            return [];
          }),
        },
      };
    }
    return blk;
  });
}
