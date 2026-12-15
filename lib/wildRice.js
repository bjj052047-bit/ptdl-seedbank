// ------------------------------------------------------------
// 야생벼 데이터 도우미 함수 (엑셀 열 이름 인식, 정렬, 내보내기 형식)
// 화면 코드(pages/wild/manage.js)와 분리해 두어서 테스트하기 쉽게 했습니다.
// ------------------------------------------------------------

// 데이터베이스 칸 이름 ↔ 엑셀 열 제목
// 엑셀로 내려받을 때 이 순서·이름 그대로 나가고, 그 파일을 다시 올려도 그대로 인식됩니다.
export const WILD_COLUMNS = [
  { key: 'code', header: 'S.N', required: true },
  { key: 'species', header: 'Species', required: true },
  { key: 'genome_type', header: 'Genome type' },
  { key: 'accession_no', header: 'IRGC No.' },
  { key: 'origin', header: 'Origin' },
  { key: 'habitat', header: '환경' },
  { key: 'pot_type', header: 'Pot' },
  { key: 'notes', header: '비고' },
];

// 열 제목을 조금 다르게 써도 알아보도록 (대소문자·띄어쓰기·점은 무시)
const HEADER_ALIASES = {
  code: ['sn', 's/n', 'no', '번호', '포트번호', '고유번호', 'potid', 'code'],
  species: ['species', '종명', '종', '학명'],
  genome_type: ['genometype', 'genome', '게놈형', '게놈타입', '유전체형', '유전형'],
  accession_no: ['irgcno', 'irgc', 'irgcnumber', 'accession', 'accessionno', '수집번호', '도입번호'],
  origin: ['origin', '원산지', '기원', '수집지'],
  habitat: ['환경', '환경정보', '서식지환경', '서식지', '서식환경', 'habitat', 'environment', 'env'],
  pot_type: ['pot', 'pottype', '포트', '포트종류', '화분'],
  notes: ['비고', 'notes', 'note', 'remark', 'remarks', '특이사항', 'memo', '메모'],
};

function normHeader(h) {
  return String(h ?? '').toLowerCase().replace(/[\s._\-]/g, '');
}

// 한 줄(배열)이 열 제목 줄인지 보고, 맞으면 { 칸이름: 열위치 } 를 돌려줌
export function detectHeader(row) {
  const map = {};
  (row || []).forEach((cell, idx) => {
    const n = normHeader(cell);
    if (!n) return;
    for (const [key, aliases] of Object.entries(HEADER_ALIASES)) {
      if (map[key] === undefined && aliases.some((a) => normHeader(a) === n)) { map[key] = idx; break; }
    }
  });
  // S.N과 Species 열이 둘 다 있어야 제목 줄로 인정
  return map.code !== undefined && map.species !== undefined ? map : null;
}

// 열 제목이 없을 때는 내려받기 파일과 같은 순서로 읽음
const DEFAULT_MAP = Object.fromEntries(WILD_COLUMNS.map((c, i) => [c.key, i]));

// 엑셀에서 '1-1' 같은 번호를 날짜로 바꿔 버린 경우를 잡아내기 위한 검사
function looksLikeDate(v) {
  return /^\d{1,4}[\/.]\d{1,2}[\/.]\d{1,4}$/.test(v) || /^\d{4}-\d{2}-\d{2}/.test(v);
}

// 2차원 배열(엑셀 시트 또는 붙여넣은 표) → 등록할 데이터 목록 + 문제 있는 줄
// excelRowOffset: 화면에 "엑셀 몇 번째 줄"로 보여주기 위한 보정값
export function rowsToRecords(rows) {
  const clean = (rows || []).map((r) => (r || []).map((c) => (c === null || c === undefined ? '' : String(c).trim())));

  // 처음 10줄 안에서 제목 줄을 찾음 (제목 위에 설명 줄이 있어도 괜찮도록)
  let headerIdx = -1;
  let map = null;
  for (let i = 0; i < Math.min(clean.length, 10); i++) {
    const m = detectHeader(clean[i]);
    if (m) { headerIdx = i; map = m; break; }
  }
  const usedHeader = !!map;
  if (!map) map = DEFAULT_MAP;

  const records = [];
  const problems = []; // { line, code, reason }
  const seen = new Set();

  for (let i = headerIdx + 1; i < clean.length; i++) {
    const row = clean[i];
    if (!row.some((c) => c !== '')) continue; // 빈 줄은 무시
    const rec = {};
    for (const col of WILD_COLUMNS) {
      const idx = map[col.key];
      rec[col.key] = idx === undefined ? '' : (row[idx] || '');
    }
    const line = i + 1; // 엑셀 줄 번호 (1부터)
    if (!rec.code) { problems.push({ line, code: '', reason: 'noCode' }); continue; }
    if (looksLikeDate(rec.code)) { problems.push({ line, code: rec.code, reason: 'dateCode' }); continue; }
    if (!rec.species) { problems.push({ line, code: rec.code, reason: 'noSpecies' }); continue; }
    if (seen.has(rec.code)) { problems.push({ line, code: rec.code, reason: 'dupInFile' }); continue; }
    seen.add(rec.code);
    records.push(rec);
  }
  return { records, problems, usedHeader };
}

// 붙여넣은 글(탭으로 구분) → 2차원 배열
export function parsePasted(text) {
  return String(text || '')
    .replace(/\r/g, '')
    .split('\n')
    .map((line) => line.split('\t'));
}

// S.N 자연 정렬: 2-1 < 2-3 < 12-1 (문자 순서가 아니라 숫자 크기로)
export function compareCode(a, b) {
  const pa = String(a || '').split(/[-_]/);
  const pb = String(b || '').split(/[-_]/);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const x = pa[i] ?? '';
    const y = pb[i] ?? '';
    const nx = Number(x), ny = Number(y);
    const bothNum = x !== '' && y !== '' && !Number.isNaN(nx) && !Number.isNaN(ny);
    const c = bothNum ? nx - ny : x.localeCompare(y);
    if (c !== 0) return c;
  }
  return 0;
}

// DB 한 줄 → 엑셀 한 줄 (열 제목은 WILD_COLUMNS 그대로)
export function toExcelRow(r) {
  const row = {};
  for (const col of WILD_COLUMNS) row[col.header] = r[col.key] ?? '';
  return row;
}

// 입력값 다듬기: 빈 칸은 null로 저장 (code, species는 필수라 그대로)
export function toDbRecord(rec) {
  const out = {};
  for (const col of WILD_COLUMNS) {
    const v = String(rec[col.key] ?? '').trim();
    out[col.key] = col.required ? v : (v || null);
  }
  return out;
}

// 포트 번호에서 수집 계통 번호 뽑기: 2-1, 2-3 → 2 (같은 계통의 포트끼리 묶어 보여줄 때 사용)
export function getWildBase(code) {
  const m = String(code || '').match(/^(.+)-\d+$/);
  return m ? m[1] : String(code || '');
}

// 특이사항 분류 (선택 입력). 값은 DB에 그대로 저장되고, 화면 표시는 i18n 'wildNote.cat.*'
export const NOTE_CATEGORIES = ['growth', 'pest', 'water', 'flowering', 'pot', 'other'];

// QR 코드에 들어갈 주소: 포트별 기록 페이지
export function potPath(code) {
  return `/wild/p/${encodeURIComponent(code)}`;
}
