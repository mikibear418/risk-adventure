-- 待執行：僅限 config.js 指向的 tbndfsjegnrignnigmmm 正式專案。
-- 無此專案管理權限，未在遠端執行；與已停用的雲端進度存檔無關。
-- 前端已立即去重；本更新讓資料庫每分榜也保留15個不同暱稱。
-- 執行本更新會刪除各分榜中同暱稱較差的舊成績，以及第15名以後紀錄。
-- 不改 RLS、不新增公開刪除權、不碰 shanhai_saves 或 Auth。
begin;
lock table public.shanhai_scores in share row exclusive mode;
create or replace function public.shanhai_trim_scores()
returns trigger language plpgsql security definer set search_path=pg_catalog as $fn$
begin
 perform pg_catalog.pg_advisory_xact_lock(41730015);
 delete from public.shanhai_scores s using (
  select run_id, row_number() over (
   partition by ending_type, btrim(player_name,E' \t\r\n')
   order by
    coalesce(substring(run_id from '^(?:perfect-(?:v46-)?|bad-|stop-)?acc([0-3])-')::integer,-1) desc,
    clues_collected desc,
    case when ending_type='good' and (run_id like 'perfect-v46-%' or run_id ~ '^perfect-acc[0-3]-v46-') then 2
         when ending_type='good' and run_id like 'perfect-%' then 1 else 0 end desc,
    clear_time_ms asc, created_at asc, run_id collate "C" asc
  ) as rn from public.shanhai_scores
 ) ranked where s.run_id=ranked.run_id and ranked.rn>1;
 delete from public.shanhai_scores s using (
  select run_id, row_number() over (
   partition by ending_type
   order by
    coalesce(substring(run_id from '^(?:perfect-(?:v46-)?|bad-|stop-)?acc([0-3])-')::integer,-1) desc,
    clues_collected desc,
    case when ending_type='good' and (run_id like 'perfect-v46-%' or run_id ~ '^perfect-acc[0-3]-v46-') then 2
         when ending_type='good' and run_id like 'perfect-%' then 1 else 0 end desc,
    clear_time_ms asc, created_at asc, run_id collate "C" asc
  ) as rn from public.shanhai_scores
 ) ranked where s.run_id=ranked.run_id and ranked.rn>15;
 return null;
end;
$fn$;
revoke all on function public.shanhai_trim_scores() from public,anon,authenticated;
-- 觸發一次既有的 AFTER INSERT statement trigger；不新增任何成績。
insert into public.shanhai_scores select * from public.shanhai_scores where false;
commit;
-- 唯讀驗證：應無重複列，各分榜最多15列。
select ending_type,btrim(player_name,E' \t\r\n'),count(*) from public.shanhai_scores
 group by ending_type,btrim(player_name,E' \t\r\n') having count(*)>1;
select ending_type,count(*) from public.shanhai_scores group by ending_type;
