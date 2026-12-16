-- B116 GĐ2 bổ sung: khung giờ vào ca theo ca được gán.
-- When a person with an assigned shift plan starts a shift, the server keeps a copy of that plan on the shift row
-- (startMinute, endMinute, breakStartMinute, breakEndMinute, lateGraceMinutes). The start window, auto close, lunch pause
-- and GPS hours of that shift follow the copy, so editing the plan later never changes a shift already running.
-- Additive only: one nullable column, no default value written into old rows. NULL means the fixed day as before
-- (start 07:30-08:15, auto close 17:30).
ALTER TABLE "Attendance" ADD COLUMN IF NOT EXISTS "shiftPlan" JSONB;
