-- 018_portal_access_code: kode akses Portal Orang Tua, dibuat otomatis oleh sistem.
--
-- Guru tidak perlu mengumpulkan email wali: setiap siswa punya satu kode pendek
-- (contoh LK-8F3K2A) yang dibagikan lewat WhatsApp. Kode di-generate database
-- sebagai DEFAULT, jadi siswa lama (backfill di bawah) dan siswa baru sama-sama
-- langsung dapat kode tanpa langkah manual.
--
-- Huruf yang mudah tertukar (0/O, 1/I) tidak dipakai.

alter table public.students
  add column if not exists access_code text;

create or replace function public.generate_student_access_code()
returns text
language plpgsql
volatile
as $$
declare
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  candidate text;
  i integer;
begin
  loop
    candidate := 'LK-';
    for i in 1..6 loop
      candidate := candidate || substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1);
    end loop;
    exit when not exists (select 1 from public.students where access_code = candidate);
  end loop;
  return candidate;
end;
$$;

-- Backfill siswa lama.
update public.students
set access_code = public.generate_student_access_code()
where access_code is null or btrim(access_code) = '';

alter table public.students
  alter column access_code set default public.generate_student_access_code();

-- Unik global karena portal hanya menerima kode tanpa tahu workspace asalnya.
-- NULL tetap boleh (baris lama), tetapi semua baris sudah diisi di atas.
create unique index if not exists uq_students_access_code
  on public.students (access_code);

comment on column public.students.access_code is
  'Kode akses Portal Orang Tua (LK-XXXXXX). Dibuat otomatis oleh database.';
