import { useEffect, useState, useCallback } from 'react';
import { useRouter } from 'next/router';
import Link from 'next/link';
import { supabase } from '../../../lib/supabaseClient';
import { useProfile } from '../../../lib/useProfile';
import Nav from '../../../components/Nav';
import { useLang } from '../../../lib/i18n';
import { NOTE_CATEGORIES, getWildBase, potPath, compareCode } from '../../../lib/wildRice';

// ------------------------------------------------------------
// 포트별 페이지 (/wild/p/2-1) — 포트의 QR 코드를 찍으면 열리는 곳
// - 위: 포트 정보 (S.N, 종명, 게놈형, IRGC No., 원산지, 포트 종류)
// - 가운데: 특이사항 입력 (휴대폰에서 쓰기 쉽게 큰 입력칸)
// - 아래: 지금까지의 특이사항 전체 (최신순). 새로 입력해도 이전 기록은 지워지지 않고 쌓임
// 로그인이 안 돼 있으면 로그인 후 이 페이지로 다시 돌아옴
// ------------------------------------------------------------

export default function PotPage() {
  const router = useRouter();
  const code = typeof router.query.code === 'string' ? router.query.code : '';
  const { t, fmtDateTime } = useLang();
  const { session, profile, isStaff, isSupervisor, isDeveloper, isApproved, loading } = useProfile();
  const canManage = isStaff || isSupervisor || isDeveloper;

  const [pot, setPot] = useState(undefined); // undefined = 불러오는 중, null = 없음
  const [notes, setNotes] = useState([]);
  const [siblings, setSiblings] = useState([]);
  const [category, setCategory] = useState('');
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);

  useEffect(() => {
    if (loading || !router.isReady) return;
    if (!session) { router.replace(`/login?next=${encodeURIComponent(router.asPath)}`); return; }
    if (!profile) { router.replace('/welcome'); return; }
    if (!isApproved) { router.replace('/pending'); }
  }, [session, profile, isApproved, loading, router]);

  const loadNotes = useCallback(async (wildId) => {
    const { data } = await supabase.from('wild_rice_notes').select('*').eq('wild_id', wildId).order('created_at', { ascending: false });
    setNotes(data || []);
  }, []);

  useEffect(() => {
    if (!session || !code) return;
    (async () => {
      setPot(undefined);
      const { data, error } = await supabase.from('wild_rice').select('*').eq('code', code).maybeSingle();
      if (error || !data) { setPot(null); return; }
      setPot(data);
      loadNotes(data.id);
      // 같은 계통의 다른 포트 (2-1이면 2-2, 2-3 …)
      const base = getWildBase(data.code);
      if (base !== data.code) {
        const { data: sib } = await supabase.from('wild_rice').select('id, code, pot_type').like('code', `${base}-%`);
        setSiblings((sib || []).filter((s) => s.code !== data.code && getWildBase(s.code) === base).sort((a, b) => compareCode(a.code, b.code)));
      } else {
        setSiblings([]);
      }
    })();
  }, [session, code, loadNotes]);

  async function handleSubmit(e) {
    e.preventDefault();
    setMsg(null);
    if (!text.trim()) { setMsg({ type: 'err', text: t('wildNote.err.empty') }); return; }
    setBusy(true);
    const { error } = await supabase.from('wild_rice_notes').insert({
      wild_id: pot.id,
      category: category || null,
      note: text.trim(),
      by_user: profile.id,
      by_name: profile.name,
    });
    setBusy(false);
    if (error) { setMsg({ type: 'err', text: t('common.saveFailed', { msg: error.message }) }); return; }
    setText('');
    setCategory('');
    setMsg({ type: 'ok', text: t('wildNote.ok.saved') });
    loadNotes(pot.id);
  }

  async function handleDelete(n) {
    if (!window.confirm(t('wildNote.confirmDelete'))) return;
    const { error } = await supabase.from('wild_rice_notes').delete().eq('id', n.id);
    if (error) { window.alert(t('common.actionFailed', { msg: error.message })); return; }
    loadNotes(pot.id);
  }

  if (loading || !session || !profile || !isApproved) return <div className="wrap"><p>{t('common.loading')}</p></div>;

  const info = pot ? [
    ['Species', <i key="s">{pot.species}</i>],
    ['Genome type', pot.genome_type],
    ['IRGC No.', pot.accession_no],
    ['Origin', pot.origin],
    [t('wild.habitatShort'), pot.habitat],
    ['Pot', pot.pot_type],
    [t('field.notes'), pot.notes],
  ] : [];

  return (
    <div className="wrap">
      <Nav profile={profile} isStaff={isStaff} isSupervisor={isSupervisor} isDeveloper={isDeveloper} />

      <div style={{ marginBottom: 10 }}>
        <Link href="/wild/status" style={{ fontSize: 13, color: '#5c574a' }}>← {t('wildNote.back')}</Link>
      </div>

      {pot === undefined && <div className="card"><p>{t('common.loading')}</p></div>}

      {pot === null && (
        <div className="card">
          <h4 className="serif" style={{ marginTop: 0 }}>{t('wildNote.notFoundTitle', { code })}</h4>
          <p style={{ color: '#847d68', fontSize: 13.5 }}>{t('wildNote.notFound')}</p>
        </div>
      )}

      {pot && (
        <div className="wild-pot-layout">
          <div>
            {/* ---------- 포트 정보 ---------- */}
            <div className="card">
              <div className="mono" style={{ fontSize: 11.5, color: '#847d68' }}>{t('wildNote.potLabel')}</div>
              <h2 className="serif" style={{ margin: '2px 0 12px', fontSize: 30, color: 'var(--green-deep)' }}>{pot.code}</h2>
              <dl style={{ display: 'grid', gridTemplateColumns: '110px 1fr', rowGap: 8, fontSize: 14, margin: 0 }}>
                {info.map(([k, v]) => (
                  <div key={k} style={{ display: 'contents' }}>
                    <dt className="mono" style={{ color: '#736c58', fontSize: 11.5 }}>{k}</dt>
                    <dd style={{ margin: 0 }}>{v || '-'}</dd>
                  </div>
                ))}
              </dl>
              {siblings.length > 0 && (
                <div style={{ marginTop: 14, paddingTop: 12, borderTop: '1px dashed var(--line)' }}>
                  <div className="mono" style={{ fontSize: 11, color: '#736c58', marginBottom: 6 }}>{t('wildNote.siblings', { base: getWildBase(pot.code) })}</div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                    {siblings.map((s) => (
                      <Link key={s.id} href={potPath(s.code)} style={{ fontSize: 12, fontWeight: 600, background: '#fff', border: '1px solid var(--line)', borderRadius: 14, padding: '5px 11px', color: 'var(--ink)' }}>
                        {s.code}{s.pot_type ? ` · ${s.pot_type}` : ''}
                      </Link>
                    ))}
                  </div>
                </div>
              )}
              {canManage && (
                <div style={{ marginTop: 12, fontSize: 12 }}>
                  <Link href={`/wild/labels?codes=${encodeURIComponent(pot.code)}`} style={{ color: 'var(--green-deep)', fontWeight: 600 }}>{t('wildNote.printOne')}</Link>
                </div>
              )}
            </div>

            {/* ---------- 특이사항 입력 ---------- */}
            <div className="card">
              <h4 className="serif" style={{ marginTop: 0 }}>{t('wildNote.addTitle')}</h4>
              <form onSubmit={handleSubmit}>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 10 }}>
                  {NOTE_CATEGORIES.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setCategory(category === c ? '' : c)}
                      className={`wild-cat-btn${category === c ? ' on' : ''}`}
                    >
                      {t(`wildNote.cat.${c}`)}
                    </button>
                  ))}
                </div>
                <textarea
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  placeholder={t('wildNote.placeholder')}
                  style={{ minHeight: 110, fontSize: 15 }}
                />
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 10 }}>
                  <button className="btn btn-primary" type="submit" disabled={busy} style={{ minWidth: 120 }}>
                    {busy ? t('common.saving') : t('wildNote.submit')}
                  </button>
                  <span style={{ fontSize: 12, color: '#847d68' }}>{t('wildNote.byWho', { name: profile.name })}</span>
                </div>
                {msg && <div className={`msg ${msg.type}`}>{msg.text}</div>}
              </form>
            </div>
          </div>

          {/* ---------- 누적 기록 ---------- */}
          <div className="card">
            <h4 className="serif" style={{ marginTop: 0 }}>{t('wildNote.historyTitle', { n: notes.length })}</h4>
            {notes.length === 0 ? (
              <p style={{ color: '#847d68', fontSize: 13.5 }}>{t('wildNote.empty')}</p>
            ) : (
              <ol className="wild-note-list">
                {notes.map((n) => (
                  <li key={n.id}>
                    <div className="mono" style={{ fontSize: 11, color: '#847d68', display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                      <span>{fmtDateTime(n.created_at)} · {n.by_name || '-'}</span>
                      {(n.by_user === profile.id || canManage) && (
                        <button type="button" onClick={() => handleDelete(n)} className="wild-note-del">{t('common.delete')}</button>
                      )}
                    </div>
                    <div style={{ marginTop: 4, fontSize: 14, whiteSpace: 'pre-wrap', lineHeight: 1.55 }}>
                      {n.category && <span className="wild-note-cat">{t(`wildNote.cat.${n.category}`)}</span>}
                      {n.note}
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
