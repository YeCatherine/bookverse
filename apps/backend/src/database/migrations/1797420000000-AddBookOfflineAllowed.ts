import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * book.offlineAllowed: whether readers may download the title. Existing
 * books stay online-only until an editor allows it. down() drops the flag
 * (the books themselves are kept).
 */
export class AddBookOfflineAllowed1797420000000 implements MigrationInterface {
  name = 'AddBookOfflineAllowed1797420000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      'ALTER TABLE `book` ADD `offlineAllowed` tinyint NOT NULL DEFAULT 0 AFTER `releaseDate`',
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('ALTER TABLE `book` DROP COLUMN `offlineAllowed`');
  }
}
