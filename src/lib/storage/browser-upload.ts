"use client";

import { createClient } from "@/lib/supabase/client";
import { DOCUMENT_BUCKET, MAX_PDF_SIZE_LABEL, PDF_MIME_TYPE, createDocumentId, documentDisplayName, hasPdfHeader, validatePdfSelection } from "./documents";

// Uploads go straight from the browser to the private bucket: Vercel functions reject
// request bodies over 4.5 MB. Storage RLS still pins the path to the user's own folder,
// the bucket enforces the size and MIME limits, and extraction re-checks the PDF header.
export async function uploadPdf(file: File) {
  const invalid = validatePdfSelection(file);
  if (invalid) throw new Error(invalid);
  if (!(await hasPdfHeader(file))) throw new Error("The file does not have a PDF header. Choose a PDF file.");
  const supabase = createClient();
  const { data, error: userError } = await supabase.auth.getUser();
  if (userError || !data.user) throw new Error("Sign in again to upload documents.");
  const id = createDocumentId(file.name);
  const { error } = await supabase.storage.from(DOCUMENT_BUCKET).upload(`${data.user.id}/${id}`, file, {
    contentType: PDF_MIME_TYPE, cacheControl: "0", upsert: false,
    metadata: { original_filename: file.name.split(/[\/]/).pop()!.slice(0, 255) },
  });
  if (error) throw new Error(/size|exceed|too large/i.test(error.message)
    ? `Choose a PDF no larger than ${MAX_PDF_SIZE_LABEL}.` : "The PDF could not be uploaded. Try again.");
  return `${documentDisplayName(id)} was uploaded to your private library.`;
}
