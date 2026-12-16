import { MigrationInterface, QueryRunner } from 'typeorm';
import { refuseToDropTablesWithRows } from '../refuse-to-drop-data';

/**
 * Chapters of a book, numbered from 1 by `position` (unique per book).
 * Deleting a book deletes its chapters. The DDL is what the Chapter
 * entity makes TypeORM expect, so the schema still equals synchronize.
 * down() refuses to drop the table while it holds chapters.
 */
export class CreateChapter1797375965000 implements MigrationInterface {
  name = 'CreateChapter1797375965000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      'CREATE TABLE `chapter` (' +
        '`id` int NOT NULL AUTO_INCREMENT, ' +
        '`position` int NOT NULL, ' +
        '`title` varchar(255) NOT NULL, ' +
        '`body` text NOT NULL, ' +
        '`createdAt` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6), ' +
        '`updatedAt` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6), ' +
        '`bookId` int NOT NULL, ' +
        'UNIQUE INDEX `IDX_78bcf27515a3eb5c941f46fa9e` (`bookId`, `position`), ' +
        'PRIMARY KEY (`id`)) ENGINE=InnoDB',
    );
    await queryRunner.query(
      'ALTER TABLE `chapter` ADD CONSTRAINT `FK_ec31fc72d948403c35b8cf289f0` ' +
        'FOREIGN KEY (`bookId`) REFERENCES `book`(`id`) ' +
        'ON DELETE CASCADE ON UPDATE NO ACTION',
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await refuseToDropTablesWithRows(queryRunner, this.name, ['chapter']);
    await queryRunner.query('DROP TABLE `chapter`');
  }
}
