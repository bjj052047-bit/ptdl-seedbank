-- ============================================================
-- 마이그레이션 (2026-12): 야생벼 포트별 특이사항 기록 (QR 스캔 → 입력)
-- Supabase > SQL Editor에 이 파일 "내용"을 그대로 붙여넣고 Run 하세요.
-- 여러 번 실행해도 안전합니다.
--
-- 특이사항은 한 줄씩 계속 쌓입니다. 새로 입력해도 이전 기록은 그대로 남아요.
-- ============================================================

create table if not exists public.wild_rice_notes (
  id uuid primary key default gen_random_uuid(),
  wild_id uuid not null references public.wild_rice(id) on delete cascade,  -- 어느 포트인지
  category text,                       -- 분류 (생육, 병해충, 포트 문제 등 · 선택)
  note text not null,                  -- 특이사항 내용
  by_user uuid references public.profiles(id) default auth.uid(),
  by_name text,                        -- 기록한 사람 이름
  created_at timestamptz not null default now()
);
create index if not exists idx_wild_notes_wild on public.wild_rice_notes (wild_id, created_at desc);

alter table public.wild_rice_notes enable row level security;

-- 조회: 로그인한 사람 누구나
drop policy if exists "wild_notes_select_authenticated" on public.wild_rice_notes;
create policy "wild_notes_select_authenticated" on public.wild_rice_notes for select using (auth.role() = 'authenticated');

-- 입력: 가입 승인된 연구실 구성원 누구나 (본인 이름으로만)
drop policy if exists "wild_notes_insert_approved" on public.wild_rice_notes;
create policy "wild_notes_insert_approved" on public.wild_rice_notes for insert with check (
  by_user = auth.uid()
  and exists (select 1 from public.profiles where id = auth.uid() and status = 'approved')
);

-- 수정 기능은 두지 않음 (기록이 덮어써지지 않도록)
-- 삭제: 잘못 쓴 경우를 위해 본인 기록 또는 담당자·승인자·개발자만
drop policy if exists "wild_notes_delete_own_or_staff" on public.wild_rice_notes;
create policy "wild_notes_delete_own_or_staff" on public.wild_rice_notes for delete using (
  by_user = auth.uid()
  or exists (select 1 from public.profiles where id = auth.uid() and role in ('staff','supervisor','developer'))
);

grant select, insert, delete on public.wild_rice_notes to authenticated;

-- 포트별 "가장 최근 특이사항" + 기록 개수 (야생벼 현황 목록용)
create or replace view public.wild_rice_latest_note
with (security_invoker = true) as
select distinct on (wild_id)
  wild_id, category, note, by_name, created_at,
  count(*) over (partition by wild_id) as note_count
from public.wild_rice_notes
order by wild_id, created_at desc;

grant select on public.wild_rice_latest_note to authenticated;

-- 수정 이력(개발자 전용 탭)에도 남도록 기존 감사 트리거 연결
do $$
begin
  if exists (select 1 from pg_proc where proname = 'audit_trigger_func') then
    execute 'drop trigger if exists audit_wild_rice_notes on public.wild_rice_notes';
    execute 'create trigger audit_wild_rice_notes after insert or update or delete on public.wild_rice_notes
             for each row execute function audit_trigger_func()';
  end if;
end $$;
