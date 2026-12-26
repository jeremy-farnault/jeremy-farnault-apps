// The notes open in an editor right now. A pull never overwrites them: the editor holds the
// newest text, and the save on its way will reach the server.

const open = new Set<string>();

/** Marks a note open; call the returned function when its editor closes. */
export function markNoteOpen(id: string): () => void {
  open.add(id);
  return () => open.delete(id);
}

export function isNoteOpen(id: string): boolean {
  return open.has(id);
}
