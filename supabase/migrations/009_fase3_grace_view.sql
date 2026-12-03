-- 009_fase3_grace_view: masa tenggang 3 hari + view pemakaian tenant.
--
-- Jalankan di Supabase -> SQL Editor. Tanpa migrasi ini:
--   * UI sudah menampilkan masa tenggang, tetapi RLS masih mengunci tepat di tanggal berakhir.
--   * Panel "Langganan & Kuota" di Admin Overview menampilkan pesan migrasi belum dijalankan.

-- 1) Masa tenggang: akses tulis tetap penuh selama 3 hari setelah tanggal berakhir.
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
        (status = 'ACTIVE' and (subscription_end is null or subscription_end >= now() - interval '3 days'))
        or (status = 'TRIAL' and (trial_end is null or trial_end >= now() - interval '3 days'))
      )
  );
$$;

-- 2) View pemakaian kuota per tenant. Satu sumber angka untuk admin & guru.
--    security_invoker = true wajib: tanpa itu view berjalan sebagai owner dan menembus RLS.
create or replace view public.v_tenant_usage
with (security_invoker = true) as
with base as (
  select
    t.id as tenant_id,
    t.workspace_name,
    t.status,
    p.name as plan_name,
    coalesce(p.student_limit, 5) as plan_limit,
    coalesce(t.extra_students, 0) as extra_students,
    case
      when t.status = 'TRIAL' then t.trial_end
      else coalesce(t.subscription_end, t.trial_end)
    end as end_date
  from public.tenants t
  left join public.plans p on p.id = t.plan_id
)
select
  b.tenant_id,
  b.workspace_name,
  b.status,
  b.plan_name,
  b.plan_limit,
  b.extra_students,
  b.plan_limit + b.extra_students as quota_limit,
  coalesce(u.used, 0)::integer as students_used,
  greatest(b.plan_limit + b.extra_students - coalesce(u.used, 0), 0)::integer as quota_remaining,
  b.end_date,
  case
    when b.end_date is null then null
    else ceil(extract(epoch from (b.end_date - now())) / 86400)::integer
  end as days_left
from base b
left join lateral (
  select count(*)::integer as used
  from public.students s
  where s.tenant_id = b.tenant_id
) u on true;

grant select on public.v_tenant_usage to authenticated;
