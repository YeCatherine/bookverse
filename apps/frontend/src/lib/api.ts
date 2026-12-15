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
 * Human-readable text for a failed request: the NestJS `message` (one
 * string or a list of validation messages), else the transport error.
 */
export function apiErrorMessage(error: unknown): string {
  if (axios.isAxiosError(error)) {
    const message = (error.response?.data as { message?: unknown })?.message;
    if (Array.isArray(message)) {
      return message.join('. ');
    }
    if (typeof message === 'string') {
      return message;
    }
    return error.message;
  }
  return error instanceof Error ? error.message : String(error);
}
