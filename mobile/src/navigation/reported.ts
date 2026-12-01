/*
 * The יע"ד trees reported from this phone, so a walk does not ask about
 * them again. Kept on the phone only, in the localStorage that expo-sqlite
 * provides (installed in src/app/_layout.tsx); the server has its own
 * check against reporting a tree twice.
 */

const KEY = "greenpath.reportedTrees";
/** Enough for many walks; the oldest are forgotten first. */
const MAX = 500;

export function readReported(): Set<string> {
  try {
    const raw = localStorage.getItem(KEY);
    const list: unknown = raw ? JSON.parse(raw) : [];
    return new Set(
      Array.isArray(list)
        ? list.filter((id): id is string => typeof id === "string")
        : [],
    );
  } catch {
    return new Set();
  }
}

export function addReported(treeId: string) {
  try {
    const list = [...readReported()].filter((id) => id !== treeId);
    list.push(treeId);
    localStorage.setItem(KEY, JSON.stringify(list.slice(-MAX)));
  } catch {
    // Not fatal: the walk may ask about this tree again.
  }
}
