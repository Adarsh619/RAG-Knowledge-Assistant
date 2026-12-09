-- Run once in the Supabase SQL Editor after the earlier migrations.
-- 1. PDFs up to 10 MiB (browsers upload straight to Storage, so Vercel's 4.5 MB body limit no longer applies).
-- 2. Self-service account deletion.
begin;

update storage.buckets set file_size_limit = 10485760 where id = 'documents';

alter table public.documents drop constraint documents_file_size_check;
alter table public.documents add constraint documents_file_size_check
  check (file_size between 1 and 10485760);

-- Deleting an auth user needs elevated rights, so this one function is SECURITY DEFINER.
-- It only ever deletes the caller (auth.uid()); documents, chunks, conversations and
-- messages cascade. The app removes the caller's Storage files first, and the guard
-- refuses to run while any remain so no orphaned PDFs are left behind.
create function public.delete_my_account() returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := auth.uid();
begin
  if v_user is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;
  if exists (select 1 from storage.objects
             where bucket_id = 'documents' and owner_id = v_user::text) then
    raise exception 'Delete stored files first' using errcode = 'P0001';
  end if;
  delete from auth.users where id = v_user;
end;
$$;

revoke all on function public.delete_my_account() from public, anon, authenticated;
grant execute on function public.delete_my_account() to authenticated;

commit;
