import { DOCUMENT_BUCKET } from "../storage/documents.ts";
import { InputError, isSameOrigin, readLimitedBody } from "../storage/document-handler.ts";

type StorageBucket = {
  list(path: string, options: { limit: number; offset: number }): Promise<{ data: { name: string }[] | null; error: unknown }>;
  remove(paths: string[]): Promise<{ data: unknown[] | null; error: unknown }>;
};
export interface AccountContext {
  userId: string;
  storage: { from(bucket: string): StorageBucket };
  deleteAccount(): Promise<{ error: unknown }>;
  /** Marks a processed document "deleting": Storage RLS refuses to remove PDFs of ready documents. */
  beginDocumentDeletion(name: string): Promise<{ error: unknown }>;
  signOut(): Promise<unknown>;
}

const json = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { "Cache-Control": "private, no-store" } });

/** Removes the user's PDFs, then the account itself (data rows cascade in the database). */
export async function handleDeleteAccount(request: Request, context: AccountContext | null) {
  if (!context) return json({ error: "Sign in to delete your account." }, 401);
  if (!isSameOrigin(request)) return json({ error: "Delete your account from this application." }, 403);
  try {
    let body: unknown;
    try { body = JSON.parse(new TextDecoder().decode(await readLimitedBody(request, 256))); }
    catch (cause) { if (cause instanceof InputError) throw cause; body = null; }
    if (!body || typeof body !== "object" || Object.keys(body).length !== 1 || (body as { confirm?: unknown }).confirm !== "DELETE")
      return json({ error: "Type DELETE to confirm." }, 400);

    // Try the database step first: it refuses (P0001) while PDFs remain. Any other error
    // (e.g. the migration is missing) stops here, before a single file is removed.
    const first = await context.deleteAccount();
    if (first.error && (first.error as { code?: string }).code !== "P0001") throw first.error;
    if (!first.error) { await context.signOut().catch(() => {}); return json({ deleted: true }); }

    const bucket = context.storage.from(DOCUMENT_BUCKET);
    for (;;) {
      // Always read the first page: each round removes what it listed.
      const { data, error } = await bucket.list(context.userId, { limit: 100, offset: 0 });
      if (error) throw error;
      if (!data?.length) break;
      for (const file of data) {
        const { error: markError } = await context.beginDocumentDeletion(file.name);
        if (markError) throw markError;
      }
      const { data: removed, error: removeError } = await bucket.remove(data.map(file => `${context.userId}/${file.name}`));
      if (removeError) throw removeError;
      // RLS silently skips files it refuses; stop instead of listing them again forever.
      if ((removed?.length ?? 0) < data.length) throw new Error("Some files could not be removed.");
    }
    const { error } = await context.deleteAccount();
    if (error) throw error;
    await context.signOut().catch(() => {});
    return json({ deleted: true });
  } catch (cause) {
    if (cause instanceof InputError) return json({ error: cause.message }, cause.status);
    return json({ error: "Your account could not be deleted right now. Try again; files already removed stay removed." }, 503);
  }
}
