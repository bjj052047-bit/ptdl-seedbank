// ------------------------------------------------------------
// QR 이미지 / 라벨 이미지 만들기 + 묶어서 내려받기 (폼텍 등 라벨 프로그램용)
// 모두 브라우저 안에서 만들어지고, 서버로 보내는 것은 없습니다.
// ------------------------------------------------------------
import QRCode from 'qrcode';
import JSZip from 'jszip';
import * as XLSX from 'xlsx';
import { potPath } from './wildRice';

const QR_OPTS = { errorCorrectionLevel: 'Q', color: { dark: '#000000', light: '#ffffff' } };
const FONT = "'Pretendard', 'Apple SD Gothic Neo', 'Malgun Gothic', 'Noto Sans KR', sans-serif";

// 파일 이름에 쓸 수 없는 글자(/ \ : * ? " < > |)는 _ 로 바꿈
export function safeFileName(code) {
  return String(code).replace(/[\\/:*?"<>|\s]+/g, '_');
}

export function qrUrl(origin, code) {
  return origin + potPath(code);
}

// 화면 미리보기용 SVG
export function qrSvg(origin, code) {
  return QRCode.toString(qrUrl(origin, code), { ...QR_OPTS, type: 'svg', margin: 0 });
}

function dataUrlToBytes(dataUrl) {
  const b64 = dataUrl.split(',')[1];
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

// QR만 있는 정사각형 PNG (기본 1000px → 어떤 크기로 줄여도 선명함)
export async function qrPng(origin, code, px = 1000) {
  return QRCode.toDataURL(qrUrl(origin, code), { ...QR_OPTS, width: px, margin: 2 });
}

// 글자를 칸 너비에 맞게 줄이기 (너무 길면 글자 크기를 줄임)
function fitFont(ctx, text, weight, maxSize, minSize, maxWidth) {
  let size = maxSize;
  for (; size > minSize; size -= 2) {
    ctx.font = `${weight} ${size}px ${FONT}`;
    if (ctx.measureText(text).width <= maxWidth) break;
  }
  ctx.font = `${weight} ${size}px ${FONT}`;
  return size;
}

// 라벨 모양 그대로의 PNG: [QR | S.N / 환경]  (가로:세로 = wMm:hMm, 1mm = 40px ≈ 1000dpi)
export async function labelPng(origin, row, wMm = 50, hMm = 30) {
  const PX = 40;
  const W = Math.round(wMm * PX), H = Math.round(hMm * PX);
  const canvas = document.createElement('canvas');
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, W, H);

  if (H > W) return tallLabel(ctx, canvas, origin, row, W, H);
  const pad = Math.round(H * 0.08);
  const qrSize = H - pad * 2;
  const img = new Image();
  img.src = await qrPng(origin, row.code, qrSize);
  await img.decode();
  ctx.drawImage(img, pad, pad, qrSize, qrSize);

  const x = pad * 2 + qrSize;
  const textW = W - x - pad;
  ctx.fillStyle = '#000';
  ctx.textBaseline = 'alphabetic';
  const snSize = fitFont(ctx, row.code, 800, Math.round(H * 0.36), 20, textW);
  const hasHab = !!row.habitat;
  const snY = hasHab ? H * 0.5 : H * 0.5 + snSize * 0.35;
  ctx.fillText(row.code, x, snY);
  if (hasHab) {
    fitFont(ctx, row.habitat, 600, Math.round(H * 0.2), 14, textW);
    ctx.fillText(row.habitat, x, snY + H * 0.27);
  }
  return canvas.toDataURL('image/png');
}

// 세로로 긴 라벨: QR 위, S.N·환경 아래 (가운데 정렬)
async function tallLabel(ctx, canvas, origin, row, W, H) {
  const pad = Math.round(W * 0.09);
  const qrSize = W - pad * 2;
  const img = new Image();
  img.src = await qrPng(origin, row.code, qrSize);
  await img.decode();
  // 세로 가운데 정렬: QR + 글자 묶음 전체 높이를 먼저 계산
  const snMax = Math.round(W * 0.3), habMax = Math.round(W * 0.17);
  const blockH = qrSize + pad + snMax * 1.15 + (row.habitat ? habMax : 0);
  const top = Math.max(pad, (H - blockH) / 2);
  ctx.drawImage(img, pad, top, qrSize, qrSize);
  ctx.fillStyle = '#000';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  let y = top + qrSize + pad;
  const snSize = fitFont(ctx, row.code, 800, snMax, 20, qrSize);
  ctx.fillText(row.code, W / 2, y);
  y += snSize * 1.15;
  if (row.habitat) {
    fitFont(ctx, row.habitat, 600, habMax, 14, qrSize);
    ctx.fillText(row.habitat, W / 2, y);
  }
  return canvas.toDataURL('image/png');
}

function triggerDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

// 고른 포트들을 ZIP 하나로: 이미지 파일들 + 목록.xlsx
// kind: 'qr' (QR만) | 'label' (QR + S.N + 환경)
export async function downloadZip({ origin, rows, kind, size, onProgress }) {
  const zip = new JSZip();
  const folder = zip.folder(kind === 'qr' ? 'QR' : 'labels');
  const list = [];
  const used = new Set();
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    let name = safeFileName(r.code);
    while (used.has(name)) name += '_';
    used.add(name);
    const file = `${name}.png`;
    const dataUrl = kind === 'qr' ? await qrPng(origin, r.code) : await labelPng(origin, r, size.w, size.h);
    folder.file(file, dataUrlToBytes(dataUrl));
    // 라벨 프로그램의 "데이터 불러오기(엑셀 연동)"에 쓸 수 있는 목록
    list.push({ 'S.N': r.code, '환경': r.habitat || '', 'QR주소': qrUrl(origin, r.code), '이미지파일': `${kind === 'qr' ? 'QR' : 'labels'}/${file}` });
    onProgress?.(i + 1, rows.length);
  }
  const ws = XLSX.utils.json_to_sheet(list, { header: ['S.N', '환경', 'QR주소', '이미지파일'] });
  ws['!cols'] = [{ wch: 8 }, { wch: 14 }, { wch: 50 }, { wch: 20 }];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, '목록');
  zip.file('list.xlsx', XLSX.write(wb, { type: 'array', bookType: 'xlsx' }));

  const blob = await zip.generateAsync({ type: 'blob' });
  const date = new Date().toISOString().slice(0, 10);
  triggerDownload(blob, `ptdl-wild-${kind === 'qr' ? 'qr' : 'labels'}-${date}.zip`);
}

// 1개만 받을 때는 ZIP 없이 PNG 바로
export async function downloadOnePng({ origin, row, kind, size }) {
  const dataUrl = kind === 'qr' ? await qrPng(origin, row.code) : await labelPng(origin, row, size.w, size.h);
  triggerDownload(new Blob([dataUrlToBytes(dataUrl)], { type: 'image/png' }), `${safeFileName(row.code)}${kind === 'qr' ? '_QR' : ''}.png`);
}
