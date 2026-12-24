/* Kleiner Ersatz für Cloudflare D1 auf Basis von node:sqlite, nur für die Tests. */
import { DatabaseSync } from 'node:sqlite';
export function d1() {
  const db = new DatabaseSync(':memory:');
  const satz = (sql, werte = []) => ({
    sql, werte,
    bind: (...w) => satz(sql, w),
    first: async () => db.prepare(sql).get(...werte) ?? null,
    lauf: () => ({ meta: { changes: Number(db.prepare(sql).run(...werte).changes) } })
  });
  return {
    roh: db,
    prepare: sql => satz(sql),
    batch: async liste => {
      db.exec('BEGIN');
      try { const r = liste.map(s => s.lauf()); db.exec('COMMIT'); return r; }
      catch (e) { db.exec('ROLLBACK'); throw e; }
    }
  };
}
