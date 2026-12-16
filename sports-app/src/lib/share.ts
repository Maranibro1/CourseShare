import { Capacitor } from '@capacitor/core';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { ATTRS, SPORT_BY_ID, country, positionName } from '../data/sports';
import { cardTier, levelFromXp, overall, tierName, type Tier } from './progress';
import { loadImage } from './media';
import type { Person } from './types';

export const TIER_COLORS: Record<Tier, [string, string, string]> = {
  bronze: ['#F0A46B', '#B8642E', '#3B1D0B'],
  silver: ['#F1F4FA', '#A9B3C6', '#1E2433'],
  gold: ['#FFE680', '#F5B300', '#3A2500'],
  elite: ['#7CF5FF', '#8B3DFF', '#FFFFFF'],
};

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** Draws the player card as a 1080×1350 image, ready to post. */
export async function renderCardImage(p: Person, rank?: number): Promise<Blob> {
  await document.fonts.ready;
  const W = 1080;
  const H = 1350;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;
  const level = levelFromXp(p.xp);
  const tier = cardTier(overall(p.attrs, p.sport));
  const [c1, c2, ink] = TIER_COLORS[tier];
  const sport = SPORT_BY_ID[p.sport];

  // Background.
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, '#1B1442');
  bg.addColorStop(1, '#3B1E6E');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Card body.
  const cx = 150;
  const cy = 90;
  const cw = 780;
  const ch = 1110;
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,.45)';
  ctx.shadowBlur = 60;
  ctx.shadowOffsetY = 24;
  roundRect(ctx, cx, cy, cw, ch, 64);
  const cg = ctx.createLinearGradient(cx, cy, cx + cw, cy + ch);
  cg.addColorStop(0, c1);
  cg.addColorStop(1, c2);
  ctx.fillStyle = cg;
  ctx.fill();
  ctx.restore();

  // Inner frame.
  ctx.strokeStyle = 'rgba(255,255,255,.55)';
  ctx.lineWidth = 6;
  roundRect(ctx, cx + 24, cy + 24, cw - 48, ch - 48, 46);
  ctx.stroke();

  ctx.fillStyle = ink;
  ctx.textBaseline = 'alphabetic';
  // Rating and position.
  ctx.font = '160px "Fredoka One", sans-serif';
  ctx.fillText(String(overall(p.attrs, p.sport)), cx + 70, cy + 210);
  ctx.font = '56px "Fredoka One", sans-serif';
  ctx.fillText(p.position, cx + 78, cy + 280);
  ctx.font = '64px sans-serif';
  ctx.fillText(sport.emoji, cx + 82, cy + 370);
  ctx.fillText(country(p.country).flag, cx + 82, cy + 455);

  // Photo.
  const px = cx + 300;
  const py = cy + 90;
  const ps = 400;
  ctx.save();
  roundRect(ctx, px, py, ps, ps, 200);
  ctx.clip();
  if (p.photo) {
    try {
      const img = await loadImage(p.photo);
      ctx.drawImage(img, px, py, ps, ps);
    } catch {
      drawSilhouette(ctx, px, py, ps, p.avatar.jersey);
    }
  } else drawSilhouette(ctx, px, py, ps, p.avatar.jersey);
  ctx.restore();

  // Name.
  ctx.textAlign = 'center';
  ctx.font = '84px "Fredoka One", sans-serif';
  const name = p.name.length > 18 ? p.name.split(' ')[0] : p.name;
  ctx.fillText(name.toUpperCase(), W / 2, cy + 600);
  ctx.font = 'bold 40px Nunito, sans-serif';
  ctx.fillText(`${positionName(p.sport, p.position)} · ${sport.name} · Age ${p.age}`, W / 2, cy + 660);

  // Divider.
  ctx.fillStyle = ink;
  ctx.globalAlpha = 0.35;
  ctx.fillRect(cx + 90, cy + 700, cw - 180, 4);
  ctx.globalAlpha = 1;

  // Attributes in two columns.
  ATTRS.forEach((a, i) => {
    const col = i < 3 ? 0 : 1;
    const row = i % 3;
    const x = cx + (col === 0 ? 150 : 450);
    const y = cy + 790 + row * 90;
    ctx.textAlign = 'left';
    ctx.font = '64px "Fredoka One", sans-serif';
    ctx.fillText(String(Math.floor(p.attrs[a.key])), x, y);
    ctx.font = 'bold 44px Nunito, sans-serif';
    ctx.fillText(a.short, x + 110, y - 4);
  });

  // Footer: tier, level, rank.
  ctx.textAlign = 'center';
  ctx.font = 'bold 38px Nunito, sans-serif';
  ctx.fillText(`${tierName(tier).toUpperCase()} · LEVEL ${level}${rank ? ` · #${rank} ${sport.name.toUpperCase()}` : ''}`, W / 2, cy + ch - 60);

  // Brand.
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '52px "Fredoka One", sans-serif';
  ctx.fillText('Sports App', W / 2, H - 70);
  ctx.font = 'bold 30px Nunito, sans-serif';
  ctx.globalAlpha = 0.8;
  ctx.fillText(`@${p.username}`, W / 2, H - 28);
  ctx.globalAlpha = 1;

  return await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not draw the card.'))), 'image/png'),
  );
}

function drawSilhouette(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, jersey: string) {
  ctx.fillStyle = '#2A2150';
  ctx.fillRect(x, y, s, s);
  ctx.fillStyle = '#F2C7A5';
  ctx.beginPath();
  ctx.arc(x + s / 2, y + s * 0.4, s * 0.18, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = jersey;
  ctx.beginPath();
  ctx.ellipse(x + s / 2, y + s * 0.95, s * 0.38, s * 0.32, 0, 0, Math.PI * 2);
  ctx.fill();
}

export function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(',')[1] ?? '');
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

/** Opens the phone's share sheet (Instagram, TikTok, WhatsApp…) with an image. */
export async function shareImage(blob: Blob, fileName: string, text: string): Promise<'shared' | 'downloaded' | 'cancelled'> {
  if (Capacitor.isNativePlatform()) {
    const data = await blobToBase64(blob);
    const file = await Filesystem.writeFile({ path: fileName, data, directory: Directory.Cache });
    try {
      await Share.share({ title: 'My player card', text, files: [file.uri], dialogTitle: 'Share your card' });
      return 'shared';
    } catch {
      return 'cancelled';
    }
  }
  const file = new File([blob], fileName, { type: blob.type });
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (nav.share && nav.canShare?.({ files: [file] })) {
    try {
      await nav.share({ files: [file], text, title: 'My player card' });
      return 'shared';
    } catch {
      return 'cancelled';
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  return 'downloaded';
}

export async function shareText(title: string, text: string): Promise<void> {
  if (Capacitor.isNativePlatform()) {
    try {
      await Share.share({ title, text, dialogTitle: title });
    } catch {
      /* closed */
    }
    return;
  }
  if (navigator.share) {
    try {
      await navigator.share({ title, text });
    } catch {
      /* closed */
    }
    return;
  }
  await navigator.clipboard?.writeText(text);
}
