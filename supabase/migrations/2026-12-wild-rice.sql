-- ============================================================
-- 마이그레이션 (2026-12): 야생벼 데이터 등록·관리
-- Supabase > SQL Editor에 이 파일 내용을 그대로 붙여넣고 Run 하세요.
-- 여러 번 실행해도 안전합니다.
--
-- 포트 1개 = 1줄입니다. S.N(예: 2-1)은 포트마다 다른 고유 번호이고,
-- 나중에 QR 라벨도 이 번호로 만들 예정입니다.
-- ============================================================

create table if not exists public.wild_rice (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,          -- S.N (포트 고유번호, 예: 2-1)
  species text not null,              -- Species (예: O. nivara)
  genome_type text,                   -- Genome type (예: AA, BBCC)
  accession_no text,                  -- IRGC No. (예: IRGC 80721, NWI 12)
  origin text,                        -- Origin (예: Myanmar)
  pot_type text,                      -- Pot (예: regular pot, tray cell, big red pot)
  notes text,                         -- 비고
  created_by uuid references public.profiles(id) default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_wild_rice_species on public.wild_rice (species);

-- 수정할 때마다 updated_at 자동 갱신
create or replace function public.wild_rice_touch_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end;
$$;
drop trigger if exists wild_rice_touch on public.wild_rice;
create trigger wild_rice_touch before update on public.wild_rice
for each row execute function public.wild_rice_touch_updated_at();

-- 권한: 로그인한 사람은 누구나 조회 (야생벼 현황 페이지용)
--       등록·수정·삭제는 담당자·승인자·개발자만 (종자와 같은 기준)
alter table public.wild_rice enable row level security;

drop policy if exists "wild_rice_select_authenticated" on public.wild_rice;
create policy "wild_rice_select_authenticated" on public.wild_rice for select using (auth.role() = 'authenticated');

drop policy if exists "wild_rice_insert_staff" on public.wild_rice;
create policy "wild_rice_insert_staff" on public.wild_rice for insert with check (
  exists (select 1 from public.profiles where id = auth.uid() and role in ('staff','supervisor','developer'))
);
drop policy if exists "wild_rice_update_staff" on public.wild_rice;
create policy "wild_rice_update_staff" on public.wild_rice for update using (
  exists (select 1 from public.profiles where id = auth.uid() and role in ('staff','supervisor','developer'))
);
drop policy if exists "wild_rice_delete_staff" on public.wild_rice;
create policy "wild_rice_delete_staff" on public.wild_rice for delete using (
  exists (select 1 from public.profiles where id = auth.uid() and role in ('staff','supervisor','developer'))
);

grant select, insert, update, delete on public.wild_rice to authenticated;

-- 수정 이력(개발자 전용 탭)에도 야생벼 변경이 남도록 기존 감사 트리거 연결
-- (audit_trigger_func가 없는 환경이면 이 부분은 건너뜁니다)
do $$
begin
  if exists (select 1 from pg_proc where proname = 'audit_trigger_func') then
    execute 'drop trigger if exists audit_wild_rice on public.wild_rice';
    execute 'create trigger audit_wild_rice after insert or update or delete on public.wild_rice
             for each row execute function audit_trigger_func()';
  end if;
end $$;
