import { Capacitor } from '@capacitor/core';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { SPORT_BY_ID } from '../data/sports';
import { course } from '../data/referee';
import { blobToBase64, shareImage } from './share';
import type { Certificate } from './types';

/** Draws a certificate as a 1600×1131 PNG (A4 landscape ratio). */
export async function renderCertificate(name: string, cert: Certificate): Promise<Blob> {
  await document.fonts.ready;
  const W = 1600;
  const H = 1131;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;
  const sport = SPORT_BY_ID[cert.sport];
  const rulebook = course(cert.sport).rulebook;

  ctx.fillStyle = '#FFFDF6';
  ctx.fillRect(0, 0, W, H);

  // Borders.
  const grad = ctx.createLinearGradient(0, 0, W, H);
  grad.addColorStop(0, '#FFD23F');
  grad.addColorStop(1, '#FF7A1A');
  ctx.strokeStyle = grad;
  ctx.lineWidth = 28;
  ctx.strokeRect(14, 14, W - 28, H - 28);
  ctx.strokeStyle = '#14102E';
  ctx.lineWidth = 3;
  ctx.strokeRect(60, 60, W - 120, H - 120);

  ctx.textAlign = 'center';
  ctx.fillStyle = '#14102E';
  const font = (weight: number, size: number) => `${weight} ${size}px Inter, system-ui, sans-serif`;

  ctx.font = font(800, 30);
  ctx.fillText('SPORTS APP REFEREE ACADEMY', W / 2, 170);
  ctx.font = font(900, 84);
  ctx.fillText('Certificate of Completion', W / 2, 280);

  ctx.font = font(500, 34);
  ctx.fillStyle = '#4A4566';
  ctx.fillText('This certifies that', W / 2, 380);

  ctx.font = font(900, 96);
  ctx.fillStyle = '#14102E';
  let size = 96;
  while (ctx.measureText(name).width > W - 300 && size > 40) {
    size -= 4;
    ctx.font = font(900, size);
  }
  ctx.fillText(name, W / 2, 500);
  ctx.fillRect(W / 2 - 360, 530, 720, 3);

  ctx.font = font(500, 34);
  ctx.fillStyle = '#4A4566';
  ctx.fillText('has passed the', W / 2, 610);
  ctx.font = font(800, 56);
  ctx.fillStyle = sport.color;
  ctx.fillText(`${sport.name} Referee · Level ${cert.level}`, W / 2, 690);
  ctx.font = font(500, 32);
  ctx.fillStyle = '#4A4566';
  ctx.fillText(`exam, based on the ${rulebook}, with a score of ${cert.score}%.`, W / 2, 750);

  // Footer: date, code, seal.
  ctx.font = font(700, 28);
  ctx.fillStyle = '#14102E';
  ctx.textAlign = 'left';
  ctx.fillText(`Issued ${new Date(cert.at).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' })}`, 140, 930);
  ctx.textAlign = 'right';
  ctx.fillText(`Certificate ${cert.code}`, W - 140, 930);

  ctx.beginPath();
  ctx.arc(W / 2, 900, 80, 0, Math.PI * 2);
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.textAlign = 'center';
  ctx.font = font(900, 26);
  ctx.fillStyle = '#14102E';
  ctx.fillText('CERTIFIED', W / 2, 895);
  ctx.font = font(700, 20);
  ctx.fillText(`LEVEL ${cert.level}`, W / 2, 925);

  ctx.font = font(500, 22);
  ctx.fillStyle = '#7A7590';
  ctx.fillText('An in-app certificate for officiating games on Sports App. It is not a national federation licence.', W / 2, 1035);

  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not draw the certificate'))), 'image/png'),
  );
}

/**
 * Saves the certificate. On a phone it goes to Documents/SportsApp; if the phone doesn't allow that,
 * the share sheet opens so it can be saved to Files, Drive or a gallery. In a browser it downloads.
 */
export async function downloadCertificate(name: string, cert: Certificate): Promise<string> {
  const blob = await renderCertificate(name, cert);
  const fileName = `SportsApp-${cert.sport}-referee-L${cert.level}-${cert.code}.png`;
  if (Capacitor.isNativePlatform()) {
    try {
      const data = await blobToBase64(blob);
      await Filesystem.writeFile({ path: `SportsApp/${fileName}`, data, directory: Directory.Documents, recursive: true });
      return `Saved to Documents/SportsApp/${fileName}`;
    } catch {
      const r = await shareImage(blob, fileName, `My ${SPORT_BY_ID[cert.sport].name} referee certificate`);
      return r === 'cancelled' ? 'Not saved' : 'Certificate ready to save';
    }
  }
  const r = await shareImage(blob, fileName, 'My referee certificate');
  return r === 'downloaded' ? 'Certificate downloaded' : r === 'shared' ? 'Certificate shared' : 'Not saved';
}

/** Opens the share sheet with the certificate image. */
export async function shareCertificate(name: string, cert: Certificate): Promise<void> {
  const blob = await renderCertificate(name, cert);
  await shareImage(blob, `SportsApp-${cert.sport}-certificate.png`, `I’m a certified ${SPORT_BY_ID[cert.sport].name} referee on Sports App`);
}
