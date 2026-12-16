import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import QRCode from 'qrcode';
import { Empty, Field, Segmented, Sheet, Stepper, Toggle, TopBar } from '../components/ui';
import { SPORTS, SPORT_BY_ID, country, type SportId } from '../data/sports';
import { dateOnly, money, when } from '../lib/format';
import { TICKET_FEE, useApp } from '../lib/store';
import type { Game, Ticket } from '../lib/types';
import { gameStatus, teamById, useView } from '../lib/view';
import { TeamBadge } from './Teams';

export const PAYMENTS = [
  { id: 'Card', emoji: '💳', label: 'Debit / credit card' },
  { id: 'Mobile money', emoji: '📱', label: 'Mobile money' },
  { id: 'PayPal', emoji: '🅿️', label: 'PayPal' },
];

export function DemoNotice() {
  return (
    <div className="tiny bold center" style={{ background: '#fff4d6', color: '#8a5a00', borderRadius: 12, padding: '8px 10px', margin: '10px 0' }}>
      Demo checkout: no real money is charged and no card details are collected.
    </div>
  );
}

export function QrCode({ text }: { text: string }) {
  const [url, setUrl] = useState('');
  useEffect(() => {
    let alive = true;
    QRCode.toDataURL(text, { margin: 1, width: 360, color: { dark: '#14102E', light: '#FFFFFF' } }).then((u) => alive && setUrl(u));
    return () => {
      alive = false;
    };
  }, [text]);
  return <div className="qr">{url ? <img src={url} alt={`Ticket code ${text}`} /> : <div style={{ width: 180, height: 180 }} />}</div>;
}

function gameTitle(v: ReturnType<typeof useView>, g: Game): string {
  return `${teamById(v, g.homeId)?.name ?? 'Home'} vs ${teamById(v, g.awayId)?.name ?? 'Away'}`;
}

export function Tickets() {
  const nav = useNavigate();
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') === 'mine' ? 'mine' : 'browse';
  const v = useView();
  const s = useApp();
  const profile = s.profile!;
  const [sport, setSport] = useState<SportId | 'all'>('all');
  const [nearMe, setNearMe] = useState(true);
  const organiser = profile.roles.some((r) => r === 'coach' || r === 'club' || r === 'league');
  const now = Date.now();

  const games = useMemo(
    () =>
      v.games
        .filter((g) => g.at > now - 30 * 60_000 && g.homeScore === undefined)
        .filter((g) => sport === 'all' || g.sport === sport)
        .filter((g) => !nearMe || g.mine || teamById(v, g.homeId)?.country === profile.country)
        .slice(0, 50),
    [v, sport, nearMe, profile.country, now],
  );
  const upcomingTickets = s.tickets.filter((t) => t.at > now - 3 * 3_600_000);
  const pastTickets = s.tickets.filter((t) => t.at <= now - 3 * 3_600_000);

  return (
    <div className="screen no-nav">
      <TopBar title="Tickets" right={organiser ? <button className="btn soft sm" onClick={() => nav('/game-new')}>+ Game</button> : undefined} />
      <Segmented
        value={tab}
        onChange={(t) => setParams(t === 'mine' ? { tab: 'mine' } : {}, { replace: true })}
        options={[
          { id: 'browse', label: 'Find games' },
          { id: 'mine', label: `My tickets${s.tickets.length ? ` (${upcomingTickets.length})` : ''}` },
        ]}
      />
      {tab === 'browse' ? (
        <div className="section">
          <div className="chips">
            <button className={`chip${sport === 'all' ? ' on' : ''}`} onClick={() => setSport('all')}>All</button>
            {SPORTS.map((x) => (
              <button key={x.id} className={`chip${sport === x.id ? ' on' : ''}`} onClick={() => setSport(x.id)}>
                {x.emoji} {x.name}
              </button>
            ))}
          </div>
          <div className="row between small" style={{ margin: '4px 2px 10px' }}>
            <span className="muted bold">{games.length} games</span>
            <button className="bold" style={{ color: 'var(--violet)' }} onClick={() => setNearMe(!nearMe)}>
              {nearMe ? `${country(profile.country).flag} Near me` : '🌍 Everywhere'}
            </button>
          </div>
          {games.length === 0 ? (
            <Empty emoji="🎟️" title="No games to book" body={nearMe ? 'Try “Everywhere” to see games in other countries.' : 'Check back soon.'} />
          ) : (
            <div className="stack-sm">
              {games.map((g) => {
                const home = teamById(v, g.homeId);
                const away = teamById(v, g.awayId);
                const st = gameStatus(g, now);
                return (
                  <Link key={g.id} to={`/game/${g.id}`} className="card tap" style={{ padding: 12 }}>
                    <div className="row" style={{ gap: 8 }}>
                      {home && <TeamBadge team={home} size={34} />}
                      <span className="small bold muted">vs</span>
                      {away && <TeamBadge team={away} size={34} />}
                      <div className="grow" style={{ marginLeft: 4 }}>
                        <b className="ellipsis" style={{ display: 'block' }}>{gameTitle(v, g)}</b>
                        <div className="tiny muted">{SPORT_BY_ID[g.sport].emoji} {when(g.at)} · {g.city}</div>
                      </div>
                      {st === 'live' ? <span className="tag live">LIVE</span> : <span className="tag green">{g.price ? `from ${money(g.price)}` : 'Free'}</span>}
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        <div className="section stack">
          {s.tickets.length === 0 && <Empty emoji="🎟️" title="No tickets yet" body="Book a game and your ticket with its QR code shows up here." />}
          {upcomingTickets.map((t) => <TicketCard key={t.id} t={t} />)}
          {pastTickets.length > 0 && (
            <>
              <div className="section-head"><h3>Past</h3></div>
              {pastTickets.map((t) => <TicketCard key={t.id} t={t} past />)}
            </>
          )}
        </div>
      )}
    </div>
  );
}

export function TicketCard({ t, past }: { t: Ticket; past?: boolean }) {
  const sp = SPORT_BY_ID[t.sport];
  const [open, setOpen] = useState(false);
  return (
    <div className="ticket" style={{ opacity: past ? 0.6 : 1 }}>
      <div className="ticket-top" style={{ background: `linear-gradient(135deg, ${sp.color}, #6C4BFF)` }}>
        <div className="row between">
          <span className="tag dark">{t.tier} × {t.qty}</span>
          <span style={{ fontSize: 26 }}>{sp.emoji}</span>
        </div>
        <h3 style={{ marginTop: 6 }}>{t.title}</h3>
        <div className="small" style={{ opacity: 0.9 }}>{when(t.at)}</div>
        <div className="small" style={{ opacity: 0.9 }}>{t.venue}, {t.city}</div>
      </div>
      <div className="ticket-cut" />
      <div style={{ padding: 14 }} className="row between">
        <div>
          <div className="tiny muted bold">CODE</div>
          <div className="bold" style={{ letterSpacing: 1 }}>{t.code}</div>
          <div className="tiny muted">Paid {money(t.total)} · {t.payment}</div>
        </div>
        {!past && <button className="btn grad sm" onClick={() => setOpen(!open)}>{open ? 'Hide' : 'Show QR'}</button>}
      </div>
      {open && (
        <div className="center" style={{ paddingBottom: 16 }}>
          <QrCode text={`${t.code}|${t.gameId}|${t.tier}|${t.qty}`} />
          <div className="tiny muted" style={{ marginTop: 6 }}>Show this at the gate</div>
        </div>
      )}
    </div>
  );
}

export function GameScreen() {
  const { id = '' } = useParams();
  const nav = useNavigate();
  const v = useView();
  const s = useApp();
  const [buying, setBuying] = useState(false);
  const [tier, setTier] = useState<'General' | 'VIP'>('General');
  const [qty, setQty] = useState(1);
  const [payment, setPayment] = useState(PAYMENTS[0].id);
  const [paying, setPaying] = useState(false);
  const [resultOpen, setResultOpen] = useState(false);
  const [score, setScore] = useState<[number, number]>([0, 0]);
  const g = v.games.find((x) => x.id === id);
  if (!g) return <div className="screen no-nav"><TopBar title="Game" /><Empty emoji="🤷" title="Game not found" /></div>;

  const sp = SPORT_BY_ID[g.sport];
  const home = teamById(v, g.homeId);
  const away = teamById(v, g.awayId);
  const now = Date.now();
  const st = gameStatus(g, now);
  const league = v.leagues.find((l) => l.id === g.leagueId);
  const format = s.formats.find((f) => f.id === g.formatId);
  const myTickets = s.tickets.filter((t) => t.gameId === g.id);
  const price = tier === 'VIP' ? g.vipPrice : g.price;
  const subtotal = price * qty;
  const fee = Math.round(subtotal * TICKET_FEE * 100) / 100;
  const total = subtotal + fee;
  const canBuy = st !== 'final' && g.at > now - 30 * 60_000;
  const noDraws = g.sport === 'basketball' || g.sport === 'tennis' || g.sport === 'volleyball';

  function buy() {
    setPaying(true);
    // A short pause so the payment step feels like a real confirmation.
    window.setTimeout(() => {
      s.buyTickets({
        gameId: g!.id,
        title: gameTitle(v, g!),
        sport: g!.sport,
        at: g!.at,
        venue: g!.venue,
        city: g!.city,
        tier,
        qty,
        total,
        fee,
        payment,
      });
      setPaying(false);
      setBuying(false);
      s.showToast(price === 0 ? 'Spot booked 🎟️' : 'Tickets booked 🎟️');
    }, 900);
  }

  return (
    <div className="screen no-nav">
      <TopBar title={league?.name ?? (format ? format.name : 'Game')} sub={`${sp.emoji} ${sp.name}`} />
      <div className="hero" style={{ background: `linear-gradient(135deg, ${home?.colors[0] ?? sp.color}, #14102E 50%, ${away?.colors[0] ?? sp.color})` }}>
        <div className="row between" style={{ alignItems: 'flex-start' }}>
          <Link to={`/team/${g.homeId}`} className="center" style={{ width: '36%' }}>
            {home && <TeamBadge team={home} size={60} />}
            <div className="bold small" style={{ marginTop: 6 }}>{home?.name}</div>
          </Link>
          <div className="center" style={{ paddingTop: 10 }}>
            {g.homeScore !== undefined && st === 'final' ? (
              <div className="score">{g.homeScore} – {g.awayScore}</div>
            ) : st === 'live' ? (
              <span className="tag live">LIVE</span>
            ) : (
              <div className="display" style={{ fontSize: 22 }}>VS</div>
            )}
            <div className="tiny bold" style={{ opacity: 0.85, marginTop: 4 }}>{st === 'final' ? 'Full time' : dateOnly(g.at)}</div>
          </div>
          <Link to={`/team/${g.awayId}`} className="center" style={{ width: '36%' }}>
            {away && <TeamBadge team={away} size={60} />}
            <div className="bold small" style={{ marginTop: 6 }}>{away?.name}</div>
          </Link>
        </div>
      </div>

      <div className="grid2 section">
        <div className="stat"><div className="l">When</div><div className="bold">{when(g.at)}</div></div>
        <div className="stat"><div className="l">Where</div><div className="bold">{g.venue}, {g.city}</div></div>
        <div className="stat"><div className="l">General</div><div className="bold">{g.price ? money(g.price) : 'Free'}</div></div>
        <div className="stat"><div className="l">VIP</div><div className="bold">{money(g.vipPrice)}</div></div>
      </div>

      {format && (
        <div className="card">
          <h3>🧩 {format.name}</h3>
          <div className="small muted">{format.playersPerSide} a side · {format.minutes} min · {format.scoring}</div>
          <ul className="small" style={{ marginTop: 6, paddingLeft: 18 }}>
            {format.rules.map((r) => <li key={r}>{r}</li>)}
          </ul>
        </div>
      )}

      <div className="stack-sm section">
        {g.streamed && st === 'live' && <button className="btn warm block" onClick={() => nav(`/watch/${g.id}`)}>📺 Watch live</button>}
        {canBuy && <button className="btn grad block" onClick={() => setBuying(true)}>🎟️ {myTickets.length ? 'Book more tickets' : g.price ? 'Get tickets' : 'Book a free spot'}</button>}
        {g.mine && !g.leagueId && g.at <= now && (
          <button className="btn soft block" onClick={() => { setScore([g.homeScore ?? 0, g.awayScore ?? 0]); setResultOpen(true); }}>
            {g.homeScore === undefined ? 'Enter final score' : 'Edit final score'}
          </button>
        )}
        {g.mine && g.leagueId && <button className="btn soft block" onClick={() => nav(`/league/${g.leagueId}`)}>Manage in league</button>}
      </div>

      {myTickets.length > 0 && (
        <div className="section stack">
          <div className="section-head"><h3>Your tickets</h3></div>
          {myTickets.map((t) => <TicketCard key={t.id} t={t} />)}
        </div>
      )}

      <Sheet open={buying} onClose={() => !paying && setBuying(false)} title="Get tickets">
        <Segmented
          value={tier}
          onChange={setTier}
          options={[
            { id: 'General', label: `General ${g.price ? money(g.price) : 'Free'}` },
            { id: 'VIP', label: `VIP ${money(g.vipPrice)}` },
          ]}
        />
        <div className="list-item" style={{ marginTop: 8 }}>
          <b className="grow">How many?</b>
          <Stepper value={qty} onChange={setQty} min={1} max={10} />
        </div>
        {total > 0 && (
          <>
            <div className="small bold" style={{ margin: '12px 0 6px' }}>Pay with</div>
            <div className="stack-sm">
              {PAYMENTS.map((p) => (
                <button key={p.id} className={`option${payment === p.id ? ' on' : ''}`} style={{ width: '100%', flexDirection: 'row', justifyContent: 'flex-start', gap: 10 }} onClick={() => setPayment(p.id)}>
                  <span style={{ fontSize: 22 }}>{p.emoji}</span> {p.label}
                </button>
              ))}
            </div>
          </>
        )}
        <div className="card" style={{ marginTop: 12, boxShadow: 'none', background: 'var(--bg)' }}>
          <div className="row between small"><span>{qty} × {tier}</span><span>{money(subtotal)}</span></div>
          <div className="row between small muted"><span>Booking fee ({TICKET_FEE * 100}%)</span><span>{money(fee)}</span></div>
          <div className="row between bold" style={{ marginTop: 4 }}><span>Total</span><span>{money(total)}</span></div>
        </div>
        <DemoNotice />
        <button className="btn grad block" disabled={paying} onClick={buy}>
          {paying ? 'Confirming…' : total > 0 ? `Pay ${money(total)}` : 'Book'}
        </button>
      </Sheet>

      <Sheet open={resultOpen} onClose={() => setResultOpen(false)} title="Final score">
        {[home, away].map((t, i) => (
          <div key={i} className="list-item">
            <b className="grow">{t?.name}</b>
            <Stepper value={score[i]} onChange={(n) => setScore(i === 0 ? [n, score[1]] : [score[0], n])} max={300} />
          </div>
        ))}
        {noDraws && score[0] === score[1] && <div className="error" style={{ marginTop: 8 }}>{sp.name} games can't end in a draw.</div>}
        <button
          className="btn grad block"
          style={{ marginTop: 12 }}
          disabled={noDraws && score[0] === score[1]}
          onClick={() => {
            s.recordResult(g.id, score[0], score[1]);
            setResultOpen(false);
            s.showToast('Score saved');
          }}
        >
          Save
        </button>
      </Sheet>
    </div>
  );
}

export function NewGame() {
  const nav = useNavigate();
  const [params] = useSearchParams();
  const v = useView();
  const s = useApp();
  const profile = s.profile!;
  const preTeam = v.teams.find((t) => t.id === params.get('team'));
  const preFormat = s.formats.find((f) => f.id === params.get('format'));
  const [sport, setSport] = useState<SportId>(preTeam?.sport ?? preFormat?.sport ?? profile.sport);
  const [homeId, setHomeId] = useState(preTeam?.id ?? '');
  const [awayId, setAwayId] = useState('');
  const [date, setDate] = useState(() => new Date(Date.now() + 3 * 86_400_000).toISOString().slice(0, 10));
  const [time, setTime] = useState('16:00');
  const [venue, setVenue] = useState('');
  const [city, setCity] = useState(profile.city);
  const [price, setPrice] = useState(5);
  const [streamed, setStreamed] = useState(true);
  const [formatId, setFormatId] = useState(preFormat?.id ?? '');
  const [error, setError] = useState('');
  const teams = v.teams.filter((t) => t.sport === sport);
  const myTeams = teams.filter((t) => t.mine);
  const formats = s.formats.filter((f) => f.sport === sport);

  function create() {
    if (!homeId || !awayId) return setError('Pick both teams.');
    if (homeId === awayId) return setError('A team can’t play itself.');
    const at = new Date(`${date}T${time}:00`).getTime();
    if (!Number.isFinite(at) || at < Date.now()) return setError('Pick a date and time in the future.');
    if (venue.trim().length < 2) return setError('Where is the game?');
    const id = s.createGame({
      sport,
      homeId,
      awayId,
      at,
      venue: venue.trim(),
      city: city.trim() || profile.city,
      price,
      vipPrice: Math.max(price * 3, price + 5),
      streamed,
      formatId: formatId || undefined,
    });
    s.showToast('Game scheduled. Tickets are on sale!');
    nav(`/game/${id}`, { replace: true });
  }

  return (
    <div className="screen no-nav">
      <TopBar title="Schedule a game" />
      <Field label="Sport">
        <div className="chips">
          {SPORTS.map((x) => (
            <button key={x.id} className={`chip${sport === x.id ? ' on' : ''}`} onClick={() => { setSport(x.id); setHomeId(''); setAwayId(''); setFormatId(''); }}>
              {x.emoji} {x.name}
            </button>
          ))}
        </div>
      </Field>
      {myTeams.length === 0 && (
        <p className="small muted" style={{ marginBottom: 8 }}>
          Tip: <Link to="/team-new" style={{ color: 'var(--violet)', fontWeight: 800 }}>create your own team</Link> to host games with it.
        </p>
      )}
      <div className="grid2">
        <Field label="Home team">
          <select className="input" value={homeId} onChange={(e) => setHomeId(e.target.value)}>
            <option value="">Pick…</option>
            {teams.map((t) => <option key={t.id} value={t.id}>{t.mine ? '★ ' : ''}{t.name}</option>)}
          </select>
        </Field>
        <Field label="Away team">
          <select className="input" value={awayId} onChange={(e) => setAwayId(e.target.value)}>
            <option value="">Pick…</option>
            {teams.filter((t) => t.id !== homeId).map((t) => <option key={t.id} value={t.id}>{t.mine ? '★ ' : ''}{t.name}</option>)}
          </select>
        </Field>
        <Field label="Date">
          <input className="input" type="date" value={date} min={new Date().toISOString().slice(0, 10)} onChange={(e) => setDate(e.target.value)} />
        </Field>
        <Field label="Time">
          <input className="input" type="time" value={time} onChange={(e) => setTime(e.target.value)} />
        </Field>
      </div>
      <Field label="Venue">
        <input className="input" value={venue} onChange={(e) => setVenue(e.target.value)} placeholder="e.g. Central Park Court 2" />
      </Field>
      <Field label="City">
        <input className="input" value={city} onChange={(e) => setCity(e.target.value)} />
      </Field>
      <Field label="Ticket price (0 = free)">
        <Stepper value={price} onChange={setPrice} max={200} />
      </Field>
      {formats.length > 0 && (
        <Field label="Custom rules (optional)">
          <select className="input" value={formatId} onChange={(e) => setFormatId(e.target.value)}>
            <option value="">Standard {SPORT_BY_ID[sport].name} rules</option>
            {formats.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
          </select>
        </Field>
      )}
      <Toggle on={streamed} onChange={setStreamed} label="Show it in Live while it's on" />
      {error && <div className="error" style={{ margin: '10px 0' }}>{error}</div>}
      <button className="btn grad block section" onClick={create}>Schedule game</button>
    </div>
  );
}
