-- 032 · Phase 4 of "tracking is the admin of this site": close what no longer needs to be open.
-- Date: 2026-11-10. STATUS: RUN on 2026-11-10 after the owner said "Chạy SQL đóng chính sách" (Success; afterwards the anon role reads 0 rows from the closed tables). Run in the Supabase SQL editor of THIS site's project.
-- Safe to run twice (drop ... if exists).
--
-- Why: the public site now reads and writes the database only from its own server with the service key (that key bypasses RLS),
-- and the admin screens that read from the browser are gone (tracking is the admin). So no browser needs an "anyone" or
-- "any signed-in account" policy any more, and several of them exposed personal data to anyone holding the public anon key:
--   * blog_views_log: every anonymous visitor's address, browser and referrer (policy "user_id IS NULL")
--   * blog_comments: the e-mail address of every commenter (public read of approved comments, any signed-in account could read/edit/delete)
--   * contacts: anyone could insert rows (spam into the backup copy of the requests for advice)
--   * likes: anyone could delete the likes that have no user
--   * attendance_proofs: a PUBLIC bucket of staff photos
-- Tables that only the old staff attendance app used (attendance_logs, trips, driver_locations, location_waypoints, leave_requests,
-- admin_devices, user_roles) are left as they are; they are empty and the app's fate is a separate decision.
-- The "Allow read contacts" hole was already closed on 2026-11-10 (admin-only select).

-- 1. staff photos: no public address, no read or upload for any signed-in account (admins may still delete)
update storage.buckets set public = false where id = 'attendance_proofs';
drop policy if exists "Authenticated users can read attendance proofs" on storage.objects;
drop policy if exists "Users can upload their own attendance proofs" on storage.objects;

-- 2. visitors' addresses and browsers
drop policy if exists "Users can read own view logs" on public.blog_views_log;

-- 3. comments (the comment feature is gone from the site)
drop policy if exists "Public can read approved comments" on public.blog_comments;
drop policy if exists "Authenticated users can read all comments" on public.blog_comments;
drop policy if exists "Authenticated users can delete comments" on public.blog_comments;
drop policy if exists "Authenticated users can update comments" on public.blog_comments;

-- 4. likes
drop policy if exists "Users can delete own likes" on public.blog_likes;
drop policy if exists "Anyone can read blog likes" on public.blog_likes;
drop policy if exists "Users can delete own comment likes" on public.comment_likes;
drop policy if exists "Anyone can read comment likes" on public.comment_likes;

-- 5. requests for advice: the form saves through the server; nobody needs to insert from a browser
drop policy if exists "Allow public insert contacts" on public.contacts;

-- 6. destruction lookup moved to tracking
drop policy if exists "Allow public read access for tracking" on public.destruction_tracking;
drop policy if exists "Allow full access for authenticated admins" on public.destruction_tracking;

-- 7. old counters nobody uses
drop policy if exists "Enable insert for anon users only" on public."view";
drop policy if exists "Allow authenticated users to select from view based on slug" on public."view";
drop policy if exists "Enable read access for all users" on public."view";
drop policy if exists "Enable update for non users " on public."view";
drop policy if exists "Allow public insert post_analytics" on public.post_analytics;
drop policy if exists "Allow public read post_analytics" on public.post_analytics;
drop policy if exists "Allow public update post_analytics" on public.post_analytics;

-- 8. the admin screens that used these are gone
drop policy if exists "Allow read update for authenticated admins" on public.admin_notifications;
drop policy if exists "Admins can manage company_settings" on public.company_settings;
drop policy if exists "Authenticated users can read company_settings" on public.company_settings;

-- ROLLBACK (re-creates exactly what was dropped; run only the parts you need)
-- update storage.buckets set public = true where id = 'attendance_proofs';
-- create policy "Authenticated users can read attendance proofs" on storage.objects for select to authenticated using (bucket_id = 'attendance_proofs');
-- create policy "Users can upload their own attendance proofs" on storage.objects for insert to authenticated with check (bucket_id = 'attendance_proofs');
-- create policy "Users can read own view logs" on public.blog_views_log for select using ((auth.uid() = user_id) or (user_id is null));
-- create policy "Public can read approved comments" on public.blog_comments for select using ((is_approved = true) or (auth.uid() = user_id));
-- create policy "Authenticated users can read all comments" on public.blog_comments for select using (auth.uid() is not null);
-- create policy "Authenticated users can delete comments" on public.blog_comments for delete using (auth.uid() is not null);
-- create policy "Authenticated users can update comments" on public.blog_comments for update using (auth.uid() is not null) with check (auth.uid() is not null);
-- create policy "Users can delete own likes" on public.blog_likes for delete using ((auth.uid() = user_id) or (user_id is null));
-- create policy "Anyone can read blog likes" on public.blog_likes for select using (true);
-- create policy "Users can delete own comment likes" on public.comment_likes for delete using ((auth.uid() = user_id) or (user_id is null));
-- create policy "Anyone can read comment likes" on public.comment_likes for select using (true);
-- create policy "Allow public insert contacts" on public.contacts for insert with check (true);
-- create policy "Allow public read access for tracking" on public.destruction_tracking for select using (true);
-- create policy "Allow full access for authenticated admins" on public.destruction_tracking for all using (auth.role() = 'authenticated');
-- create policy "Enable insert for anon users only" on public."view" for insert to anon with check (true);
-- create policy "Allow authenticated users to select from view based on slug" on public."view" for select to authenticated using ((select auth.uid()) is not null);
-- create policy "Enable read access for all users" on public."view" for select to anon using (true);
-- create policy "Enable update for non users " on public."view" for update to anon using (true) with check (true);
-- create policy "Allow public insert post_analytics" on public.post_analytics for insert with check (true);
-- create policy "Allow public read post_analytics" on public.post_analytics for select using (true);
-- create policy "Allow public update post_analytics" on public.post_analytics for update using (true);
-- create policy "Allow read update for authenticated admins" on public.admin_notifications for all using (auth.role() = 'authenticated');
-- create policy "Admins can manage company_settings" on public.company_settings for all using (auth.uid() is not null);
-- create policy "Authenticated users can read company_settings" on public.company_settings for select using (auth.uid() is not null);
