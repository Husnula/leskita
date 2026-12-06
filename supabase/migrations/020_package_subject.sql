-- 020_package_subject: mapel pada tagihan paket.
--
-- Tagihan paket (charge_mode = 'PACKAGE') perlu tahu mapelnya supaya portal
-- bisa menampilkan sisa kuota per mapel dan absensi bisa memotong paket yang benar.
-- Tagihan bulanan / per sesi boleh null.

alter table public.fees
  add column if not exists subject text;

create index if not exists idx_fees_package_subject
  on public.fees(tenant_id, student_id, subject)
  where charge_mode = 'PACKAGE';
