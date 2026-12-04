-- 《潮痕月影：山海異聞錄》排行榜重置：僅刪除台灣時間 2026/12/4 00:00 前的成績。
-- 注意：DELETE 是永久刪除。請確認正在 shanhai-rpg 正式專案 tbndfsjegnrignnigmmm。
-- 12/4 00:00 台灣時間 = 12/3 16:00 UTC。
-- 本腳本在同一交易中執行，保留 12/4 當天及以後全部紀錄。
BEGIN;
WITH deleted AS (
  DELETE FROM public.shanhai_scores
  WHERE created_at < TIMESTAMPTZ '2026-12-04 00:00:00+08'
  RETURNING ending_type
)
SELECT ending_type, count(*) AS removed_rows
FROM deleted
GROUP BY ending_type
ORDER BY ending_type;
COMMIT;

-- 執行後可另開新查詢驗證：
-- SELECT ending_type, count(*) AS remaining_rows,
--        min(created_at AT TIME ZONE 'Asia/Taipei') AS oldest_taipei_time
-- FROM public.shanhai_scores
-- GROUP BY ending_type
-- ORDER BY ending_type;
