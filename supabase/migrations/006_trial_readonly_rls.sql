-- 006_trial_readonly_rls: Enforce read-only mode at RLS level for SUSPENDED or expired TRIAL tenants

create or replace function is_tenant_active()
returns boolean
language sql
security definer
stable
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.tenants
    where id = get_my_tenant_id()
      and (
        status = 'ACTIVE'
        or (status = 'TRIAL' and (trial_end is null or trial_end >= now()))
      )
  );
$$;

-- Helper: replace broad FOR ALL policies with read-always + active-only write policies
drop policy if exists "Teachers can manage own tenant students" on students;
create policy "Teachers can insert own students when active" on students for insert with check (tenant_id = get_my_tenant_id() and is_tenant_active());
create policy "Teachers can update own students when active" on students for update using (tenant_id = get_my_tenant_id() and is_tenant_active()) with check (tenant_id = get_my_tenant_id() and is_tenant_active());
create policy "Teachers can delete own students when active" on students for delete using (tenant_id = get_my_tenant_id() and is_tenant_active());

drop policy if exists "Teachers can manage own classes" on classes;
create policy "Teachers can insert own classes when active" on classes for insert with check (tenant_id = get_my_tenant_id() and is_tenant_active());
create policy "Teachers can update own classes when active" on classes for update using (tenant_id = get_my_tenant_id() and is_tenant_active()) with check (tenant_id = get_my_tenant_id() and is_tenant_active());
create policy "Teachers can delete own classes when active" on classes for delete using (tenant_id = get_my_tenant_id() and is_tenant_active());

drop policy if exists "Teachers can manage own class_members" on class_members;
create policy "Teachers can insert own class_members when active" on class_members for insert with check (tenant_id = get_my_tenant_id() and is_tenant_active());
create policy "Teachers can update own class_members when active" on class_members for update using (tenant_id = get_my_tenant_id() and is_tenant_active()) with check (tenant_id = get_my_tenant_id() and is_tenant_active());
create policy "Teachers can delete own class_members when active" on class_members for delete using (tenant_id = get_my_tenant_id() and is_tenant_active());

drop policy if exists "Teachers can manage own sessions" on sessions;
create policy "Teachers can insert own sessions when active" on sessions for insert with check (tenant_id = get_my_tenant_id() and is_tenant_active());
create policy "Teachers can update own sessions when active" on sessions for update using (tenant_id = get_my_tenant_id() and is_tenant_active()) with check (tenant_id = get_my_tenant_id() and is_tenant_active());
create policy "Teachers can delete own sessions when active" on sessions for delete using (tenant_id = get_my_tenant_id() and is_tenant_active());

drop policy if exists "Teachers can manage own attendance" on attendance;
create policy "Teachers can insert own attendance when active" on attendance for insert with check (tenant_id = get_my_tenant_id() and is_tenant_active());
create policy "Teachers can update own attendance when active" on attendance for update using (tenant_id = get_my_tenant_id() and is_tenant_active()) with check (tenant_id = get_my_tenant_id() and is_tenant_active());
create policy "Teachers can delete own attendance when active" on attendance for delete using (tenant_id = get_my_tenant_id() and is_tenant_active());

drop policy if exists "Teachers can manage own reports" on reports;
create policy "Teachers can insert own reports when active" on reports for insert with check (tenant_id = get_my_tenant_id() and is_tenant_active());
create policy "Teachers can update own reports when active" on reports for update using (tenant_id = get_my_tenant_id() and is_tenant_active()) with check (tenant_id = get_my_tenant_id() and is_tenant_active());
create policy "Teachers can delete own reports when active" on reports for delete using (tenant_id = get_my_tenant_id() and is_tenant_active());

drop policy if exists "Teachers can manage own fees" on fees;
create policy "Teachers can insert own fees when active" on fees for insert with check (tenant_id = get_my_tenant_id() and is_tenant_active());
create policy "Teachers can update own fees when active" on fees for update using (tenant_id = get_my_tenant_id() and is_tenant_active()) with check (tenant_id = get_my_tenant_id() and is_tenant_active());
create policy "Teachers can delete own fees when active" on fees for delete using (tenant_id = get_my_tenant_id() and is_tenant_active());

drop policy if exists "Teachers can manage own settings" on teacher_settings;
create policy "Teachers can insert own settings when active" on teacher_settings for insert with check (tenant_id = get_my_tenant_id() and is_tenant_active());
create policy "Teachers can update own settings when active" on teacher_settings for update using (tenant_id = get_my_tenant_id() and is_tenant_active()) with check (tenant_id = get_my_tenant_id() and is_tenant_active());
create policy "Teachers can delete own settings when active" on teacher_settings for delete using (tenant_id = get_my_tenant_id() and is_tenant_active());

do $$
begin
  if to_regclass('public.schedule_rules') is not null then
    drop policy if exists "Teachers can manage own rules" on schedule_rules;
    create policy "Teachers can insert own rules when active" on schedule_rules for insert with check (tenant_id = get_my_tenant_id() and is_tenant_active());
    create policy "Teachers can update own rules when active" on schedule_rules for update using (tenant_id = get_my_tenant_id() and is_tenant_active()) with check (tenant_id = get_my_tenant_id() and is_tenant_active());
    create policy "Teachers can delete own rules when active" on schedule_rules for delete using (tenant_id = get_my_tenant_id() and is_tenant_active());
  end if;
end $$;
