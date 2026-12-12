type OrderedItem = {
  listKey: string;
  metadataId: string;
  category: string;
  sortOrder: number;
};

// Recipe rows and one-offs can share a catalog record. Keep the recipe's
// position there, since each one-off already has its own sort_order column.
export function catalogOrder<T extends OrderedItem>(items: T[]): T[] {
  const unique = new Map<string, T>();
  for (const item of items) {
    if (!item.metadataId) continue;
    if (!unique.has(item.metadataId) || item.listKey.startsWith("recipe:")) {
      unique.set(item.metadataId, item);
    }
  }
  return [...unique.values()];
}
