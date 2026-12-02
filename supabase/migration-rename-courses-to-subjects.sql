-- ============================================================================
-- Migration: rename courses → subjects (and tasks.course_id → tasks.subject_id)
-- Run AFTER all earlier migrations.
-- Idempotent — checks if already renamed before acting.
--
-- Why: the per-user "courses" table actually stores SUBJECTS (CS101, MATH202).
-- The word "course" is also used for the degree program (BSCS, BSIT) on
-- profiles. Renaming the per-user table to "subjects" removes the overload
-- so the ERD and manuscript are unambiguous.
-- ============================================================================

-- 1. Rename table courses → subjects (only if it still exists with the old name)
do $$
begin
  if exists (select 1 from information_schema.tables where table_schema = 'public' and table_name = 'courses') then
    alter table public.courses rename to subjects;
  end if;
end $$;

-- 2. Rename column tasks.course_id → tasks.subject_id (only if not already renamed)
do $$
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'tasks' and column_name = 'course_id'
  ) then
    alter table public.tasks rename column course_id to subject_id;
  end if;
end $$;

-- 3. Rename indexes for clarity
alter index if exists public.idx_courses_user rename to idx_subjects_user;
alter index if exists public.idx_tasks_course rename to idx_tasks_subject;

-- 4. Rename the touch_updated_at trigger on the renamed table for consistency
do $$
begin
  if exists (
    select 1 from pg_trigger t
    join pg_class c on c.oid = t.tgrelid
    where c.relname = 'subjects' and t.tgname = 'trg_courses_updated'
  ) then
    alter trigger trg_courses_updated on public.subjects rename to trg_subjects_updated;
  end if;
end $$;

-- 5. Rename RLS policies to match the new table name (cosmetic, policies still work either way)
do $$
begin
  if exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'subjects' and policyname = 'courses select'
  ) then
    alter policy "courses select" on public.subjects rename to "subjects select";
  end if;
  if exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'subjects' and policyname = 'courses write'
  ) then
    alter policy "courses write" on public.subjects rename to "subjects write";
  end if;
end $$;

-- ============================================================================
-- DONE.
-- Policies stay intact (they reference the table object, not the name).
-- ============================================================================
