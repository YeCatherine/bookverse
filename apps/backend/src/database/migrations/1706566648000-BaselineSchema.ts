import { MigrationInterface, QueryRunner } from 'typeorm';
import { refuseToDropTablesWithRows } from '../refuse-to-drop-data';

/**
 * The schema exactly as `synchronize: true` created it at the baseline
 * commit (e8a519b), before migrations existed.
 *
 * `IF NOT EXISTS` lets databases that synchronize already created adopt
 * migrations without touching their tables or rows; fresh databases get
 * the same tables, index and foreign key.
 *
 * Because an adopted database may hold rows this migration never
 * created, down() refuses to drop author or book while either has rows.
 */
export class BaselineSchema1706566648000 implements MigrationInterface {
  name = 'BaselineSchema1706566648000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      'CREATE TABLE IF NOT EXISTS `author` (' +
        '`id` int NOT NULL AUTO_INCREMENT, ' +
        '`firstName` varchar(255) NOT NULL, ' +
        '`lastName` varchar(255) NOT NULL, ' +
        '`createdAt` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6), ' +
        '`updatedAt` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6), ' +
        'PRIMARY KEY (`id`)' +
        ') ENGINE=InnoDB',
    );
    await queryRunner.query(
      'CREATE TABLE IF NOT EXISTS `book` (' +
        '`id` int NOT NULL AUTO_INCREMENT, ' +
        '`title` varchar(255) NOT NULL, ' +
        '`pageCount` int NOT NULL, ' +
        '`createdAt` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6), ' +
        '`updatedAt` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6), ' +
        '`releaseDate` datetime NOT NULL, ' +
        '`authorId` int NULL, ' +
        'PRIMARY KEY (`id`), ' +
        'CONSTRAINT `FK_66a4f0f47943a0d99c16ecf90b2` FOREIGN KEY (`authorId`) ' +
        'REFERENCES `author`(`id`) ON DELETE NO ACTION ON UPDATE NO ACTION' +
        ') ENGINE=InnoDB',
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await refuseToDropTablesWithRows(queryRunner, this.name, [
      'author',
      'book',
    ]);
    await queryRunner.query('DROP TABLE `book`');
    await queryRunner.query('DROP TABLE `author`');
  }
}
