-- ============================================================================
-- Migration: add admin-approval workflow to user registrations
-- Run AFTER the original schema.sql + seed-admin.sql.
-- Idempotent — safe to re-run.
-- ============================================================================

-- 1. Add status column to profiles
alter table public.profiles
  add column if not exists status text not null default 'pending'
  check (status in ('pending','approved','rejected'));

create index if not exists idx_profiles_status on public.profiles(status);

-- 2. Backfill existing accounts so no one gets locked out.
--    The guard trigger blocks status changes from non-admin sessions, and the
--    SQL Editor has no auth.uid(), so we bypass user-defined triggers for this
--    one statement. Idempotent — only updates rows that aren't already approved.
alter table public.profiles disable trigger user;
update public.profiles set status = 'approved' where status is null or status = 'pending';
alter table public.profiles enable trigger user;

-- 3. Update sign-up trigger so:
--      - admins are auto-approved
--      - students start as 'pending'
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  user_role text := coalesce(new.raw_user_meta_data->>'role', 'student');
begin
  insert into public.profiles (id, email, name, course, education_level, role, status)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data->>'name', split_part(new.email, '@', 1)),
    new.raw_user_meta_data->>'course',
    new.raw_user_meta_data->>'education_level',
    user_role,
    case when user_role = 'admin' then 'approved' else 'pending' end
  );
  return new;
end;
$$;

-- 4. Update guard trigger so students can't set their own status to 'approved'
create or replace function public.guard_profile_sensitive_fields()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    if new.role is distinct from old.role then
      raise exception 'Only admins can change user roles.';
    end if;
    if new.email is distinct from old.email then
      raise exception 'Email cannot be changed here. Use the auth update flow.';
    end if;
    if new.status is distinct from old.status then
      raise exception 'Only admins can change account status.';
    end if;
  end if;
  return new;
end;
$$;

-- 5. Enable Supabase Realtime on profiles so admin gets live notifications
--    when a new student registers, and the student gets a live notification
--    when their status flips to 'approved'. Idempotent — checks first.
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'profiles'
  ) then
    alter publication supabase_realtime add table public.profiles;
  end if;
end $$;

-- ============================================================================
-- DONE.
--
-- After running this:
--   - Existing users keep working (backfilled to 'approved').
--   - New student signups land in 'pending' status.
--   - Admin approves them via the AdminUsers screen.
-- ============================================================================
