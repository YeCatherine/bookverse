import type { GraphQLFormattedError } from 'graphql';

/**
 * Nest reports HttpExceptions thrown in resolvers (including the global
 * ValidationPipe's) as code BAD_REQUEST with the exception attached. Clients
 * get GraphQL's conventional BAD_USER_INPUT and the readable reason instead,
 * without the exception object.
 */
export function formatGraphqlError(
  error: GraphQLFormattedError,
): GraphQLFormattedError {
  if (error.extensions?.code !== 'BAD_REQUEST') {
    return error;
  }
  const original = error.extensions.originalError as
    | { message?: string | string[] }
    | undefined;
  const reason = Array.isArray(original?.message)
    ? original.message.join('. ')
    : original?.message;
  return {
    ...error,
    message: reason ?? error.message,
    extensions: { code: 'BAD_USER_INPUT' },
  };
}
