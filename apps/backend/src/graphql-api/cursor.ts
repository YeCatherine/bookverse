import { BadRequestException } from '@nestjs/common';

/**
 * Opaque cursors: base64url of "<type>:<id>". Pages are ordered by id, so
 * the id of the last item seen is all a cursor needs.
 */
export function encodeCursor(type: string, id: number): string {
  return Buffer.from(`${type}:${id}`).toString('base64url');
}

/** The id inside a cursor of `type`; a client error for anything else. */
export function decodeCursor(type: string, cursor: string): number {
  const [prefix, raw, ...rest] = Buffer.from(cursor, 'base64url')
    .toString('utf8')
    .split(':');
  const id = Number(raw);
  if (
    prefix !== type ||
    rest.length > 0 ||
    !Number.isSafeInteger(id) ||
    id < 1
  ) {
    // Reported to the client as BAD_USER_INPUT (see formatGraphqlError).
    throw new BadRequestException(`"${cursor}" is not a valid ${type} cursor`);
  }
  return id;
}
