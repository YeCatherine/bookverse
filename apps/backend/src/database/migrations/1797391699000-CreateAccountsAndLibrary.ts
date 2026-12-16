import { MigrationInterface, QueryRunner } from 'typeorm';
import { refuseToDropTablesWithRows } from '../refuse-to-drop-data';

/**
 * Reader accounts, their sign-in sessions and their reading lists.
 *
 * The DDL is what the Account, Session, ReadingList and ReadingListItem
 * entities make TypeORM expect, so the schema still equals synchronize.
 * Deleting an account deletes its sessions and lists; deleting a list or
 * a book deletes its list entries. down() refuses to drop any of these
 * tables while it holds rows.
 */
export class CreateAccountsAndLibrary1797391699000
  implements MigrationInterface
{
  name = 'CreateAccountsAndLibrary1797391699000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      'CREATE TABLE `account` (' +
        '`id` int NOT NULL AUTO_INCREMENT, ' +
        '`email` varchar(254) NOT NULL, ' +
        '`displayName` varchar(80) NOT NULL, ' +
        '`passwordHash` varchar(255) NOT NULL, ' +
        "`role` varchar(16) NOT NULL DEFAULT 'reader', " +
        '`createdAt` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6), ' +
        '`updatedAt` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6), ' +
        'UNIQUE INDEX `IDX_4c8f96ccf523e9a3faefd5bdd4` (`email`), ' +
        'PRIMARY KEY (`id`)) ENGINE=InnoDB',
    );
    await queryRunner.query(
      'CREATE TABLE `session` (' +
        '`id` int NOT NULL AUTO_INCREMENT, ' +
        '`tokenHash` char(64) NOT NULL, ' +
        '`expiresAt` datetime(6) NOT NULL, ' +
        '`createdAt` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6), ' +
        '`accountId` int NOT NULL, ' +
        'UNIQUE INDEX `IDX_ff3b5bfd0767bd32942e5ccaad` (`tokenHash`), ' +
        'PRIMARY KEY (`id`)) ENGINE=InnoDB',
    );
    await queryRunner.query(
      'CREATE TABLE `reading_list` (' +
        '`id` int NOT NULL AUTO_INCREMENT, ' +
        '`name` varchar(120) NOT NULL, ' +
        '`createdAt` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6), ' +
        '`updatedAt` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6), ' +
        '`ownerId` int NOT NULL, ' +
        'PRIMARY KEY (`id`)) ENGINE=InnoDB',
    );
    await queryRunner.query(
      'CREATE TABLE `reading_list_item` (' +
        '`id` int NOT NULL AUTO_INCREMENT, ' +
        '`position` int NOT NULL, ' +
        '`createdAt` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6), ' +
        '`listId` int NOT NULL, ' +
        '`bookId` int NOT NULL, ' +
        'UNIQUE INDEX `IDX_ffbd4c23621e87bc17e6bff075` (`listId`, `bookId`), ' +
        'PRIMARY KEY (`id`)) ENGINE=InnoDB',
    );
    await queryRunner.query(
      'ALTER TABLE `session` ADD CONSTRAINT `FK_db27ab5fcaee7b52324fe2c8a24` ' +
        'FOREIGN KEY (`accountId`) REFERENCES `account`(`id`) ' +
        'ON DELETE CASCADE ON UPDATE NO ACTION',
    );
    await queryRunner.query(
      'ALTER TABLE `reading_list` ADD CONSTRAINT `FK_d7a36313f2833e8dacf90aef747` ' +
        'FOREIGN KEY (`ownerId`) REFERENCES `account`(`id`) ' +
        'ON DELETE CASCADE ON UPDATE NO ACTION',
    );
    await queryRunner.query(
      'ALTER TABLE `reading_list_item` ADD CONSTRAINT `FK_00970ab1ac7281fd6bc4c7aaf16` ' +
        'FOREIGN KEY (`listId`) REFERENCES `reading_list`(`id`) ' +
        'ON DELETE CASCADE ON UPDATE NO ACTION',
    );
    await queryRunner.query(
      'ALTER TABLE `reading_list_item` ADD CONSTRAINT `FK_2f055a27bbc3b11eca44cb9ce3d` ' +
        'FOREIGN KEY (`bookId`) REFERENCES `book`(`id`) ' +
        'ON DELETE CASCADE ON UPDATE NO ACTION',
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await refuseToDropTablesWithRows(queryRunner, this.name, [
      'account',
      'session',
      'reading_list',
      'reading_list_item',
    ]);
    // Children first, so no foreign key points at a dropped table.
    await queryRunner.query('DROP TABLE `reading_list_item`');
    await queryRunner.query('DROP TABLE `reading_list`');
    await queryRunner.query('DROP TABLE `session`');
    await queryRunner.query('DROP TABLE `account`');
  }
}
