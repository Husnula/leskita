-- 011_faseC_billing: potongan per siswa, prorate bulan pertama, jejak absensi tertagih.
--
-- Jalankan di Supabase -> SQL Editor.
-- Tanpa migrasi ini aplikasi tetap jalan:
--   * potongan siswa & prorate diabaikan (kolom belum ada)
--   * tagihan per sesi dinonaktifkan, Auto-Generate hanya membuat tagihan bulanan

-- 1) Potongan tetap (Rp) per tagihan untuk siswa tertentu (kakak-adik, beasiswa, dll).
alter table public.students
  add column if not exists discount_amount numeric not null default 0;

-- 2) Kebijakan guru: prorate bulan pertama untuk siswa yang mulai di tengah bulan.
alter table public.teacher_settings
  add column if not exists prorate_first_month boolean not null default false;

-- 3) Penanda absensi mana yang sudah masuk tagihan. Ini yang membuat
--    Auto-Generate aman dijalankan berkali-kali: baris yang sudah ditagih
--    tidak dihitung lagi, dan tagihan yang sudah lunas tidak pernah berubah.
alter table public.attendance
  add column if not exists fee_id uuid references public.fees(id) on delete set null;

create index if not exists idx_attendance_fee on public.attendance(fee_id);
create index if not exists idx_attendance_unbilled
  on public.attendance(tenant_id, student_id)
  where fee_id is null;
