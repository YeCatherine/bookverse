import { Injectable } from '@nestjs/common';

@Injectable()
export class AppService {
  /** Says what answered, and nothing about where the docs or the site live. */
  getHello(): string {
    return 'BookVerse API';
  }
}
