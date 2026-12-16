/**
 * How chapter text splits into paragraphs: at blank lines. The web
 * reader splits the same way, so paragraph n here is element `p{n+1}`
 * there. Anchors (progress, highlights) count paragraphs from 0.
 */
export const paragraphsOf = (body: string): string[] => body.split(/\n\s*\n/);
