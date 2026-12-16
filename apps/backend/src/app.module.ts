import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ConfigModule } from '@nestjs/config';
import { AuthModule } from './auth/auth.module';
import { AuthorModule } from './author/author.module';
import { BookModule } from './book/book.module';
import { ChapterModule } from './chapter/chapter.module';
import { GraphqlApiModule } from './graphql-api/graphql-api.module';
import { LibraryModule } from './library/library.module';
import { ReadingModule } from './reading/reading.module';
import { dataSourceOptions } from './database/data-source-options';

@Module({
  imports: [
    ConfigModule.forRoot({
      envFilePath: '.env',
      isGlobal: true,
    }),
    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      // ConfigModule has loaded .env into the environment by now.
      useFactory: () => dataSourceOptions(process.env),
    }),
    AuthorModule,
    BookModule,
    ChapterModule,
    GraphqlApiModule,
    AuthModule,
    LibraryModule,
    ReadingModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
