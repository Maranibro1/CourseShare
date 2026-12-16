import { useNavigate } from 'react-router-dom';
import { Empty, TopBar } from '../components/ui';
import { levelFromXp } from '../lib/progress';
import { useApp } from '../lib/store';
import { useView } from '../lib/view';

/**
 * No fake brands. Sponsorships need real companies signing up, which needs the online backend
 * described in NEXT-STEPS.md. Until then this screen shows what brands will look at.
 */
export function Sponsors() {
  const nav = useNavigate();
  const v = useView();
  const s = useApp();
  const level = levelFromXp(s.xp);
  return (
    <div className="screen no-nav">
      <TopBar title="Sponsorships" />
      <Empty
        emoji="🤝"
        title="No sponsors yet"
        body="Brands haven’t joined Sports App yet. Sponsorship offers will show up here once companies can sign up online. Nothing here is made up."
        action={<button className="btn grad sm" onClick={() => nav('/me')}>Work on my profile</button>}
      />
      <div className="card section stack-sm">
        <h3>What brands will look at</h3>
        <div className="list-item small">
          <span className="grow muted bold">Your level</span>
          <b>{level}</b>
        </div>
        <div className="list-item small">
          <span className="grow muted bold">Followers</span>
          <b>{v.me?.followers ?? 0}</b>
        </div>
        <div className="list-item small">
          <span className="grow muted bold">Highlights</span>
          <b>{s.highlights.length}</b>
        </div>
        <div className="list-item small">
          <span className="grow muted bold">Referee-verified rating</span>
          <b>{s.assessments.some((a) => a.source === 'referee') ? 'Yes' : 'Not yet'}</b>
        </div>
      </div>
    </div>
  );
}
