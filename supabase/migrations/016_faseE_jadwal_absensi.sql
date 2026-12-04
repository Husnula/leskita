-- 016_faseE_jadwal_absensi: penguatan data jadwal & absensi + tarif per mapel.
--
-- Index unik dipasang hanya bila data lama sudah bersih. Kalau masih ada duplikat
-- hasil "Generate" berulang, index dilewati supaya migrasi tidak gagal; aplikasi
-- tetap mencegah duplikat lewat pengecekan schedule_rule_id sebelum insert.

create index if not exists idx_sessions_tenant_start
  on public.sessions(tenant_id, start_at);

-- Tarif & nominal per baris absensi (Fase F: tagihan per mapel).
alter table public.attendance
  add column if not exists unit_price numeric not null default 0,
  add column if not exists charge_amount numeric not null default 0;

create index if not exists idx_attendance_fee
  on public.attendance(fee_id);

create index if not exists idx_student_subjects_student
  on public.student_subjects(tenant_id, student_id, status);

do $$ begin
  if not exists (
    select 1 from public.sessions
    where schedule_rule_id is not null
    group by tenant_id, schedule_rule_id, start_at
    having count(*) > 1
  ) then
    create unique index if not exists uq_sessions_rule_slot
      on public.sessions(tenant_id, schedule_rule_id, start_at);
  end if;

  if not exists (
    select 1 from public.attendance
    group by session_id, student_id
    having count(*) > 1
  ) then
    create unique index if not exists uq_attendance_session_student
      on public.attendance(session_id, student_id);
  end if;
end $$;
