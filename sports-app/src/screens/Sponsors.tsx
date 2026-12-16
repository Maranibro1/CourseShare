import { useState } from 'react';
import { Empty, Segmented, Sheet, TopBar } from '../components/ui';
import { SPORT_BY_ID } from '../data/sports';
import { ago, compact, money } from '../lib/format';
import { levelFromXp } from '../lib/progress';
import { SPONSOR_FEE, useApp } from '../lib/store';
import type { Sponsor } from '../lib/types';
import { useView } from '../lib/view';

export function Sponsors() {
  const v = useView();
  const s = useApp();
  const profile = s.profile!;
  const [tab, setTab] = useState<'browse' | 'deals'>('browse');
  const [open, setOpen] = useState<Sponsor | null>(null);
  const level = levelFromXp(s.xp);
  const sponsors = v.sponsors
    .filter((sp) => sp.sport === 'all' || profile.sports.includes(sp.sport))
    .sort((a, b) => a.minLevel - b.minLevel || a.minFollowers - b.minFollowers);
  const active = s.deals.filter((d) => d.status === 'active');
  const monthly = active.reduce((n, d) => n + d.value * (1 - SPONSOR_FEE), 0);

  const check = (sp: Sponsor) => [
    { ok: level >= sp.minLevel, text: `Level ${sp.minLevel}+ (you: ${level})` },
    { ok: s.followers >= sp.minFollowers, text: `${compact(sp.minFollowers)}+ followers (you: ${compact(s.followers)})` },
    { ok: sp.sport === 'all' || sp.sport === profile.sport, text: sp.sport === 'all' ? 'Any sport' : `Main sport: ${SPORT_BY_ID[sp.sport].name}` },
  ];

  return (
    <div className="screen no-nav">
      <TopBar title="Sponsorships" sub="Brands that back athletes" />
      <div className="hero warm">
        <div className="row between">
          <div>
            <div className="small bold" style={{ opacity: 0.9 }}>Monthly from sponsors</div>
            <div className="score">{money(Math.round(monthly))}</div>
            <div className="small" style={{ opacity: 0.9 }}>{active.length} active deal{active.length === 1 ? '' : 's'}</div>
          </div>
          <div style={{ fontSize: 48 }}>🤝</div>
        </div>
      </div>
      <div className="section">
        <Segmented
          value={tab}
          onChange={setTab}
          options={[
            { id: 'browse', label: 'Find sponsors' },
            { id: 'deals', label: `My deals (${s.deals.length})` },
          ]}
        />
      </div>
      {tab === 'browse' ? (
        <div className="stack-sm">
          {sponsors.map((sp) => {
            const deal = s.deals.find((d) => d.sponsorId === sp.id && d.status !== 'declined');
            const ready = check(sp).every((c) => c.ok);
            return (
              <button key={sp.id} className="card tap row" style={{ padding: 12, width: '100%', textAlign: 'left' }} onClick={() => setOpen(sp)}>
                <span className="emoji-badge" style={{ background: sp.color }}>{sp.emoji}</span>
                <span className="grow">
                  <b>{sp.brand}</b>
                  <div className="tiny muted">{sp.category} · {money(sp.value)}/month</div>
                </span>
                {deal ? (
                  <span className={`tag ${deal.status === 'active' ? 'green' : 'orange'}`}>{deal.status === 'active' ? 'Active' : 'Applied'}</span>
                ) : ready ? (
                  <span className="tag green">You qualify</span>
                ) : (
                  <span className="tag">Lvl {sp.minLevel}</span>
                )}
              </button>
            );
          })}
        </div>
      ) : s.deals.length === 0 ? (
        <Empty emoji="🤝" title="No deals yet" body="Apply to sponsors that fit you. Higher levels and more followers unlock bigger brands." />
      ) : (
        <div className="stack-sm">
          {s.deals.map((d) => {
            const sp = v.sponsors.find((x) => x.id === d.sponsorId);
            if (!sp) return null;
            return (
              <div key={d.id} className="card">
                <div className="row">
                  <span className="emoji-badge" style={{ background: sp.color }}>{sp.emoji}</span>
                  <span className="grow">
                    <b>{sp.brand}</b>
                    <div className="tiny muted">Applied {ago(d.at)}</div>
                  </span>
                  <span className={`tag ${d.status === 'active' ? 'green' : d.status === 'declined' ? 'red' : 'orange'}`}>
                    {d.status === 'active' ? 'Active' : d.status === 'declined' ? 'Not yet' : 'Reviewing…'}
                  </span>
                </div>
                {d.status === 'active' && (
                  <>
                    <div className="small bold" style={{ marginTop: 10 }}>What they need from you</div>
                    <ul className="small" style={{ paddingLeft: 18, marginTop: 4 }}>
                      {sp.deliverables.map((x) => <li key={x}>{x}</li>)}
                    </ul>
                    <div className="row between small" style={{ marginTop: 6 }}>
                      <span className="muted">You get (after {SPONSOR_FEE * 100}% app fee)</span>
                      <b>{money(Math.round(d.value * (1 - SPONSOR_FEE)))}/month</b>
                    </div>
                  </>
                )}
              </div>
            );
          })}
        </div>
      )}
      <p className="tiny muted center" style={{ marginTop: 14 }}>
        Brands shown are fictional examples. Real sponsorship payments are not processed in this version.
      </p>

      <Sheet open={!!open} onClose={() => setOpen(null)} title={open?.brand}>
        {open && (
          <>
            <div className="row" style={{ marginBottom: 10 }}>
              <span className="emoji-badge" style={{ background: open.color, width: 56, height: 56, fontSize: 30 }}>{open.emoji}</span>
              <div>
                <div className="bold">{open.category}</div>
                <div className="display" style={{ fontSize: 22 }}>{money(open.value)}/month</div>
              </div>
            </div>
            <p className="small">{open.description}</p>
            <div className="small bold" style={{ marginTop: 10 }}>Requirements</div>
            {check(open).map((c) => (
              <div key={c.text} className="small" style={{ marginTop: 4 }}>{c.ok ? '✅' : '⬜'} {c.text}</div>
            ))}
            <div className="small bold" style={{ marginTop: 10 }}>You'd post</div>
            <ul className="small" style={{ paddingLeft: 18, marginTop: 4 }}>
              {open.deliverables.map((x) => <li key={x}>{x}</li>)}
            </ul>
            {(() => {
              const deal = s.deals.find((d) => d.sponsorId === open.id && d.status !== 'declined');
              return (
                <button
                  className="btn grad block"
                  style={{ marginTop: 14 }}
                  disabled={Boolean(deal)}
                  onClick={() => {
                    s.applySponsor(open.id, open.value);
                    s.showToast(`Application sent to ${open.brand}`);
                    setOpen(null);
                  }}
                >
                  {deal ? (deal.status === 'active' ? 'Deal active' : 'Application sent') : 'Apply with my card'}
                </button>
              );
            })()}
            {!check(open).every((c) => c.ok) && <p className="tiny muted center" style={{ marginTop: 6 }}>You can still apply, but brands usually say no until you meet their requirements.</p>}
          </>
        )}
      </Sheet>
    </div>
  );
}
