import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ISend } from '../components/Icons';
import { TopBar } from '../components/ui';
import { SUGGESTIONS, askClaude, claudeErrorText, localCoach } from '../lib/coach';
import { useApp } from '../lib/store';

export function Coach() {
  const nav = useNavigate();
  const s = useApp();
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [streaming, setStreaming] = useState('');
  const endRef = useRef<HTMLDivElement>(null);
  const usingClaude = Boolean(s.settings.claudeKey);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [s.coachChat.length, streaming, busy]);

  async function ask(q: string) {
    const question = q.trim();
    if (!question || busy) return;
    setText('');
    const before = useApp.getState();
    s.addCoachMessage('user', question);
    setBusy(true);
    try {
      if (usingClaude && navigator.onLine !== false) {
        try {
          const answer = await askClaude(before, question, setStreaming);
          s.addCoachMessage('assistant', answer);
        } catch (e) {
          s.addCoachMessage('assistant', `${localCoach(before, question)}\n\n(${claudeErrorText(e)})`);
        }
      } else {
        await new Promise((r) => setTimeout(r, 650));
        s.addCoachMessage('assistant', localCoach(before, question));
      }
    } finally {
      setStreaming('');
      setBusy(false);
    }
  }

  return (
    <div className="screen no-nav">
      <TopBar
        title="AI coach"
        sub={usingClaude ? 'Powered by Claude' : 'Built-in coach · works offline'}
        right={
          s.coachChat.length > 0 ? (
            <button className="btn ghost xs" onClick={() => s.clearCoachChat()}>
              Clear
            </button>
          ) : undefined
        }
      />
      <div className="chat">
        <div className="bubble theirs">
          Hi {s.profile!.name.split(' ')[0]}! I’m your coach. I know your card, your plan and your goal. What do you want to work on? 💪
        </div>
        {s.coachChat.length === 0 && (
          <div className="chip-wrap" style={{ marginTop: 4 }}>
            {SUGGESTIONS.map((q) => (
              <button key={q} className="chip wrap" onClick={() => void ask(q)}>
                {q}
              </button>
            ))}
          </div>
        )}
        {s.coachChat.map((m, i) => (
          <div key={i} className={`bubble ${m.role === 'user' ? 'mine' : 'theirs'}`}>
            {m.text}
          </div>
        ))}
        {busy && (streaming ? <div className="bubble theirs">{streaming}</div> : <div className="bubble theirs typing"><i /><i /><i /></div>)}
        {!usingClaude && s.coachChat.length > 0 && (
          <button className="tiny muted center" style={{ marginTop: 6 }} onClick={() => nav('/settings')}>
            Want deeper answers? Add a Claude API key in Settings.
          </button>
        )}
        <div ref={endRef} />
      </div>
      <form
        className="composer"
        onSubmit={(e) => {
          e.preventDefault();
          void ask(text);
        }}
      >
        <textarea
          rows={1}
          value={text}
          placeholder="Ask your coach…"
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              void ask(text);
            }
          }}
        />
        <button className="send-btn" type="submit" disabled={!text.trim() || busy} aria-label="Send">
          <ISend />
        </button>
      </form>
    </div>
  );
}
