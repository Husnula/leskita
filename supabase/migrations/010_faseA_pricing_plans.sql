-- 010_faseA_pricing_plans: katalog tarif les per tenant (Fase A).
--
-- Tujuan: guru tidak perlu mengetik ulang nominal setiap menambah siswa.
-- Tarif dipilih dari daftar; siswa tetap menyimpan snapshot nominalnya di students.fee_amount
-- supaya tagihan lama tidak berubah saat tarif diedit.

create table if not exists public.pricing_plans (
  id uuid primary key default uuid_generate_v4(),
  tenant_id uuid references public.tenants(id) not null,
  name text not null,
  -- MONTHLY: tagihan flat per bulan. PER_SESSION: dihitung per pertemuan (dipakai Fase C).
  billing_type text not null default 'MONTHLY' check (billing_type in ('MONTHLY', 'PER_SESSION')),
  amount numeric not null default 0 check (amount >= 0),
  -- Info & acuan untuk mode PER_SESSION (mis. 4 sesi/bulan). Boleh kosong.
  sessions_included integer check (sessions_included is null or sessions_included >= 1),
  applies_to text not null default 'ANY' check (applies_to in ('INDIVIDUAL', 'GROUP', 'ANY')),
  -- Khusus tarif grup: tiap anak bayar penuh, atau total dibagi rata antar anggota.
  group_billing text not null default 'PER_STUDENT' check (group_billing in ('PER_STUDENT', 'SPLIT_EQUAL')),
  is_active boolean not null default true,
  created_at timestamp with time zone default timezone('utc'::text, now()),
  updated_at timestamp with time zone default timezone('utc'::text, now())
);

create index if not exists idx_pricing_plans_tenant on public.pricing_plans(tenant_id, is_active);

alter table public.pricing_plans enable row level security;

drop policy if exists "Teachers can view own pricing plans" on public.pricing_plans;
create policy "Teachers can view own pricing plans" on public.pricing_plans
  for select using (tenant_id = get_my_tenant_id() or is_admin());

drop policy if exists "Teachers can manage own pricing plans" on public.pricing_plans;
create policy "Teachers can manage own pricing plans" on public.pricing_plans
  for all using (tenant_id = get_my_tenant_id())
  with check (tenant_id = get_my_tenant_id());

-- Siswa menunjuk katalog tarif; nominal & tipe tetap disalin ke students.fee_amount / fee_type
-- sebagai snapshot agar histori tagihan aman.
alter table public.students
  add column if not exists pricing_plan_id uuid references public.pricing_plans(id) on delete set null;
