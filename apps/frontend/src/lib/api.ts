import axios from 'axios';

/**
 * Base URL of the NestJS API. NEXT_PUBLIC_API_BASE_URL is inlined at build
 * time; without it the frontend talks to the backend's default dev port.
 */
export const API_BASE_URL = (
  process.env.NEXT_PUBLIC_API_BASE_URL || 'http://localhost:3000'
).replace(/\/+$/, '');

/** Shared HTTP client; every request path is relative to API_BASE_URL. */
export const api = axios.create({ baseURL: API_BASE_URL });

/** True when the API answered 404 Not Found. */
export function isNotFound(error: unknown): boolean {
  return axios.isAxiosError(error) && error.response?.status === 404;
}

/**
 * True when the API itself answered 404: the body has the API's error shape
 * (a numeric statusCode). A 404 page from a captive portal or proxy has not.
 */
export function isApiNotFound(error: unknown): boolean {
  return (
    isNotFound(error) &&
    axios.isAxiosError(error) &&
    typeof (error.response?.data as { statusCode?: unknown } | undefined)
      ?.statusCode === 'number'
  );
}

/**
 * The message the API itself sent with a failed request: the NestJS
 * `message` (one string, or validation messages joined). Undefined when the
 * request failed without one (network failure, proxy error page, ...).
 */
export function apiResponseMessage(error: unknown): string | undefined {
  if (!axios.isAxiosError(error)) {
    return undefined;
  }
  const message = (error.response?.data as { message?: unknown })?.message;
  if (Array.isArray(message)) {
    return message.join('. ');
  }
  return typeof message === 'string' ? message : undefined;
}

/**
 * Human-readable text for a failed request: the API's message, else the
 * transport error (e.g. axios's "Network Error").
 */
export function apiErrorMessage(error: unknown): string {
  return (
    apiResponseMessage(error) ??
    (error instanceof Error ? error.message : String(error))
  );
}
