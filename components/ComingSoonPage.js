import { useEffect } from 'react';
import { useRouter } from 'next/router';
import { useProfile } from '../lib/useProfile';
import { useLang } from '../lib/i18n';
import Nav from './Nav';

// ------------------------------------------------------------
// 아직 기능이 없는 "준비 중" 페이지 (야생벼 현황 / 야생벼 관리 등)
// 실제 기능을 만들 때는 pages/wild/*.js 에서 이 컴포넌트 대신 진짜 화면을 넣으면 됩니다.
// ------------------------------------------------------------
export default function ComingSoonPage({ titleKey, staffOnly = false }) {
  const router = useRouter();
  const { t } = useLang();
  const { session, profile, isStaff, isSupervisor, isDeveloper, loading } = useProfile();
  const allowed = !staffOnly || isStaff || isSupervisor || isDeveloper;

  useEffect(() => {
    if (loading) return;
    if (!session) { router.replace('/login'); return; }
    if (!profile) { router.replace('/welcome'); return; }
    if (!allowed) { router.replace('/'); }
  }, [session, profile, allowed, loading, router]);

  if (loading || !session || !profile || !allowed) return <div className="wrap"><p>{t('common.loading')}</p></div>;

  return (
    <div className="wrap">
      <Nav profile={profile} isStaff={isStaff} isSupervisor={isSupervisor} isDeveloper={isDeveloper} />
      <div className="card">
        <h4 className="serif" style={{ marginTop: 0 }}>{t(titleKey)}</h4>
        <p style={{ color: '#847d68' }}>{t('common.comingSoon')}</p>
      </div>
    </div>
  );
}
