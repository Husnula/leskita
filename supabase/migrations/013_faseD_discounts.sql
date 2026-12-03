-- 013_faseD_discounts: diskon promo & cuti, 1 kali/tahun.
--
-- Diskon bisa diberikan admin di menu Settings → Pembayaran → Tambah Diskon.
-- Setiap diskon punya masa berlaku (start/end), hanya bisa dipakai sekali per siswa/tahun.
--
-- 1) Tabel diskon (standalon, bisa dipakai berulang untuk siswa berbeda).
create table if not exists public.discounts (
  id uuid primary key default uuid_generate_v4(),
  name text not null, -- mis. "Potongan Cuti 1 Bulan", "Promo Pulang Natal"
  amount numeric not null default 0 check (amount > 0),
  -- Bisa berupa nominal Rp atau persentase (0-100). 0 berarti masih dimaksudkan.
  type text not null check (type in ('Rp', 'Persen')),
  description text,
  -- Masa berlaku: kalau null berarti "selamanya" / bisa dipakai berulang.
  start_date date,
  end_date date,
  is_active boolean not null default true,
  created_at timestamp with time zone default timezone('utc'::text, now()),
  updated_at timestamp with time zone default timezone('utc'::text, now())
);

create index if not exists idx_discounts_active on public.discounts(is_active, start_date, end_date);

-- 2) Tabel penghubung: siswa yang sudah pakai diskon ini di tahun pelajaran ini.
create table if not exists public.student_discounts (
  id uuid primary key default uuid_generate_v4(),
  student_id uuid references public.students(id) on delete cascade not null,
  discount_id uuid references public.discounts(id) on delete cascade not null,
  used_at timestamp with time zone default timezone('utc'::text, now())
);

-- agar diskon yang sama tidak dipakai 2 kali di tahun yang sama (UTC agar immutable di index):
create unique index if not exists uq_student_discounts_per_year
  on public.student_discounts (student_id, discount_id, extract(year from (used_at at time zone 'UTC')));

create index if not exists idx_student_discounts_student on public.student_discounts(student_id);
create index if not exists idx_student_discounts_discount on public.student_discounts(discount_id);

-- 3) Kolom di fees: catatan diskon yang sudah diterapkan (opsional, untuk tracking).
--    Kalau perlu, bisa ditambah di sini, tapi Fase D cukupkan student_discounts diatas.
