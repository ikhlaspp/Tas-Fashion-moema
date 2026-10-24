// Exact endpoints avoid DNS rebinding, hosted targets and accidental shared QA writes.
export function assertLocalTargets(apiUrl: string, dbUrl: string): void {
  const api = new URL(apiUrl);
  const db = new URL(dbUrl);
  if (api.origin !== "http://127.0.0.1:54321" || api.pathname !== "/"
    || api.username || api.password || api.search || api.hash
    || db.protocol !== "postgresql:" || db.hostname !== "127.0.0.1"
    || db.port !== "54322" || db.pathname !== "/postgres"
    || db.username !== "postgres" || !db.password || db.search || db.hash) {
    throw new Error("QA requires the disposable loopback Supabase stack.");
  }
}
