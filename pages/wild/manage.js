import { useEffect, useState, useCallback, useMemo, useRef } from 'react';
import { useRouter } from 'next/router';
import * as XLSX from 'xlsx';
import { supabase } from '../../lib/supabaseClient';
import { fetchAll } from '../../lib/fetchAll';
import { useProfile } from '../../lib/useProfile';
import Nav from '../../components/Nav';
import { useLang } from '../../lib/i18n';
import { WILD_COLUMNS, rowsToRecords, parsePasted, compareCode, toExcelRow, toDbRecord } from '../../lib/wildRice';

// ------------------------------------------------------------
// 야생벼 관리 (담당자·승인자·개발자 전용)
// - 왼쪽: 한 건씩 등록·수정
// - 오른쪽: 엑셀 파일 올리기 또는 붙여넣기로 여러 건 등록 (미리보기 → 등록)
// - 아래: 전체 목록, 검색, 수정·삭제, 엑셀로 내려받기
// 데이터는 Supabase의 wild_rice 테이블에 저장됩니다. (포트 1개 = 1줄, S.N이 고유번호)
// ------------------------------------------------------------

const emptyForm = { code: '', species: '', genome_type: '', accession_no: '', origin: '', habitat: '', pot_type: '', notes: '' };
// 환경 정보 자동완성 기본값 (이미 입력된 값도 함께 보여줌)
const HABITAT_SUGGESTIONS = ['고온건조', '고온다습', '저온건조', '저온다습', '온난다습', '온난건조'];
const POT_SUGGESTIONS = ['regular pot', 'tray cell', 'big red pot'];
const CHUNK = 100; // 한 번에 저장하는 줄 수

const smallBtn = { fontSize: 11, padding: '4px 8px', borderRadius: 4, border: '1px solid var(--line)', background: '#fff', cursor: 'pointer' };
const hint = { fontSize: 11.5, color: '#847d68', lineHeight: 1.6 };

export default function WildManagePage() {
  const router = useRouter();
  const { t } = useLang();
  const { session, profile, isStaff, isSupervisor, isDeveloper, loading } = useProfile();
  const allowed = isStaff || isSupervisor || isDeveloper;

  const [allRows, setAllRows] = useState([]);
  const [loadErr, setLoadErr] = useState(null);

  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState(null);
  const [formMsg, setFormMsg] = useState(null);
  const [busy, setBusy] = useState(false);

  const [bulkMode, setBulkMode] = useState('file'); // 'file' | 'paste'
  const [bulkText, setBulkText] = useState('');
  const [preview, setPreview] = useState(null); // { records, problems, usedHeader }
  const [duplicateMode, setDuplicateMode] = useState('skip');
  const [bulkMsg, setBulkMsg] = useState(null);
  const [bulkBusy, setBulkBusy] = useState(false);
  const fileRef = useRef(null);

  const [query, setQuery] = useState('');
  const [speciesFilter, setSpeciesFilter] = useState('');

  useEffect(() => {
    if (loading) return;
    if (!session) { router.replace('/login'); return; }
    if (!profile) { router.replace('/welcome'); return; }
    if (!allowed) { router.replace('/'); }
  }, [session, profile, allowed, loading, router]);

  const loadRows = useCallback(async () => {
    const { data, error } = await fetchAll(() => supabase.from('wild_rice').select('*').order('created_at').order('id'));
    if (error) { setLoadErr(error.message); return null; }
    setLoadErr(null);
    setAllRows(data || []);
    return data || [];
  }, []);

  useEffect(() => { if (allowed) loadRows(); }, [allowed, loadRows]);

  // 자동완성용 목록 (이미 등록된 값에서 가져옴)
  const speciesList = useMemo(() => [...new Set(allRows.map((r) => r.species).filter(Boolean))].sort(), [allRows]);
  const genomeList = useMemo(() => [...new Set(allRows.map((r) => r.genome_type).filter(Boolean))].sort(), [allRows]);
  const habitatList = useMemo(() => [...new Set([...HABITAT_SUGGESTIONS, ...allRows.map((r) => r.habitat).filter(Boolean)])], [allRows]);
  const potList = useMemo(() => [...new Set([...POT_SUGGESTIONS, ...allRows.map((r) => r.pot_type).filter(Boolean)])], [allRows]);
  const existingCodes = useMemo(() => new Set(allRows.map((r) => r.code)), [allRows]);

  const isDuplicateCode = !editingId && form.code.trim() !== '' && existingCodes.has(form.code.trim());

  function setField(key, value) { setForm((f) => ({ ...f, [key]: value })); }

  function loadIntoForm(r) {
    setEditingId(r.id);
    setForm(Object.fromEntries(WILD_COLUMNS.map((c) => [c.key, r[c.key] || ''])));
    setFormMsg(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function clearForm() { setEditingId(null); setForm(emptyForm); setFormMsg(null); }

  // ---------------- 한 건 등록·수정 ----------------
  async function handleSave(e) {
    e.preventDefault();
    setFormMsg(null);
    if (!form.code.trim() || !form.species.trim()) { setFormMsg({ type: 'err', text: t('wild.err.required') }); return; }
    if (isDuplicateCode) { setFormMsg({ type: 'err', text: t('wild.err.dup') }); return; }

    const record = toDbRecord(form);
    setBusy(true);
    const { error } = editingId
      ? await supabase.from('wild_rice').update(record).eq('id', editingId)
      : await supabase.from('wild_rice').insert(record);
    setBusy(false);
    if (error) { setFormMsg({ type: 'err', text: t('common.saveFailed', { msg: error.message }) }); return; }
    clearForm();
    setFormMsg({ type: 'ok', text: t('wild.ok.saved') });
    loadRows();
  }

  async function handleDelete(r) {
    if (!window.confirm(t('wild.confirmDelete', { code: r.code, species: r.species }))) return;
    const { error } = await supabase.from('wild_rice').delete().eq('id', r.id);
    if (error) { window.alert(t('common.actionFailed', { msg: error.message })); return; }
    if (editingId === r.id) clearForm();
    loadRows();
  }

  // ---------------- 여러 건 등록: 1) 읽기 → 미리보기 ----------------
  function resetBulk() {
    setPreview(null); setBulkMsg(null);  setBulkText('');
    if (fileRef.current) fileRef.current.value = '';
  }

  async function handleFile(e) {
    const file = e.target.files?.[0];
    setBulkMsg(null);
    setPreview(null);
    if (!file) return;
        try {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf);
      const sheet = wb.Sheets[wb.SheetNames[0]]; // 첫 번째 시트만 읽음
      // raw:false → 엑셀 화면에 보이는 글자 그대로 읽음 (예: 1-1이 숫자/날짜로 바뀌지 않게)
      const rows = XLSX.utils.sheet_to_json(sheet, { header: 1, raw: false, defval: '' });
      showPreview(rowsToRecords(rows));
    } catch (err) {
      setBulkMsg({ type: 'err', text: t('wild.err.readFile', { msg: err.message }) });
    }
  }

  function handlePastePreview() {
    setBulkMsg(null);
    if (!bulkText.trim()) { setBulkMsg({ type: 'err', text: t('manage.err.bulkEmpty') }); return; }
    showPreview(rowsToRecords(parsePasted(bulkText)));
  }

  function showPreview(result) {
    if (result.records.length === 0 && result.problems.length === 0) {
      setBulkMsg({ type: 'err', text: t('wild.err.noRows') });
      return;
    }
    setPreview(result);
  }

  const previewStats = useMemo(() => {
    if (!preview) return null;
    const dup = preview.records.filter((r) => existingCodes.has(r.code)).length;
    return { total: preview.records.length, dup, fresh: preview.records.length - dup };
  }, [preview, existingCodes]);

  // ---------------- 여러 건 등록: 2) 실제 저장 ----------------
  async function handleBulkImport() {
    if (!preview) return;
    setBulkBusy(true);
    setBulkMsg(null);

    // 저장 직전에 최신 목록을 다시 받아서 중복을 판단 (다른 사람이 그사이 등록했을 수도 있으니)
    const fresh = (await loadRows()) || allRows;
    const codeToId = new Map(fresh.map((r) => [r.code, r.id]));

    const toInsert = [];
    const toUpdate = [];
    let skipped = 0;
    for (const rec of preview.records) {
      const db = toDbRecord(rec);
      if (codeToId.has(db.code)) {
        if (duplicateMode === 'overwrite') toUpdate.push(db); else skipped++;
      } else {
        toInsert.push(db);
      }
    }

    let added = 0, updated = 0;
    const failures = [];

    // 새 데이터: 100줄씩 한 번에 저장. 실패하면 그 묶음만 한 줄씩 다시 시도해서 어느 줄이 문제인지 찾음
    for (let i = 0; i < toInsert.length; i += CHUNK) {
      const part = toInsert.slice(i, i + CHUNK);
      const { error } = await supabase.from('wild_rice').insert(part);
      if (!error) { added += part.length; continue; }
      for (const one of part) {
        const { error: e1 } = await supabase.from('wild_rice').insert(one);
        if (e1) failures.push(`${one.code}: ${e1.message}`); else added++;
      }
    }

    // 덮어쓰기: S.N이 같은 줄을 찾아서 내용 교체
    for (let i = 0; i < toUpdate.length; i += CHUNK) {
      const part = toUpdate.slice(i, i + CHUNK);
      const { error } = await supabase.from('wild_rice').upsert(part, { onConflict: 'code' });
      if (!error) { updated += part.length; continue; }
      for (const one of part) {
        const { error: e1 } = await supabase.from('wild_rice').update(one).eq('code', one.code);
        if (e1) failures.push(`${one.code}: ${e1.message}`); else updated++;
      }
    }

    await loadRows();
    const fileProblems = preview.problems.length;
    setBulkMsg({
      type: failures.length ? 'err' : 'ok',
      text: t('wild.bulkResult', { added, updated, skipped })
        + (fileProblems ? ' ' + t('wild.bulkProblemsSkipped', { n: fileProblems }) : '')
        + (failures.length ? '\n' + t('wild.bulkFailures') + '\n' + failures.slice(0, 20).join('\n') : ''),
    });
    if (!failures.length) { setPreview(null); setBulkText(''); if (fileRef.current) fileRef.current.value = ''; }
    setBulkBusy(false);
  }

  // ---------------- 엑셀 내려받기 ----------------
  function downloadExcel(rows, filename) {
    const ws = XLSX.utils.json_to_sheet(rows, { header: WILD_COLUMNS.map((c) => c.header) });
    ws['!cols'] = [{ wch: 8 }, { wch: 22 }, { wch: 12 }, { wch: 14 }, { wch: 22 }, { wch: 12 }, { wch: 14 }, { wch: 30 }];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, '야생벼');
    XLSX.writeFile(wb, filename);
  }

  function handleExport() {
    const sorted = allRows.slice().sort((a, b) => compareCode(a.code, b.code));
    downloadExcel(sorted.map(toExcelRow), `ptdl-wild-rice-${new Date().toISOString().slice(0, 10)}.xlsx`);
  }

  function handleTemplate() {
    downloadExcel([], 'ptdl-wild-rice-template.xlsx');
  }

  // ---------------- 목록 ----------------
  const filteredList = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allRows
      .filter((r) => !speciesFilter || r.species === speciesFilter)
      .filter((r) => !q || [r.code, r.species, r.accession_no, r.origin, r.habitat, r.genome_type, r.notes]
        .some((v) => (v || '').toLowerCase().includes(q)))
      .sort((a, b) => compareCode(a.code, b.code));
  }, [allRows, query, speciesFilter]);

  if (loading || !session || !profile || !allowed) return <div className="wrap"><p>{t('common.loading')}</p></div>;

  return (
    <div className="wrap">
      <Nav profile={profile} isStaff={isStaff} isSupervisor={isSupervisor} isDeveloper={isDeveloper} />

      {loadErr && <div className="msg err">{t('wild.err.load', { msg: loadErr })}</div>}

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
        {/* ---------- 왼쪽: 한 건 등록 ---------- */}
        <div className="card">
          <h4 className="serif" style={{ marginTop: 0 }}>{editingId ? t('wild.editTitle') : t('wild.addTitle')}</h4>
          <form onSubmit={handleSave}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <div className="field">
                <label>{t('wild.codeLabel')}</label>
                <input value={form.code} onChange={(e) => setField('code', e.target.value)} disabled={!!editingId} placeholder={`${t('common.eg')} 2-1`} />
                {isDuplicateCode && <div style={{ fontSize: 12, color: 'var(--danger)', fontWeight: 600, marginTop: 4 }}>{t('wild.dupCode')}</div>}
              </div>
              <div className="field">
                <label>{t('wild.speciesLabel')}</label>
                <input value={form.species} onChange={(e) => setField('species', e.target.value)} list="wild-species-list" placeholder={`${t('common.eg')} O. nivara`} />
                <datalist id="wild-species-list">{speciesList.map((s) => <option key={s} value={s} />)}</datalist>
              </div>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <div className="field">
                <label>{t('wild.genomeLabel')}</label>
                <input value={form.genome_type} onChange={(e) => setField('genome_type', e.target.value)} list="wild-genome-list" placeholder={`${t('common.eg')} AA`} />
                <datalist id="wild-genome-list">{genomeList.map((s) => <option key={s} value={s} />)}</datalist>
              </div>
              <div className="field">
                <label>{t('wild.accessionLabel')}</label>
                <input value={form.accession_no} onChange={(e) => setField('accession_no', e.target.value)} placeholder={`${t('common.eg')} IRGC 80721`} />
              </div>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <div className="field">
                <label>{t('wild.originLabel')}</label>
                <input value={form.origin} onChange={(e) => setField('origin', e.target.value)} placeholder={`${t('common.eg')} Myanmar`} />
              </div>
              <div className="field">
                <label>{t('wild.habitatLabel')}</label>
                <input value={form.habitat} onChange={(e) => setField('habitat', e.target.value)} list="wild-habitat-list" placeholder={`${t('common.eg')} 고온다습`} />
                <datalist id="wild-habitat-list">{habitatList.map((s) => <option key={s} value={s} />)}</datalist>
              </div>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <div className="field">
                <label>{t('wild.potLabel')}</label>
                <input value={form.pot_type} onChange={(e) => setField('pot_type', e.target.value)} list="wild-pot-list" placeholder={`${t('common.eg')} regular pot`} />
                <datalist id="wild-pot-list">{potList.map((s) => <option key={s} value={s} />)}</datalist>
              </div>
            </div>
            <div className="field">
              <label>{t('field.notes')}</label>
              <input value={form.notes} onChange={(e) => setField('notes', e.target.value)} placeholder={t('manage.notesPlaceholder')} />
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button className="btn btn-primary" type="submit" disabled={busy}>{busy ? t('common.saving') : t('manage.saveBtn')}</button>
              <button className="btn btn-ghost" type="button" onClick={clearForm}>{editingId ? t('common.cancel') : t('manage.clear')}</button>
            </div>
            {formMsg && <div className={`msg ${formMsg.type}`}>{formMsg.text}</div>}
          </form>
        </div>

        {/* ---------- 오른쪽: 여러 건 등록 ---------- */}
        <div className="card">
          <h4 className="serif" style={{ marginTop: 0 }}>{t('wild.bulkTitle')}</h4>
          <div style={{ display: 'flex', gap: 6, marginBottom: 10 }}>
            <button type="button" className={`btn ${bulkMode === 'file' ? 'btn-primary' : 'btn-ghost'}`} onClick={() => { setBulkMode('file'); resetBulk(); }}>{t('wild.modeFile')}</button>
            <button type="button" className={`btn ${bulkMode === 'paste' ? 'btn-primary' : 'btn-ghost'}`} onClick={() => { setBulkMode('paste'); resetBulk(); }}>{t('wild.modePaste')}</button>
          </div>

          <p style={hint}>
            {bulkMode === 'file' ? t('wild.fileHelp') : t('wild.pasteHelp')}<br />
            <b>{WILD_COLUMNS.map((c) => c.header + (c.required ? '*' : '')).join(' | ')}</b>
            {' '}<button type="button" style={{ ...smallBtn, marginLeft: 4 }} onClick={handleTemplate}>{t('wild.template')}</button>
          </p>

          {bulkMode === 'file' ? (
            <div className="field">
              <input ref={fileRef} type="file" accept=".xlsx,.xls,.csv" onChange={handleFile} />
            </div>
          ) : (
            <>
              <textarea
                value={bulkText}
                onChange={(e) => { setBulkText(e.target.value); setPreview(null); }}
                style={{ minHeight: 120, fontFamily: 'IBM Plex Mono, monospace', fontSize: 12.5 }}
                placeholder={'S.N\tSpecies\tGenome type\tIRGC No.\tOrigin\tPot\t비고\n2-1\tO. nivara\tAA\tIRGC 80721\tMyanmar\tregular pot\t'}
              />
              <div style={{ marginTop: 8 }}>
                <button type="button" className="btn btn-ghost" onClick={handlePastePreview}>{t('wild.previewBtn')}</button>
              </div>
            </>
          )}

          {preview && previewStats && (
            <div style={{ marginTop: 12, padding: 10, background: 'var(--paper-dark)', borderRadius: 6, fontSize: 13 }}>
              <div style={{ fontWeight: 600, marginBottom: 6 }}>
                {t('wild.previewSummary', { total: previewStats.total, fresh: previewStats.fresh, dup: previewStats.dup })}
              </div>
              {!preview.usedHeader && <div style={{ ...hint, marginBottom: 6 }}>{t('wild.noHeaderNote')}</div>}
              {preview.problems.length > 0 && (
                <div style={{ color: 'var(--danger)', fontSize: 12, marginBottom: 6, whiteSpace: 'pre-line' }}>
                  {t('wild.previewProblems', { n: preview.problems.length })}{'\n'}
                  {preview.problems.slice(0, 10).map((p) => t('wild.problemLine', { line: p.line, code: p.code || '-', reason: t(`wild.reason.${p.reason}`) })).join('\n')}
                  {preview.problems.length > 10 ? '\n…' : ''}
                </div>
              )}
              {preview.records.length > 0 && (
                <div style={{ maxHeight: 160, overflow: 'auto', background: '#fff', borderRadius: 4 }}>
                  <table style={{ fontSize: 12, whiteSpace: 'nowrap' }}>
                    <thead><tr>{WILD_COLUMNS.map((c) => <th key={c.key}>{c.header}</th>)}</tr></thead>
                    <tbody>
                      {preview.records.slice(0, 5).map((r) => (
                        <tr key={r.code} style={existingCodes.has(r.code) ? { background: 'rgba(201,162,75,0.15)' } : undefined}>
                          {WILD_COLUMNS.map((c) => <td key={c.key}>{r[c.key] || '-'}</td>)}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {preview.records.length > 5 && <div style={{ ...hint, padding: '4px 8px' }}>{t('wild.previewMore', { n: preview.records.length - 5 })}</div>}
                </div>
              )}

              {previewStats.dup > 0 && (
                <div style={{ marginTop: 10 }}>
                  <label style={{ marginBottom: 6 }}>{t('wild.dupModeLabel', { n: previewStats.dup })}</label>
                  <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap' }}>
                    <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 400, fontSize: 13 }}>
                      <input type="radio" checked={duplicateMode === 'skip'} onChange={() => setDuplicateMode('skip')} style={{ width: 'auto' }} />
                      {t('manage.dupSkip')}
                    </label>
                    <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 400, fontSize: 13 }}>
                      <input type="radio" checked={duplicateMode === 'overwrite'} onChange={() => setDuplicateMode('overwrite')} style={{ width: 'auto' }} />
                      {t('wild.dupOverwrite')}
                    </label>
                  </div>
                </div>
              )}

              <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
                <button className="btn btn-primary" onClick={handleBulkImport} disabled={bulkBusy || (duplicateMode === 'overwrite' ? previewStats.total : previewStats.fresh) === 0}>
                  {bulkBusy ? t('manage.bulkBusy') : t('wild.bulkSubmit', { n: duplicateMode === 'overwrite' ? previewStats.total : previewStats.fresh })}
                </button>
                <button className="btn btn-ghost" type="button" onClick={resetBulk} disabled={bulkBusy}>{t('common.cancel')}</button>
              </div>
            </div>
          )}
          {bulkMsg && <div className={`msg ${bulkMsg.type}`} style={{ whiteSpace: 'pre-line' }}>{bulkMsg.text}</div>}
        </div>
      </div>

      {/* ---------- 아래: 전체 목록 ---------- */}
      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
          <h4 className="serif" style={{ margin: 0 }}>
            {t('wild.allTitle', { n: allRows.length, s: speciesList.length })}
          </h4>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button className="btn btn-ghost" onClick={() => router.push('/wild/labels')} disabled={allRows.length === 0}>{t('wildLabels.open')}</button>
            <button className="btn btn-ghost" onClick={handleExport} disabled={allRows.length === 0}>{t('wild.export')}</button>
          </div>
        </div>
        <p style={{ ...hint, marginTop: 6 }}>{t('wild.exportHelp')}</p>
        <div style={{ display: 'flex', gap: 10, marginBottom: 10, marginTop: 10 }}>
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('wild.findPlaceholder')} />
          <select value={speciesFilter} onChange={(e) => setSpeciesFilter(e.target.value)} style={{ maxWidth: 240 }}>
            <option value="">{t('wild.allSpecies')}</option>
            {speciesList.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        </div>
        {(query || speciesFilter) && <div className="mono" style={{ fontSize: 12, color: '#5c574a', marginBottom: 6 }}>{t('wild.filtered', { n: filteredList.length })}</div>}
        <div style={{ maxHeight: 480, overflow: 'auto' }}>
          <table>
            <thead>
              <tr>{WILD_COLUMNS.map((c) => <th key={c.key}>{c.header}</th>)}<th></th></tr>
            </thead>
            <tbody>
              {filteredList.length === 0 ? (
                <tr><td colSpan={WILD_COLUMNS.length + 1} style={{ textAlign: 'center', color: '#847d68', padding: 24 }}>{t('manage.noData')}</td></tr>
              ) : filteredList.map((r) => (
                <tr key={r.id} style={editingId === r.id ? { background: 'rgba(63,93,58,0.08)' } : undefined}>
                  <td className="code-cell">{r.code}</td>
                  <td style={{ fontStyle: 'italic' }}>{r.species}</td>
                  <td>{r.genome_type || '-'}</td>
                  <td>{r.accession_no || '-'}</td>
                  <td>{r.origin || '-'}</td>
                  <td>{r.habitat || '-'}</td>
                  <td>{r.pot_type || '-'}</td>
                  <td style={{ maxWidth: 200, fontSize: 12 }}>{r.notes || ''}</td>
                  <td style={{ display: 'flex', gap: 6 }}>
                    <button style={smallBtn} onClick={() => loadIntoForm(r)}>{t('common.edit')}</button>
                    <button style={{ ...smallBtn, border: '1px solid var(--danger)', color: 'var(--danger)' }} onClick={() => handleDelete(r)}>{t('common.delete')}</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
