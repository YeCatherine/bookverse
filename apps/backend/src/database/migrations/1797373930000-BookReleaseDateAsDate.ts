import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * A release date is a calendar day, not an instant. Stored as DATETIME it
 * was read back in the API server's local time zone, so a server or
 * browser east or west of UTC could show the day before or after.
 *
 * up: copy DATE(releaseDate) into a DATE column, so every row keeps the
 * calendar day it has stored (any time of day is dropped).
 * down: copy the day back into a DATETIME at 00:00:00.
 *
 * Neither step touches updatedAt. The copy goes through a temporary column so no value is converted
 * implicitly, and the column keeps its position in the table.
 */
export class BookReleaseDateAsDate1797373930000 implements MigrationInterface {
  name = 'BookReleaseDateAsDate1797373930000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      'ALTER TABLE `book` ADD `releaseDay` date NULL AFTER `releaseDate`',
    );
    await queryRunner.query(
      // Setting updatedAt to itself stops ON UPDATE CURRENT_TIMESTAMP from
      // stamping every row: a migration is not an edit of the book.
      'UPDATE `book` SET `releaseDay` = DATE(`releaseDate`), `updatedAt` = `updatedAt`',
    );
    await queryRunner.query('ALTER TABLE `book` DROP COLUMN `releaseDate`');
    await queryRunner.query(
      'ALTER TABLE `book` CHANGE `releaseDay` `releaseDate` date NOT NULL',
    );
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
