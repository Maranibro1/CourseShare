import { useEffect, useRef, useState } from 'react';
import { ICamera, IClose, IFlip } from './Icons';

/**
 * Takes a profile photo with the camera, live. There is deliberately no gallery or file picker:
 * profile photos must be taken in the app, now.
 */
export function CameraCapture({ open, onClose, onPhoto }: { open: boolean; onClose: () => void; onPhoto: (dataUrl: string) => void }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [facing, setFacing] = useState<'user' | 'environment'>('user');
  const [shot, setShot] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!open || shot) return;
    let stream: MediaStream | null = null;
    let cancelled = false;
    setReady(false);
    setError('');
    (async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error('unsupported');
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: facing, width: { ideal: 1280 }, height: { ideal: 1280 } }, audio: false });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        const v = videoRef.current;
        if (v) {
          v.srcObject = stream;
          await v.play().catch(() => undefined);
          setReady(true);
        }
      } catch (e) {
        const name = (e as { name?: string }).name;
        setError(
          name === 'NotAllowedError'
            ? 'Camera access is off. Allow the camera for Sports App in your phone settings, then try again.'
            : name === 'NotFoundError' || (e as Error).message === 'unsupported'
              ? 'No camera was found on this device.'
              : 'The camera could not start. Close other apps using it and try again.',
        );
      }
    })();
    return () => {
      cancelled = true;
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [open, facing, shot]);

  useEffect(() => {
    if (!open) setShot(null);
  }, [open]);

  if (!open) return null;

  function capture() {
    const v = videoRef.current;
    if (!v || !v.videoWidth) return;
    const side = Math.min(v.videoWidth, v.videoHeight);
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 512;
    const ctx = c.getContext('2d')!;
    // The front camera preview is mirrored, so the photo is too: it looks like the preview.
    if (facing === 'user') {
      ctx.translate(512, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(v, (v.videoWidth - side) / 2, (v.videoHeight - side) / 2, side, side, 0, 0, 512, 512);
    setShot(c.toDataURL('image/jpeg', 0.86));
  }

  return (
    <div className="camera-modal" role="dialog" aria-modal="true" aria-label="Take a photo">
      <div className="row between" style={{ padding: 12 }}>
        <button className="icon-btn dark" onClick={onClose} aria-label="Close camera">
          <IClose />
        </button>
        <b style={{ color: '#fff' }}>Take your photo</b>
        <button className="icon-btn dark" onClick={() => { setShot(null); setFacing(facing === 'user' ? 'environment' : 'user'); }} aria-label="Switch camera">
          <IFlip />
        </button>
      </div>
      <div className="camera-frame">
        {shot ? (
          <img src={shot} alt="Your new photo" />
        ) : (
          <video ref={videoRef} playsInline muted style={facing === 'user' ? { transform: 'scaleX(-1)' } : undefined} />
        )}
        {!shot && <div className="camera-guide" aria-hidden="true" />}
      </div>
      {error ? (
        <p className="center" style={{ color: '#fff', padding: '0 24px' }}>{error}</p>
      ) : (
        <p className="center tiny" style={{ color: '#cfc8ff' }}>{shot ? 'Happy with it?' : 'Face the camera in good light. Photos from your gallery are not accepted.'}</p>
      )}
      <div className="row" style={{ justifyContent: 'center', gap: 14, padding: '14px 0 26px' }}>
        {shot ? (
          <>
            <button className="btn soft" onClick={() => setShot(null)}>Retake</button>
            <button className="btn lime" onClick={() => { onPhoto(shot); onClose(); }}>Use photo</button>
          </>
        ) : (
          <button className="shutter" onClick={capture} disabled={!ready} aria-label="Take photo">
            <ICamera width={28} height={28} />
          </button>
        )}
      </div>
    </div>
  );
}
