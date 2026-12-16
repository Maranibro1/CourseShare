import { useState } from 'react';
import { clock } from '../lib/format';
import { useMediaUrl } from '../lib/media';
import type { Highlight } from '../lib/types';
import { IPlayFill, ITrash } from './Icons';
import { Sheet } from './ui';

function Player({ h }: { h: Highlight }) {
  const url = useMediaUrl(h.videoKey);
  if (!url) return <div className="center muted" style={{ padding: 40 }}>Loading…</div>;
  return <video src={url} controls autoPlay playsInline style={{ width: '100%', borderRadius: 18, background: '#000', maxHeight: '65vh' }} />;
}

export function HighlightGrid({ items, onDelete }: { items: Highlight[]; onDelete?: (id: string) => void }) {
  const [open, setOpen] = useState<Highlight | null>(null);
  return (
    <>
      <div className="grid3">
        {items.map((h) => (
          <button key={h.id} onClick={() => setOpen(h)} style={{ position: 'relative', aspectRatio: '3/4', borderRadius: 16, overflow: 'hidden', background: '#1B1442' }} aria-label={`Play ${h.title}`}>
            {h.thumb ? <img src={h.thumb} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : null}
            <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(transparent 50%, rgba(0,0,0,.7))' }} />
            <IPlayFill width={28} height={28} style={{ position: 'absolute', top: '40%', left: '50%', transform: 'translate(-50%,-50%)', color: '#fff' }} />
            <div className="tiny bold" style={{ position: 'absolute', left: 8, bottom: 6, right: 8, color: '#fff', textAlign: 'left' }}>
              <div className="ellipsis">{h.title}</div>
              <div style={{ opacity: 0.8 }}>{clock(h.duration)}</div>
            </div>
          </button>
        ))}
      </div>
      <Sheet open={Boolean(open)} onClose={() => setOpen(null)} title={open?.title}>
        {open && <Player h={open} />}
        {open && onDelete && (
          <button
            className="btn danger block"
            style={{ marginTop: 14 }}
            onClick={() => {
              onDelete(open.id);
              setOpen(null);
            }}
          >
            <ITrash /> Delete highlight
          </button>
        )}
      </Sheet>
    </>
  );
}
