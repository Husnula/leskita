-- 019_portal_payments: portal orang tua, pembayaran parsial, mode paket, kwitansi.
--
-- Menambah:
--   * teacher_settings: rekening pembayaran yang muncul di portal wali.
--   * student_subjects / class_members: mode bayar (ARREAR = les dulu baru bayar,
--     PREPAID = paket N pertemuan dibayar di awal) + jumlah pertemuan paket.
--   * fees: paid_amount + charge_mode (MONTHLY / SESSION / PACKAGE).
--     Paket memakai kolom `quantity` yang sudah ada sebagai kuota pertemuan.
--     Pertemuan yang memotong kuota ditandai di attendance.fee_id (sudah ada sejak 011).
--   * payments: riwayat pembayaran & konfirmasi wali (PENDING / APPROVED / REJECTED).
--     Satu baris = satu kwitansi. Jadi pembayaran parsial otomatis dapat kwitansi sendiri.
--   * bucket privat `payment-proofs` untuk bukti transfer.
--
-- Aman dijalankan berulang (idempotent) dan tidak menghapus data.

-- 1) Rekening pembayaran milik guru -------------------------------------------
alter table public.teacher_settings
  add column if not exists bank_name text,
  add column if not exists bank_account_number text,
  add column if not exists bank_account_name text,
  add column if not exists payment_whatsapp text;

-- 2) Mode bayar per pendaftaran mapel & per keanggotaan kelas ------------------
--    ARREAR  : tagihan terbit dari pertemuan yang sudah terjadi (default lama).
--    PREPAID : paket N pertemuan dibayar di awal, pertemuan memotong kuota.
alter table public.student_subjects
  add column if not exists billing_timing text not null default 'ARREAR',
  add column if not exists package_sessions integer not null default 8;

alter table public.class_members
  add column if not exists billing_timing text not null default 'ARREAR',
  add column if not exists package_sessions integer not null default 8;

do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'student_subjects_billing_timing_check') then
    alter table public.student_subjects
      add constraint student_subjects_billing_timing_check
      check (billing_timing in ('ARREAR', 'PREPAID'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'class_members_billing_timing_check') then
    alter table public.class_members
      add constraint class_members_billing_timing_check
      check (billing_timing in ('ARREAR', 'PREPAID'));
  end if;
end $$;

-- 3) Fees: nominal terbayar & jenis tagihan -----------------------------------
alter table public.fees
  add column if not exists paid_amount numeric not null default 0,
  add column if not exists charge_mode text not null default 'MONTHLY';

update public.fees set paid_amount = amount
where status = 'PAID' and paid_amount < amount;

-- Nomor kwitansi lama yang belum punya: turunkan dari id supaya unik & stabil.
update public.fees
set receipt_no = 'KW-' || to_char(coalesce(paid_at, created_at, now()), 'YYYYMMDD') || '-' ||
                 upper(substr(replace(id::text, '-', ''), 1, 6))
where status = 'PAID' and (receipt_no is null or btrim(receipt_no) = '');

-- 4) Payments: riwayat + konfirmasi wali --------------------------------------
create table if not exists public.payments (
  id uuid primary key default uuid_generate_v4(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  fee_id uuid not null references public.fees(id) on delete cascade,
  student_id uuid references public.students(id) on delete set null,
  amount numeric not null check (amount > 0),
  method text not null default 'TRANSFER',
  paid_at timestamptz not null default timezone('utc'::text, now()),
  note text,
  proof_path text,
  status text not null default 'PENDING' check (status in ('PENDING', 'APPROVED', 'REJECTED')),
  review_note text,
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  receipt_no text,
  created_at timestamptz default timezone('utc'::text, now()),
  updated_at timestamptz default timezone('utc'::text, now())
);

create index if not exists idx_payments_fee on public.payments(fee_id, created_at desc);
create index if not exists idx_payments_tenant_status on public.payments(tenant_id, status, created_at desc);
create unique index if not exists uq_payments_receipt_no
  on public.payments(receipt_no) where receipt_no is not null;
create unique index if not exists uq_fees_receipt_no
  on public.fees(receipt_no) where receipt_no is not null;

alter table public.payments enable row level security;

drop policy if exists "Teachers can view own payments" on public.payments;
create policy "Teachers can view own payments" on public.payments
  for select using (tenant_id = public.get_my_tenant_id() or public.is_admin());

drop policy if exists "Teachers can manage own payments" on public.payments;
create policy "Teachers can manage own payments" on public.payments
  for all using (tenant_id = public.get_my_tenant_id())
  with check (tenant_id = public.get_my_tenant_id());

-- Backfill kwitansi tagihan lunas lama ke riwayat pembayaran, supaya wali
-- langsung bisa mengunduh kwitansi tanpa menunggu pembayaran baru.
insert into public.payments (
  tenant_id, fee_id, student_id, amount, method, paid_at, status, receipt_no, note
)
select
  f.tenant_id,
  f.id,
  f.student_id,
  f.amount,
  'TRANSFER',
  coalesce(f.paid_at, f.created_at, now()),
  'APPROVED',
  f.receipt_no,
  f.payment_note
from public.fees f
where f.status = 'PAID'
  and f.amount > 0
  and f.receipt_no is not null
  and not exists (select 1 from public.payments p where p.fee_id = f.id);

-- 5) Bucket bukti transfer (privat, maks 5 MB) --------------------------------
do $$ begin
  insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values (
    'payment-proofs',
    'payment-proofs',
    false,
    5242880,
    array['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
  )
  on conflict (id) do update
    set public = false,
        file_size_limit = excluded.file_size_limit,
        allowed_mime_types = excluded.allowed_mime_types;
exception when others then
  raise notice 'Bucket payment-proofs belum dibuat: %', sqlerrm;
end $$;

do $$ begin
  drop policy if exists "Teachers read own payment proofs" on storage.objects;
  create policy "Teachers read own payment proofs" on storage.objects
    for select to authenticated
    using (
      bucket_id = 'payment-proofs'
      and (storage.foldername(name))[1] = public.get_my_tenant_id()::text
    );
exception when others then
  raise notice 'Policy storage payment-proofs dilewati: %', sqlerrm;
end $$;
