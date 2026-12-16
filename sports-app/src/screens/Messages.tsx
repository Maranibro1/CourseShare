import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ISearch, ISend } from '../components/Icons';
import { Avatar, Empty, TopBar, Verified } from '../components/ui';
import { ago } from '../lib/format';
import { ageFrom } from '../lib/progress';
import { ME, useApp, type Data } from '../lib/store';
import type { Person } from '../lib/types';
import { personById, useView } from '../lib/view';

/** Under-18s can message only verified coaches, clubs and league organisers, unless a parent allows more. */
export function canMessage(s: Data, p: Person): boolean {
  const profile = s.profile!;
  if (s.blocked.includes(p.id)) return false;
  const minor = ageFrom(profile.birthDate) < 18;
  if (!minor || profile.parent?.allowAllMessages) return true;
  return p.verified && p.roles.some((r) => r === 'coach' || r === 'club' || r === 'league');
}

export function Messages() {
  const nav = useNavigate();
  const v = useView();
  const s = useApp();
  const [q, setQ] = useState('');

  const threads = useMemo(
    () =>
      Object.entries(s.chats)
        .filter(([, m]) => m.length)
        .map(([id, msgs]) => ({ id, last: msgs[msgs.length - 1], unread: msgs.some((m) => m.from !== ME && m.at > (s.chatRead[id] ?? 0)), p: personById(v, id) }))
        .filter((t) => t.p)
        .sort((a, b) => b.last.at - a.last.at),
    [s.chats, s.chatRead, v],
  );

  const results = useMemo(() => {
    const term = q.trim().toLowerCase();
    if (term.length < 2) return [];
    return v.people.filter((p) => p.id !== ME && (p.name.toLowerCase().includes(term) || p.username.includes(term))).slice(0, 12);
  }, [q, v.people]);

  return (
    <div className="screen no-nav">
      <TopBar title="Messages" />
      <div style={{ position: 'relative' }}>
        <ISearch width={20} height={20} style={{ position: 'absolute', left: 14, top: 15, color: 'var(--ink-3)' }} />
        <input className="input" style={{ paddingLeft: 42 }} placeholder="Find someone to message" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      {results.length > 0 && (
        <div className="card" style={{ marginTop: 10 }}>
          {results.map((p) => {
            const ok = canMessage(s, p);
            return (
              <button key={p.id} className="list-item" style={{ width: '100%', textAlign: 'left', opacity: ok ? 1 : 0.5 }} onClick={() => (ok ? nav(`/chat/${p.id}`) : s.showToast('Under-18 accounts can only message verified coaches and clubs'))}>
                <Avatar photo={p.photo} spec={p.avatar} size={38} />
                <span className="grow">
                  <b>
                    {p.name}
                    {p.verified && <Verified />}
                  </b>
                  <div className="tiny muted">
                    @{p.username} · {p.roles.includes('coach') ? 'Coach' : p.roles.includes('league') ? 'League' : 'Athlete'}
                  </div>
                </span>
              </button>
            );
          })}
        </div>
      )}
      <div className="section">
        {threads.length === 0 ? (
          <Empty emoji="💬" title="No messages yet" body="Message coaches about tryouts, or players you follow." />
        ) : (
          <div className="card" style={{ padding: '4px 14px' }}>
            {threads.map((t) => (
              <Link key={t.id} to={`/chat/${t.id}`} className="list-item">
                <Avatar photo={t.p!.photo} spec={t.p!.avatar} size={48} />
                <div className="grow">
                  <div className="row between">
                    <b className="ellipsis">
                      {t.p!.name}
                      {t.p!.verified && <Verified />}
                    </b>
                    <span className="tiny muted">{ago(t.last.at)}</span>
                  </div>
                  <div className={`small ellipsis ${t.unread ? 'bold' : 'muted'}`}>
                    {t.last.from === ME ? 'You: ' : ''}
                    {t.last.text}
                  </div>
                </div>
                {t.unread && <span style={{ width: 10, height: 10, borderRadius: 5, background: 'var(--pink)', flexShrink: 0 }} />}
              </Link>
            ))}
          </div>
        )}
      </div>
      {ageFrom(s.profile!.birthDate) < 18 && !s.profile!.parent?.allowAllMessages && (
        <p className="tiny muted center" style={{ marginTop: 12 }}>
          🛡️ Under-18 safety: you can message verified coaches, clubs and leagues. A parent can change this in Settings.
        </p>
      )}
    </div>
  );
}

export function Chat() {
  const { id = '' } = useParams();
  const nav = useNavigate();
  const v = useView();
  const s = useApp();
  const [text, setText] = useState('');
  const endRef = useRef<HTMLDivElement>(null);
  const p = personById(v, id);
  const msgs = s.chats[id] ?? [];
  const waiting = s.scheduled.some((x) => x.kind === 'chat-reply' && x.ref === id);
  const markRead = s.markChatRead;

  useEffect(() => {
    markRead(id);
  }, [id, msgs.length, markRead]);
  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [msgs.length, waiting]);

  if (!p || id === ME) return <div className="screen no-nav"><TopBar title="Chat" /><Empty emoji="💬" title="Conversation not available" /></div>;
  const allowed = canMessage(s, p);

  return (
    <div className="screen no-nav">
      <TopBar
        title={
          <button onClick={() => nav(`/player/${p.id}`)} className="row" style={{ gap: 10 }}>
            <Avatar photo={p.photo} spec={p.avatar} size={34} />
            <span className="ellipsis">
              {p.name}
              {p.verified && <Verified />}
            </span>
          </button>
        }
      />
      <div className="chat">
        {msgs.length === 0 && <p className="small muted center" style={{ margin: '20px 0' }}>Say hi to {p.name.split(' ')[0]} 👋</p>}
        {msgs.map((m) => (
          <div key={m.id} className={`bubble ${m.from === ME ? 'mine' : 'theirs'}`}>
            {m.text}
            <span className="time">{new Date(m.at).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}</span>
          </div>
        ))}
        {waiting && (
          <div className="bubble theirs typing">
            <i />
            <i />
            <i />
          </div>
        )}
        <div ref={endRef} />
      </div>
      {allowed ? (
        <form
          className="composer"
          onSubmit={(e) => {
            e.preventDefault();
            if (!text.trim()) return;
            s.sendMessage(p.id, text.trim());
            setText('');
          }}
        >
          <textarea
            rows={1}
            value={text}
            maxLength={1000}
            onChange={(e) => setText(e.target.value)}
            placeholder="Message"
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                if (text.trim()) {
                  s.sendMessage(p.id, text.trim());
                  setText('');
                }
              }
            }}
          />
          <button className="send-btn" type="submit" disabled={!text.trim()} aria-label="Send">
            <ISend />
          </button>
        </form>
      ) : (
        <div className="composer small muted center" style={{ justifyContent: 'center' }}>
          🛡️ Under-18 accounts can only message verified coaches and clubs.
        </div>
      )}
    </div>
  );
}
