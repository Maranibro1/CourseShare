import { useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { PostCard } from '../components/Feed';
import { IClose, IImage, ISend } from '../components/Icons';
import { Avatar, Empty, TopBar } from '../components/ui';
import { ago } from '../lib/format';
import { imageFileToDataUrl } from '../lib/media';
import { ME, useApp } from '../lib/store';
import { personById, useView } from '../lib/view';

export function NewPost() {
  const nav = useNavigate();
  const s = useApp();
  const profile = s.profile!;
  const [text, setText] = useState('');
  const [image, setImage] = useState<string | undefined>();
  const [error, setError] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  function post() {
    if (!text.trim() && !image) return setError('Write something or add a photo.');
    s.createPost(text.trim(), image ? { kind: 'image', ref: image } : undefined);
    s.showToast('Posted!');
    nav('/', { replace: true });
  }

  return (
    <div className="screen no-nav">
      <TopBar title="New post" right={<button className="btn grad sm" onClick={post}>Post</button>} />
      <div className="card">
        <div className="row top">
          <Avatar photo={profile.photo} spec={profile.avatar} size={42} />
          <textarea
            className="grow"
            autoFocus
            value={text}
            maxLength={500}
            onChange={(e) => setText(e.target.value)}
            placeholder="Share your training, a win, or what you're working on…"
            style={{ border: 0, outline: 'none', resize: 'none', minHeight: 140, fontSize: 17, background: 'transparent' }}
          />
        </div>
        {image && (
          <div style={{ position: 'relative', marginTop: 10 }}>
            <img src={image} alt="" style={{ borderRadius: 16, width: '100%' }} />
            <button className="icon-btn" style={{ position: 'absolute', top: 8, right: 8 }} onClick={() => setImage(undefined)} aria-label="Remove photo">
              <IClose />
            </button>
          </div>
        )}
        <div className="row between" style={{ marginTop: 10 }}>
          <button className="btn soft sm" onClick={() => fileRef.current?.click()}>
            <IImage /> Photo
          </button>
          <span className="tiny muted">{text.length}/500</span>
        </div>
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          hidden
          onChange={async (e) => {
            const f = e.target.files?.[0];
            if (!f) return;
            try {
              setImage(await imageFileToDataUrl(f, s.settings.lowData ? 560 : 1080, s.settings.lowData ? 0.6 : 0.8));
            } catch {
              setError('Could not open that photo.');
            }
          }}
        />
      </div>
      {error && <div className="error" style={{ marginTop: 10 }}>{error}</div>}
      <p className="tiny muted center" style={{ marginTop: 12 }}>
        Want to share a video? Post it as a highlight from your card.
      </p>
    </div>
  );
}

export function PostScreen() {
  const { id = '' } = useParams();
  const v = useView();
  const s = useApp();
  const [text, setText] = useState('');
  const post = v.posts.find((p) => p.id === id);
  if (!post) return <div className="screen no-nav"><TopBar title="Post" /><Empty emoji="🗑️" title="This post was removed" /></div>;
  const comments = [...post.comments, ...(s.comments[post.id] ?? [])];

  return (
    <div className="screen no-nav">
      <TopBar title="Comments" />
      <PostCard post={post} author={personById(v, post.authorId)} compactView />
      <div className="card section" style={{ marginBottom: 80 }}>
        {comments.length === 0 && <p className="small muted center">Be the first to comment.</p>}
        {comments.map((c) => {
          const a = personById(v, c.authorId);
          if (!a) return null;
          return (
            <div key={c.id} className="list-item" style={{ alignItems: 'flex-start' }}>
              <Avatar photo={a.photo} spec={a.avatar} size={34} />
              <div className="grow">
                <div className="small">
                  <b>{c.authorId === ME ? 'You' : a.name}</b> <span className="muted">· {ago(c.at)}</span>
                </div>
                <div>{c.text}</div>
              </div>
            </div>
          );
        })}
      </div>
      <form
        className="composer"
        onSubmit={(e) => {
          e.preventDefault();
          if (!text.trim()) return;
          s.addComment(post.id, text.trim());
          setText('');
        }}
      >
        <textarea rows={1} value={text} onChange={(e) => setText(e.target.value)} placeholder="Add a comment…" maxLength={300} />
        <button className="send-btn" type="submit" disabled={!text.trim()} aria-label="Send">
          <ISend />
        </button>
      </form>
    </div>
  );
}
