import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * account.email compares byte by byte. MySQL's default collation ignores
 * accents and zero-width characters, so many spellings found one account
 * while LoginThrottle, which counts by the exact email, gave each of them
 * its own five guesses.
 *
 * No two rows can collide: emails the old, looser comparison kept unique
 * stay unique. The API stores them lower-cased; a row written by hand is
 * lower-cased here, or its owner could no longer sign in.
 *
 * down() goes back to the table's own collation. If accounts created since
 * differ only by accents, MySQL refuses ("Duplicate entry") and changes
 * nothing.
 */
export class AccountEmailExactMatch1798365600000 implements MigrationInterface {
  name = 'AccountEmailExactMatch1798365600000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      'UPDATE `account` SET `email` = LOWER(`email`), `updatedAt` = `updatedAt`',
    );
    await queryRunner.query(
      'ALTER TABLE `account` CHANGE `email` `email` varchar(254) CHARACTER SET "utf8mb4" COLLATE "utf8mb4_bin" NOT NULL',
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      'ALTER TABLE `account` CHANGE `email` `email` varchar(254) NOT NULL',
    );
  }
}
