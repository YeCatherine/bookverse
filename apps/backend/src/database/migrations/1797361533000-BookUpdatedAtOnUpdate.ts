import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * book.updatedAt became an @UpdateDateColumn (commit e20f058); give the
 * column the same ON UPDATE clause as author.updatedAt. CHANGE keeps the
 * stored values.
 */
export class BookUpdatedAtOnUpdate1797361533000 implements MigrationInterface {
  name = 'BookUpdatedAtOnUpdate1797361533000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      'ALTER TABLE `book` CHANGE `updatedAt` `updatedAt` datetime(6) NOT NULL ' +
        'DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6)',
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      'ALTER TABLE `book` CHANGE `updatedAt` `updatedAt` datetime(6) NOT NULL ' +
        'DEFAULT CURRENT_TIMESTAMP(6)',
    );
  }
}
