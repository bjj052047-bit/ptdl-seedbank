-- ============================================================
-- PTDL 종자실 재고 관리 시스템 - 데이터베이스 스키마
-- Supabase SQL Editor에 이 파일 전체를 붙여넣고 실행하세요.
-- ============================================================

-- 확장 기능 (UUID 생성용, Supabase는 기본 활성화되어 있음)
create extension if not exists "pgcrypto";

-- ------------------------------------------------------------
-- 1. profiles: 로그인한 사용자의 이름·역할(담당자/연구원)
--    auth.users(Supabase 내장 로그인 테이블)와 1:1로 연결됨
-- ------------------------------------------------------------
create table if not exists profiles (
  id uuid references auth.users(id) on delete cascade primary key,
  name text not null,
  role text not null default 'researcher' check (role in ('staff','researcher','supervisor')),
  created_at timestamptz default now()
);

-- ------------------------------------------------------------
-- 2. seeds: 종자 마스터 데이터 (검색/조회, 계보의 대상)
-- ------------------------------------------------------------
create table if not exists seeds (
  id uuid primary key default gen_random_uuid(),
  code text unique not null,
  crop text,
  variety text,
  sci_name text,
  harvest_year text,
  location text,
  qty_g numeric not null default 0,
  origin text,
  origin_year text,
  region text,
  parent_code text, -- 모종자가 아직 등록 안 됐어도 저장 가능하도록 연결 제약을 두지 않음
  individual_number text,
  generation text,
  pedigree text,
  fixed_line boolean not null default false,
  notes text,
  created_by uuid references profiles(id),
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);
create index if not exists idx_seeds_code on seeds (code);
create index if not exists idx_seeds_parent on seeds (parent_code);

-- ------------------------------------------------------------
-- 3. seed_transactions: 입출고 기록 (실시간 재고 반영 로그)
-- ------------------------------------------------------------
create table if not exists seed_transactions (
  id uuid primary key default gen_random_uuid(),
  seed_id uuid references seeds(id) on delete cascade not null,
  type text not null check (type in ('초기등록','입고','출고','정정')),
  qty numeric not null,
  qty_after numeric not null,
  by_user uuid references profiles(id),
  by_name text,
  note text,
  created_at timestamptz default now()
);
create index if not exists idx_tx_seed on seed_transactions (seed_id);

-- ------------------------------------------------------------
-- 4. seed_requests: 종자 요청 (연구원 요청 → 담당자 처리)
-- ------------------------------------------------------------
create table if not exists seed_requests (
  id uuid primary key default gen_random_uuid(),
  seed_id uuid references seeds(id) on delete cascade not null,
  requester_id uuid references profiles(id) not null,
  requester_name text not null,
  qty_requested numeric not null,
  status text not null default 'pending' check (status in ('pending','approved','fulfilled','rejected')),
  note text,
  processed_by uuid references profiles(id),
  processed_at timestamptz,
  created_at timestamptz default now()
);
create index if not exists idx_req_status on seed_requests (status);

-- ============================================================
-- Row Level Security (RLS): 실제 서버가 강제하는 접근 권한
-- ============================================================
alter table profiles enable row level security;
alter table seeds enable row level security;
alter table seed_transactions enable row level security;
alter table seed_requests enable row level security;

-- profiles: 로그인한 사람이면 누구나 이름 목록을 볼 수 있음, 본인 것만 수정 가능
create policy "profiles_select_all" on profiles for select using (auth.role() = 'authenticated');
create policy "profiles_insert_self" on profiles for insert with check (auth.uid() = id);
create policy "profiles_update_self_name_only" on profiles for update using (auth.uid() = id);

-- seeds: 로그인한 사람이면 누구나 조회 가능, 등록·수정·삭제는 담당자(staff)만
create policy "seeds_select_authenticated" on seeds for select using (auth.role() = 'authenticated');
create policy "seeds_insert_staff" on seeds for insert with check (
  exists (select 1 from profiles where id = auth.uid() and role = 'staff')
);
create policy "seeds_update_staff" on seeds for update using (
  exists (select 1 from profiles where id = auth.uid() and role = 'staff')
);
create policy "seeds_delete_staff" on seeds for delete using (
  exists (select 1 from profiles where id = auth.uid() and role = 'staff')
);

-- seed_transactions: 누구나 조회 가능, 기록(입출고 처리)은 담당자만
create policy "tx_select_authenticated" on seed_transactions for select using (auth.role() = 'authenticated');
create policy "tx_insert_staff" on seed_transactions for insert with check (
  exists (select 1 from profiles where id = auth.uid() and role = 'staff')
);

-- seed_requests: 누구나 조회 가능, 요청 등록은 본인 이름으로만, 상태 변경(처리)은 담당자만
create policy "req_select_authenticated" on seed_requests for select using (auth.role() = 'authenticated');
create policy "req_insert_self" on seed_requests for insert with check (auth.uid() = requester_id);
create policy "req_update_staff" on seed_requests for update using (
  exists (select 1 from profiles where id = auth.uid() and role = 'staff')
);

-- ============================================================
-- 마이그레이션: 승인자(supervisor) 역할 및 승인 워크플로우 추가
-- 흐름: 연구원 요청(pending) -> 승인자 승인(approved)/거절(rejected)
--       -> 담당자가 승인된 건만 처리(fulfilled)
-- ============================================================

-- 역할에 supervisor 추가
alter table profiles drop constraint if exists profiles_role_check;
alter table profiles add constraint profiles_role_check check (role in ('staff','researcher','supervisor'));

-- 요청 상태에 approved 추가 + 승인 정보 컬럼
alter table seed_requests drop constraint if exists seed_requests_status_check;
alter table seed_requests add constraint seed_requests_status_check check (status in ('pending','approved','fulfilled','rejected'));
alter table seed_requests add column if not exists approved_by uuid references profiles(id);
alter table seed_requests add column if not exists approved_at timestamptz;

-- 요청 상태 변경(승인/거절/처리)은 담당자뿐 아니라 승인자도 할 수 있도록 정책 교체
drop policy if exists "req_update_staff" on seed_requests;
drop policy if exists "req_update_staff_or_supervisor" on seed_requests;
create policy "req_update_staff_or_supervisor" on seed_requests for update using (
  exists (select 1 from profiles where id = auth.uid() and role in ('staff','supervisor'))
);

-- ============================================================
-- 마이그레이션: 종자 요청에 수량 단위(g/립) 추가
-- 이미 schema.sql을 실행한 적이 있다면, 아래 부분만 SQL Editor에서 추가로 실행하세요.
-- ============================================================
alter table seed_requests add column if not exists qty_unit text not null default 'g' check (qty_unit in ('g','립'));

-- ============================================================
-- 테이블 접근 권한 (GRANT)
-- Supabase 프로젝트 생성 시 "Automatically expose new tables"를 꺼두었다면
-- (권장 설정입니다) 아래 GRANT 구문이 반드시 필요합니다.
-- RLS 정책은 "행 단위" 권한이고, 이 GRANT는 그 이전 단계인 "테이블 자체 접근 권한"입니다.
-- ============================================================
grant usage on schema public to authenticated, anon;
grant select, insert, update, delete on public.profiles to authenticated;
grant select, insert, update, delete on public.seeds to authenticated;
grant select, insert, update, delete on public.seed_transactions to authenticated;
grant select, insert, update, delete on public.seed_requests to authenticated;

-- ============================================================
-- 참고: 처음 가입한 사람은 모두 'researcher'(연구원)로 시작합니다.
-- 담당자를 지정하려면, Supabase 대시보드 > Table Editor > profiles 테이블에서
-- 해당 계정의 role 값을 'researcher' -> 'staff' 로 직접 바꿔주세요.
-- (이 작업은 프로젝트 소유자만 할 수 있어 안전합니다)
-- ============================================================

-- ============================================================
-- 마이그레이션: 연구실 통합 포털 확장
--  1) 가입 승인 시스템 (profiles.status)
--  2) 실험실 예약 시스템 (labs, lab_reservations)
-- 이미 위쪽 schema.sql을 한 번 실행한 적이 있다면,
-- Supabase SQL Editor에 이 블록부터 끝까지만 새로 붙여넣고 실행하면 됩니다.
-- ============================================================

-- ------------------------------------------------------------
-- 1) 가입 승인 시스템
-- ------------------------------------------------------------

-- 이메일도 같이 저장해서, 관리자가 승인 화면에서 "누가 가입했는지" 알아보기 쉽게 함
alter table profiles add column if not exists email text;

-- 가입 승인 상태: pending(대기) -> approved(승인) 또는 rejected(거절)
alter table profiles add column if not exists status text not null default 'pending';
alter table profiles drop constraint if exists profiles_status_check;
alter table profiles add constraint profiles_status_check check (status in ('pending','approved','rejected'));

-- 이미 활동 중이던 기존 계정들은 이번 마이그레이션으로 막히지 않도록 한 번만 승인 처리
-- (이 UPDATE는 지금 한 번만 실행되면 되고, 이후 새로 가입하는 사람만 'pending'으로 시작합니다)
update profiles set status = 'approved' where status = 'pending';

-- 담당자(staff)·승인자(supervisor)는 다른 사람의 가입 상태를 승인/거절할 수 있어야 함
drop policy if exists "profiles_update_status_by_admin" on profiles;
create policy "profiles_update_status_by_admin" on profiles for update using (
  exists (select 1 from profiles p where p.id = auth.uid() and p.role in ('staff','supervisor'))
);

-- ------------------------------------------------------------
-- 2) labs: 실험실 목록
-- ------------------------------------------------------------
create table if not exists labs (
  id text primary key,   -- '405B' / '311C'
  name text not null
);
insert into labs (id, name) values
  ('405B', '405B 실험실'),
  ('311C', '311C 실험실')
on conflict (id) do nothing;

alter table labs enable row level security;
drop policy if exists "labs_select_authenticated" on labs;
create policy "labs_select_authenticated" on labs for select using (auth.role() = 'authenticated');

-- ------------------------------------------------------------
-- 3) lab_reservations: 실험실 예약 (1시간 단위 슬롯)
-- ------------------------------------------------------------
create extension if not exists btree_gist;

create table if not exists lab_reservations (
  id uuid primary key default gen_random_uuid(),
  lab_id text references labs(id) not null,
  reservation_date date not null,
  start_hour int not null check (start_hour >= 0 and start_hour <= 23),
  end_hour int not null check (end_hour > start_hour and end_hour <= 24),
  user_id uuid references profiles(id) not null,
  user_name text not null,
  purpose text,
  created_at timestamptz default now()
);
create index if not exists idx_resv_lab_date on lab_reservations (lab_id, reservation_date);

-- 같은 실험실 + 같은 날짜 + 겹치는 시간대 예약을 DB 차원에서 원천 차단
-- (한 슬롯 = 한 팀만 사용 가능하다는 규칙을 서버가 강제)
alter table lab_reservations drop constraint if exists no_overlap;
alter table lab_reservations add constraint no_overlap exclude using gist (
  lab_id with =,
  reservation_date with =,
  int4range(start_hour, end_hour) with &&
);

alter table lab_reservations enable row level security;

drop policy if exists "resv_select_authenticated" on lab_reservations;
create policy "resv_select_authenticated" on lab_reservations for select using (auth.role() = 'authenticated');

-- 예약 등록은 승인된(approved) 사용자가 본인 이름으로만 가능
drop policy if exists "resv_insert_self_approved" on lab_reservations;
create policy "resv_insert_self_approved" on lab_reservations for insert with check (
  auth.uid() = user_id
  and exists (select 1 from profiles where id = auth.uid() and status = 'approved')
);

-- 예약 취소(삭제)는 본인 또는 담당자/승인자만 가능
drop policy if exists "resv_delete_self_or_admin" on lab_reservations;
create policy "resv_delete_self_or_admin" on lab_reservations for delete using (
  auth.uid() = user_id
  or exists (select 1 from profiles where id = auth.uid() and role in ('staff','supervisor'))
);

grant usage on schema public to authenticated, anon;
grant select on public.labs to authenticated;
grant select, insert, delete on public.lab_reservations to authenticated;
grant select, update on public.profiles to authenticated;
-- ============================================================

-- ============================================================
-- 마이그레이션: 베드(재배 공간) 예약 시스템
-- 이미 위쪽 schema.sql을 한 번 실행한 적이 있다면,
-- Supabase SQL Editor에 이 블록부터 끝까지만 새로 붙여넣고 실행하면 됩니다.
--
-- 실험실 예약과 다른 점: 베드는 "기간"(시작일~종료일) 단위로 예약하고,
-- 한 베드가 넓어서 여러 팀이 나눠 쓰는 경우가 있어 겹치는 예약을 DB가
-- 막지 않습니다 (화면에서 겹침을 미리 알려주고 사용자가 확인 후 진행).
-- ============================================================

-- ------------------------------------------------------------
-- 1) beds: 베드(재배 공간) 목록 - 시설별로 그룹핑
-- ------------------------------------------------------------
create table if not exists beds (
  id text primary key,          -- 'GR01' 등 베드 코드
  facility text not null,        -- 'Growth Room 415' 등 시설명 (화면에서 그룹핑용)
  facility_order int not null default 0,  -- 시설 그룹이 화면에 나열되는 순서
  sort_order int not null default 0        -- 같은 시설 안에서 베드가 나열되는 순서
);

insert into beds (id, facility, facility_order, sort_order) values
  ('GR01','Growth Room 415',1,1),('GR02','Growth Room 415',1,2),('GR03','Growth Room 415',1,3),
  ('GR04','Growth Room 415',1,4),('GR05','Growth Room 415',1,5),('GR06','Growth Room 415',1,6),
  ('GR07','Growth Room 415',1,7),('GR08','Growth Room 415',1,8),('GR09','Growth Room 415',1,9),
  ('GR10','Growth Room 415',1,10),('GR11','Growth Room 415',1,11),('GR12','Growth Room 415',1,12),
  ('GR13','Growth Room 415',1,13),
  ('IC01','Incubator 415',2,1),('IC02','Incubator 415',2,2),('IC03','Incubator 415',2,3),('IC04','Incubator 415',2,4),
  ('GC01','Growth Chamber 415',3,1),('GC02','Growth Chamber 415',3,2),
  ('TFG01','Training Farm Greenhouse',4,1),('TFG02','Training Farm Greenhouse',4,2),('TFG03','Training Farm Greenhouse',4,3),
  ('TFO01','Training Farm Outdoor',5,1),('TFO02','Training Farm Outdoor',5,2),('TFO03','Training Farm Outdoor',5,3),
  ('TFO04','Training Farm Outdoor',5,4),('TFO05','Training Farm Outdoor',5,5),('TFO06','Training Farm Outdoor',5,6),
  ('TFO07','Training Farm Outdoor',5,7),('TFO08','Training Farm Outdoor',5,8),('TFO09','Training Farm Outdoor',5,9),
  ('RGA01','Rapid Generation Advancement Room',6,1),('RGA02','Rapid Generation Advancement Room',6,2),('RGA03','Rapid Generation Advancement Room',6,3),
  ('DR01','Dark Room',7,1),('DR02','Dark Room',7,2),('DR03','Dark Room',7,3),('DR04','Dark Room',7,4),
  ('HGR01','Hydroponics Growth Room 454',8,1),('HGR02','Hydroponics Growth Room 454',8,2),
  ('HGR03','Hydroponics Growth Room 454',8,3),('HGR04','Hydroponics Growth Room 454',8,4)
on conflict (id) do nothing;

alter table beds enable row level security;
drop policy if exists "beds_select_authenticated" on beds;
create policy "beds_select_authenticated" on beds for select using (auth.role() = 'authenticated');

-- ------------------------------------------------------------
-- 2) bed_reservations: 베드 예약 (기간 단위, 겹침 허용)
-- ------------------------------------------------------------
create table if not exists bed_reservations (
  id uuid primary key default gen_random_uuid(),
  bed_id text references beds(id) not null,
  start_date date not null,
  end_date date not null check (end_date >= start_date),
  user_id uuid references profiles(id) not null,
  user_name text not null,
  purpose text,
  created_at timestamptz default now()
);
create index if not exists idx_bed_resv_bed on bed_reservations (bed_id, start_date, end_date);

alter table bed_reservations enable row level security;

drop policy if exists "bed_resv_select_authenticated" on bed_reservations;
create policy "bed_resv_select_authenticated" on bed_reservations for select using (auth.role() = 'authenticated');

-- 예약 등록은 승인된(approved) 사용자가 본인 이름으로만 가능 (겹침은 허용 - DB가 막지 않음)
drop policy if exists "bed_resv_insert_self_approved" on bed_reservations;
create policy "bed_resv_insert_self_approved" on bed_reservations for insert with check (
  auth.uid() = user_id
  and exists (select 1 from profiles where id = auth.uid() and status = 'approved')
);

-- 예약 취소(삭제)는 본인 또는 담당자/승인자만 가능
drop policy if exists "bed_resv_delete_self_or_admin" on bed_reservations;
create policy "bed_resv_delete_self_or_admin" on bed_reservations for delete using (
  auth.uid() = user_id
  or exists (select 1 from profiles where id = auth.uid() and role in ('staff','supervisor'))
);

grant usage on schema public to authenticated, anon;
grant select on public.beds to authenticated;
grant select, insert, delete on public.bed_reservations to authenticated;
-- ============================================================

-- ============================================================
-- 마이그레이션: 베드 예약 - 작물/비고 분리, 승인 절차, 예약 수정 허용
-- 이미 위쪽 schema.sql을 한 번 실행한 적이 있다면,
-- Supabase SQL Editor에 이 블록부터 끝까지만 새로 붙여넣고 실행하면 됩니다.
-- ============================================================

-- ------------------------------------------------------------
-- 1) bed_reservations: 재배 작물 / 비고 컬럼 + 승인 상태 추가
--    (기존 'purpose' 컬럼은 이제 '용도' 전용으로 사용)
-- ------------------------------------------------------------
alter table bed_reservations add column if not exists crop text;
alter table bed_reservations add column if not exists notes text;

alter table bed_reservations add column if not exists status text not null default 'pending';
alter table bed_reservations drop constraint if exists bed_reservations_status_check;
alter table bed_reservations add constraint bed_reservations_status_check check (status in ('pending','approved','rejected'));
alter table bed_reservations add column if not exists approved_by uuid references profiles(id);
alter table bed_reservations add column if not exists approved_at timestamptz;

-- 이미 등록되어 있던 예약(마이그레이션 이전 데이터)은 자동으로 승인 처리
-- (이 UPDATE는 한 번만 실행되면 되고, 이후 새로 등록되는 예약만 'pending'으로 시작합니다)
update bed_reservations set status = 'approved' where status = 'pending';

-- 예약 수정(본인 정보 변경) + 승인/거절(담당자·승인자)을 위한 UPDATE 정책
drop policy if exists "bed_resv_update_self_or_admin" on bed_reservations;
create policy "bed_resv_update_self_or_admin" on bed_reservations for update using (
  auth.uid() = user_id
  or exists (select 1 from profiles where id = auth.uid() and role in ('staff','supervisor'))
);

-- ------------------------------------------------------------
-- 2) lab_reservations: 예약 수정을 위한 UPDATE 정책 추가
--    (기존에는 select/insert/delete 정책만 있었고 update가 없어 수정이 불가능했음)
-- ------------------------------------------------------------
drop policy if exists "resv_update_self_or_admin" on lab_reservations;
create policy "resv_update_self_or_admin" on lab_reservations for update using (
  auth.uid() = user_id
  or exists (select 1 from profiles where id = auth.uid() and role in ('staff','supervisor'))
);

grant usage on schema public to authenticated, anon;
grant select, insert, update, delete on public.bed_reservations to authenticated;
grant select, insert, update, delete on public.lab_reservations to authenticated;
-- ============================================================

-- ============================================================
-- 마이그레이션: 실험실 예약 - 실험 목적 + 사용 기기(장비) 예약
-- 이미 위쪽 schema.sql을 한 번 실행한 적이 있다면,
-- Supabase SQL Editor에 이 블록부터 끝까지만 새로 붙여넣고 실행하면 됩니다.
--
-- 배경: 실제로는 한 실험실을 여러 팀이 동시에 쓸 수 있는데(공간은 넓으니까),
-- 문제는 "같은 기기"를 동시에 쓰려고 할 때였습니다. 그래서:
--  1) 실험실 예약은 이제 시간이 겹쳐도 등록할 수 있게 풀어주고 (같은 공간을 여러 팀이 사용)
--  2) 대신 "기기"를 시간+기기 단위로 따로 예약해서, 같은 기기·겹치는 시간은 DB가 막습니다.
-- ============================================================

-- 1) 기존의 "같은 실험실+시간대는 한 팀만" 제약을 제거 (이제 여러 팀 동시 사용 허용)
alter table lab_reservations drop constraint if exists no_overlap;

-- 실험 목적 컬럼 추가 (DNA extraction / RNA extraction / ... / 직접 입력한 기타 텍스트)
alter table lab_reservations add column if not exists experiment_purpose text;

-- ------------------------------------------------------------
-- 2) lab_devices: 실험실별 사용 가능 기기 목록
-- ------------------------------------------------------------
create table if not exists lab_devices (
  id text primary key,
  lab_id text references labs(id) not null,
  name text not null,
  sort_order int not null default 0
);

insert into lab_devices (id, lab_id, name, sort_order) values
  ('311C-CENTRIFUGE-BIG','311C','Large Centrifuge',1),
  ('311C-CENTRIFUGE-SMALL','311C','Small Centrifuge',2),
  ('311C-FUME-HOOD','311C','Fume Hood',3),
  ('311C-WATERBATH-SMALL','311C','Small Water Bath',4),
  ('311C-AUTOCLAVE','311C','Autoclave',5),
  ('311C-VAZYME','311C','Vazyme Extraction Machine',6),
  ('405B-GEL-1','405B','Green Electrophoresis Apparatus 1',1),
  ('405B-GEL-2','405B','Green Electrophoresis Apparatus 2',2),
  ('405B-PAGE','405B','PAGE Electrophoresis Apparatus',3),
  ('405B-MINI-RNA','405B','Mini Electrophoresis Apparatus for RNA',4),
  ('405B-MINI-DNA','405B','Mini Electrophoresis Apparatus for DNA',5),
  ('405B-PCR-1','405B','PCR Machine 1',6),
  ('405B-PCR-2','405B','PCR Machine 2',7),
  ('405B-QPCR','405B','qPCR Machine',8)
on conflict (id) do nothing;

alter table lab_devices enable row level security;
drop policy if exists "lab_devices_select_authenticated" on lab_devices;
create policy "lab_devices_select_authenticated" on lab_devices for select using (auth.role() = 'authenticated');

-- ------------------------------------------------------------
-- 3) lab_reservation_devices: 예약 1건에 기기 여러 개를 연결 (다대다)
--    같은 기기가 겹치는 시간에 중복 연결되는 것을 DB가 원천 차단
-- ------------------------------------------------------------
create table if not exists lab_reservation_devices (
  id uuid primary key default gen_random_uuid(),
  reservation_id uuid references lab_reservations(id) on delete cascade not null,
  device_id text references lab_devices(id) not null,
  reservation_date date not null,
  start_hour int not null,
  end_hour int not null
);
create index if not exists idx_resv_dev_reservation on lab_reservation_devices (reservation_id);

alter table lab_reservation_devices drop constraint if exists device_no_overlap;
alter table lab_reservation_devices add constraint device_no_overlap exclude using gist (
  device_id with =,
  reservation_date with =,
  int4range(start_hour, end_hour) with &&
);

alter table lab_reservation_devices enable row level security;

drop policy if exists "resv_dev_select_authenticated" on lab_reservation_devices;
create policy "resv_dev_select_authenticated" on lab_reservation_devices for select using (auth.role() = 'authenticated');

drop policy if exists "resv_dev_insert_owner" on lab_reservation_devices;
create policy "resv_dev_insert_owner" on lab_reservation_devices for insert with check (
  exists (select 1 from lab_reservations r where r.id = reservation_id and r.user_id = auth.uid())
  or exists (select 1 from profiles where id = auth.uid() and role in ('staff','supervisor'))
);

drop policy if exists "resv_dev_delete_owner" on lab_reservation_devices;
create policy "resv_dev_delete_owner" on lab_reservation_devices for delete using (
  exists (select 1 from lab_reservations r where r.id = reservation_id and r.user_id = auth.uid())
  or exists (select 1 from profiles where id = auth.uid() and role in ('staff','supervisor'))
);

grant usage on schema public to authenticated, anon;
grant select on public.lab_devices to authenticated;
grant select, insert, delete on public.lab_reservation_devices to authenticated;
-- ============================================================
-- ============================================================
-- 마이그레이션: 개발자(developer) 역할을 모든 기능에 통합
-- (종자 관리 쪽 정책 일부는 이미 별도로 적용되어 있을 수 있으나, 아래는 몇 번을 실행해도 안전합니다)
-- ============================================================
alter table profiles drop constraint if exists profiles_role_check;
alter table profiles add constraint profiles_role_check check (role in ('staff','researcher','supervisor','developer'));

drop policy if exists "profiles_update_status_by_admin" on profiles;
create policy "profiles_update_status_by_admin" on profiles for update using (
  exists (select 1 from profiles p where p.id = auth.uid() and p.role in ('staff','supervisor','developer'))
);

drop policy if exists "seeds_insert_staff" on seeds;
create policy "seeds_insert_staff" on seeds for insert with check (
  exists (select 1 from profiles where id = auth.uid() and role in ('staff','developer'))
);
drop policy if exists "seeds_update_staff" on seeds;
create policy "seeds_update_staff" on seeds for update using (
  exists (select 1 from profiles where id = auth.uid() and role in ('staff','developer'))
);
drop policy if exists "seeds_delete_staff" on seeds;
create policy "seeds_delete_staff" on seeds for delete using (
  exists (select 1 from profiles where id = auth.uid() and role in ('staff','developer'))
);

drop policy if exists "tx_insert_staff" on seed_transactions;
create policy "tx_insert_staff" on seed_transactions for insert with check (
  exists (select 1 from profiles where id = auth.uid() and role in ('staff','developer'))
);

drop policy if exists "req_update_staff_or_supervisor" on seed_requests;
create policy "req_update_staff_or_supervisor" on seed_requests for update using (
  exists (select 1 from profiles where id = auth.uid() and role in ('staff','supervisor','developer'))
);

drop policy if exists "resv_delete_self_or_admin" on lab_reservations;
create policy "resv_delete_self_or_admin" on lab_reservations for delete using (
  user_id = auth.uid()
  or exists (select 1 from profiles where id = auth.uid() and role in ('staff','supervisor','developer'))
);
drop policy if exists "resv_update_self_or_admin" on lab_reservations;
create policy "resv_update_self_or_admin" on lab_reservations for update using (
  user_id = auth.uid()
  or exists (select 1 from profiles where id = auth.uid() and role in ('staff','supervisor','developer'))
);

drop policy if exists "bed_resv_delete_self_or_admin" on bed_reservations;
create policy "bed_resv_delete_self_or_admin" on bed_reservations for delete using (
  user_id = auth.uid()
  or exists (select 1 from profiles where id = auth.uid() and role in ('staff','supervisor','developer'))
);
drop policy if exists "bed_resv_update_self_or_admin" on bed_reservations;
create policy "bed_resv_update_self_or_admin" on bed_reservations for update using (
  user_id = auth.uid()
  or exists (select 1 from profiles where id = auth.uid() and role in ('staff','supervisor','developer'))
);

drop policy if exists "resv_dev_insert_owner" on lab_reservation_devices;
create policy "resv_dev_insert_owner" on lab_reservation_devices for insert with check (
  exists (select 1 from lab_reservations r where r.id = reservation_id and r.user_id = auth.uid())
  or exists (select 1 from profiles where id = auth.uid() and role in ('staff','supervisor','developer'))
);
drop policy if exists "resv_dev_delete_owner" on lab_reservation_devices;
create policy "resv_dev_delete_owner" on lab_reservation_devices for delete using (
  exists (select 1 from lab_reservations r where r.id = reservation_id and r.user_id = auth.uid())
  or exists (select 1 from profiles where id = auth.uid() and role in ('staff','supervisor','developer'))
);

-- ============================================================
-- 마이그레이션: 승인자(supervisor)에게 종자실 담당자(staff) 권한 부여
--             + 가입 승인 권한은 담당자(staff)에서 제외, 승인자/개발자만
-- ============================================================
drop policy if exists "seeds_insert_staff" on seeds;
create policy "seeds_insert_staff" on seeds for insert with check (
  exists (select 1 from profiles where id = auth.uid() and role in ('staff','supervisor','developer'))
);
drop policy if exists "seeds_update_staff" on seeds;
create policy "seeds_update_staff" on seeds for update using (
  exists (select 1 from profiles where id = auth.uid() and role in ('staff','supervisor','developer'))
);
drop policy if exists "seeds_delete_staff" on seeds;
create policy "seeds_delete_staff" on seeds for delete using (
  exists (select 1 from profiles where id = auth.uid() and role in ('staff','supervisor','developer'))
);

drop policy if exists "tx_insert_staff" on seed_transactions;
create policy "tx_insert_staff" on seed_transactions for insert with check (
  exists (select 1 from profiles where id = auth.uid() and role in ('staff','supervisor','developer'))
);

-- 가입 승인(profiles.status 변경)은 이제 담당자(staff)는 제외, 승인자·개발자만 가능
drop policy if exists "profiles_update_status_by_admin" on profiles;
create policy "profiles_update_status_by_admin" on profiles for update using (
  exists (select 1 from profiles p where p.id = auth.uid() and p.role in ('supervisor','developer'))
);

-- ============================================================
-- 마이그레이션 (2026-11): 모종자 미등록 상태로도 종자 등록 허용
-- 기존에는 parent_code가 seeds(code)를 반드시 가리켜야 해서
-- 모종자를 먼저 등록하지 않으면 저장이 거부됐습니다.
-- ============================================================
do $$
declare r record;
begin
  for r in
    select con.conname
    from pg_constraint con
    join pg_attribute att on att.attrelid = con.conrelid and att.attnum = any(con.conkey)
    where con.conrelid = 'public.seeds'::regclass
      and con.contype = 'f'
      and att.attname = 'parent_code'
  loop
    execute format('alter table public.seeds drop constraint %I', r.conname);
  end loop;
end $$;

-- ============================================================
-- 마이그레이션 (2026-11): 종자 요청 취소 + 거절 사유
-- 여러 번 실행해도 안전합니다.
-- ============================================================

-- 1) 요청 상태에 '취소됨(cancelled)' 추가
alter table public.seed_requests drop constraint if exists seed_requests_status_check;
alter table public.seed_requests add constraint seed_requests_status_check
  check (status in ('pending','approved','fulfilled','rejected','cancelled'));

-- 2) 거절 사유 칸 추가
alter table public.seed_requests add column if not exists reject_reason text;

-- 3) 요청자 본인이 '승인 전(pending)' 요청만 '취소됨'으로 바꿀 수 있도록 허용
--    (승인된 뒤에는 status가 pending이 아니므로 서버가 거부합니다)
drop policy if exists "req_cancel_own_pending" on public.seed_requests;
create policy "req_cancel_own_pending" on public.seed_requests for update
  using (requester_id = auth.uid() and status = 'pending')
  with check (requester_id = auth.uid() and status = 'cancelled');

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

-- ============================================================
-- 마이그레이션 (2026-12): 야생벼 서식지 환경 정보 칸 추가
-- 예: 고온건조, 고온다습, 저온다습 …
-- Supabase > SQL Editor에 이 내용을 붙여넣고 Run 하세요. 여러 번 실행해도 안전합니다.
-- ============================================================
alter table public.wild_rice add column if not exists habitat text;
