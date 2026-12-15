// 다국어(한글/English) 사전 + 언어 상태 관리
// ------------------------------------------------------------
// 사용법 (각 페이지/컴포넌트에서):
//   import { useLang } from '../lib/i18n';
//   const { t, lang, fmtDate } = useLang();
//   <button>{t('common.save')}</button>
//   t('search.resultCount', { n: 5 })   // → "검색 결과: 5건" / "Results: 5"
//
// 새 문구를 추가하려면 아래 DICT에 'key': { ko: '...', en: '...' } 한 줄을 추가하면 됩니다.
// 사용자가 입력한 데이터(품종명, 작물명, 비고, 이름, 기기명 등)는 번역하지 않습니다.
// ------------------------------------------------------------
import { createContext, useContext, useEffect, useState, useCallback, useMemo } from 'react';

const STORAGE_KEY = 'ptdl-lang'; // 브라우저(localStorage)에 저장되는 이름

export const DICT = {
  // ══════════════ 공통 ══════════════
  'common.loading': { ko: '불러오는 중...', en: 'Loading...' },
  'common.checking': { ko: '확인 중...', en: 'Checking...' },
  'common.processing': { ko: '처리 중...', en: 'Processing...' },
  'common.saving': { ko: '저장 중...', en: 'Saving...' },
  'common.save': { ko: '저장', en: 'Save' },
  'common.cancel': { ko: '취소', en: 'Cancel' },
  'common.edit': { ko: '수정', en: 'Edit' },
  'common.delete': { ko: '삭제', en: 'Delete' },
  'common.approve': { ko: '승인', en: 'Approve' },
  'common.reject': { ko: '거절', en: 'Reject' },
  'common.today': { ko: '오늘', en: 'Today' },
  'common.count': { ko: '{n}건', en: '{n}' },
  'common.name': { ko: '이름', en: 'Name' },
  'common.email': { ko: '이메일', en: 'Email' },
  'common.date': { ko: '날짜', en: 'Date' },
  'common.unknown': { ko: '(알수없음)', en: '(unknown)' },
  'common.saveFailed': { ko: '저장 실패: {msg}', en: 'Save failed: {msg}' },
  'common.actionFailed': { ko: '처리 실패: {msg}', en: 'Action failed: {msg}' },
  'common.cancelFailed': { ko: '취소 실패: {msg}', en: 'Cancellation failed: {msg}' },
  'common.dept': { ko: '세종대학교 스마트생명산업융합학과', en: 'Sejong University · Dept. of Smart Bio-Industry Convergence' },
  'common.namePlaceholder': { ko: '예: 홍길동', en: 'e.g. Gildong Hong' },
  'common.seedNotFound': { ko: '해당 코드의 종자를 찾을 수 없습니다.', en: 'No seed found with this code.' },
  'common.enterValidCode': { ko: '먼저 유효한 종자 코드를 입력하세요.', en: 'Please enter a valid seed code first.' },
  'common.qtyPositive': { ko: '수량은 0보다 큰 숫자여야 합니다.', en: 'Quantity must be a number greater than 0.' },
  'common.dow': { ko: '일,월,화,수,목,금,토', en: 'Sun,Mon,Tue,Wed,Thu,Fri,Sat' },
  'common.yearMonth': { ko: '{y}년 {m}월', en: '{mname} {y}' },
  'common.prevMonth': { ko: '이전달', en: 'Prev' },
  'common.nextMonth': { ko: '다음달', en: 'Next' },
  'common.eg': { ko: '예:', en: 'e.g.' },
  'common.noRecords': { ko: '내역이 없습니다.', en: 'No records.' },

  // ══════════════ 상단 메뉴(Nav) ══════════════
  'nav.title': { ko: 'PTDL 연구실 포털', en: 'PTDL Lab Portal' },
  'nav.logout': { ko: '로그아웃', en: 'Log out' },
  'nav.langToggle': { ko: 'English', en: '한글' }, // 버튼에는 "바꿀 언어"를 표시
  'nav.tab.search': { ko: '종자 검색', en: 'Seed Search' },
  'nav.tab.requests': { ko: '종자 요청', en: 'Seed Requests' },
  'nav.tab.reservations': { ko: '실험실 예약', en: 'Lab Reservations' },
  'nav.tab.beds': { ko: '베드 예약', en: 'Bed Reservations' },
  'nav.tab.io': { ko: '입출고 기록', en: 'Stock In/Out Log' },
  'nav.tab.manage': { ko: '종자 등록·관리', en: 'Seed Entry & Management' },
  'nav.tab.wildStatus': { ko: '야생벼 현황', en: 'Wild Rice Status' },
  'nav.tab.wildManage': { ko: '야생벼 관리', en: 'Wild Rice Management' },
  'nav.group.seed': { ko: '종자', en: 'Seeds' },
  'nav.group.wild': { ko: '야생벼', en: 'Wild Rice' },
  'nav.group.facility': { ko: '시설 예약', en: 'Facility Booking' },
  'nav.group.admin': { ko: '포털 관리', en: 'Portal Admin' },
  'common.comingSoon': { ko: '준비 중인 페이지입니다.', en: 'This page is coming soon.' },
  'nav.tab.approvals': { ko: '가입 승인', en: 'Sign-up Approvals' },
  'nav.tab.audit': { ko: '수정 이력', en: 'Audit Log' },
  'nav.tab.board': { ko: '게시판', en: 'Board' },

  // ---------- 게시판 ----------
  'board.title': { ko: '게시판', en: 'Board' },
  'board.subtitle': { ko: '공지사항, 홈페이지 수정 제안, 질문 등 자유롭게 글을 올려주세요.', en: 'Post notices, website suggestions, questions and more.' },
  'board.write': { ko: '글쓰기', en: 'New post' },
  'board.writeTitle': { ko: '글쓰기', en: 'New post' },
  'board.editTitle': { ko: '글 수정', en: 'Edit post' },
  'board.cat.all': { ko: '전체', en: 'All' },
  'board.cat.notice': { ko: '공지', en: 'Notice' },
  'board.cat.suggestion': { ko: '수정 제안', en: 'Suggestion' },
  'board.cat.question': { ko: '질문', en: 'Question' },
  'board.cat.general': { ko: '자유', en: 'General' },
  'board.status.received': { ko: '접수', en: 'Received' },
  'board.status.reviewing': { ko: '검토중', en: 'Reviewing' },
  'board.status.done': { ko: '반영완료', en: 'Done' },
  'board.status.hold': { ko: '보류', en: 'On hold' },
  'board.pinned': { ko: '공지', en: 'Pinned' },
  'board.hasFiles': { ko: '첨부파일 있음', en: 'Has attachments' },
  'board.col.num': { ko: '번호', en: 'No.' },
  'board.col.cat': { ko: '분류', en: 'Category' },
  'board.col.title': { ko: '제목', en: 'Title' },
  'board.col.author': { ko: '작성자', en: 'Author' },
  'board.col.date': { ko: '작성일', en: 'Date' },
  'board.col.views': { ko: '조회', en: 'Views' },
  'board.totalCount': { ko: '전체 {n}건', en: '{n} posts' },
  'board.searchResult': { ko: "'{q}' 검색 결과 {n}건", en: "{n} results for '{q}'" },
  'board.empty': { ko: '아직 글이 없습니다. 첫 글을 써보세요!', en: 'No posts yet. Be the first to write one!' },
  'board.noResult': { ko: '검색 결과가 없습니다.', en: 'No results.' },
  'board.err.load': { ko: '글 목록을 불러오지 못했어요: {msg}', en: 'Could not load posts: {msg}' },
  'board.search.titleBody': { ko: '제목+내용', en: 'Title + body' },
  'board.search.title': { ko: '제목', en: 'Title' },
  'board.search.author': { ko: '작성자', en: 'Author' },
  'board.search.placeholder': { ko: '검색어 입력', en: 'Search' },
  'board.search.button': { ko: '검색', en: 'Search' },
  'board.search.reset': { ko: '전체 보기', en: 'Clear' },
  'board.notFound': { ko: '글을 찾을 수 없어요. 삭제되었을 수 있어요.', en: 'Post not found. It may have been deleted.' },
  'board.toList': { ko: '목록', en: 'Back to list' },
  'board.edited': { ko: '수정됨 {d}', en: 'Edited {d}' },
  'board.views': { ko: '조회 {n}', en: '{n} views' },
  'board.attachments': { ko: '첨부파일 {n}개 (누르면 다운로드)', en: '{n} attachment(s) (click to download)' },
  'board.err.download': { ko: '파일을 내려받지 못했어요. 잠시 후 다시 시도해 주세요.', en: 'Could not download the file. Please try again.' },
  'board.adminTools': { ko: '관리자', en: 'Admin' },
  'board.pin': { ko: '📌 상단 고정', en: '📌 Pin to top' },
  'board.unpin': { ko: '고정 해제', en: 'Unpin' },
  'board.statusLabel': { ko: '진행상태', en: 'Status' },
  'board.confirmDelete': { ko: '이 글을 삭제할까요? 첨부파일과 댓글도 함께 지워지고 되돌릴 수 없어요.', en: 'Delete this post? Its attachments and comments will also be deleted. This cannot be undone.' },
  'board.err.delete': { ko: '삭제 실패: {msg}', en: 'Delete failed: {msg}' },
  'board.comments': { ko: '댓글 {n}', en: 'Comments ({n})' },
  'board.noComments': { ko: '아직 댓글이 없어요.', en: 'No comments yet.' },
  'board.authorMark': { ko: '작성자', en: 'Author' },
  'board.commentPlaceholder': { ko: '댓글을 입력하세요', en: 'Write a comment' },
  'board.commentSubmit': { ko: '댓글 등록', en: 'Post comment' },
  'board.confirmDeleteComment': { ko: '댓글을 삭제할까요?', en: 'Delete this comment?' },
  'board.err.comment': { ko: '댓글 등록 실패: {msg}', en: 'Could not post comment: {msg}' },
  'board.saving': { ko: '저장 중...', en: 'Saving...' },
  'board.titlePlaceholder': { ko: '제목을 입력하세요', en: 'Title' },
  'board.body': { ko: '내용', en: 'Body' },
  'board.bodyPlaceholder': { ko: '내용을 입력하세요', en: 'Write your post' },
  'board.suggestionHint': { ko: '수정 제안은 관리자가 확인한 뒤 진행상태(접수 → 검토중 → 반영완료/보류)를 바꿔 드려요. 화면 캡처를 첨부하면 이해가 빨라요.', en: 'An admin will update the status (Received → Reviewing → Done/On hold). Attaching a screenshot helps.' },
  'board.suggestionPlaceholder': { ko: '예)\n· 어느 화면인가요? 종자 요청 탭\n· 지금은 어떤가요? 용도/사유가 선택 입력\n· 어떻게 바뀌면 좋을까요? 필수 입력으로', en: 'e.g.\n· Which page? Seed Requests\n· What happens now? Purpose is optional\n· What should change? Make it required' },
  'board.attachLabel': { ko: '사진·파일 첨부 (최대 {n}개, 파일당 {mb}MB)', en: 'Photos & files (up to {n}, {mb} MB each)' },
  'board.addFiles': { ko: '+ 파일 선택', en: '+ Choose files' },
  'board.newFile': { ko: '새 파일', en: 'new' },
  'board.pinCheckbox': { ko: '📌 목록 맨 위에 공지로 고정', en: '📌 Pin to the top of the list' },
  'board.submit': { ko: '등록', en: 'Post' },
  'board.saveEdit': { ko: '수정 완료', en: 'Save changes' },
  'board.uploading': { ko: '파일 올리는 중... ({i}/{n})', en: 'Uploading files... ({i}/{n})' },
  'board.err.titleRequired': { ko: '제목을 입력해 주세요.', en: 'Please enter a title.' },
  'board.err.bodyRequired': { ko: '내용을 입력해 주세요.', en: 'Please enter the body.' },
  'board.err.noticeAdminOnly': { ko: '공지 분류는 관리자(종자실 담당자·승인자·개발자)만 쓸 수 있어요.', en: 'Only admins can post notices.' },
  'board.err.noPermission': { ko: '이 글을 수정할 권한이 없어요.', en: "You don't have permission to edit this post." },
  'board.err.fileTooBig': { ko: '{mb}MB가 넘는 파일은 올릴 수 없어요: {names}', en: 'Files over {mb} MB cannot be uploaded: {names}' },
  'board.err.tooManyFiles': { ko: '파일은 최대 {n}개까지 첨부할 수 있어요.', en: 'You can attach up to {n} files.' },
  'board.err.upload': { ko: "'{name}' 파일을 올리지 못했어요: {msg}", en: "Could not upload '{name}': {msg}" },

  // ── 역할 이름 ──
  'role.staff': { ko: '종자실 담당자', en: 'Seed Room Manager' },
  'role.supervisor': { ko: '승인자', en: 'Supervisor' },
  'role.researcher': { ko: '연구원', en: 'Researcher' },
  'role.developer': { ko: '개발자', en: 'Developer' },

  // ── 입출고 구분 (DB에는 한글로 저장된 고정 값 → 화면 표시만 번역) ──
  'txType.입고': { ko: '입고', en: 'In' },
  'txType.출고': { ko: '출고', en: 'Out' },
  'txType.정정': { ko: '정정', en: 'Correction' },
  'txType.초기등록': { ko: '초기등록', en: 'Initial entry' },

  // ── 단위 (DB에는 'g' / '립'으로 저장) ──
  'unit.립': { ko: '립', en: 'grains' },
  'unit.grainQty': { ko: '{q}립 (약 {g}g)', en: '{q} grains (≈{g} g)' },

  // ══════════════ 종자 항목 이름 ══════════════
  'field.code': { ko: '종자코드', en: 'Seed Code' },
  'field.codeShort': { ko: '코드', en: 'Code' },
  'field.crop': { ko: '작물', en: 'Crop' },
  'field.variety': { ko: '품종명', en: 'Variety' },
  'field.varietyShort': { ko: '품종', en: 'Variety' },
  'field.cropVariety': { ko: '작물/품종', en: 'Crop/Variety' },
  'field.harvestYear': { ko: '수확연도', en: 'Harvest Year' },
  'field.year': { ko: '연도', en: 'Year' },
  'field.location': { ko: '보관위치', en: 'Storage Location' },
  'field.locationShort': { ko: '위치', en: 'Location' },
  'field.qtyG': { ko: '재고(g)', en: 'Stock (g)' },
  'field.qty': { ko: '재고', en: 'Stock' },
  'field.origin': { ko: '도입기관', en: 'Source Institution' },
  'field.region': { ko: '재배지역', en: 'Cultivation Region' },
  'field.notes': { ko: '비고', en: 'Notes' },

  // ══════════════ 종자 검색 페이지 ══════════════
  'search.placeholder': {
    ko: '종자 코드 또는 품종명으로 검색 (예: 52200, 밀크씨슬)',
    en: 'Search by seed code or variety name (e.g. 52200, 밀크씨슬)',
  },
  'search.sort.desc': { ko: '수확연도 내림차순 (최신순)', en: 'Harvest year: newest first' },
  'search.sort.asc': { ko: '수확연도 오름차순 (오래된순)', en: 'Harvest year: oldest first' },
  'search.searching': { ko: '검색 중...', en: 'Searching...' },
  'search.resultCount': { ko: '검색 결과: {n}건', en: 'Results: {n}' },
  'search.noResult': {
    ko: '검색 결과가 없습니다. 다른 코드나 품종명으로 검색해보세요.',
    en: 'No results found. Try a different code or variety name.',
  },
  'search.groupCount': { ko: '종자 {n}개', en: '{n} seeds' },
  'search.groupBulk': { ko: '벌크 {n}', en: 'Bulk {n}' },
  'search.groupSingle': { ko: '싱글 {n}', en: 'Single {n}' },
  'search.groupHint': { ko: '줄을 누르면 벌크·싱글 종자가 펼쳐집니다', en: 'Click a row to see its bulk and single seeds' },
  'search.noResultShort': { ko: '검색 결과가 없습니다.', en: 'No results found.' },
  'search.codeOrVariety': { ko: '종자 코드 또는 품종명으로 검색', en: 'Search by seed code or variety' },

  // ── 종자 상세 팝업 ──
  'detail.genPedigree': { ko: '세대 / Pedigree', en: 'Generation / Pedigree' },
  'detail.fixedLine': { ko: '🔒 고정계통', en: '🔒 Fixed line' },
  'detail.loadingLineage': { ko: '계보 불러오는 중...', en: 'Loading lineage...' },
  'detail.lineage': { ko: '세대 계보', en: 'Lineage' },
  'detail.unregistered': { ko: '미등록', en: 'Not registered' },
  'detail.group': { ko: '묶음 {n}개', en: 'Group of {n}' },
  'detail.groupMembers': { ko: "'{code}' 묶음 구성 종자 (섞어 파종)", en: "Seeds in group '{code}' (mixed sowing)" },
  'detail.groupChildren': { ko: "'{code}' 묶음을 섞어 파종해서 얻은 종자 ({n})", en: "Seeds from mixed sowing of group '{code}' ({n})" },
  'detail.current': { ko: '현재', en: 'current' },
  'detail.children': { ko: '이 종자를 심어서 얻은 종자 ({n})', en: 'Seeds derived from this seed ({n})' },
  'detail.tx.date': { ko: '일자', en: 'Date' },
  'detail.tx.type': { ko: '구분', en: 'Type' },
  'detail.tx.change': { ko: '변동', en: 'Change' },
  'detail.tx.by': { ko: '담당자', en: 'Handled by' },

  // ══════════════ 로그인 / 가입 ══════════════
  'login.title': { ko: '종자실 재고 관리', en: 'Seed Inventory' },
  'login.signin': { ko: '로그인', en: 'Log in' },
  'login.signupTab': { ko: '처음이신가요? (가입)', en: 'New here? (Sign up)' },
  'login.signupBtn': { ko: '가입하기', en: 'Sign up' },
  'login.nameLabel': { ko: '이름 *', en: 'Name *' },
  'login.emailLabel': { ko: '이메일 *', en: 'Email *' },
  'login.pwLabel': { ko: '비밀번호 *', en: 'Password *' },
  'login.pwPlaceholder': { ko: '6자 이상', en: 'At least 6 characters' },
  'login.err.fillAll': { ko: '이름, 이메일, 비밀번호를 모두 입력하세요.', en: 'Please enter your name, email and password.' },
  'login.err.fillSignin': { ko: '이메일과 비밀번호를 입력하세요.', en: 'Please enter your email and password.' },
  'login.err.signup': { ko: '가입 실패: {msg}', en: 'Sign-up failed: {msg}' },
  'login.err.profile': { ko: '프로필 생성 실패: {msg}', en: 'Failed to create profile: {msg}' },
  'login.err.signin': { ko: '로그인 실패: {msg}', en: 'Login failed: {msg}' },
  'login.ok.signup': {
    ko: '가입 신청이 완료되었습니다. 이메일 확인이 켜져 있다면 메일함을 확인한 뒤 로그인해주세요. 로그인 후에는 관리자 승인을 기다려야 이용할 수 있습니다.',
    en: 'Your sign-up request has been submitted. If email confirmation is enabled, check your inbox before logging in. After logging in, you can use the site once an administrator approves your account.',
  },
  'login.help': {
    ko: "가입 신청 후에는 관리자(담당자/승인자)의 승인이 있어야 사이트를 이용할 수 있습니다. 승인 전까지는 '승인 대기중' 화면이 표시됩니다. 담당자 권한이 필요하면 연구실 관리자(Supabase 프로젝트 소유자)에게 요청해 role을 변경해달라고 하세요.",
    en: "After signing up, an administrator (manager/supervisor) must approve your account before you can use the site. Until then, a 'Pending approval' screen is shown. If you need manager permissions, ask the lab administrator (Supabase project owner) to change your role.",
  },

  // ── 이름 입력(welcome) ──
  'welcome.title': { ko: '거의 다 됐습니다 👋', en: 'Almost there 👋' },
  'welcome.subtitle': { ko: '마지막으로 이름만 알려주세요', en: 'Just tell us your name' },
  'welcome.err.name': { ko: '이름을 입력해주세요.', en: 'Please enter your name.' },
  'welcome.start': { ko: '시작하기', en: 'Get started' },

  // ── 승인 대기(pending) ──
  'pending.title': { ko: '가입 승인 대기중입니다 ⏳', en: 'Your account is pending approval ⏳' },
  'pending.body': {
    ko: '관리자(담당자/승인자)가 가입 신청을 확인한 뒤 승인하면 이용하실 수 있습니다. 승인이 늦어지면 연구실 관리자에게 직접 문의해주세요.',
    en: 'You can use the site once an administrator (manager/supervisor) reviews and approves your request. If approval takes a while, please contact the lab administrator directly.',
  },
  'rejected.title': { ko: '가입이 거절되었습니다', en: 'Your sign-up was rejected' },
  'rejected.body': {
    ko: '관리자가 가입 신청을 거절했습니다. 사유가 궁금하시면 연구실 관리자에게 문의해주세요.',
    en: 'An administrator rejected your sign-up request. Please contact the lab administrator for details.',
  },
  'pending.refresh': { ko: '상태 새로고침', en: 'Refresh status' },

  // ══════════════ 가입 승인(approvals) ══════════════
  'approvals.pendingTitle': { ko: '가입 승인 대기 ({n})', en: 'Pending sign-ups ({n})' },
  'approvals.noPending': { ko: '승인 대기 중인 가입 신청이 없습니다.', en: 'No pending sign-up requests.' },
  'approvals.joined': { ko: '가입일', en: 'Joined' },
  'approvals.allTitle': { ko: '전체 계정 ({n})', en: 'All accounts ({n})' },
  'approvals.role': { ko: '역할', en: 'Role' },
  'approvals.status': { ko: '상태', en: 'Status' },
  'approvals.noAccounts': { ko: '계정이 없습니다.', en: 'No accounts.' },
  'approvals.approved': { ko: '승인됨', en: 'Approved' },
  'approvals.rejected': { ko: '거절됨', en: 'Rejected' },
  'approvals.reapprove': { ko: '다시 승인', en: 'Approve again' },
  'approvals.noEmail': { ko: '이메일 없음', en: 'no email' },
  'approvals.confirm': { ko: '{name}({email}) 님의 가입을 {action}할까요?', en: '{action} the sign-up of {name} ({email})?' },
  'approvals.roleHelp': {
    ko: '담당자/승인자 역할 변경은 아직 이 화면에서 지원하지 않습니다. Supabase 대시보드 → Table Editor → profiles 테이블에서 role 값을 직접 수정해주세요.',
    en: 'Changing roles (manager/supervisor) is not yet supported on this screen. Edit the role value directly in Supabase Dashboard → Table Editor → profiles.',
  },

  // ══════════════ 수정 이력(audit) ══════════════
  'audit.title': { ko: '수정 이력 (개발자 전용)', en: 'Audit Log (developers only)' },
  'audit.desc': {
    ko: '종자·입출고·요청·예약(실험실/베드) 데이터의 추가·수정·삭제 기록입니다. 누가, 언제, 무엇을 바꿨는지 확인할 수 있습니다.',
    en: 'Records of additions, edits and deletions to seeds, stock logs, requests and reservations (lab/bed). See who changed what, and when.',
  },
  'audit.allTables': { ko: '전체 테이블', en: 'All tables' },
  'audit.searchPlaceholder': { ko: '종자코드·이름 등으로 검색', en: 'Search by seed code, name, etc.' },
  'audit.when': { ko: '일시', en: 'Date/Time' },
  'audit.table': { ko: '테이블', en: 'Table' },
  'audit.item': { ko: '항목', en: 'Item' },
  'audit.action': { ko: '동작', en: 'Action' },
  'audit.by': { ko: '담당자', en: 'Changed by' },
  'audit.noRecords': { ko: '기록이 없습니다.', en: 'No records.' },
  'audit.details': { ko: '자세히 →', en: 'Details →' },
  'audit.inserted': { ko: '새로 추가된 내용', en: 'Added content' },
  'audit.deleted': { ko: '삭제 직전 내용', en: 'Content before deletion' },
  'audit.changedOnly': { ko: '바뀐 항목만 표시', en: 'Changed fields only' },
  'audit.noChange': { ko: '실제로 값이 바뀐 항목이 없습니다.', en: 'No values actually changed.' },
  'audit.field': { ko: '항목', en: 'Field' },
  'audit.value': { ko: '값', en: 'Value' },
  'audit.before': { ko: '수정 전', en: 'Before' },
  'audit.after': { ko: '수정 후', en: 'After' },
  'audit.empty': { ko: '(비어있음)', en: '(empty)' },
  'audit.tbl.seeds': { ko: '종자', en: 'Seeds' },
  'audit.tbl.seed_transactions': { ko: '입출고기록', en: 'Stock log' },
  'audit.tbl.seed_requests': { ko: '종자요청', en: 'Seed requests' },
  'audit.tbl.lab_reservations': { ko: '실험실예약', en: 'Lab reservations' },
  'audit.tbl.bed_reservations': { ko: '베드예약', en: 'Bed reservations' },
  'audit.tbl.wild_rice': { ko: '야생벼', en: 'Wild rice' },
  'audit.tbl.wild_rice_notes': { ko: '야생벼 특이사항', en: 'Wild rice notes' },
  'audit.act.INSERT': { ko: '추가', en: 'Added' },
  'audit.act.UPDATE': { ko: '수정', en: 'Edited' },
  'audit.act.DELETE': { ko: '삭제', en: 'Deleted' },

  // ══════════════ 입출고 기록(io) ══════════════
  'io.formTitle': { ko: '입출고 기록하기', en: 'Record stock in/out' },
  'io.codeLabel': { ko: '종자 코드 *', en: 'Seed code *' },
  'io.codePlaceholder': { ko: '코드 입력', en: 'Enter code' },
  'io.locationLabel': { ko: '위치', en: 'Location' },
  'io.currentStock': { ko: '현재 재고', en: 'Current stock' },
  'io.typeLabel': { ko: '구분 *', en: 'Type *' },
  'io.qtyLabel': { ko: '수량 (g) *', en: 'Quantity (g) *' },
  'io.qtyPlaceholder': { ko: '예: 50', en: 'e.g. 50' },
  'io.dateLabel': { ko: '일자', en: 'Date' },
  'io.noteLabel': { ko: '사유/용도', en: 'Reason/Purpose' },
  'io.notePlaceholder': { ko: '예: 파종용 반출', en: 'e.g. taken out for sowing' },
  'io.submit': { ko: '기록하기', en: 'Record' },
  'io.confirmNegative': {
    ko: '처리 후 재고가 음수({next})가 됩니다. 현재 재고({cur}g)보다 많은 출고입니다. 그래도 기록할까요?',
    en: 'Stock will become negative ({next}). This is more than the current stock ({cur} g). Record anyway?',
  },
  'io.err.record': { ko: '기록 실패: {msg}', en: 'Failed to record: {msg}' },
  'io.err.stock': { ko: '재고 반영 실패: {msg}', en: 'Failed to update stock: {msg}' },
  'io.ok': { ko: '기록되었습니다. 처리 후 재고: {next}g', en: 'Recorded. Stock after: {next} g' },
  'io.logTitle': { ko: '최근 입출고 내역', en: 'Recent stock in/out' },
  'io.logFilter': { ko: '종자코드로 필터링', en: 'Filter by seed code' },
  'io.col.qty': { ko: '수량', en: 'Qty' },
  'io.col.after': { ko: '처리후재고', en: 'Stock after' },

  // ══════════════ 종자 요청(requests) ══════════════
  'req.status.pending': { ko: '대기중(승인전)', en: 'Pending (awaiting approval)' },
  'req.status.approved': { ko: '승인됨(출고대기)', en: 'Approved (awaiting release)' },
  'req.status.fulfilled': { ko: '완료', en: 'Completed' },
  'req.status.rejected': { ko: '거절됨', en: 'Rejected' },
  'req.status.cancelled': { ko: '취소됨', en: 'Cancelled' },
  'req.err.noteRequired': { ko: '용도/사유를 입력해 주세요.', en: 'Please enter the purpose/reason.' },
  'req.cancelRequest': { ko: '요청 취소', en: 'Cancel request' },
  'req.confirmCancel': { ko: '{code} 요청을 취소할까요? 취소한 요청은 되돌릴 수 없어요.', en: 'Cancel the request for {code}? This cannot be undone.' },
  'req.err.cancel': { ko: '취소 실패: {msg}', en: 'Cancel failed: {msg}' },
  'req.err.cancelTooLate': { ko: '이미 승인되었거나 처리된 요청이라 취소할 수 없어요. 취소가 필요하면 승인자에게 문의해 주세요.', en: 'This request has already been approved or processed, so it cannot be cancelled. Please contact a supervisor.' },
  'req.rejectReasonLabel': { ko: '거절 사유 (요청자에게 보여집니다)', en: 'Reason for rejection (shown to the requester)' },
  'req.rejectReasonPlaceholder': { ko: '예: 재고 부족, 다른 종자로 대체 요청 바람', en: 'e.g. insufficient stock, please request a different seed' },
  'req.rejectConfirm': { ko: '거절하기', en: 'Reject' },
  'req.rejectReasonShow': { ko: '거절 사유: {reason}', en: 'Reason: {reason}' },
  'req.formTitle': { ko: '종자 요청하기', en: 'Request seeds' },
  'req.codePlaceholder': { ko: '코드 입력 (오른쪽 목록에서 클릭해도 됩니다)', en: 'Enter code (or click one in the list on the right)' },
  'req.qtyLabel': { ko: '필요 수량 *', en: 'Quantity needed *' },
  'req.qtyPlaceholder': { ko: '예: 20', en: 'e.g. 20' },
  'req.unitLabel': { ko: '단위', en: 'Unit' },
  'req.noteLabel': { ko: '용도/사유 *', en: 'Purpose/Reason *' },
  'req.notePlaceholder': { ko: '예: OO 실험용', en: 'e.g. for XX experiment' },
  'req.grainHint': { ko: '약 {g}g 로 환산되어 재고에 반영됩니다 (100립 = 2g 기준)', en: 'Converted to about {g} g for stock (based on 100 grains = 2 g)' },
  'req.submitting': { ko: '제출 중...', en: 'Submitting...' },
  'req.submit': { ko: '요청 제출', en: 'Submit request' },
  'req.err.submit': { ko: '요청 실패: {msg}', en: 'Request failed: {msg}' },
  'req.ok.submit': { ko: '요청이 등록되었습니다. 승인자 확인 후 담당자가 처리하면 상태가 바뀝니다.', en: 'Request submitted. Its status will change once a supervisor approves it and a manager processes it.' },
  'req.err.enterCode': { ko: '종자 코드를 입력하세요.', en: 'Please enter a seed code.' },
  'req.confirmReject': { ko: '이 요청을 거절할까요?', en: 'Reject this request?' },
  'req.confirmApprove': { ko: '{code} {qty} 요청을 승인할까요? (승인 후 담당자가 출고 처리합니다)', en: 'Approve the request for {code} {qty}? (A manager will release it after approval)' },
  'req.err.seedMissing': { ko: '연결된 종자를 찾을 수 없습니다.', en: 'The linked seed could not be found.' },
  'req.confirmNegative': { ko: '처리 후 재고가 음수({next}g)가 됩니다. 그래도 처리할까요?', en: 'Stock will become negative ({next} g). Process anyway?' },
  'req.confirmFulfill': { ko: '{code} ({variety}) {qty} 출고 처리할까요?', en: 'Release {qty} of {code} ({variety})?' },
  'req.reason': { ko: '사유', en: 'Reason' },
  'req.listTitle': { ko: '등록된 종자 목록', en: 'Registered seeds' },
  'req.myTitle': { ko: '나의 요청 내역 ({n})', en: 'My requests ({n})' },
  'req.date': { ko: '요청일', en: 'Requested' },
  'req.qty': { ko: '수량', en: 'Qty' },
  'req.status': { ko: '상태', en: 'Status' },
  'req.requester': { ko: '요청자', en: 'Requester' },
  'req.noMine': { ko: '아직 요청한 내역이 없습니다.', en: "You haven't made any requests yet." },
  'req.awaitApprovalTitle': { ko: '승인 대기 중인 요청 ({n})', en: 'Requests awaiting approval ({n})' },
  'req.noAwaitApproval': { ko: '승인 대기 중인 요청이 없습니다.', en: 'No requests awaiting approval.' },
  'req.awaitFulfillTitle': { ko: '처리(출고) 대기 중인 요청 ({n})', en: 'Requests awaiting release ({n})' },
  'req.awaitFulfillHelp': { ko: '승인자가 승인한 요청만 여기 나타납니다.', en: 'Only requests approved by a supervisor appear here.' },
  'req.noAwaitFulfill': { ko: '처리 대기 중인 요청이 없습니다.', en: 'No requests awaiting release.' },
  'req.fulfill': { ko: '처리(출고)', en: 'Release' },
  'req.allTitle': { ko: '전체 요청 내역', en: 'All requests' },
  'req.noAll': { ko: '요청 내역이 없습니다.', en: 'No requests.' },

  // ══════════════ 데이터 등록·관리(manage) ══════════════
  'manage.editTitle': { ko: '종자 수정', en: 'Edit seed' },
  'manage.addTitle': { ko: '종자 1건 등록', en: 'Add one seed' },
  'manage.codeLabel': { ko: '종자 코드 (고유값) *', en: 'Seed code (unique) *' },
  'manage.dupCode': { ko: '⚠ 이미 등록된 종자 코드입니다.', en: '⚠ This seed code is already registered.' },
  'manage.cropLabel': { ko: '작물명 *', en: 'Crop *' },
  'manage.varietyLabel': { ko: '품종명 *', en: 'Variety *' },
  'manage.sciLabel': { ko: '학명', en: 'Scientific name' },
  'manage.harvestLabel': { ko: '수확연도', en: 'Harvest year' },
  'manage.locationLabel': { ko: '보관 위치', en: 'Storage location' },
  'manage.qtyLabel': { ko: '재고량 (g)', en: 'Stock (g)' },
  'manage.originLabel': { ko: '도입기관', en: 'Source institution' },
  'manage.originYearLabel': { ko: '도입연도', en: 'Year introduced' },
  'manage.regionLabel': { ko: '재배 지역 (조건)', en: 'Cultivation region (conditions)' },
  'manage.parentLabel': { ko: '모종자 코드 (선택 · 섞어 파종했으면 대표 코드만, 예: 52200)', en: 'Parent seed code (optional · for mixed sowing use the group code, e.g. 52200)' },
  'manage.parentMissing': { ko: '아직 등록되지 않은 모종자 코드예요. 그래도 등록할 수 있고, 나중에 모종자가 등록되면 세대·Pedigree가 자동으로 다시 계산됩니다. (알고 있으면 아래에 직접 입력해 두세요)', en: 'This parent code is not registered yet. You can still save; generation and pedigree will be recalculated automatically once the parent is registered. (Enter them below if you know them.)' },
  'manage.parentGenUnknown': { ko: '모종자의 세대 정보가 비어 있어 자동 계산을 할 수 없어요. 아래에 직접 입력해 주세요.', en: "The parent seed has no generation recorded, so it can't be calculated automatically. Please enter it below." },
  'manage.ok.descUpdated': { ko: '뒷세대 종자 {n}건의 세대·Pedigree도 자동으로 갱신했습니다.', en: 'Generation/pedigree of {n} descendant seed(s) updated automatically.' },
  'manage.bulkFailures': { ko: '저장하지 못한 줄 (붙여넣은 내용은 지우지 않았어요):', en: 'Rows that could not be saved (pasted text was kept):' },
  'manage.recalc': { ko: '세대·Pedigree 전체 다시 계산', en: 'Recalculate all generations/pedigrees' },
  'manage.recalcBusy': { ko: '계산 중...', en: 'Recalculating...' },
  'manage.recalcConfirm': { ko: '등록된 모든 종자의 세대·Pedigree를 모종자 기준으로 다시 계산합니다. 모종자가 등록된 종자는 계산값으로 바뀝니다. 진행할까요? (먼저 엑셀 백업을 받아두는 것을 권장해요)', en: 'This recalculates generation and pedigree for every seed based on its parent. Seeds with a registered parent will be overwritten with calculated values. Continue? (Backing up to Excel first is recommended.)' },
  'manage.recalcResult': { ko: '{n}건의 세대·Pedigree가 갱신되었습니다.', en: '{n} seed(s) updated.' },
  'manage.indivLabel': { ko: '개체 번호', en: 'Individual number' },
  'manage.indivPlaceholder': { ko: '종자 코드 끝에서 자동 입력 (예: 52200-3 → 3)', en: 'Filled from the seed code (e.g. 52200-3 → 3)' },
  'manage.indivAuto': { ko: '종자 코드 끝에서 자동으로 채웠어요. 다르면 직접 고치세요. (벌크 -B는 Pedigree 끝에 -B로 붙어요)', en: 'Filled automatically from the seed code. Edit it if different. (Bulk -B is appended to the pedigree as -B.)' },
  'manage.indivManual': { ko: '직접 입력한 값이에요. 칸을 비우면 다시 코드에서 자동으로 채워요.', en: 'Entered manually. Clear the field to fill it from the seed code again.' },
  'manage.autoGenLabel': { ko: '세대 / Pedigree (자동계산)', en: 'Generation / Pedigree (auto)' },
  'manage.genLabel': { ko: '세대 (F1, F2...)', en: 'Generation (F1, F2...)' },
  'manage.notesPlaceholder': { ko: '특이사항', en: 'Remarks' },
  'manage.saveBtn': { ko: '저장하기', en: 'Save' },
  'manage.clear': { ko: '입력 지우기', en: 'Clear form' },
  'manage.err.required': { ko: '종자 코드, 작물명, 품종명은 필수 입력입니다.', en: 'Seed code, crop and variety are required.' },
  'manage.err.dup': { ko: '이미 등록된 종자 코드입니다.', en: 'This seed code is already registered.' },
  'manage.err.selfParent': { ko: '자기 자신이나 자기가 속한 대표 코드(예: 52200-1 → 52200)는 모종자로 지정할 수 없습니다.', en: 'A seed cannot use itself or its own group code (e.g. 52200-1 → 52200) as its parent.' },
  'manage.parentGroup': { ko: "대표 코드 '{code}' 묶음({n}개)을 섞어 파종한 것으로 계산해요. 섞은 세대는 Pedigree에 B로 표기됩니다.", en: "Calculated as a mixed sowing of group '{code}' ({n} seeds). The mixed generation is written as B in the pedigree." },
  'manage.groupOption': { ko: '묶음 {n}개 (섞어 파종)', en: 'Group of {n} (mixed sowing)' },
  'manage.err.needIndiv': { ko: '모종자를 지정했다면 개체 번호가 필요합니다. 종자 코드 끝이 -숫자 또는 -B가 아니면 개체 번호를 직접 입력해 주세요.', en: 'When a parent seed is set, enter an individual number so the pedigree can be calculated automatically.' },
  'manage.ok.saved': { ko: '저장되었습니다.', en: 'Saved.' },
  'manage.confirmDelete': { ko: "'{code}' 항목을 삭제할까요?", en: "Delete '{code}'?" },
  'manage.bulkTitle': { ko: '여러 건 한번에 붙여넣기', en: 'Paste multiple entries' },
  'manage.bulkHelp': {
    ko: '엑셀에서 아래 순서로 열을 맞춰 복사한 뒤 붙여넣으세요 (탭 구분). 재고는 g 단위, 모종자코드가 있으면 세대·Pedigree는 자동 계산됩니다.',
    en: 'Copy columns from Excel in the order below and paste them here (tab-separated). Stock is in grams; if a parent code is given, generation and pedigree are calculated automatically.',
  },
  'manage.bulkColumns': {
    ko: '종자코드 / 작물명 / 품종명 / 학명 / 수확연도 / 보관위치 / 재고량(g) / 도입기관 / 도입연도 / 재배지역 / 모종자코드 / 개체번호(비우면 코드에서 자동) / 세대(모종자없을때) / Pedigree(모종자없을때) / 비고',
    en: 'Seed code / Crop / Variety / Scientific name / Harvest year / Storage location / Stock (g) / Source institution / Year introduced / Cultivation region / Parent code / Individual no. (auto from code if blank) / Generation (if no parent) / Pedigree (if no parent) / Notes',
  },
  'manage.dupModeLabel': { ko: '기존에 등록된 코드와 겹칠 경우', en: 'If a code already exists' },
  'manage.dupSkip': { ko: '기존 데이터 유지 (건너뜀)', en: 'Keep existing data (skip)' },
  'manage.dupOverwrite': { ko: '덮어쓰기 (붙여넣은 내용으로 교체)', en: 'Overwrite (replace with pasted data)' },
  'manage.bulkBusy': { ko: '등록 중...', en: 'Registering...' },
  'manage.bulkSubmit': { ko: '붙여넣은 내용 등록하기', en: 'Register pasted data' },
  'manage.err.bulkEmpty': { ko: '붙여넣은 내용이 없습니다.', en: 'Nothing was pasted.' },
  'manage.bulkResult': {
    ko: '신규 {added}건 등록, 덮어쓰기 {updated}건, 건너뜀 {skipped}건 (자기참조·빈 값 등)',
    en: '{added} added, {updated} overwritten, {skipped} skipped (self-reference, empty values, etc.)',
  },
  'manage.bulkWarn': { ko: ', {n}건은 개체번호 누락으로 Pedigree 미계산', en: ', {n} without pedigree due to missing individual number' },
  'manage.allTitle': { ko: '전체 데이터 ({n}건)', en: 'All data ({n})' },
  'manage.exporting': { ko: '내보내는 중...', en: 'Exporting...' },
  'manage.export': { ko: '전체 데이터 백업 (엑셀)', en: 'Back up all data (Excel)' },
  'manage.exportHelp': {
    ko: '종자 목록·입출고기록·요청내역을 각각 시트로 담은 엑셀 파일이 즉시 다운로드됩니다. 정기적으로 받아두시면 만약의 상황에도 데이터를 복구할 수 있습니다.',
    en: 'Downloads an Excel file with the seed list, stock log and requests on separate sheets. Download it regularly so data can be recovered if anything goes wrong.',
  },
  'manage.findPlaceholder': { ko: '종자 코드 또는 품종명으로 찾기', en: 'Find by seed code or variety' },
  'manage.noData': { ko: '데이터가 없습니다.', en: 'No data.' },

  // ---- 야생벼 관리 (pages/wild/manage.js) ----
  'wild.addTitle': { ko: '야생벼 1건 등록', en: 'Add one wild rice entry' },
  'wild.editTitle': { ko: '야생벼 수정', en: 'Edit wild rice entry' },
  'wild.codeLabel': { ko: 'S.N (포트 고유번호) *', en: 'S.N (pot ID) *' },
  'wild.speciesLabel': { ko: 'Species (종명) *', en: 'Species *' },
  'wild.genomeLabel': { ko: 'Genome type', en: 'Genome type' },
  'wild.accessionLabel': { ko: 'IRGC No. (수집번호)', en: 'IRGC No. (accession)' },
  'wild.originLabel': { ko: 'Origin (원산지)', en: 'Origin' },
  'wild.habitatLabel': { ko: '환경 (서식지 환경)', en: 'Habitat environment' },
  'wild.habitatShort': { ko: '환경', en: 'Habitat' },
  'wild.potLabel': { ko: 'Pot (포트 종류)', en: 'Pot type' },
  'wild.dupCode': { ko: '⚠ 이미 등록된 S.N입니다.', en: '⚠ This S.N is already registered.' },
  'wild.err.required': { ko: 'S.N과 Species는 필수 입력입니다.', en: 'S.N and Species are required.' },
  'wild.err.dup': { ko: '이미 등록된 S.N입니다. 아래 목록에서 수정 버튼을 눌러 고쳐 주세요.', en: 'This S.N already exists. Use Edit in the list below.' },
  'wild.err.load': { ko: '야생벼 데이터를 불러오지 못했어요: {msg} (Supabase에 야생벼 SQL을 실행했는지 확인해 주세요)', en: 'Could not load wild rice data: {msg} (check that the wild rice SQL was run in Supabase)' },
  'wild.err.readFile': { ko: '파일을 읽지 못했어요: {msg}', en: 'Could not read the file: {msg}' },
  'wild.err.noRows': { ko: '읽을 수 있는 데이터 줄이 없어요.', en: 'No data rows were found.' },
  'wild.ok.saved': { ko: '저장되었습니다.', en: 'Saved.' },
  'wild.confirmDelete': { ko: "'{code}' ({species}) 포트를 삭제할까요?", en: "Delete pot '{code}' ({species})?" },
  'wild.bulkTitle': { ko: '여러 건 한번에 등록', en: 'Register multiple entries' },
  'wild.modeFile': { ko: '엑셀 파일 올리기', en: 'Upload Excel file' },
  'wild.modePaste': { ko: '붙여넣기', en: 'Paste' },
  'wild.fileHelp': { ko: '엑셀(.xlsx) 파일의 첫 번째 시트를 읽어요. 첫 줄에 아래 열 제목이 있으면 열 순서는 달라도 돼요. (*는 필수)', en: 'Reads the first sheet of an .xlsx file. If the first row has these headers, column order does not matter. (* required)' },
  'wild.pasteHelp': { ko: '엑셀에서 열 제목 줄까지 함께 복사해 붙여넣으세요. 제목 줄이 없으면 아래 순서대로 읽어요. (*는 필수)', en: 'Copy from Excel including the header row. Without a header row, columns are read in this order. (* required)' },
  'wild.template': { ko: '빈 양식 받기', en: 'Blank template' },
  'wild.previewBtn': { ko: '미리보기', en: 'Preview' },
  'wild.previewSummary': { ko: '등록할 수 있는 줄 {total}건 (새 데이터 {fresh}건, 이미 있는 S.N {dup}건)', en: '{total} rows ready ({fresh} new, {dup} existing S.N)' },
  'wild.noHeaderNote': { ko: '열 제목 줄을 찾지 못해서 S.N, Species, Genome type… 순서로 읽었어요. 아래 미리보기가 맞는지 확인해 주세요.', en: 'No header row found, so columns were read in the default order. Please check the preview.' },
  'wild.previewProblems': { ko: '등록에서 빠지는 줄 {n}건:', en: '{n} row(s) will be left out:' },
  'wild.problemLine': { ko: '{line}번째 줄 ({code}): {reason}', en: 'Row {line} ({code}): {reason}' },
  'wild.reason.noCode': { ko: 'S.N이 비어 있음', en: 'S.N is empty' },
  'wild.reason.noSpecies': { ko: 'Species가 비어 있음', en: 'Species is empty' },
  'wild.reason.dupInFile': { ko: '파일 안에 같은 S.N이 또 있음 (처음 나온 줄만 등록)', en: 'Duplicate S.N within the file (only the first is used)' },
  'wild.reason.dateCode': { ko: 'S.N이 날짜로 바뀐 것 같음 (엑셀에서 그 칸을 텍스트 형식으로 바꿔 주세요)', en: 'S.N looks like a date (set that column to Text in Excel)' },
  'wild.previewMore': { ko: '…외 {n}건', en: '…and {n} more' },
  'wild.dupModeLabel': { ko: '이미 등록된 S.N {n}건은 어떻게 할까요?', en: 'What to do with {n} existing S.N?' },
  'wild.dupOverwrite': { ko: '덮어쓰기 (파일 내용으로 교체)', en: 'Overwrite (replace with file data)' },
  'wild.bulkSubmit': { ko: '{n}건 저장하기', en: 'Save {n} rows' },
  'wild.bulkResult': { ko: '새로 등록 {added}건, 덮어쓰기 {updated}건, 건너뜀 {skipped}건.', en: '{added} added, {updated} overwritten, {skipped} skipped.' },
  'wild.bulkProblemsSkipped': { ko: '(파일에서 문제가 있던 {n}줄은 제외)', en: '({n} problem rows in the file were left out)' },
  'wild.bulkFailures': { ko: '저장하지 못한 줄:', en: 'Rows that could not be saved:' },
  'wild.allTitle': { ko: '전체 야생벼 ({n}포트 · {s}종)', en: 'All wild rice ({n} pots · {s} species)' },
  'wild.export': { ko: '엑셀로 내려받기', en: 'Download Excel' },
  'wild.exportHelp': { ko: '내려받은 파일은 올릴 때와 같은 형식이라, 엑셀에서 고친 뒤 다시 올리면(덮어쓰기) 한 번에 수정할 수 있어요.', en: 'The download uses the same format as the upload, so you can edit it in Excel and upload it again (overwrite) to update many rows at once.' },
  'wild.findPlaceholder': { ko: 'S.N, 종명, IRGC No., 원산지로 찾기', en: 'Find by S.N, species, IRGC No., origin' },
  'wild.allSpecies': { ko: '전체 종', en: 'All species' },
  'wild.filtered': { ko: '조건에 맞는 포트 {n}개', en: '{n} matching pots' },

  // ---- 야생벼 현황 (pages/wild/status.js) ----
  'wildStatus.placeholder': { ko: 'S.N, 종명, IRGC No., 원산지, 환경, 특이사항으로 검색 (예: 2-1, nivara, 고온다습)', en: 'Search by S.N, species, IRGC No., origin or note (e.g. 2-1, nivara, Nepal)' },
  'wildStatus.sort.code': { ko: 'S.N 순', en: 'By S.N' },
  'wildStatus.sort.recentNote': { ko: '최근 특이사항 순', en: 'Most recent note first' },
  'wildStatus.onlyNotes': { ko: '특이사항이 있는 포트만 보기', en: 'Only pots with notes' },
  'wildStatus.resultCount': { ko: '검색 결과: {g}계통 · {n}포트', en: 'Results: {g} lines · {n} pots' },
  'wildStatus.groupHint': { ko: '포트가 여러 개인 계통은 눌러서 펼치세요', en: 'Click a line with several pots to expand' },
  'wildStatus.potCount': { ko: '포트 {n}개', en: '{n} pots' },
  'wildStatus.latestNote': { ko: '최근 특이사항', en: 'Latest note' },
  'wildStatus.noteCount': { ko: '기록 {n}건', en: '{n} notes' },
  'wildStatus.footer': { ko: '포트 번호를 누르면 그 포트의 전체 특이사항을 보고 새로 기록할 수 있어요 (포트의 QR 코드를 찍어도 같은 화면이 열려요).', en: 'Click a pot to see all its notes and add a new one (scanning the pot QR code opens the same page).' },

  // ---- 포트 페이지 / 특이사항 (pages/wild/p/[code].js) ----
  'wildNote.back': { ko: '야생벼 현황으로', en: 'Back to wild rice status' },
  'wildNote.potLabel': { ko: '야생벼 포트', en: 'Wild rice pot' },
  'wildNote.notFoundTitle': { ko: "'{code}' 포트를 찾을 수 없어요", en: "Pot '{code}' not found" },
  'wildNote.notFound': { ko: '삭제되었거나 S.N이 바뀐 포트일 수 있어요. 야생벼 관리 탭에서 확인해 주세요.', en: 'It may have been deleted or its S.N changed. Check the wild rice management tab.' },
  'wildNote.siblings': { ko: "같은 계통 '{base}'의 다른 포트", en: "Other pots of line '{base}'" },
  'wildNote.printOne': { ko: '이 포트 QR 라벨 다시 출력 →', en: 'Reprint QR label for this pot →' },
  'wildNote.addTitle': { ko: '특이사항 기록하기', en: 'Add a note' },
  'wildNote.placeholder': { ko: '예: 잎 끝 갈변, 포트 파손으로 분갈이 필요, 출수 시작 등', en: 'e.g. leaf tip browning, pot cracked, heading started' },
  'wildNote.submit': { ko: '기록 저장', en: 'Save note' },
  'wildNote.byWho': { ko: '{name} 이름으로 기록돼요', en: 'Recorded as {name}' },
  'wildNote.err.empty': { ko: '특이사항 내용을 입력해 주세요.', en: 'Please enter a note.' },
  'wildNote.ok.saved': { ko: '기록했어요. 이전 기록은 그대로 남아 있어요.', en: 'Saved. Earlier notes are kept.' },
  'wildNote.confirmDelete': { ko: '이 특이사항 기록을 삭제할까요? (잘못 입력한 경우에만 삭제해 주세요)', en: 'Delete this note? (Only if it was entered by mistake)' },
  'wildNote.historyTitle': { ko: '특이사항 기록 ({n}건 · 최신순)', en: 'Notes ({n} · newest first)' },
  'wildNote.empty': { ko: '아직 기록된 특이사항이 없어요.', en: 'No notes yet.' },
  'wildNote.cat.growth': { ko: '생육', en: 'Growth' },
  'wildNote.cat.pest': { ko: '병해충', en: 'Pest/disease' },
  'wildNote.cat.water': { ko: '관수·양분', en: 'Water/nutrients' },
  'wildNote.cat.flowering': { ko: '출수·개화', en: 'Heading/flowering' },
  'wildNote.cat.pot': { ko: '포트 문제', en: 'Pot issue' },
  'wildNote.cat.other': { ko: '기타', en: 'Other' },

  // ---- QR 라벨 출력 (pages/wild/labels.js) ----
  'wildLabels.link': { ko: 'QR 라벨 출력 →', en: 'Print QR labels →' },
  'wildLabels.open': { ko: 'QR 라벨 출력', en: 'Print QR labels' },
  'wildLabels.pickTitle': { ko: '1. 라벨을 만들 포트 고르기', en: '1. Choose pots' },
  'wildLabels.selectShown': { ko: '보이는 {n}개 모두 선택', en: 'Select all {n} shown' },
  'wildLabels.unselectShown': { ko: '보이는 것 선택 해제', en: 'Unselect shown' },
  'wildLabels.clearAll': { ko: '전체 해제', en: 'Clear all' },
  'wildLabels.printTitle': { ko: '2. 크기 고르고 내려받기·인쇄', en: '2. Size, download & print' },
  'wildLabels.sizeLabel': { ko: '라벨 크기', en: 'Label size' },
  'wildLabels.size.pp3102v': { ko: '폼텍 PP-3102 · 세로형 26.9×47mm (폼텍 서식과 같은 방향)', en: 'Formtec PP-3102 · tall 26.9×47mm (same as Formtec template)' },
  'wildLabels.size.pp3102': { ko: '폼텍 PP-3102 · 가로형 47×26.9mm', en: 'Formtec PP-3102 · wide 47×26.9mm' },
  'wildLabels.startCell': { ko: '시작 칸', en: 'Start at label' },
  'wildLabels.startCellHint': { ko: '이미 몇 칸 쓴 라벨지면 남은 첫 칸 번호 (아래 미리보기 기준 왼쪽→오른쪽, 위→아래)', en: 'For partly used sheets: first unused label (left→right, top→bottom)' },
  'wildLabels.offset': { ko: '위치 보정', en: 'Position adjust' },
  'wildLabels.offsetX': { ko: '오른쪽', en: 'Right' },
  'wildLabels.offsetY': { ko: '아래', en: 'Down' },
  'wildLabels.offsetReset': { ko: '0으로', en: 'Reset' },
  'wildLabels.guides': { ko: '칸 테두리도 인쇄 (보통 A4 종이로 위치 확인할 때만)', en: 'Print label outlines (only for alignment test on plain paper)' },
  'wildLabels.sheetHelp': { ko: '인쇄가 칸보다 왼쪽으로 1mm 밀리면 오른쪽에 1, 위로 밀리면 아래에 1처럼 입력하세요 (음수도 가능). 이 컴퓨터 브라우저에 저장돼요.', en: 'If prints land 1mm too far left, enter 1 in Right; too high, enter 1 in Down (negatives allowed). Saved in this browser.' },
  'wildLabels.sheetCount': { ko: '라벨지 {n}장', en: '{n} sheet(s)' },
  'wildLabels.sheetPrintHelp': { ko: '인쇄 창에서 꼭: 배율 100%(실제 크기) · 여백 없음 · 머리글/바닥글 끄기 · 용지 A4 (방향은 미리보기와 같게). 처음엔 보통 A4 종이에 "칸 테두리도 인쇄"로 한 장 뽑아 라벨지와 겹쳐 확인하세요.', en: 'In the print dialog: scale 100% (actual size), margins none, headers/footers off, paper A4. First test on plain paper with outlines and hold it against a label sheet.' },
  'wildLabels.size.s': { ko: '작게 40×22mm (트레이 셀용)', en: 'Small 40×22mm (tray cells)' },
  'wildLabels.size.m': { ko: '보통 50×30mm', en: 'Medium 50×30mm' },
  'wildLabels.size.l': { ko: '크게 70×40mm (큰 포트용)', en: 'Large 70×40mm (big pots)' },
  'wildLabels.showInfo': { ko: 'Genome type · IRGC No. · 원산지도 표시', en: 'Also show genome type · IRGC No. · origin' },
  'wildLabels.selectedCount': { ko: '선택한 포트: {n}개', en: 'Selected: {n} pots' },
  'wildLabels.printBtn': { ko: '바로 인쇄', en: 'Print' },
  'wildLabels.size.c': { ko: '직접 입력 (폼텍 라벨 크기에 맞추기)', en: 'Custom size' },
  'wildLabels.customHint': { ko: '가로 × 세로', en: 'width × height' },
  'wildLabels.noHabitat': { ko: '환경 미입력', en: 'no habitat' },
  'wildLabels.dlQr': { ko: 'QR 이미지 내려받기', en: 'Download QR images' },
  'wildLabels.dlLabel': { ko: '라벨 이미지 내려받기 (QR+S.N+환경)', en: 'Download label images (QR+S.N+habitat)' },
  'wildLabels.dlPreparing': { ko: '이미지를 만드는 중...', en: 'Creating images...' },
  'wildLabels.dlProgress': { ko: '이미지 만드는 중... {i}/{n}', en: 'Creating images... {i}/{n}' },
  'wildLabels.dlHelp1': { ko: '여러 개를 고르면 ZIP 파일 하나로 받아져요. 안에는 포트별 PNG(파일 이름 = S.N)와 list.xlsx(S.N·환경·QR주소·파일명 목록)가 들어 있어요.', en: 'Multiple pots download as one ZIP with a PNG per pot (file name = S.N) and list.xlsx (S.N, habitat, QR URL, file name).' },
  'wildLabels.dlHelp2': { ko: 'QR 이미지: 폼텍 프로그램에서 S.N·환경 글자를 직접 배치할 때. 라벨 이미지: 완성된 라벨 그림을 그대로 넣을 때 (크기 설정을 폼텍 라벨에 맞추세요).', en: 'QR images: when you lay out the text in the label program yourself. Label images: finished label pictures (set the size to match your label).' },
  'wildLabels.help1': { ko: '바로 인쇄할 때는 인쇄 창에서 배율은 100%(실제 크기), 여백은 기본값으로 두세요. 점선을 따라 자르면 돼요.', en: 'In the print dialog keep scale at 100% (actual size). Cut along the dashed lines.' },
  'wildLabels.help2': { ko: 'QR에는 포트 페이지 주소만 들어 있어서, 포트 정보를 고쳐도 라벨을 다시 뽑지 않아도 돼요.', en: 'The QR only holds the pot page address, so editing pot info does not require new labels.' },
  'wildLabels.qrAddress': { ko: 'QR 주소', en: 'QR address' },
  'wildLabels.previewTitle': { ko: '미리보기 (인쇄될 모양)', en: 'Preview (as printed)' },
  'wildLabels.none': { ko: '위에서 포트를 고르면 라벨이 여기에 나타나요.', en: 'Choose pots above to see labels here.' },

  // ══════════════ 실험실 예약(reservations) ══════════════
  'lab.name': { ko: '{id} 실험실', en: 'Lab {id}' },
  'lab.purpose.기타': { ko: '기타', en: 'Other' },
  'lab.statusTitle': { ko: '{date} 예약 현황 ({lab})', en: 'Reservations on {date} ({lab})' },
  'lab.shareHelp': { ko: '같은 시간대라도 실험실은 여러 팀이 함께 쓸 수 있습니다. 기기가 겹치는 경우만 예약이 막힙니다.', en: 'Several teams can share the lab at the same time. Only overlapping devices are blocked.' },
  'lab.noneYet': { ko: '아직 예약이 없습니다.', en: 'No reservations yet.' },
  'lab.time': { ko: '시간', en: 'Time' },
  'lab.user': { ko: '예약자', en: 'Reserved by' },
  'lab.purpose': { ko: '실험 목적', en: 'Purpose' },
  'lab.devices': { ko: '사용 기기', en: 'Devices' },
  'lab.reserveTitle': { ko: '예약하기', en: 'Make a reservation' },
  'lab.hourHelp': { ko: '연속된 시간을 클릭해서 선택하세요 (1시간 단위).', en: 'Click consecutive time slots to select them (1-hour units).' },
  'lab.purposeLabel': { ko: '실험 목적 *', en: 'Purpose *' },
  'lab.purposeCustom': { ko: '실험 목적을 입력하세요', en: 'Enter the purpose' },
  'lab.devicesLabel': { ko: '사용할 기기 (선택, 여러 개 선택 가능)', en: 'Devices to use (optional, multiple allowed)' },
  'lab.deviceConflict': { ko: '⚠ {device} 기기가 {range}에 이미 예약되어 있습니다 ({user}).', en: '⚠ {device} is already reserved for {range} ({user}).' },
  'lab.reserving': { ko: '예약 중...', en: 'Reserving...' },
  'lab.reserveBtn': { ko: '예약하기', en: 'Reserve' },
  'lab.reserveBtnHours': { ko: '{n}시간 예약하기', en: 'Reserve {n} h' },
  'lab.myTitle': { ko: '나의 예약 내역 ({n})', en: 'My reservations ({n})' },
  'lab.noMine': { ko: '아직 예약한 내역이 없습니다.', en: "You haven't made any reservations yet." },
  'lab.lab': { ko: '실험실', en: 'Lab' },
  'lab.startHour': { ko: '시작 시간', en: 'Start time' },
  'lab.endHour': { ko: '종료 시간', en: 'End time' },
  'lab.choose': { ko: '선택하세요', en: 'Select' },
  'lab.customLabel': { ko: '기타 목적 직접입력', en: 'Other purpose (type in)' },
  'lab.devicesFor': { ko: '사용할 기기 ({lab})', en: 'Devices to use ({lab})' },
  'lab.err.noHours': { ko: '예약할 시간을 1개 이상 선택하세요.', en: 'Select at least one time slot.' },
  'lab.err.notContiguous': { ko: '연속된 시간대만 한 번에 예약할 수 있어요. (예: 09-11시는 가능, 09-10시 + 13-14시는 따로따로 예약해주세요)', en: 'Only consecutive time slots can be reserved at once. (e.g. 09–11 is fine; reserve 09–10 and 13–14 separately)' },
  'lab.err.noPurpose': { ko: '실험 목적을 선택하세요.', en: 'Please select a purpose.' },
  'lab.err.noCustom': { ko: '기타 실험 목적을 직접 입력하세요.', en: "Please type in the 'Other' purpose." },
  'lab.err.conflict': { ko: '선택한 기기가 다른 예약과 겹칩니다. 아래 경고를 확인하고 기기를 다시 선택해주세요.', en: 'A selected device overlaps with another reservation. Check the warning below and choose again.' },
  'lab.err.reserve': { ko: '예약 실패: {msg}', en: 'Reservation failed: {msg}' },
  'lab.err.race': { ko: '방금 다른 사람이 같은 기기·시간을 먼저 예약했습니다. 새로고침 후 다시 시도해주세요.', en: 'Someone just reserved the same device and time. Refresh and try again.' },
  'lab.err.device': { ko: '기기 예약 실패: {msg}', en: 'Device reservation failed: {msg}' },
  'lab.err.deviceSave': { ko: '기기 저장 실패: {msg}', en: 'Failed to save devices: {msg}' },
  'lab.ok.reserve': { ko: '{range} 예약이 완료되었습니다.', en: 'Reserved {range}.' },
  'lab.confirmCancel': { ko: '{user}님의 {range} 예약을 취소할까요?', en: "Cancel {user}'s reservation for {range}?" },
  'lab.err.noDate': { ko: '날짜를 선택하세요.', en: 'Please select a date.' },
  'lab.err.endBeforeStart': { ko: '종료 시간은 시작 시간보다 늦어야 합니다.', en: 'End time must be later than start time.' },
  'lab.err.editConflict': { ko: '다음 기기와 시간이 겹칩니다: {list}', en: 'Time overlaps for these devices: {list}' },
  'lab.err.overlap': { ko: '그 시간대는 이미 다른 예약과 겹칩니다.', en: 'That time slot overlaps with another reservation.' },

  // ══════════════ 베드 예약(beds) ══════════════
  'bed.status.pending': { ko: '대기중(승인전)', en: 'Pending (awaiting approval)' },
  'bed.status.approved': { ko: '승인됨', en: 'Approved' },
  'bed.status.rejected': { ko: '거절됨', en: 'Rejected' },
  'bed.formTitle': { ko: '베드 예약하기', en: 'Reserve a bed' },
  'bed.formHelp': { ko: '예약을 신청하면 바로 확정되지 않고, 담당자/승인자가 승인해야 최종 반영됩니다.', en: 'Reservations are not confirmed immediately; a manager/supervisor must approve them first.' },
  'bed.selectLabel': { ko: '베드 선택 *', en: 'Bed *' },
  'bed.startLabel': { ko: '시작일 * (직접 입력 가능)', en: 'Start date * (can type)' },
  'bed.endLabel': { ko: '종료일 * (직접 입력 가능)', en: 'End date * (can type)' },
  'bed.applying': { ko: '신청 중...', en: 'Submitting...' },
  'bed.apply': { ko: '예약 신청하기', en: 'Request reservation' },
  'bed.cropLabel': { ko: '재배 작물 (선택)', en: 'Crop (optional)' },
  'bed.cropPlaceholder': { ko: '예: 벼 F2', en: 'e.g. rice F2' },
  'bed.purposeLabel': { ko: '용도 (선택)', en: 'Purpose (optional)' },
  'bed.purposePlaceholder': { ko: '예: 세대 진전', en: 'e.g. generation advance' },
  'bed.notesLabel': { ko: '비고 (선택)', en: 'Notes (optional)' },
  'bed.notesPlaceholder': { ko: '특이사항이 있으면 적어주세요', en: 'Add any remarks' },
  'bed.bed': { ko: '베드', en: 'Bed' },
  'bed.legend': {
    ko: '진한 보라 = 승인된 예약, 연한 주황 = 승인 대기 중인 예약, 초록 테두리 = 지금 고르는 중인 기간. 날짜를 클릭해서 시작일/종료일을 고르거나, 위 입력칸에 직접 타이핑해도 됩니다.',
    en: 'Dark purple = approved, light orange = pending approval, green border = the period you are selecting. Click dates to pick start/end, or type them in the fields above.',
  },
  'bed.listTitle': { ko: '{bed} 예약 목록', en: 'Reservations for {bed}' },
  'bed.listTitleNoBed': { ko: '예약 목록', en: 'Reservations' },
  'bed.noneYet': { ko: '아직 예약이 없습니다.', en: 'No reservations yet.' },
  'bed.period': { ko: '기간', en: 'Period' },
  'bed.user': { ko: '예약자', en: 'Reserved by' },
  'bed.crop': { ko: '작물', en: 'Crop' },
  'bed.purpose': { ko: '용도', en: 'Purpose' },
  'bed.status': { ko: '상태', en: 'Status' },
  'bed.facility': { ko: '시설', en: 'Facility' },
  'bed.finish': { ko: '종료', en: 'End early' },
  'bed.pendingTitle': { ko: '승인 대기 중인 베드 예약 ({n})', en: 'Bed reservations awaiting approval ({n})' },
  'bed.noPending': { ko: '승인 대기 중인 예약이 없습니다.', en: 'No reservations awaiting approval.' },
  'bed.myTitle': { ko: '나의 베드 예약 내역 ({n})', en: 'My bed reservations ({n})' },
  'bed.noMine': { ko: '아직 예약한 베드가 없습니다.', en: "You haven't reserved any beds yet." },
  'bed.start': { ko: '시작일', en: 'Start' },
  'bed.end': { ko: '종료일', en: 'End' },
  'bed.editHelp': { ko: '저장하면 다시 승인 대기 상태로 바뀝니다.', en: 'Saving will set it back to pending approval.' },
  'bed.confirmOverlap': { ko: '{detail} 기간과 예약이 겹칩니다. 공유하도록 협의하셨나요?', en: 'This overlaps with {detail}. Have you agreed to share the bed?' },
  'bed.err.noBed': { ko: '베드를 선택하세요.', en: 'Please select a bed.' },
  'bed.err.noDates': { ko: '시작일과 종료일을 모두 선택하세요.', en: 'Please select both start and end dates.' },
  'bed.err.noDatesEdit': { ko: '시작일과 종료일을 모두 입력하세요.', en: 'Please enter both start and end dates.' },
  'bed.err.endBeforeStart': { ko: '종료일은 시작일보다 빠를 수 없습니다.', en: 'End date cannot be earlier than start date.' },
  'bed.err.reserve': { ko: '예약 실패: {msg}', en: 'Reservation failed: {msg}' },
  'bed.ok.reserve': { ko: '{start} ~ {end} 예약을 신청했습니다. 담당자/승인자가 승인하면 확정됩니다.', en: 'Requested {start} ~ {end}. It will be confirmed once a manager/supervisor approves it.' },
  'bed.confirmCancel': { ko: '{start} ~ {end} 예약을 취소할까요?', en: 'Cancel the reservation {start} ~ {end}?' },
  'bed.promptFinish': {
    ko: '실제로 종료된 날짜를 입력하세요 (YYYY-MM-DD). 이 날짜 다음날부터는 다른 사람이 예약할 수 있게 됩니다.\n(원래 예약 기간: {start} ~ {end})',
    en: 'Enter the actual end date (YYYY-MM-DD). Others can reserve from the following day.\n(Original period: {start} ~ {end})',
  },
  'bed.err.dateFormat': { ko: '날짜 형식이 올바르지 않습니다. 예: 2026-07-20', en: 'Invalid date format. e.g. 2026-07-20' },
  'bed.err.beforeStart': { ko: '시작일보다 빠른 날짜로는 종료할 수 없습니다.', en: 'Cannot end before the start date.' },
  'bed.err.notEarlier': { ko: '원래 종료일보다 빠른 날짜를 입력해야 종료 처리가 됩니다.', en: 'Enter a date earlier than the original end date.' },
  'bed.confirmFinish': {
    ko: '{start} ~ {input} 로 종료 처리할까요? (원래 종료일 {end}는 취소되고, 이후 날짜는 예약 가능해집니다)',
    en: 'End the reservation as {start} ~ {input}? (The original end date {end} is cancelled and later dates become available)',
  },
  'bed.confirmApproval': { ko: '{bed} ({start}~{end}, {user}님) 예약을 {action}할까요?', en: '{action} the reservation for {bed} ({start}~{end}, {user})?' },
};

const EN_MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

// key로 문구를 찾아 현재 언어로 돌려줌. {n} 같은 자리는 vars로 채움.
export function translate(lang, key, vars) {
  const entry = DICT[key];
  let text = entry ? (entry[lang] ?? entry.ko) : key; // 사전에 없으면 key 그대로 (빠진 문구를 찾기 쉬움)
  if (vars) {
    Object.keys(vars).forEach((k) => {
      text = text.split(`{${k}}`).join(vars[k]);
    });
  }
  return text;
}

function makeHelpers(lang) {
  const t = (key, vars) => translate(lang, key, vars);
  // 사전에 있으면 번역, 없으면 원래 값 그대로 (DB에 저장된 고정값 표시용)
  const tMaybe = (prefix, value) => (DICT[`${prefix}.${value}`] ? t(`${prefix}.${value}`) : value);
  const locale = lang === 'en' ? 'en-US' : 'ko-KR';
  const fmtDate = (v) => new Date(v).toLocaleDateString(locale);
  const fmtDateTime = (v) => new Date(v).toLocaleString(locale);
  const yearMonth = (y, m0) => t('common.yearMonth', { y, m: m0 + 1, mname: EN_MONTHS[m0] });
  const dow = t('common.dow').split(',');
  return { t, tMaybe, fmtDate, fmtDateTime, yearMonth, dow };
}

const LangContext = createContext({ lang: 'ko', setLang: () => {}, toggleLang: () => {}, ...makeHelpers('ko') });

export function LanguageProvider({ children }) {
  const [lang, setLangState] = useState('ko');

  // 처음 들어왔을 때 브라우저에 저장된 언어 불러오기
  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved === 'en' || saved === 'ko') setLangState(saved);
    } catch (e) {
      // 개인정보 보호 모드 등으로 저장소를 못 쓰면 그냥 한글로 유지
    }
  }, []);

  // 언어가 바뀔 때마다 <html lang="..."> 속성도 맞춰줌
  useEffect(() => {
    if (typeof document !== 'undefined') document.documentElement.lang = lang;
  }, [lang]);

  const setLang = useCallback((next) => {
    setLangState(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch (e) {}
  }, []);

  const toggleLang = useCallback(() => {
    setLang(lang === 'ko' ? 'en' : 'ko');
  }, [lang, setLang]);

  // 언어가 바뀔 때만 번역 함수들을 새로 만듦 (불필요한 재실행 방지)
  const value = useMemo(() => ({ lang, setLang, toggleLang, ...makeHelpers(lang) }), [lang, setLang, toggleLang]);

  return (
    <LangContext.Provider value={value}>
      {children}
    </LangContext.Provider>
  );
}

export function useLang() {
  return useContext(LangContext);
}
