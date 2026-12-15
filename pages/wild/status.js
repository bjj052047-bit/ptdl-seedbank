import { useEffect, useState, useMemo } from 'react';
import { useRouter } from 'next/router';
import Link from 'next/link';
import { supabase } from '../../lib/supabaseClient';
import { fetchAll } from '../../lib/fetchAll';
import { useProfile } from '../../lib/useProfile';
import Nav from '../../components/Nav';
import { useLang } from '../../lib/i18n';
import { compareCode, getWildBase, potPath } from '../../lib/wildRice';

// ------------------------------------------------------------
// 야생벼 현황 (로그인한 사람 누구나)
// - 종자 검색처럼 검색 + 목록. 같은 계통의 포트(2-1, 2-2, 2-3)는 '2' 한 줄로 묶고, 누르면 펼쳐짐
// - 포트마다 가장 최근 특이사항을 함께 보여줌
// - 포트 번호를 누르면 그 포트의 기록 페이지(QR로 들어가는 페이지와 같은 곳)로 이동
// ------------------------------------------------------------

function NoteCell({ n, t, fmtDate }) {
  if (!n) return <span style={{ color: '#b3ab95' }}>-</span>;
  return (
    <div style={{ fontSize: 12.5, lineHeight: 1.45 }}>
      {n.category && <span className="wild-note-cat">{t(`wildNote.cat.${n.category}`)}</span>}
      <span>{n.note.length > 60 ? n.note.slice(0, 60) + '…' : n.note}</span>
      <div className="mono" style={{ fontSize: 10.5, color: '#847d68', marginTop: 2 }}>
        {fmtDate(n.created_at)} · {n.by_name || '-'}
        {n.note_count > 1 ? ` · ${t('wildStatus.noteCount', { n: n.note_count })}` : ''}
      </div>
    </div>
  );
}

export default function WildStatusPage() {
  const router = useRouter();
  const { t, fmtDate } = useLang();
  const { session, profile, isStaff, isSupervisor, isDeveloper, loading } = useProfile();

  const [pots, setPots] = useState([]);
  const [latest, setLatest] = useState(new Map()); // wild_id → 최근 특이사항
  const [fetching, setFetching] = useState(true);
  const [loadErr, setLoadErr] = useState(null);

  const [query, setQuery] = useState('');
  const [speciesFilter, setSpeciesFilter] = useState('');
  const [onlyNotes, setOnlyNotes] = useState(false);
  const [sortBy, setSortBy] = useState('code'); // 'code' | 'recentNote'
  const [expanded, setExpanded] = useState(() => new Set());

  useEffect(() => {
    if (loading) return;
    if (!session) { router.replace('/login'); return; }
    if (!profile) { router.replace('/welcome'); }
  }, [session, profile, loading, router]);

  useEffect(() => {
    if (!session) return;
    (async () => {
      setFetching(true);
      const [{ data: p, error: e1 }, { data: n, error: e2 }] = await Promise.all([
        fetchAll(() => supabase.from('wild_rice').select('*').order('created_at').order('id')),
        fetchAll(() => supabase.from('wild_rice_latest_note').select('*').order('wild_id')),
      ]);
      if (e1 || e2) setLoadErr((e1 || e2).message);
      setPots(p || []);
      setLatest(new Map((n || []).map((x) => [x.wild_id, x])));
      setFetching(false);
    })();
  }, [session]);

  const speciesList = useMemo(() => [...new Set(pots.map((r) => r.species).filter(Boolean))].sort(), [pots]);

  // 검색·필터 → 계통별로 묶기
  const groups = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = pots
      .filter((r) => !speciesFilter || r.species === speciesFilter)
      .filter((r) => !onlyNotes || latest.has(r.id))
      .filter((r) => !q || [r.code, r.species, r.accession_no, r.origin, r.habitat, r.genome_type, r.notes, latest.get(r.id)?.note]
        .some((v) => (v || '').toLowerCase().includes(q)));

    const map = new Map();
    for (const r of list) {
      const base = getWildBase(r.code);
      if (!map.has(base)) map.set(base, []);
      map.get(base).push(r);
    }
    const out = [...map.entries()].map(([base, members]) => {
      members = members.slice().sort((a, b) => compareCode(a.code, b.code));
      const uniq = (arr) => [...new Set(arr.filter(Boolean))];
      const notes = members.map((m) => latest.get(m.id)).filter(Boolean);
      const newest = notes.sort((a, b) => new Date(b.created_at) - new Date(a.created_at))[0] || null;
      return {
        base, members,
        species: uniq(members.map((m) => m.species)),
        genome: uniq(members.map((m) => m.genome_type)),
        accession: uniq(members.map((m) => m.accession_no)),
        origin: uniq(members.map((m) => m.origin)),
        habitat: uniq(members.map((m) => m.habitat)),
        pots: uniq(members.map((m) => m.pot_type)),
        newest,
        newestPot: newest ? members.find((m) => m.id === newest.wild_id)?.code : null,
      };
    });
    if (sortBy === 'recentNote') {
      out.sort((a, b) => (b.newest ? new Date(b.newest.created_at) : 0) - (a.newest ? new Date(a.newest.created_at) : 0) || compareCode(a.base, b.base));
    } else {
      out.sort((a, b) => compareCode(a.base, b.base));
    }
    return out;
  }, [pots, latest, query, speciesFilter, onlyNotes, sortBy]);

  const potCount = groups.reduce((s, g) => s + g.members.length, 0);

  function toggle(base) {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(base)) next.delete(base); else next.add(base);
      return next;
    });
  }

  if (loading || !session || !profile) return <div className="wrap"><p>{t('common.loading')}</p></div>;

  const join = (arr, max = 2) => (arr.length ? arr.slice(0, max).join(', ') + (arr.length > max ? ' …' : '') : '-');

  return (
    <div className="wrap">
      <Nav profile={profile} isStaff={isStaff} isSupervisor={isSupervisor} isDeveloper={isDeveloper} />

      {loadErr && <div className="msg err">{t('wild.err.load', { msg: loadErr })}</div>}

      <div style={{ display: 'flex', gap: 10, marginBottom: 10, flexWrap: 'wrap' }}>
        <input
          type="text"
          placeholder={t('wildStatus.placeholder')}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          style={{ flex: '1 1 280px' }}
        />
        <select value={speciesFilter} onChange={(e) => setSpeciesFilter(e.target.value)} style={{ maxWidth: 220 }}>
          <option value="">{t('wild.allSpecies')}</option>
          {speciesList.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
        <select value={sortBy} onChange={(e) => setSortBy(e.target.value)} style={{ maxWidth: 200 }}>
          <option value="code">{t('wildStatus.sort.code')}</option>
          <option value="recentNote">{t('wildStatus.sort.recentNote')}</option>
        </select>
      </div>
      <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 400, fontSize: 13, marginBottom: 12 }}>
        <input type="checkbox" checked={onlyNotes} onChange={(e) => setOnlyNotes(e.target.checked)} style={{ width: 'auto' }} />
        {t('wildStatus.onlyNotes')}
      </label>

      <div className="mono" style={{ fontSize: 12.5, color: '#5c574a', marginBottom: 10 }}>
        {fetching ? t('search.searching') : t('wildStatus.resultCount', { g: groups.length, n: potCount })}
        {!fetching && groups.some((g) => g.members.length > 1) && <span style={{ marginLeft: 10, color: '#847d68' }}>· {t('wildStatus.groupHint')}</span>}
      </div>

      {!fetching && groups.length === 0 ? (
        <div className="card" style={{ textAlign: 'center', padding: 50, color: '#847d68' }}>{t('search.noResult')}</div>
      ) : (
        <div style={{ overflowX: 'auto' }}>
          <table>
            <thead>
              <tr>
                <th>S.N</th><th>Species</th><th>Genome</th><th>IRGC No.</th><th>Origin</th><th>{t('wild.habitatShort')}</th><th>Pot</th>
                <th style={{ minWidth: 220 }}>{t('wildStatus.latestNote')}</th>
              </tr>
            </thead>
            <tbody>
              {groups.map((g) => {
                // 포트가 1개뿐인 계통은 묶지 않고 바로 한 줄로
                if (g.members.length === 1) {
                  const r = g.members[0];
                  return (
                    <tr key={r.id} onClick={() => router.push(potPath(r.code))} style={{ cursor: 'pointer' }}>
                      <td className="code-cell" style={{ whiteSpace: 'nowrap' }}>{r.code}</td>
                      <td style={{ fontStyle: 'italic' }}>{r.species}</td>
                      <td>{r.genome_type || '-'}</td>
                      <td>{r.accession_no || '-'}</td>
                      <td>{r.origin || '-'}</td>
                      <td>{r.habitat || '-'}</td>
                      <td>{r.pot_type || '-'}</td>
                      <td><NoteCell n={latest.get(r.id)} t={t} fmtDate={fmtDate} /></td>
                    </tr>
                  );
                }
                const open = expanded.has(g.base) || groups.length === 1;
                return [
                  <tr key={`g-${g.base}`} onClick={() => toggle(g.base)} style={{ cursor: 'pointer', background: open ? 'var(--paper-dark)' : undefined }}>
                    <td className="code-cell" style={{ whiteSpace: 'nowrap' }}>
                      <span style={{ display: 'inline-block', width: 14, color: '#847d68' }}>{open ? '▾' : '▸'}</span>
                      {g.base}
                      <div className="mono" style={{ fontSize: 10.5, color: '#847d68', marginLeft: 14 }}>{t('wildStatus.potCount', { n: g.members.length })}</div>
                    </td>
                    <td style={{ fontStyle: 'italic' }}>{join(g.species)}</td>
                    <td>{join(g.genome)}</td>
                    <td>{join(g.accession)}</td>
                    <td>{join(g.origin)}</td>
                    <td>{join(g.habitat)}</td>
                    <td>{join(g.pots, 3)}</td>
                    <td>
                      {g.newest ? (
                        <>
                          <div className="mono" style={{ fontSize: 10.5, color: 'var(--green-deep)', fontWeight: 700 }}>{g.newestPot}</div>
                          <NoteCell n={g.newest} t={t} fmtDate={fmtDate} />
                        </>
                      ) : <span style={{ color: '#b3ab95' }}>-</span>}
                    </td>
                  </tr>,
                  ...(open ? g.members.map((r) => (
                    <tr key={r.id} onClick={() => router.push(potPath(r.code))} style={{ cursor: 'pointer', fontSize: 13 }}>
                      <td className="code-cell" style={{ paddingLeft: 30, whiteSpace: 'nowrap' }}>↳ {r.code}</td>
                      <td style={{ fontStyle: 'italic' }}>{r.species}</td>
                      <td>{r.genome_type || '-'}</td>
                      <td>{r.accession_no || '-'}</td>
                      <td>{r.origin || '-'}</td>
                      <td>{r.habitat || '-'}</td>
                      <td>{r.pot_type || '-'}</td>
                      <td><NoteCell n={latest.get(r.id)} t={t} fmtDate={fmtDate} /></td>
                    </tr>
                  )) : []),
                ];
              })}
            </tbody>
          </table>
        </div>
      )}
      <p style={{ fontSize: 11.5, color: '#847d68', marginTop: 10 }}>
        {t('wildStatus.footer')}{' '}
        {(isStaff || isSupervisor || isDeveloper) && <Link href="/wild/labels" style={{ color: 'var(--green-deep)', fontWeight: 600 }}>{t('wildLabels.link')}</Link>}
      </p>
    </div>
  );
}
