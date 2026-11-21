/** Bounded reference cache: a new authoritative dataset invalidates every sorted view. */
export function createLeadSortCache<T>() {
  let source: readonly T[] | undefined;
  const views = new Map<string, T[]>();
  return (records: readonly T[], key: string, compare: (a: T, b: T) => number): T[] => {
    if (source !== records) {
      source = records;
      views.clear();
    }
    const cached = views.get(key);
    if (cached) return cached;
    const sorted = [...records].sort(compare);
    if (views.size >= 12) views.delete(views.keys().next().value!);
    views.set(key, sorted);
    return sorted;
  };
}
