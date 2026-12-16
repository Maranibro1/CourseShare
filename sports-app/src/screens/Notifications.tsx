import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Empty, TopBar } from '../components/ui';
import { ago } from '../lib/format';
import { useApp } from '../lib/store';

export function Notifications() {
  const nav = useNavigate();
  const notifications = useApp((s) => s.notifications);
  const markRead = useApp((s) => s.markNotificationsRead);

  // Mark everything read when leaving, so the unread ones stay highlighted while open.
  useEffect(() => () => markRead(), [markRead]);

  return (
    <div className="screen no-nav">
      <TopBar title="Notifications" />
      {notifications.length === 0 ? (
        <Empty emoji="🔔" title="All caught up" />
      ) : (
        <div className="card" style={{ padding: '4px 14px' }}>
          {notifications.map((n) => (
            <button key={n.id} className="list-item" style={{ width: '100%', textAlign: 'left' }} onClick={() => n.link && nav(n.link)}>
              <span className="emoji-badge" style={{ background: n.read ? '#f4f2ff' : '#ffe9f4' }}>
                {n.icon}
              </span>
              <span className="grow">
                <b style={{ display: 'block' }}>{n.title}</b>
                <span className="small muted">{n.body}</span>
              </span>
              <span className="tiny muted" style={{ alignSelf: 'flex-start' }}>
                {ago(n.at)}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
