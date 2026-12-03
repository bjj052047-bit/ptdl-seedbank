import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { supabase } from '../lib/supabaseClient';
import { useLang, DICT } from '../lib/i18n';
import LangToggle from './LangToggle';

// ------------------------------------------------------------
// 상단 메뉴
// - 대분류(종자 / 야생벼 / 시설 예약 / 포털 관리)에 마우스를 올리거나 클릭하면 소분류가 펼쳐집니다.
// - 게시판은 소분류가 없어서 바로 이동합니다.
// - 메뉴를 추가/이동하려면 아래 MENU 배열만 고치면 됩니다.
//   staffOnly: 담당자·승인자·개발자만 / adminOnly: 승인자·개발자만 / devOnly: 개발자만
// ------------------------------------------------------------
const MENU = [
  {
    key: 'seed',
    label: 'nav.group.seed',
    items: [
      { href: '/', label: 'nav.tab.search' },
      { href: '/requests', label: 'nav.tab.requests' },
      { href: '/io', label: 'nav.tab.io', staffOnly: true },
      { href: '/manage', label: 'nav.tab.manage', staffOnly: true },
    ],
  },
  {
    key: 'wild',
    label: 'nav.group.wild',
    items: [
      { href: '/wild/status', label: 'nav.tab.wildStatus' },
      { href: '/wild/manage', label: 'nav.tab.wildManage', staffOnly: true },
    ],
  },
  {
    key: 'facility',
    label: 'nav.group.facility',
    items: [
      { href: '/reservations', label: 'nav.tab.reservations' },
      { href: '/beds', label: 'nav.tab.beds' },
    ],
  },
  {
    key: 'admin',
    label: 'nav.group.admin',
    items: [
      { href: '/approvals', label: 'nav.tab.approvals', adminOnly: true },
      { href: '/audit', label: 'nav.tab.audit', devOnly: true },
    ],
  },
  { key: 'board', label: 'nav.tab.board', href: '/board' }, // 소분류 없음
];

export default function Nav({ profile, isStaff, isSupervisor, isDeveloper }) {
  const router = useRouter();
  const { t } = useLang();
  const canApprove = isSupervisor || isDeveloper; // 가입 승인 권한
  const canManageInventory = isStaff || isSupervisor || isDeveloper; // 입출고·데이터관리 권한

  const [openKey, setOpenKey] = useState(null); // 지금 펼쳐진 대분류
  const navRef = useRef(null);

  // 권한에 맞는 소분류만 남기기
  const allowed = (it) =>
    (!it.staffOnly || canManageInventory) && (!it.adminOnly || canApprove) && (!it.devOnly || isDeveloper);

  // 현재 주소가 이 링크에 해당하는지
  const isActive = (href) =>
    router.pathname === href || (href !== '/' && router.pathname.startsWith(href + '/'));

  // 페이지 이동하면 펼친 메뉴 닫기
  useEffect(() => {
    setOpenKey(null);
  }, [router.asPath]);

  // 메뉴 바깥을 누르면 닫기
  useEffect(() => {
    function onDocClick(e) {
      if (navRef.current && !navRef.current.contains(e.target)) setOpenKey(null);
    }
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  async function handleLogout() {
    await supabase.auth.signOut();
    router.push('/login');
  }

  return (
    <header style={{ borderBottom: '2px solid var(--ink)', paddingBottom: 14, marginBottom: 22 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 16 }}>
        <div>
          <div className="serif" style={{ fontWeight: 700, fontSize: 26, display: 'flex', alignItems: 'baseline', gap: 10 }}>
            {t('nav.title')}
            <small className="mono" style={{ fontSize: 12, fontWeight: 500, color: 'var(--green-deep)', background: 'rgba(63,93,58,0.1)', padding: '3px 8px', borderRadius: 3 }}>
              PTDL
            </small>
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          {/* 한글 / English 전환 버튼 (로그인 여부와 무관하게 항상 표시) */}
          <LangToggle />
          {profile && (
            <>
              <span className={profile.role === 'researcher' ? 'role-badge' : 'staff-badge'}>
                {DICT[`role.${profile.role}`] ? t(`role.${profile.role}`) : profile.role} · {profile.name}
              </span>
              <button className="btn btn-ghost" style={{ padding: '6px 12px', fontSize: 12 }} onClick={handleLogout}>
                {t('nav.logout')}
              </button>
            </>
          )}
        </div>
      </div>

      <nav className="tabs" ref={navRef}>
        {MENU.map((group) => {
          // 소분류 없는 메뉴(게시판)는 바로 링크
          if (group.href) {
            return (
              <Link key={group.key} href={group.href} className={isActive(group.href) ? 'active' : ''}>
                {t(group.label)}
              </Link>
            );
          }

          const items = group.items.filter(allowed);
          if (items.length === 0) return null; // 볼 수 있는 소분류가 없으면 대분류도 숨김

          const groupActive = items.some((it) => isActive(it.href));
          const open = openKey === group.key;

          return (
            <div
              key={group.key}
              className="nav-group"
              // 마우스(데스크톱)일 때만 올리면 열림 — 휴대폰 터치는 클릭으로만 열고 닫음
              onPointerEnter={(e) => e.pointerType === 'mouse' && setOpenKey(group.key)}
              onPointerLeave={(e) => e.pointerType === 'mouse' && setOpenKey(null)}
            >
              <button
                type="button"
                className={`nav-group-btn${groupActive ? ' active' : ''}`}
                aria-haspopup="true"
                aria-expanded={open}
                onClick={() => setOpenKey(open ? null : group.key)}
              >
                {t(group.label)} <span className="nav-caret">▾</span>
              </button>
              {open && (
                <div className="nav-dropdown" role="menu">
                  {items.map((it) => (
                    <Link key={it.href} href={it.href} role="menuitem" className={isActive(it.href) ? 'active' : ''}>
                      {t(it.label)}
                    </Link>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </nav>
    </header>
  );
}
