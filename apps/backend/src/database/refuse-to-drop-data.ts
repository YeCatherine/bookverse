import { QueryRunner } from 'typeorm';

/**
 * Guard for a migration's down() that would drop tables.
 *
 * Throws, before any change, when one of `tables` still holds rows, so
 * `migration:revert` can never delete data as a side effect. Tables
 * that do not exist are skipped. To really remove such a schema, back
 * the data up and empty the tables first.
 */
export async function refuseToDropTablesWithRows(
  queryRunner: QueryRunner,
  migration: string,
  tables: string[],
): Promise<void> {
  const holdingRows: string[] = [];
  for (const table of tables) {
    if (!(await queryRunner.hasTable(table))) continue;
    const [{ n }] = await queryRunner.query(
      `SELECT COUNT(*) AS n FROM \`${table}\``,
    );
    const count = Number(n);
    if (count > 0) {
      holdingRows.push(`${table} (${count} ${count === 1 ? 'row' : 'rows'})`);
    }
  }
  if (holdingRows.length > 0) {
    throw new Error(
      `${migration} refuses to drop tables that hold data: ` +
        `${holdingRows.join(', ')}. Nothing was changed. Back the data up ` +
        'and empty these tables first if the schema really has to go.',
    );
  }
}
