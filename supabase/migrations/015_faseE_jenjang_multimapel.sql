-- 015_faseE_jenjang_multimapel: jenjang terstruktur + satu siswa banyak mapel.
--
-- Perubahan bersifat additive:
--   * students.education_level (TK/SD/SMP/SMA/UMUM) — grade tetap menyimpan label kelas.
--   * students.subject TETAP ADA dan diisi mapel utama (enrollment pertama) agar
--     portal ortu, tagihan lama, dan laporan tidak langsung rusak.
--   * student_subjects = pendaftaran mapel privat milik siswa. Mapel kelas grup tetap
--     dibaca dari classes.subject lewat class_members.

alter table public.students
  add column if not exists education_level text;

do $$ begin
  if not exists (
    select 1 from pg_constraint where conname = 'students_education_level_check'
  ) then
    alter table public.students
      add constraint students_education_level_check
      check (education_level is null or education_level in ('TK', 'SD', 'SMP', 'SMA', 'UMUM'));
  end if;
end $$;

create index if not exists idx_students_level
  on public.students(tenant_id, education_level);

create table if not exists public.student_subjects (
  id uuid primary key default uuid_generate_v4(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  subject text not null,
  pricing_plan_id uuid references public.pricing_plans(id) on delete set null,
  fee_type text not null default 'MONTHLY'
    check (fee_type in ('MONTHLY', 'PER_SESSION')),
  fee_amount numeric not null default 0 check (fee_amount >= 0),
  status text not null default 'ACTIVE'
    check (status in ('ACTIVE', 'INACTIVE')),
  created_at timestamptz default timezone('utc'::text, now()),
  updated_at timestamptz default timezone('utc'::text, now())
);

-- Mapel sama tidak boleh dobel per siswa (case & spasi diabaikan).
create unique index if not exists uq_student_subjects
  on public.student_subjects(student_id, lower(btrim(subject)));
create index if not exists idx_student_subjects_tenant
  on public.student_subjects(tenant_id, status);
create index if not exists idx_student_subjects_student
  on public.student_subjects(student_id);

alter table public.student_subjects enable row level security;

drop policy if exists "Teachers can view own student subjects" on public.student_subjects;
create policy "Teachers can view own student subjects" on public.student_subjects
  for select using (tenant_id = get_my_tenant_id() or is_admin());

drop policy if exists "Teachers can manage own student subjects" on public.student_subjects;
create policy "Teachers can manage own student subjects" on public.student_subjects
  for all using (tenant_id = get_my_tenant_id())
  with check (tenant_id = get_my_tenant_id());

-- Backfill mapel lama -> enrollment pertama. Idempoten (unique index).
insert into public.student_subjects (tenant_id, student_id, subject, pricing_plan_id, fee_type, fee_amount)
select
  s.tenant_id,
  s.id,
  btrim(s.subject),
  s.pricing_plan_id,
  case when s.fee_type = 'PER_SESSION' then 'PER_SESSION' else 'MONTHLY' end,
  greatest(coalesce(s.fee_amount, 0), 0)
from public.students s
where s.subject is not null
  and btrim(s.subject) <> ''
on conflict do nothing;

-- Backfill jenjang dari teks bebas. grade TIDAK diubah supaya data lama tidak hilang;
-- form baru akan menormalkannya saat guru mengedit.
update public.students
set education_level = case
  when grade ~* '(^|[^a-z])tk([^a-z]|$)' then 'TK'
  when grade ~* '(^|[^a-z])(smp|mts)([^a-z]|$)' then 'SMP'
  when grade ~* '(^|[^a-z])(sma|smk|ma)([^a-z]|$)' then 'SMA'
  when grade ~* '(^|[^a-z])sd([^a-z]|$)' then 'SD'
  when grade ~* '^\s*kelas\s*([1-6])\s*$' then 'SD'
  when grade ~* '^\s*kelas\s*([7-9])\s*$' then 'SMP'
  when grade ~* '^\s*kelas\s*(10|11|12)\s*$' then 'SMA'
  when grade ~ '^\s*[1-6]\s*$' then 'SD'
  when grade ~ '^\s*[7-9]\s*$' then 'SMP'
  when grade ~ '^\s*(10|11|12)\s*$' then 'SMA'
end
where education_level is null
  and grade is not null
  and btrim(grade) <> '';

-- Siswa lama yang tidak bisa ditebak jenjangnya dibiarkan null agar guru melengkapi.
