-- 007_subscription_management: Add subscription_end, teacher_phone, extra_students, admin_note to tenants

alter table tenants
  add column if not exists subscription_end timestamp with time zone,
  add column if not exists teacher_phone text,
  add column if not exists extra_students integer not null default 0,
  add column if not exists admin_note text;

create index if not exists idx_tenants_subscription_end
  on tenants(subscription_end)
  where status = 'ACTIVE';

-- Update is_tenant_active() to also check subscription_end for ACTIVE tenants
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
        (status = 'ACTIVE' and (subscription_end is null or subscription_end >= now()))
        or (status = 'TRIAL' and (trial_end is null or trial_end >= now()))
      )
  );
$$;
