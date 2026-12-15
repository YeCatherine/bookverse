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
