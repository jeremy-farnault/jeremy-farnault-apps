/**
 * Deletes every IndexedDB database of this app's origin (Noter's copy of the notes, today), so
 * signing out leaves nothing of the user's on the device. Best effort: a browser without
 * `indexedDB.databases()` keeps them, and the app's next pull wipes them on its 401.
 */
export async function clearLocalData(): Promise<void> {
  if (typeof indexedDB === "undefined" || typeof indexedDB.databases !== "function") return;
  try {
    const databases = await indexedDB.databases();
    await Promise.all(
      databases.map(
        ({ name }) =>
          new Promise<void>((resolve) => {
            if (!name) return resolve();
            const request = indexedDB.deleteDatabase(name);
            request.onsuccess = request.onerror = request.onblocked = () => resolve();
          })
      )
    );
  } catch {
    // Never block a sign-out on this.
  }
}
