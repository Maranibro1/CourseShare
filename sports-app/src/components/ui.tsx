import { useEffect, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { IBack } from './Icons';
import type { Avatar as AvatarSpec } from '../lib/types';

const SKIN = ['#F9D7BC', '#F2C7A5', '#D9A273', '#B57A4E', '#8D5A36', '#5E3A22'];
const HAIR = ['#1B1B1B', '#3B2416', '#6B4423', '#C48A3F', '#E8C36A', '#9B2D20'];

/** A drawn avatar for people without a photo. */
export function Silhouette({ spec, label }: { spec: AvatarSpec; label?: string }) {
  const skin = SKIN[spec.skin % SKIN.length];
  const hair = HAIR[spec.hair % HAIR.length];
  const style = spec.hair % 4;
  return (
    <svg viewBox="0 0 100 100" aria-label={label} role="img">
      <rect width="100" height="100" fill="#2A2150" />
      <circle cx="50" cy="50" r="46" fill={spec.jersey} opacity="0.25" />
      <path d="M14 104c4-22 18-33 36-33s32 11 36 33z" fill={spec.jersey} />
      <text x="50" y="96" textAnchor="middle" fontFamily="Fredoka One, sans-serif" fontSize="16" fill="#fff" opacity="0.9">
        {spec.number}
      </text>
      <rect x="43" y="56" width="14" height="14" rx="5" fill={skin} />
      <ellipse cx="50" cy="42" rx="17" ry="19" fill={skin} />
      {style === 0 && <path d="M33 40c0-14 8-20 17-20s17 6 17 20c-3-6-8-9-17-9s-14 3-17 9z" fill={hair} />}
      {style === 1 && <path d="M32 42c-1-16 8-23 18-23s19 7 18 23c-2-3-3-9-6-11-4 3-16 3-24 0-3 2-4 8-6 11z" fill={hair} />}
      {style === 2 && (
        <g fill={hair}>
          <circle cx="36" cy="30" r="7" />
          <circle cx="46" cy="25" r="8" />
          <circle cx="57" cy="25" r="8" />
          <circle cx="65" cy="31" r="7" />
        </g>
      )}
      {style === 3 && <path d="M33 37c2-11 9-16 17-16s15 5 17 16c-5-3-11-4-17-4s-12 1-17 4z" fill={hair} />}
      <circle cx="44" cy="44" r="1.8" fill="#14102E" />
      <circle cx="56" cy="44" r="1.8" fill="#14102E" />
      <path d="M45 51c3 2.5 7 2.5 10 0" stroke="#14102E" strokeWidth="1.8" fill="none" strokeLinecap="round" />
    </svg>
  );
}

export function Avatar({
  photo,
  spec,
  size = 44,
  name,
}: {
  photo?: string;
  spec: AvatarSpec;
  size?: number;
  name?: string;
}) {
  return (
    <div className="avatar" style={{ width: size, height: size }}>
      {photo ? <img src={photo} alt={name ?? ''} /> : <Silhouette spec={spec} label={name} />}
    </div>
  );
}

export function TopBar({
  title,
  back = true,
  right,
  sub,
}: {
  title: ReactNode;
  back?: boolean | string;
  right?: ReactNode;
  sub?: ReactNode;
}) {
  const nav = useNavigate();
  return (
    <div className="topbar">
      {back && (
        <button
          className="icon-btn"
          aria-label="Back"
          onClick={() => (typeof back === 'string' ? nav(back) : window.history.length > 1 ? nav(-1) : nav('/'))}
        >
          <IBack />
        </button>
      )}
      <div className="grow">
        <h2 className="ellipsis">{title}</h2>
        {sub && <div className="small muted ellipsis">{sub}</div>}
      </div>
      {right}
    </div>
  );
}

export function Sheet({ open, onClose, children, title }: { open: boolean; onClose: () => void; children: ReactNode; title?: ReactNode }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="backdrop" onClick={onClose}>
      <div className="sheet" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
        <div className="grabber" />
        {title && <h2 style={{ marginBottom: 14 }}>{title}</h2>}
        {children}
      </div>
    </div>
  );
}

export function Modal({ open, onClose, children }: { open: boolean; onClose: () => void; children: ReactNode }) {
  if (!open) return null;
  return (
    <div className="backdrop modal-center" onClick={onClose}>
      <div className="modal" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
        {children}
      </div>
    </div>
  );
}

export function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <div className="row between" style={{ padding: '6px 0' }}>
      <span className="bold">{label}</span>
      <button className={`toggle${on ? ' on' : ''}`} role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)} />
    </div>
  );
}

export function Empty({ emoji, title, body, action }: { emoji: string; title: string; body?: string; action?: ReactNode }) {
  return (
    <div className="empty">
      <div className="big">{emoji}</div>
      <h3>{title}</h3>
      {body && <p className="small">{body}</p>}
      {action && <div style={{ marginTop: 14 }}>{action}</div>}
    </div>
  );
}

export function Segmented<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: { id: T; label: ReactNode }[];
  onChange: (v: T) => void;
}) {
  return (
    <div className="segmented" role="tablist">
      {options.map((o) => (
        <button key={o.id} role="tab" aria-selected={value === o.id} className={value === o.id ? 'on' : ''} onClick={() => onChange(o.id)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Stepper({ value, onChange, min = 0, max = 999, step = 1 }: { value: number; onChange: (v: number) => void; min?: number; max?: number; step?: number }) {
  return (
    <div className="stepper">
      <button aria-label="Less" onClick={() => onChange(Math.max(min, value - step))}>
        −
      </button>
      <span>{value}</span>
      <button aria-label="More" onClick={() => onChange(Math.min(max, value + step))}>
        +
      </button>
    </div>
  );
}

export function Bar({ pct, light }: { pct: number; light?: boolean }) {
  return (
    <div className={`bar${light ? ' light' : ''}`}>
      <i style={{ width: `${Math.round(Math.max(0, Math.min(1, pct)) * 100)}%` }} />
    </div>
  );
}

export function Ring({ pct, size = 72, stroke = 8, color = 'var(--violet)', children }: { pct: number; size?: number; stroke?: number; color?: string; children?: ReactNode }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  return (
    <div className="ring" style={{ width: size, height: size }}>
      <svg width={size} height={size}>
        <circle cx={size / 2} cy={size / 2} r={r} stroke="rgba(20,16,46,.1)" strokeWidth={stroke} fill="none" />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={color}
          strokeWidth={stroke}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - Math.max(0, Math.min(1, pct)))}
          style={{ transition: 'stroke-dashoffset .8s cubic-bezier(.3,1,.4,1)' }}
        />
      </svg>
      <div className="ring-label">{children}</div>
    </div>
  );
}

export function Field({ label, children, error }: { label: string; children: ReactNode; error?: string }) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
      {error && <div className="error">{error}</div>}
    </label>
  );
}

export function Verified() {
  return (
    <span className="verified" title="Verified">
      ✓
    </span>
  );
}
