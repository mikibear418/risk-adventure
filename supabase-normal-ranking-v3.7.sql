-- v3.7：普通結局先依線索達成率排序，再比較通關時間。
-- 請在「遊戲真正使用的」Supabase 專案 SQL Editor 執行一次。
-- 只有 shanhai_trim_scores() 排序策略變更；不清空既有成績。
-- 注意：舊版本已刪除的低排名資料無法藉此次遷移復原。
begin;
create or replace function public.shanhai_trim_scores()
returns trigger language plpgsql security definer set search_path = pg_catalog as $fn$
begin
  delete from public.shanhai_scores as scores using (
    select run_id, row_number() over (
      partition by ending_type
      order by
        case when ending_type = 'normal' then clues_collected end desc nulls last,
        clear_time_ms asc,
        created_at asc,
        run_id asc
    ) as rn
    from public.shanhai_scores
  ) as ranked where scores.run_id = ranked.run_id and ranked.rn > 15;
  return null;
end;
$fn$;
revoke all on function public.shanhai_trim_scores() from public, anon, authenticated;
commit;
