-- 012_faseD_family_billing: tagihan per keluarga/wali.
--
-- Setiap siswa bisa punya `family_id` (bisa null). Jika ada 2 siswa sama wali,
-- Auto-Generate akan membuat 1 invoice tunggal yang merujuk ke keduanya.
--
-- 1) Kolom family_id di students (null = siswa individu, nilai sama = keluarga).
alter table public.students
  add column if not exists family_id uuid references public.students(id) on delete set null;

create index if not exists idx_students_family on public.students(family_id) where family_id is not null;

-- 2) Tagihan bisa memiliki `family_aggregate_id`: kalau beberapa siswa 
--    di-invoice bersama, tagihan ini menempelkan ke id baru.
alter table public.fees
  add column if not exists family_aggregate_id uuid references public.fees(id) on delete cascade;

create index if not exists idx_fees_aggregate on public.fees(family_aggregate_id) where family_aggregate_id is not null;

-- 3) Satu fee bisa merujuk ke banyak student via tabel linking.
create table if not exists public.fee_student_link (
  fee_id uuid references public.fees(id) on delete cascade not null,
  student_id uuid references public.students(id) on delete cascade not null,
  amount numeric not null default 0, -- nominal yang dibayar ini siswa (bisa berbeda antar siswa dalam grup)
  discount_amount numeric not null default 0,
  PRIMARY KEY (fee_id, student_id)
);

-- 4) Membantu Auto-Generate: berapa siswa per keluarga yang belum lunas.
--    Index ini dipercepat query yang memfilter student_id yang aktif.
create index if not exists idx_fee_student_unpaid
  on public.fee_student_link(student_id);

-- 5) Kelompokkan student per family ketika generate tagihan bulanan.
--    Tidak ada DDL untuk fungsinya, tapi index di atas akan digunakan query di API.
