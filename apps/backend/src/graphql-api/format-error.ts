import { unwrapResolverError } from '@apollo/server/errors';
import { HttpException, Logger } from '@nestjs/common';
import { GraphQLError, type GraphQLFormattedError } from 'graphql';

const logger = new Logger('GraphQL');

/**
 * Decides what a GraphQL client may learn about an error.
 *
 * - Parse, validation and variable errors, and GraphQLErrors thrown on
 *   purpose, are about the request: they pass through.
 * - 4xx HttpExceptions (including the global ValidationPipe's) keep their
 *   readable reason; Nest's BAD_REQUEST becomes GraphQL's conventional
 *   BAD_USER_INPUT, and the exception's response body is not sent.
 * - Everything else (driver errors such as ER_NO_SUCH_TABLE, bugs, 5xx
 *   HttpExceptions) is the server's problem: the client gets "Internal
 *   server error" and the real message goes to the server log, like REST.
 *
 * `error` is the original error Apollo formatted, so the decision is made on
 * the error's class, never on its message or a code it chose itself.
 */
export function formatGraphqlError(
  formatted: GraphQLFormattedError,
  error: unknown,
): GraphQLFormattedError {
  const cause = unwrapResolverError(error);

  if (cause instanceof HttpException && cause.getStatus() < 500) {
    return {
      message: httpReason(cause),
      locations: formatted.locations,
      path: formatted.path,
      extensions: {
        code:
          formatted.extensions?.code === 'BAD_REQUEST'
            ? 'BAD_USER_INPUT'
            : formatted.extensions?.code,
      },
    };
  }

  if (cause instanceof GraphQLError) {
    return formatted;
  }

  const detail = cause instanceof Error ? cause : new Error(String(cause));
  logger.error(
    `${detail.message} (at ${formatted.path?.join('.') ?? 'request'})`,
    detail.stack,
  );
  return {
    message: 'Internal server error',
    locations: formatted.locations,
    path: formatted.path,
    extensions: { code: 'INTERNAL_SERVER_ERROR' },
  };
}

/** The ValidationPipe puts a list of reasons in the response body. */
function httpReason(exception: HttpException): string {
  const response = exception.getResponse();
  const message =
    typeof response === 'object' && response !== null
      ? (response as { message?: unknown }).message
      : undefined;
  if (Array.isArray(message)) return message.join('. ');
  return typeof message === 'string' ? message : exception.message;
}
