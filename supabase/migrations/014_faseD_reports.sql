-- 014_faseD_reports: laporan pemasukan bulanan.
--
-- View untuk menghitung total pemasukan per bulan per tenant.
-- Dipakai di halaman Admin → Laporan.

create or replace view public.v_monthly_revenue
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
  -- Total tagihan yang SUDAH PAID per periode.
  -- Gunakan calculation_status = 'FINAL' dan status = 'PAID'
  sum(case when f.status = 'PAID' and f.calculation_status = 'FINAL' then f.amount else 0 end) as total_paid,
  sum(case when f.status = 'PAID' and f.calculation_status = 'FINAL' then f.quantity * f.unit_amount else 0 end) as total_charged,
  -- Tagihan masih belum lunas.
  sum(case when f.status != 'PAID' then f.amount else 0 end) as total_outstanding,
  count(f.id) filter (where f.status != 'PAID') as unpaid_count,
  -- Per-plan breakdown.
  count(f.id) filter (where f.status = 'PAID' and f.calculation_status = 'FINAL') as paid_count
from base b
left join public.fees f on f.tenant_id = b.tenant_id
group by b.tenant_id, b.workspace_name, b.status, b.plan_name, b.plan_limit, b.extra_students;

grant select on public.v_monthly_revenue to authenticated;

-- 2) Helper function: total pemasukan bulan ini per tenant.
create or replace function public.get_monthly_revenue(
  p_tenant_id uuid,
  p_period text -- format 'YYYY-MM'
) returns numeric
language sql stable
set search_path = public
as $$
  select coalesce(sum(amount), 0)
  from public.fees
  where tenant_id = p_tenant_id
    and period = p_period
    and status = 'PAID'
    and calculation_status = 'FINAL';
$$;

grant execute on function public.get_monthly_revenue(uuid, text) to authenticated;
