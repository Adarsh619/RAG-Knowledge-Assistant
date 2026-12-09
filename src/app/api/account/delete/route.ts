import { createClient } from "@/lib/supabase/server";
import { handleDeleteAccount, type AccountContext } from "@/lib/account/delete-handler";

export const runtime = "nodejs";

export async function POST(request: Request) {
  let context: AccountContext | null = null;
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.auth.getUser();
    if (!error && data.user)
      context = {
        userId: data.user.id,
        storage: supabase.storage as unknown as AccountContext["storage"],
        deleteAccount: async () => await supabase.rpc("delete_my_account"),
        beginDocumentDeletion: async name => await supabase.rpc("begin_document_deletion", { p_storage_name: name }),
        signOut: () => supabase.auth.signOut(),
      };
  } catch {
    /* Same unauthenticated response without exposing configuration. */
  }
  return handleDeleteAccount(request, context);
}
