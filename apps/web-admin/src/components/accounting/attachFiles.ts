type Req = (path: string, options?: RequestInit) => Promise<Response>;

/**
 * Attach the files picked on an entry form to a record that already exists on the server ("Ghi" and "Lưu nháp" both use it).
 * One file at a time, each with the record's current version. `from` = how many of `files` the server already confirmed (the
 * screen keeps it across retries), so a retry starts at the first file not yet attached. A file whose answer was lost is
 * answered "already there" by the server, never stored twice.
 */
export async function attachFiles(request: Req, entryId: string, files: File[], from: number, confirmed: (count: number) => void) {
  for (let i = from; i < files.length; i++) {
    const { entry } = await (await request(`/entries/${entryId}`)).json();
    const body = new FormData();
    body.append("file", files[i]);
    body.append("version", String(entry.version));
    await request(`/entries/${entryId}/documents`, { method: "POST", body });
    confirmed(i + 1);
  }
}
