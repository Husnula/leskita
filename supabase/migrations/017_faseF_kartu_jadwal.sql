-- 017_faseF_kartu_jadwal: materi per pertemuan + index pendukung Kartu Siswa/Kelas.
--
-- Additive saja:
--   * sessions.material = satu baris materi per pertemuan (dipakai di riwayat kartu).
--   * index untuk query "pertemuan bulan ini milik siswa/kelas".
--   * unique index peserta kelas, dilewati bila data lama masih duplikat.

alter table public.sessions
  add column if not exists material text;

create index if not exists idx_sessions_student_start
  on public.sessions(tenant_id, student_id, start_at);

create index if not exists idx_sessions_class_start
  on public.sessions(tenant_id, class_id, start_at);

create index if not exists idx_attendance_student
  on public.attendance(tenant_id, student_id);

do $$ begin
  if not exists (
    select 1 from pg_indexes where indexname = 'uq_class_members_class_student'
  ) then
    if not exists (
      select 1
      from public.class_members
      group by class_id, student_id
      having count(*) > 1
      limit 1
    ) then
      create unique index uq_class_members_class_student
        on public.class_members(class_id, student_id);
    end if;
  end if;
end $$;
