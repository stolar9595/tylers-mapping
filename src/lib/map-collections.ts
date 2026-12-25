/** Keep the selected collection and the displayed map list in agreement. */
export function activeCollectionFilter(
  filter: string,
  collections: string[],
  noCollection: string,
): string {
  return filter === noCollection || collections.includes(filter) ? filter : "";
}