import { useNavigate } from 'react-router-dom';
import { country } from '../data/sports';
import { ago, compact } from '../lib/format';
import { useMediaUrl } from '../lib/media';
import { ME, useApp } from '../lib/store';
import type { Person, Post } from '../lib/types';
import { SportArt } from './Art';
import { IComment, IHeart, IShare, ITrash } from './Icons';
import { Avatar, Verified } from './ui';
import { shareText } from '../lib/share';

function PostVideo({ videoKey }: { videoKey: string }) {
  const url = useMediaUrl(videoKey);
  const lowData = useApp((s) => s.settings.lowData);
  if (!url) return <div className="post-media" style={{ display: 'grid', placeItems: 'center', color: '#fff' }}>Loading video…</div>;
  return <video className="post-media" src={url} controls playsInline preload={lowData ? 'none' : 'metadata'} />;
}

export function PostCard({ post, author, compactView }: { post: Post; author?: Person; compactView?: boolean }) {
  const nav = useNavigate();
  const liked = useApp((s) => s.liked.includes(post.id));
  const toggleLike = useApp((s) => s.toggleLike);
  const deletePost = useApp((s) => s.deletePost);
  const extra = useApp((s) => s.comments[post.id]?.length ?? 0);
  const lowData = useApp((s) => s.settings.lowData);
  if (!author) return null;
  const mine = post.authorId === ME;
  const likes = post.likes + (liked ? 1 : 0);

  return (
    <article className="post">
      <div className="post-head">
        <button onClick={() => nav(mine ? '/me' : `/player/${author.id}`)}>
          <Avatar photo={author.photo} spec={author.avatar} size={42} name={author.name} />
        </button>
        <button className="grow" style={{ textAlign: 'left' }} onClick={() => nav(mine ? '/me' : `/player/${author.id}`)}>
          <div className="bold ellipsis">
            {author.name}
            {author.verified && <Verified />}
          </div>
          <div className="tiny muted">
            {author.roles.includes('coach') ? 'Coach · ' : ''}
            {country(author.country).flag} {author.city} · {ago(post.at)}
          </div>
        </button>
        {mine && (
          <button className="icon-btn ghost" aria-label="Delete post" onClick={() => deletePost(post.id)}>
            <ITrash width={18} height={18} />
          </button>
        )}
      </div>
      {post.text && <div className="post-text">{post.text}</div>}
      {post.media?.kind === 'art' && !lowData && <SportArt sport={post.sport} variant={Number(post.media.ref.split('|')[1] ?? 0)} />}
      {post.media?.kind === 'image' && <img className="post-media" src={post.media.ref} alt="" loading="lazy" />}
      {post.media?.kind === 'video' && <PostVideo videoKey={post.media.ref} />}
      <div className="post-actions">
        <button className={liked ? 'liked' : ''} onClick={() => toggleLike(post.id)} aria-label="Like">
          <IHeart filled={liked} /> {compact(likes)}
        </button>
        <button onClick={() => nav(`/post/${post.id}`)} aria-label="Comments">
          <IComment /> {post.comments.length + extra}
        </button>
        {!compactView && (
          <button style={{ marginLeft: 'auto' }} aria-label="Share" onClick={() => void shareText(`${author.name} on Sports App`, `${author.name}: ${post.text}`)}>
            <IShare />
          </button>
        )}
      </div>
    </article>
  );
}
