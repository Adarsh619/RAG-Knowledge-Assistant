-- Run once in the Supabase SQL Editor after the earlier migrations.
-- Books up to 500 pages: "Process for AI" now embeds ~150 passages per request and
-- stages them here, so no single Vercel request comes near its 300-second limit.
begin;

-- 1. Wider limits (500 pages, 1.5 million characters, 2,000 passages per PDF).
alter table public.documents drop constraint documents_page_count_check;
alter table public.documents add constraint documents_page_count_check check (page_count between 1 and 500);
alter table public.documents drop constraint documents_extracted_characters_check;
alter table public.documents add constraint documents_extracted_characters_check check (extracted_characters between 1 and 1500000);
alter table public.documents drop constraint documents_source_characters_check;
alter table public.documents add constraint documents_source_characters_check check (source_characters between 1 and 1500200);
alter table public.documents drop constraint documents_chunk_count_check;
alter table public.documents add constraint documents_chunk_count_check check (chunk_count between 0 and 2000);
alter table public.document_chunks drop constraint document_chunks_chunk_index_check;
alter table public.document_chunks add constraint document_chunks_chunk_index_check check (chunk_index between 0 and 1999);

-- 2. Staging: passages embedded so far for a document that is still processing.
-- Never searched; replaced into document_chunks only when every passage is present.
create table public.document_chunk_staging (
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  storage_name text not null,
  file_size bigint not null,
  total_chunks integer not null check (total_chunks between 1 and 2000),
  chunk_index integer not null check (chunk_index between 0 and 1999),
  content text not null check (char_length(btrim(content)) > 0),
  character_count integer not null,
  page_numbers integer[] not null,
  start_offset integer not null,
  end_offset integer not null,
  overlap_with_previous integer not null,
  forced_word_split boolean not null,
  token_count integer not null,
  embedding extensions.vector(384) not null,
  created_at timestamptz not null default now(),
  primary key (owner_id, storage_name, chunk_index)
);
alter table public.document_chunk_staging enable row level security;
create policy staging_own on public.document_chunk_staging for all to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
revoke all on public.document_chunk_staging from public, anon, authenticated;
grant select, insert, update, delete on public.document_chunk_staging to authenticated;

-- Adds one batch. If the PDF changed (different size or passage count), earlier
-- staged passages are discarded first. Re-sending a batch is harmless (upsert).
create function public.stage_document_chunks(
  p_storage_name text, p_file_size bigint, p_total integer, p_chunks jsonb
) returns integer
language plpgsql security invoker set search_path = '' as $function$
declare
  v_owner uuid := auth.uid();
  v_count integer;
begin
  if v_owner is null then raise exception using errcode = '42501', message = 'Authentication required'; end if;
  if jsonb_typeof(p_chunks) is distinct from 'array' or jsonb_array_length(p_chunks) not between 1 and 250 then
    raise exception using errcode = '22023', message = 'Invalid batch';
  end if;
  delete from public.document_chunk_staging
  where owner_id = v_owner and storage_name = p_storage_name
    and (file_size <> p_file_size or total_chunks <> p_total);
  insert into public.document_chunk_staging (owner_id, storage_name, file_size, total_chunks, chunk_index,
    content, character_count, page_numbers, start_offset, end_offset, overlap_with_previous,
    forced_word_split, token_count, embedding)
  select v_owner, p_storage_name, p_file_size, p_total, c.chunk_index, c.content, c.character_count,
    c.page_numbers, c.start_offset, c.end_offset, c.overlap_with_previous, c.forced_word_split,
    c.token_count, c.embedding::extensions.vector(384)
  from jsonb_to_recordset(p_chunks) as c(chunk_index integer, content text, character_count integer,
    page_numbers integer[], start_offset integer, end_offset integer,
    overlap_with_previous integer, forced_word_split boolean, token_count integer, embedding text)
  on conflict (owner_id, storage_name, chunk_index) do update set
    content = excluded.content, character_count = excluded.character_count,
    page_numbers = excluded.page_numbers, start_offset = excluded.start_offset,
    end_offset = excluded.end_offset, overlap_with_previous = excluded.overlap_with_previous,
    forced_word_split = excluded.forced_word_split, token_count = excluded.token_count,
    embedding = excluded.embedding;
  select count(*) into v_count from public.document_chunk_staging
  where owner_id = v_owner and storage_name = p_storage_name;
  return v_count;
end;
$function$;

-- Same checks as persist_document_ingestion, but the passages come from staging.
create function public.finish_document_ingestion(
  p_storage_name text, p_file_size bigint, p_page_count integer,
  p_extracted_characters integer, p_source_characters integer,
  p_embedding_model text, p_embedding_revision text, p_embedding_dimension integer,
  p_total integer, p_reingest boolean default false
) returns setof public.documents
language plpgsql security invoker set search_path = '' as $function$
declare
  v_owner uuid := auth.uid();
  v_document uuid;
  v_path text := v_owner::text || '/' || p_storage_name;
  v_filename text;
  v_size bigint;
begin
  if v_owner is null then raise exception using errcode = '42501', message = 'Authentication required'; end if;
  if (select count(*) <> p_total or min(chunk_index) <> 0 or max(chunk_index) <> p_total - 1
      or bool_or(file_size <> p_file_size or total_chunks <> p_total or end_offset > p_source_characters)
      or bool_or(exists (select 1 from unnest(page_numbers) p where p > p_page_count))
      from public.document_chunk_staging where owner_id = v_owner and storage_name = p_storage_name) then
    raise exception using errcode = '22023', message = 'Not every passage is staged';
  end if;

  insert into public.documents as d (owner_id, storage_name, storage_path, original_filename,
    file_size, ingestion_status, page_count, extracted_characters, source_characters,
    chunk_count, embedding_model, embedding_revision, embedding_dimension, processed_at)
  values (v_owner, p_storage_name, v_path, substr(p_storage_name, 39), p_file_size,
    'ready', p_page_count, p_extracted_characters, p_source_characters, p_total,
    p_embedding_model, p_embedding_revision, p_embedding_dimension, clock_timestamp())
  on conflict (owner_id, storage_name) do update set
    page_count = excluded.page_count, extracted_characters = excluded.extracted_characters,
    source_characters = excluded.source_characters, chunk_count = excluded.chunk_count,
    embedding_model = excluded.embedding_model, embedding_revision = excluded.embedding_revision,
    embedding_dimension = excluded.embedding_dimension, processed_at = excluded.processed_at
  where p_reingest and d.owner_id = v_owner and d.ingestion_status = 'ready'
  returning id into v_document;
  if v_document is null then
    raise exception using errcode = 'P0001', message = 'Already ingested or deletion pending';
  end if;

  select left(coalesce(nullif(s.user_metadata->>'original_filename', ''), substr(p_storage_name, 39)), 255),
    (s.metadata->>'size')::bigint into v_filename, v_size
  from storage.objects s where s.bucket_id = 'documents' and s.name = v_path and s.owner_id = v_owner::text;
  if not found or v_size is distinct from p_file_size then
    raise exception using errcode = 'P0002', message = 'The owned PDF is unavailable or changed';
  end if;
  update public.documents set original_filename = v_filename where id = v_document and owner_id = v_owner;
  delete from public.document_chunks where document_id = v_document;
  insert into public.document_chunks (document_id, chunk_index, content, character_count,
    page_numbers, start_offset, end_offset, overlap_with_previous, forced_word_split, token_count, embedding)
  select v_document, s.chunk_index, s.content, s.character_count, s.page_numbers, s.start_offset,
    s.end_offset, s.overlap_with_previous, s.forced_word_split, s.token_count, s.embedding
  from public.document_chunk_staging s where s.owner_id = v_owner and s.storage_name = p_storage_name;
  delete from public.document_chunk_staging where owner_id = v_owner and storage_name = p_storage_name;
  return query select * from public.documents where id = v_document and owner_id = v_owner;
end;
$function$;

revoke all on function public.stage_document_chunks(text, bigint, integer, jsonb),
  public.finish_document_ingestion(text, bigint, integer, integer, integer, text, text, integer, integer, boolean)
  from public, anon, authenticated;
grant execute on function public.stage_document_chunks(text, bigint, integer, jsonb),
  public.finish_document_ingestion(text, bigint, integer, integer, integer, text, text, integer, integer, boolean)
  to authenticated;

commit;
