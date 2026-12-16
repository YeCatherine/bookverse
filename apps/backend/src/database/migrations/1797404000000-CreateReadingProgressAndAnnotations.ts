import { MigrationInterface, QueryRunner } from 'typeorm';
import { refuseToDropTablesWithRows } from '../refuse-to-drop-data';

/**
 * Reading progress (one row per reader and book) and annotations
 * (highlights with optional notes, anchored by chapter, paragraph,
 * offsets and quote). DDL matches what synchronize creates. down()
 * refuses while either table holds rows: readers' notes are not
 * dropped silently.
 */
export class CreateReadingProgressAndAnnotations1797404000000
  implements MigrationInterface
{
  name = 'CreateReadingProgressAndAnnotations1797404000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      'CREATE TABLE `annotation` (`id` int NOT NULL AUTO_INCREMENT, `clientId` char(36) NOT NULL, `chapter` int NOT NULL, `paragraph` int NOT NULL, `start` int NOT NULL, `end` int NOT NULL, `quote` text NOT NULL, `note` text NULL, `version` int NOT NULL, `createdAt` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6), `updatedAt` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6), `accountId` int NOT NULL, `bookId` int NOT NULL, INDEX `IDX_4e93fe08e381e623b9637fe35b` (`accountId`, `bookId`, `chapter`), UNIQUE INDEX `IDX_ea5220ee5f7c491bb2a9be9e7e` (`accountId`, `clientId`), PRIMARY KEY (`id`)) ENGINE=InnoDB',
    );
    await queryRunner.query(
      'CREATE TABLE `reading_progress` (`id` int NOT NULL AUTO_INCREMENT, `chapter` int NOT NULL, `paragraph` int NOT NULL, `offset` smallint NOT NULL, `updatedAt` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6), `accountId` int NOT NULL, `bookId` int NOT NULL, UNIQUE INDEX `IDX_895cf39bba8ed98ba24c22efd1` (`accountId`, `bookId`), PRIMARY KEY (`id`)) ENGINE=InnoDB',
    );
    await queryRunner.query(
      'ALTER TABLE `annotation` ADD CONSTRAINT `FK_a2e2b960011f17d1332d562455b` FOREIGN KEY (`accountId`) REFERENCES `account`(`id`) ON DELETE CASCADE ON UPDATE NO ACTION',
    );
    await queryRunner.query(
      'ALTER TABLE `annotation` ADD CONSTRAINT `FK_95d7d7dd34d8b47ffcc8f920156` FOREIGN KEY (`bookId`) REFERENCES `book`(`id`) ON DELETE CASCADE ON UPDATE NO ACTION',
    );
    await queryRunner.query(
      'ALTER TABLE `reading_progress` ADD CONSTRAINT `FK_16c7639c2e2d8024378f6e38249` FOREIGN KEY (`accountId`) REFERENCES `account`(`id`) ON DELETE CASCADE ON UPDATE NO ACTION',
    );
    await queryRunner.query(
      'ALTER TABLE `reading_progress` ADD CONSTRAINT `FK_d25f92c683f1db870b69cb1c709` FOREIGN KEY (`bookId`) REFERENCES `book`(`id`) ON DELETE CASCADE ON UPDATE NO ACTION',
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await refuseToDropTablesWithRows(queryRunner, this.name, [
      'annotation',
      'reading_progress',
    ]);
    await queryRunner.query('DROP TABLE `reading_progress`');
    await queryRunner.query('DROP TABLE `annotation`');
  }
}
