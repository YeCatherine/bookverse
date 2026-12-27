import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * A release date is a calendar day, not an instant. Stored as DATETIME it
 * was read back in the API server's local time zone, so a server or
 * browser east or west of UTC could show the day before or after.
 *
 * up: copy the day into a DATE column. A value at midnight is that day. A
 * value with a time of day is not: the old API wrote midnight UTC in its own
 * local time, so 2023-01-01 saved in Los Angeles is stored as 2022-12-31
 * 16:00:00. The database cannot tell which time zone that was, so up()
 * refuses, before any change, until RELEASE_DATE_SOURCE_OFFSET says.
 * down: copy the day back into a DATETIME at 00:00:00.
 *
 * Neither step touches updatedAt. The copy goes through a temporary column so no value is converted
 * implicitly, and the column keeps its position in the table.
 */
export class BookReleaseDateAsDate1797373930000 implements MigrationInterface {
  name = 'BookReleaseDateAsDate1797373930000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    const minutes = await this.sourceOffsetMinutes(queryRunner);
    await queryRunner.query(
      'ALTER TABLE `book` ADD `releaseDay` date NULL AFTER `releaseDate`',
    );
    await queryRunner.query(
      // Setting updatedAt to itself stops ON UPDATE CURRENT_TIMESTAMP from
      // stamping every row: a migration is not an edit of the book.
      'UPDATE `book` SET `releaseDay` = DATE(IF(TIME(`releaseDate`) = 0, ' +
        '`releaseDate`, `releaseDate` - INTERVAL ? MINUTE)), `updatedAt` = `updatedAt`',
      [minutes],
    );
    await queryRunner.query('ALTER TABLE `book` DROP COLUMN `releaseDate`');
    await queryRunner.query(
      'ALTER TABLE `book` CHANGE `releaseDay` `releaseDate` date NOT NULL',
    );
  }

  /**
   * Minutes east of UTC the old API wrote release dates at. Asked for only
   * when a row needs it: without such rows there is nothing to convert.
   */
  private async sourceOffsetMinutes(queryRunner: QueryRunner): Promise<number> {
    const timed: { id: number; stored: string }[] = await queryRunner.query(
      "SELECT `id`, DATE_FORMAT(`releaseDate`, '%Y-%m-%d %H:%i:%s') AS `stored` " +
        'FROM `book` WHERE TIME(`releaseDate`) <> 0 ORDER BY `id`',
    );
    if (timed.length === 0) return 0;
    const offset = process.env.RELEASE_DATE_SOURCE_OFFSET;
    const parts = /^([+-])(0\d|1[0-3]):([0-5]\d)$|^(\+)(14):(00)$/.exec(
      offset ?? '',
    );
    if (!parts) {
      const [first] = timed;
      throw new Error(
        `${this.name}: ${timed.length} ${
          timed.length === 1 ? 'book has' : 'books have'
        } a release date with a time of day (first: #${first.id}, ${
          first.stored
        }), so the day meant depends on the time zone the old API ran in. ` +
          'Nothing was changed. Set RELEASE_DATE_SOURCE_OFFSET to its ' +
          'standard (winter) offset from UTC, such as -08:00, or to +00:00 ' +
          'to keep the stored days, and run the migrations again' +
          (offset ? ` (got "${offset}").` : '.'),
      );
    }
    const [sign, hours, mins] = parts.slice(1).filter(Boolean);
    return (sign === '-' ? -1 : 1) * (Number(hours) * 60 + Number(mins));
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      'ALTER TABLE `book` ADD `releaseAt` datetime NULL AFTER `releaseDate`',
    );
    await queryRunner.query(
      'UPDATE `book` SET `releaseAt` = CAST(`releaseDate` AS DATETIME), `updatedAt` = `updatedAt`',
    );
    await queryRunner.query('ALTER TABLE `book` DROP COLUMN `releaseDate`');
    await queryRunner.query(
      'ALTER TABLE `book` CHANGE `releaseAt` `releaseDate` datetime NOT NULL',
    );
  }
}
