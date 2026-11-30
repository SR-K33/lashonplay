-- emit_event היא פונקציה פנימית (נקראת רק מתוך פונקציות security definer).
-- ב-Postgres פונקציה חדשה מקבלת EXECUTE ל-PUBLIC — יש לשלול גם ממנו, אחרת אפשר לזייף אירועים בפיד.
revoke execute on function public.emit_event(uuid, text, jsonb, uuid) from public, anon, authenticated;
