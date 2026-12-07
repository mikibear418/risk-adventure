-- 待執行：僅供 risk-adventure 正式專案 tbndfsjegnrignnigmmm。
-- 目前連接工具沒有該專案權限；未在任何遠端專案執行。
-- 在 Dashboard 確認網址 /project/tbndfsjegnrignnigmmm/sql 後才執行。
-- 新增獨立存檔表，不修改 shanhai_scores、Auth 設定或既有資料。
begin;
create table public.shanhai_saves (
 user_id uuid primary key references auth.users(id) on delete cascade,
 payload jsonb not null check (
   jsonb_typeof(payload) = 'object' and
   payload @> '{"version":1}'::jsonb and
   jsonb_typeof(payload->'state') = 'object' and
   octet_length(payload::text) <= 131072
 ),
 revision integer not null default 1 check (revision > 0),
 updated_at timestamptz not null default now()
);
alter table public.shanhai_saves enable row level security;
revoke all on public.shanhai_saves from public, anon, authenticated;
grant select, insert, update on public.shanhai_saves to authenticated;
create policy shanhai_save_read on public.shanhai_saves for select to authenticated
 using ((select auth.uid()) = user_id);
create policy shanhai_save_insert on public.shanhai_saves for insert to authenticated
 with check ((select auth.uid()) = user_id);
create policy shanhai_save_update on public.shanhai_saves for update to authenticated
 using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- SECURITY INVOKER 保留 RLS。版本條件與寫入在同一交易，舊裝置不會蓋掉新進度。
create function public.shanhai_save_progress(p_payload jsonb, p_expected_revision integer)
returns table(revision integer, updated_at timestamptz)
language plpgsql security invoker set search_path = '' as $$
declare affected integer;
begin
 if auth.uid() is null then raise exception 'Login required' using errcode = '42501'; end if;
 if p_expected_revision is null or p_expected_revision < 0 then
   raise exception 'Invalid revision' using errcode = '22023';
 end if;
 if p_expected_revision = 0 then
   return query insert into public.shanhai_saves as s (user_id,payload)
    values (auth.uid(),p_payload) on conflict (user_id) do nothing
    returning s.revision,s.updated_at;
 else
   return query update public.shanhai_saves as s
    set payload=p_payload, revision=s.revision+1, updated_at=now()
    where s.user_id=auth.uid() and s.revision=p_expected_revision
    returning s.revision,s.updated_at;
 end if;
 get diagnostics affected = row_count;
 if affected = 0 then raise exception 'Save conflict; load latest progress' using errcode = '40001'; end if;
end;
$$;
revoke all on function public.shanhai_save_progress(jsonb,integer) from public, anon;
grant execute on function public.shanhai_save_progress(jsonb,integer) to authenticated;
commit;

-- 唯讀驗證（應為 RLS=true、三個 owner 政策、anon=false、authenticated=true）。
select relname, relrowsecurity from pg_class where oid='public.shanhai_saves'::regclass;
select policyname, cmd, roles, qual, with_check from pg_policies
 where schemaname='public' and tablename='shanhai_saves';
select has_table_privilege('anon','public.shanhai_saves','SELECT') as anon_read,
 has_function_privilege('anon','public.shanhai_save_progress(jsonb,integer)','EXECUTE') as anon_write,
 has_function_privilege('authenticated','public.shanhai_save_progress(jsonb,integer)','EXECUTE') as authenticated_write;
