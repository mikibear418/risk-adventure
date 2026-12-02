-- v4.2：新增「失敗／中止」分榜；既有 good / normal 成績保留。
-- 此腳本只針對正式 shanhai-rpg Supabase 專案執行一次。
-- 假如已從舊版安裝，既有的 ending_type CHECK 必須更新，否則第三榜無法寫入。
begin;
alter table public.shanhai_scores
  drop constraint if exists shanhai_scores_ending_type_check;
alter table public.shanhai_scores
  add constraint shanhai_scores_ending_type_check
  check (ending_type in ('good','normal','failed'));
drop policy if exists shanhai_scores_add on public.shanhai_scores;
create policy shanhai_scores_add on public.shanhai_scores
for insert to anon,authenticated
with check (
  ending_type in ('good','normal','failed')
  and clear_time_ms between 1 and 86400000
  and clues_collected between 0 and 3
  and (ending_type <> 'good' or clues_collected = 3)
);
-- 沿用 v4.0 正確度、線索數優先排序；每個結果分榜各保留15名。
create or replace function public.shanhai_trim_scores()
returns trigger language plpgsql security definer set search_path = pg_catalog as $fn$
begin
  delete from public.shanhai_scores as scores
  using (
    select run_id, row_number() over (
      partition by ending_type
      order by
        coalesce(substring(run_id from '^perfect-acc([0-3])-')::integer,
                 substring(run_id from '^(?:bad-|stop-)?acc([0-3])-')::integer, -1) desc,
        clues_collected desc,
        clear_time_ms asc,
        created_at asc,
        run_id asc
    ) as rn
    from public.shanhai_scores
  ) as ranked
  where scores.run_id = ranked.run_id and ranked.rn > 15;
  return null;
end;
$fn$;
revoke all on function public.shanhai_trim_scores() from public, anon, authenticated;
commit;
-- 驗證（不修改資料）：
-- select pg_get_functiondef('public.shanhai_trim_scores()'::regprocedure);
