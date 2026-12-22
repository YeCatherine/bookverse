import { api, isApiNotFound } from '@/lib/api';
import type { Rights } from '@/lib/offline';

/**
 * Asks the API whether a title may still be kept on a device: the book's
 * own offlineAllowed flag (the same rights check the download endpoint
 * makes, without fetching the book). A title that no longer exists counts
 * as withdrawn, but only when the API itself says so (a 404 in its error
 * shape); a 404 from a portal or proxy, like any other failure, is "unknown".
 */
export async function checkRights(bookId: number): Promise<Rights> {
  try {
    const { data } = await api.get<{ offlineAllowed?: boolean }>(
      `/book/${bookId}`,
    );
    return data.offlineAllowed === true ? 'allowed' : 'withdrawn';
  } catch (error) {
    return isApiNotFound(error) ? 'withdrawn' : 'unknown';
  }
}
