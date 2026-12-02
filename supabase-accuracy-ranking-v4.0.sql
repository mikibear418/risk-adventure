-- 《潮痕月影：山海異聞錄》v4.0 排行榜排序遷移。
-- 須在 config.js 所指向的原正式 Supabase 專案 SQL Editor 執行。
-- 不新增欄位、不刪除現有資料，只更改將來 INSERT 時的前15名保留標準。
-- 正確度編碼在新的回合ID: acc0-/acc1-/acc2-/acc3-，完美結局為 perfect-acc3-。
-- 舊紀錄沒有正確度的視為「未知(-1)」；不得推定其正確度為100%。
-- 舊版曾被清理刪除的紀錄不會自動恢復。
begin;
create or replace function public.shanhai_trim_scores()
returns trigger language plpgsql security definer set search_path = pg_catalog as $fn$
begin
  delete from public.shanhai_scores as scores
  using (
    select run_id, row_number() over (
      partition by ending_type
      order by
        coalesce(substring(run_id from '^perfect-acc([0-3])-')::integer,
                 substring(run_id from '^acc([0-3])-')::integer, -1) desc,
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
