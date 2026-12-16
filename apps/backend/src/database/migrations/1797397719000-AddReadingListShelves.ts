import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Shelves: a reading_list row with a `kind` (want-to-read, reading,
 * finished) is one of its owner's shelves; NULL keeps it a reader's own
 * list. The unique (ownerId, kind) index allows one shelf of each kind
 * per account and any number of lists (MySQL unique indexes ignore NULL).
 *
 * down() keeps every row: shelves simply become ordinary lists with the
 * same name and books. The DDL matches what synchronize creates.
 */
export class AddReadingListShelves1797397719000 implements MigrationInterface {
  name = 'AddReadingListShelves1797397719000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      'ALTER TABLE `reading_list` ADD `kind` varchar(16) NULL AFTER `updatedAt`',
    );
    await queryRunner.query(
      'CREATE UNIQUE INDEX `IDX_0bafb6f78fabe29709dff61f31` ON `reading_list` (`ownerId`, `kind`)',
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // The foreign key on ownerId may be using the composite index; give it
    // its own index back before dropping the composite one.
    await queryRunner.query(
      'CREATE INDEX `FK_d7a36313f2833e8dacf90aef747` ON `reading_list` (`ownerId`)',
    );
    await queryRunner.query(
      'DROP INDEX `IDX_0bafb6f78fabe29709dff61f31` ON `reading_list`',
    );
    await queryRunner.query('ALTER TABLE `reading_list` DROP COLUMN `kind`');
  }
}
