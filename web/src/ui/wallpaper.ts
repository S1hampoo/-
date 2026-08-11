// 다운로드/공유용 이미지는 화면 캡처가 아니라 캔버스로 새로 그린다.
// 원본 음식 사진이 정사각이라 그대로 내려주면 폰 배경화면으로 못 쓴다 — 세로 9:19.5로
// 짜고 위아래 남는 자리를 계절 그라데이션으로 채운 뒤 문구를 얹는다.
const W = 1170;
const H = 2532;

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous'; // 같은 출처지만, 캔버스를 오염시키지 않는다는 걸 명시
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

export async function composeWallpaper(
  src: string,
  edge: readonly [string, string],
  headline: string,
  caption: string,
): Promise<Blob> {
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  // 사진 자신의 가장자리 색으로 위아래를 잇는다 — 계절 그라데이션을 쓰면 사진과 경계가 생긴다
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, edge[0]);
  grad.addColorStop(1, edge[1]);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  // 사진은 폭에 맞춰 가운데. 정사각이라 세로 중앙에서 조금 위로 올려 문구 자리를 남긴다
  const img = await loadImage(src);
  const size = W;
  const y = Math.round(H * 0.30);
  ctx.drawImage(img, 0, y, size, size);

  ctx.textAlign = 'center';
  // 화면과 같은 처리 — 흰 글씨에 얇은 그림자로만 띄운다
  ctx.shadowColor = 'rgba(0, 0, 0, 0.45)';
  ctx.shadowBlur = 18;
  ctx.shadowOffsetY = 4;
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 128px "HSSummer", system-ui, sans-serif';
  ctx.fillText(headline, W / 2, y - 150);

  ctx.font = '600 52px "HSSummer", system-ui, sans-serif';
  ctx.globalAlpha = 0.82;
  ctx.fillText(caption, W / 2, y + size + 120);
  ctx.globalAlpha = 1;

  ctx.font = '600 40px system-ui, sans-serif';
  ctx.globalAlpha = 0.5;
  ctx.fillText('SEASONING the Season!', W / 2, H - 190);
  ctx.globalAlpha = 1;

  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('toBlob failed'))), 'image/jpeg', 0.92),
  );
}

/** iOS·안드로이드는 파일 공유 시트를 지원한다. 없으면 다운로드로 떨어진다 */
export async function shareOrDownload(blob: Blob, filename: string, title: string): Promise<'share' | 'download'> {
  const file = new File([blob], filename, { type: blob.type });
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (nav.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title });
      return 'share';
    } catch {
      /* 사용자가 시트를 닫았거나 실패 — 아래 다운로드로 떨어진다 */
    }
  }
  download(blob, filename);
  return 'download';
}

export function download(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
