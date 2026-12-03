-- Tagihan keluarga memakai fee_student_link untuk daftar siswa.
alter table public.fees alter column student_id drop not null;

-- Lindungi rincian keluarga saat dibaca dari browser.
alter table public.fee_student_link enable row level security;
create policy "Teachers can view own family fee links" on public.fee_student_link
for select using (exists (
  select 1 from public.fees where fees.id = fee_student_link.fee_id
  and fees.tenant_id = public.get_my_tenant_id()
));
