-- 008_student_quota_trigger: tegakkan kuota siswa di level database.
--
-- Kenapa perlu: pengecekan di /api/students bisa dilewati kalau guru memanggil
-- Supabase REST langsung dengan token login-nya sendiri. Trigger ini penjaga terakhir.
--
-- Aturan: kuota = plans.student_limit + tenants.extra_students, dihitung dari SEMUA baris
-- students milik tenant (siswa nonaktif tetap dihitung). Menghapus siswa membebaskan slot.

create or replace function enforce_student_quota() returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_limit integer;
  v_used integer;
begin
  select coalesce(p.student_limit, 5) + coalesce(t.extra_students, 0)
    into v_limit
    from public.tenants t
    left join public.plans p on p.id = t.plan_id
   where t.id = new.tenant_id;

  -- Tenant tidak ditemukan: biarkan foreign key yang melaporkan errornya.
  if v_limit is null then
    return new;
  end if;

  select count(*) into v_used
    from public.students
   where tenant_id = new.tenant_id;

  if v_used >= v_limit then
    raise exception 'Kuota siswa penuh (%/%): siswa nonaktif tetap dihitung. Tambah kuota atau upgrade paket untuk mendaftarkan siswa baru.', v_used, v_limit
      using errcode = 'check_violation';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_students_quota on public.students;
create trigger trg_students_quota
  before insert on public.students
  for each row execute function enforce_student_quota();
