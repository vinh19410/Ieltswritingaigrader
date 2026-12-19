import { getTableColumns } from 'drizzle-orm';
import type { BatchItem } from 'drizzle-orm/batch';
import type { DrizzleD1Database } from 'drizzle-orm/d1';
import type { SQLiteTable } from 'drizzle-orm/sqlite-core';

const MAX_SAFE_BOUND_PARAMS = 90;

/**
 * Computes maximum rows per INSERT statement staying safely under D1's hard
 * 100 bound-parameters-per-query limit (`Math.max(1, Math.floor(90 / columnCount))`).
 */
export function computeD1RowsPerInsert(columnCount: number): number {
  if (!Number.isInteger(columnCount) || columnCount <= 0) {
    throw new RangeError(`columnCount must be a positive integer, got: ${columnCount}`);
  }
  return Math.max(1, Math.floor(MAX_SAFE_BOUND_PARAMS / columnCount));
}

/**
 * Splits a bulk insert into D1-safe chunks (`floor(90 / effectiveColumnCount)`) and executes
 * them atomically in `db.batch()` slices to stay within D1's 100-param and query limits.
 */
export async function batchInsertD1<
  TSchema extends Record<string, unknown>,
  TTable extends SQLiteTable,
>(
  db: DrizzleD1Database<TSchema>,
  table: TTable,
  rows: ReadonlyArray<TTable['$inferInsert']>,
  columnCount?: number,
  statementsPerBatch = 40,
): Promise<{ statementsExecuted: number; batchesExecuted: number }> {
  if (!Number.isInteger(statementsPerBatch) || statementsPerBatch <= 0) {
    throw new RangeError(`statementsPerBatch must be a positive integer, got: ${statementsPerBatch}`);
  }
  if (columnCount !== undefined) {
    computeD1RowsPerInsert(columnCount);
  }
  if (rows.length === 0) {
    return { statementsExecuted: 0, batchesExecuted: 0 };
  }

  const tableColumnCount = Object.keys(getTableColumns(table)).length;
  const effectiveColumnCount = Math.max(columnCount ?? tableColumnCount, tableColumnCount);
  const rowsPerStmt = computeD1RowsPerInsert(effectiveColumnCount);
  const stmts: BatchItem<'sqlite'>[] = [];

  for (let i = 0; i < rows.length; i += rowsPerStmt) {
    stmts.push(db.insert(table).values(rows.slice(i, i + rowsPerStmt) as TTable['$inferInsert'][]));
  }

  let batchesExecuted = 0;
  for (let i = 0; i < stmts.length; i += statementsPerBatch) {
    const slice = stmts.slice(i, i + statementsPerBatch);
    await db.batch(slice as [BatchItem<'sqlite'>, ...BatchItem<'sqlite'>[]]);
    batchesExecuted++;
  }

  return { statementsExecuted: stmts.length, batchesExecuted };
}
