// Single list used by the product form (what artisans pick) and the Explore
// filter (what buyers filter by), so the two can't drift apart again.
export const PRODUCT_CATEGORIES = ['Paintings', 'Sculptures', 'Textiles', 'Pottery', 'Jewelry', 'Other'] as const;
export type ProductCategory = (typeof PRODUCT_CATEGORIES)[number];

export function normalizeCategory(value: unknown): ProductCategory {
  const v = typeof value === 'string' ? value.trim().toLowerCase() : '';
  return PRODUCT_CATEGORIES.find((c) => c.toLowerCase() === v) || 'Other';
}
