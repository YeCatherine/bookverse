import React from 'react';
import { API_BASE_URL } from '@/lib/api';

/**
 * A cover drawn by the API (an SVG of a few kilobytes, cached by ETag).
 * Width and height reserve its 2:3 box before it loads, so nothing moves.
 * `priority` marks the page's main image (fetched first, never lazy);
 * other covers load lazily as they near the viewport.
 */
export function BookCover({
  id,
  title,
  width,
  priority = false,
  className = '',
}: {
  id: number;
  title: string;
  width: number;
  priority?: boolean;
  className?: string;
}) {
  return (
    // The API draws the SVG; next/image would not optimise it anyway.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={`${API_BASE_URL}/book/${id}/cover.svg`}
      alt={`Cover of ${title}`}
      width={width}
      height={Math.round(width * 1.5)}
      loading={priority ? 'eager' : 'lazy'}
      fetchPriority={priority ? 'high' : 'auto'}
      decoding="async"
      className={`rounded-card shadow-md ${className}`}
    />
  );
}
