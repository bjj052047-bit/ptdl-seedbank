import { useEffect, useState, useMemo } from 'react';
import { useRouter } from 'next/router';
import { supabase } from '../../lib/supabaseClient';
import { fetchAll } from '../../lib/fetchAll';
import { useProfile } from '../../lib/useProfile';
import Nav from '../../components/Nav';
import { useLang } from '../../lib/i18n';
import { compareCode, potPath } from '../../lib/wildRice';
import { qrSvg, downloadZip, downloadOnePng } from '../../lib/qrLabels';

// ------------------------------------------------------------
// 야생벼 QR 라벨 출력 (담당자·승인자·개발자)
// - 라벨을 만들 포트를 고르고(검색·종 필터·체크) → 크기 선택 → 인쇄
// - QR 안에는 "포트 페이지 주소"만 들어감 (예: https://사이트주소/wild/p/2-1)
//   → 포트 정보를 고쳐도 라벨을 다시 뽑을 필요가 없음
// - /wild/labels?codes=2-1,2-2 처럼 열면 그 포트만 미리 골라진 상태로 열림
// ------------------------------------------------------------

// 라벨 크기 (mm). 라벨 안에는 QR + S.N + 환경만 들어감
const SIZES = {
  s: { w: 40, h: 22 },
  m: { w: 50, h: 30 },
  l: { w: 70, h: 40 },
};
// 크기에 맞춰 QR·글자 크기 계산 (높이 기준)
function layout(w, h) {
  return { w, h, qr: h - 3, sn: Math.max(9, h * 0.62), hab: Math.max(6, h * 0.32) };
}

export default function WildLabelsPage() {
  const router = useRouter();
  const { t } = useLang();
  const { session, profile, isStaff, isSupervisor, isDeveloper, loading } = useProfile();
  const allowed = isStaff || isSupervisor || isDeveloper;

  const [pots, setPots] = useState([]);
  const [selected, setSelected] = useState(() => new Set()); // 고른 포트의 S.N
  const [query, setQuery] = useState('');
  const [speciesFilter, setSpeciesFilter] = useState('');
  const [size, setSize] = useState('m');
  const [customW, setCustomW] = useState('50'); // 직접 입력 크기 (mm)
  const [customH, setCustomH] = useState('30');
  const [dlBusy, setDlBusy] = useState(null); // 내려받는 중 진행 상황 문구
  const [svgs, setSvgs] = useState({}); // S.N → QR 그림(svg)
  const [origin, setOrigin] = useState('');

  useEffect(() => {
    if (loading) return;
    if (!session) { router.replace('/login'); return; }
    if (!profile) { router.replace('/welcome'); return; }
    if (!allowed) { router.replace('/wild/status'); }
  }, [session, profile, allowed, loading, router]);

  useEffect(() => { setOrigin(window.location.origin); }, []);

  useEffect(() => {
    if (!allowed || !router.isReady) return;
    (async () => {
      const { data } = await fetchAll(() => supabase.from('wild_rice').select('*').order('created_at').order('id'));
      const list = (data || []).slice().sort((a, b) => compareCode(a.code, b.code));
      setPots(list);
      // 주소에 ?codes=2-1,2-2 가 있으면 그 포트들만, 없으면 아무것도 고르지 않은 상태로 시작
      const q = typeof router.query.codes === 'string' ? router.query.codes : '';
      if (q) setSelected(new Set(q.split(',').map((s) => s.trim()).filter(Boolean)));
    })();
  }, [allowed, router.isReady, router.query.codes]);

  const speciesList = useMemo(() => [...new Set(pots.map((r) => r.species).filter(Boolean))].sort(), [pots]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return pots
      .filter((r) => !speciesFilter || r.species === speciesFilter)
      .filter((r) => !q || [r.code, r.species, r.accession_no, r.origin, r.habitat].some((v) => (v || '').toLowerCase().includes(q)));
  }, [pots, query, speciesFilter]);

  const chosen = useMemo(() => pots.filter((r) => selected.has(r.code)), [pots, selected]);

  // 고른 포트의 QR 그림 만들기
  useEffect(() => {
    if (!origin) return;
    let cancelled = false;
    (async () => {
      const next = {};
      for (const r of chosen) {
        next[r.code] = svgs[r.code] || await qrSvg(origin, r.code);
      }
      if (!cancelled) setSvgs(next);
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chosen, origin]);

  function toggle(code) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(code)) next.delete(code); else next.add(code);
      return next;
    });
  }
  function selectVisible(on) {
    setSelected((prev) => {
      const next = new Set(prev);
      visible.forEach((r) => (on ? next.add(r.code) : next.delete(r.code)));
      return next;
    });
  }

  if (loading || !session || !profile || !allowed) return <div className="wrap"><p>{t('common.loading')}</p></div>;

  const base = size === 'c'
    ? { w: Math.min(150, Math.max(15, Number(customW) || 50)), h: Math.min(100, Math.max(10, Number(customH) || 30)) }
    : SIZES[size];
  const sz = layout(base.w, base.h);

  async function handleDownload(kind) {
    if (chosen.length === 0) return;
    setDlBusy(t('wildLabels.dlPreparing'));
    try {
      if (chosen.length === 1) {
        await downloadOnePng({ origin, row: chosen[0], kind, size: base });
      } else {
        await downloadZip({
          origin, rows: chosen, kind, size: base,
          onProgress: (i, n) => setDlBusy(t('wildLabels.dlProgress', { i, n })),
        });
      }
    } catch (e) {
      window.alert(t('common.actionFailed', { msg: e.message }));
    } finally {
      setDlBusy(null);
    }
  }
  const ready = chosen.length > 0 && chosen.every((r) => svgs[r.code]);

  return (
    <div className="wrap">
      <div className="no-print">
        <Nav profile={profile} isStaff={isStaff} isSupervisor={isSupervisor} isDeveloper={isDeveloper} />

        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1.3fr) minmax(0,1fr)', gap: 16 }}>
          {/* ---------- 포트 고르기 ---------- */}
          <div className="card">
            <h4 className="serif" style={{ marginTop: 0 }}>{t('wildLabels.pickTitle')}</h4>
            <div style={{ display: 'flex', gap: 8, marginBottom: 8 }}>
              <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('wild.findPlaceholder')} />
              <select value={speciesFilter} onChange={(e) => setSpeciesFilter(e.target.value)} style={{ maxWidth: 200 }}>
                <option value="">{t('wild.allSpecies')}</option>
                {speciesList.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
            </div>
            <div style={{ display: 'flex', gap: 6, marginBottom: 8, alignItems: 'center', flexWrap: 'wrap' }}>
              <button type="button" className="btn btn-ghost" onClick={() => selectVisible(true)}>{t('wildLabels.selectShown', { n: visible.length })}</button>
              <button type="button" className="btn btn-ghost" onClick={() => selectVisible(false)}>{t('wildLabels.unselectShown')}</button>
              <button type="button" className="btn btn-ghost" onClick={() => setSelected(new Set())}>{t('wildLabels.clearAll')}</button>
            </div>
            <div style={{ maxHeight: 360, overflow: 'auto', border: '1px solid var(--line)', borderRadius: 6 }}>
              <table style={{ boxShadow: 'none', fontSize: 13 }}>
                <tbody>
                  {visible.map((r) => (
                    <tr key={r.id} onClick={() => toggle(r.code)} style={{ cursor: 'pointer', background: selected.has(r.code) ? 'rgba(63,93,58,0.08)' : undefined }}>
                      <td style={{ width: 28 }}><input type="checkbox" readOnly checked={selected.has(r.code)} style={{ width: 'auto' }} /></td>
                      <td className="code-cell">{r.code}</td>
                      <td style={{ fontStyle: 'italic' }}>{r.species}</td>
                      <td>{r.habitat || <span style={{ color: '#b3ab95' }}>{t('wildLabels.noHabitat')}</span>}</td>
                      <td>{r.pot_type || '-'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* ---------- 인쇄 설정 ---------- */}
          <div className="card">
            <h4 className="serif" style={{ marginTop: 0 }}>{t('wildLabels.printTitle')}</h4>
            <div className="field">
              <label>{t('wildLabels.sizeLabel')}</label>
              <select value={size} onChange={(e) => setSize(e.target.value)}>
                <option value="s">{t('wildLabels.size.s')}</option>
                <option value="m">{t('wildLabels.size.m')}</option>
                <option value="l">{t('wildLabels.size.l')}</option>
                <option value="c">{t('wildLabels.size.c')}</option>
              </select>
            </div>
            {size === 'c' && (
              <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 12, fontSize: 13 }}>
                <input value={customW} onChange={(e) => setCustomW(e.target.value)} inputMode="decimal" style={{ width: 70 }} /> mm ×
                <input value={customH} onChange={(e) => setCustomH(e.target.value)} inputMode="decimal" style={{ width: 70 }} /> mm
                <span style={{ color: '#847d68', fontSize: 11.5 }}>{t('wildLabels.customHint')}</span>
              </div>
            )}
            <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 8 }}>{t('wildLabels.selectedCount', { n: chosen.length })}</div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button className="btn btn-primary" onClick={() => handleDownload('qr')} disabled={!ready || !!dlBusy}>{t('wildLabels.dlQr')}</button>
              <button className="btn btn-ghost" onClick={() => handleDownload('label')} disabled={!ready || !!dlBusy}>{t('wildLabels.dlLabel')}</button>
              <button className="btn btn-ghost" onClick={() => window.print()} disabled={!ready || !!dlBusy}>{t('wildLabels.printBtn')}</button>
            </div>
            {dlBusy && <div className="msg ok">{dlBusy}</div>}
            <p style={{ fontSize: 11.5, color: '#847d68', lineHeight: 1.65, marginTop: 12 }}>
              {t('wildLabels.dlHelp1')}<br />
              {t('wildLabels.dlHelp2')}<br />
              {t('wildLabels.help1')}<br />
              {t('wildLabels.help2')}<br />
              <span className="mono">{t('wildLabels.qrAddress')}: {origin}{potPath('S.N')}</span>
            </p>
          </div>
        </div>

        <h4 className="serif" style={{ margin: '8px 0 10px' }}>{t('wildLabels.previewTitle')}</h4>
        {chosen.length === 0 && <div className="card" style={{ color: '#847d68', textAlign: 'center', padding: 30 }}>{t('wildLabels.none')}</div>}
      </div>

      {/* ---------- 라벨 (화면 미리보기 = 인쇄 결과) ---------- */}
      <div className="label-sheet">
        {chosen.map((r) => (
          <div key={r.code} className="wild-label" style={{ width: `${sz.w}mm`, height: `${sz.h}mm` }}>
            <div className="wild-label-qr" style={{ width: `${sz.qr}mm`, height: `${sz.qr}mm` }} dangerouslySetInnerHTML={{ __html: svgs[r.code] || '' }} />
            <div className="wild-label-text">
              <div className="wild-label-sn" style={{ fontSize: `${sz.sn}pt` }}>{r.code}</div>
              {r.habitat && <div className="wild-label-hab" style={{ fontSize: `${sz.hab}pt` }}>{r.habitat}</div>}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
