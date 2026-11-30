-- 0007 — סקירת אבטחה: אסור לקרוא ישירות את daily_results (כולל עמודת answers),
-- אחרת אפשר להעתיק תשובות של חבר לפני ששיחקת. הגישה רק דרך daily_board / submit_daily (security definer).
drop policy if exists "daily_results: members read" on public.daily_results;
revoke all on public.daily_results from anon, authenticated;
