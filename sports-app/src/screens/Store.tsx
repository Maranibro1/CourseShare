import { useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ProductArt } from '../components/Art';
import { ICart, ITrash } from '../components/Icons';
import { Empty, Field, Segmented, Stepper, TopBar } from '../components/ui';
import { SPORTS, SPORT_BY_ID, type SportId } from '../data/sports';
import { ago, money } from '../lib/format';
import { imageFileToDataUrl } from '../lib/media';
import { MERCH_FEE, useApp } from '../lib/store';
import type { Product, ProductKind, Store } from '../lib/types';
import { useView } from '../lib/view';
import { TEAM_COLORS } from './Teams';
import { DemoNotice, PAYMENTS } from './Tickets';

const KIND_NAMES: Record<ProductKind, string> = {
  jersey: 'Jersey',
  cap: 'Cap',
  hoodie: 'Hoodie',
  ball: 'Ball',
  scarf: 'Scarf',
  shorts: 'Shorts',
  bottle: 'Water bottle',
  card: 'Signed card',
};
const SIZED: ProductKind[] = ['jersey', 'hoodie', 'shorts'];
const SIZES = ['XS', 'S', 'M', 'L', 'XL', 'XXL'];

function CartButton() {
  const nav = useNavigate();
  const count = useApp((s) => s.cart.reduce((n, c) => n + c.qty, 0));
  return (
    <button className="icon-btn" style={{ position: 'relative' }} onClick={() => nav('/cart')} aria-label={`Cart, ${count} items`}>
      <ICart />
      {count > 0 && (
        <span className="tag red" style={{ position: 'absolute', top: -4, right: -6, padding: '0 6px', fontSize: 11 }}>
          {count}
        </span>
      )}
    </button>
  );
}

function ProductTile({ p }: { p: Product }) {
  return (
    <Link to={`/product/${p.id}`} className="card tap" style={{ padding: 10 }}>
      <ProductArt kind={p.kind} colors={p.colors} photo={p.photo} />
      <div className="bold small ellipsis" style={{ marginTop: 6 }}>{p.name}</div>
      <div className="row between">
        <span className="display" style={{ fontSize: 17 }}>{money(p.price)}</span>
        {p.stock <= 0 ? <span className="tag red">Sold out</span> : p.stock < 5 ? <span className="tag orange">{p.stock} left</span> : null}
      </div>
    </Link>
  );
}

export function StoreHome() {
  const nav = useNavigate();
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') === 'orders' ? 'orders' : 'shop';
  const v = useView();
  const s = useApp();
  const [sport, setSport] = useState<SportId | 'all'>('all');
  const [kind, setKind] = useState<Store['kind'] | 'all'>('all');
  const stores = v.stores.filter((st) => !st.mine && (sport === 'all' || st.sport === sport) && (kind === 'all' || st.kind === kind));
  const featured = useMemo(() => v.products.filter((p) => stores.some((st) => st.id === p.storeId)).slice(0, 12), [v.products, stores]);
  const myOrders = s.orders.filter((o) => !o.sale);

  return (
    <div className="screen no-nav">
      <TopBar title="Merch" right={<CartButton />} />
      <Segmented
        value={tab}
        onChange={(t) => setParams(t === 'orders' ? { tab: 'orders' } : {}, { replace: true })}
        options={[
          { id: 'shop', label: 'Shop' },
          { id: 'orders', label: `My orders${myOrders.length ? ` (${myOrders.length})` : ''}` },
        ]}
      />
      {tab === 'shop' ? (
        <>
          <button className="hero cool section" style={{ width: '100%', textAlign: 'left', display: 'flex', alignItems: 'center', gap: 12 }} onClick={() => nav('/my-store')}>
            <span style={{ fontSize: 36 }}>🏪</span>
            <span className="grow">
              <h3>{s.myStore ? s.myStore.name : 'Open your own store'}</h3>
              <span className="small" style={{ opacity: 0.9 }}>{s.myStore ? 'Manage products and sales' : 'Sell jerseys, caps and signed cards to your fans'}</span>
            </span>
          </button>
          <div className="chips section">
            <button className={`chip${sport === 'all' ? ' on' : ''}`} onClick={() => setSport('all')}>All sports</button>
            {SPORTS.map((x) => (
              <button key={x.id} className={`chip${sport === x.id ? ' on' : ''}`} onClick={() => setSport(x.id)}>{x.emoji}</button>
            ))}
          </div>
          <div className="chips">
            {(['all', 'team', 'league', 'player'] as const).map((k) => (
              <button key={k} className={`chip${kind === k ? ' on' : ''}`} onClick={() => setKind(k)}>
                {k === 'all' ? 'All stores' : k === 'team' ? 'Teams' : k === 'league' ? 'Leagues' : 'Players'}
              </button>
            ))}
          </div>
          {featured.length > 0 && (
            <>
              <div className="section-head"><h3>Popular now</h3></div>
              <div className="hscroll">
                {featured.map((p) => <div key={p.id} style={{ width: 150 }}><ProductTile p={p} /></div>)}
              </div>
            </>
          )}
          <div className="section-head"><h3>Stores</h3></div>
          {stores.length === 0 && <Empty emoji="🛍️" title="No stores here yet" />}
          <div className="stack-sm">
            {stores.map((st) => {
              const count = v.products.filter((p) => p.storeId === st.id).length;
              return (
                <Link key={st.id} to={`/store/${st.id}`} className="card tap row" style={{ padding: 12 }}>
                  <span className="emoji-badge" style={{ background: `linear-gradient(135deg, ${st.colors[0]}, ${st.colors[1]})` }}>
                    {st.kind === 'player' ? '⭐' : st.kind === 'league' ? '🏆' : SPORT_BY_ID[st.sport].emoji}
                  </span>
                  <span className="grow">
                    <b className="ellipsis" style={{ display: 'block' }}>{st.name}</b>
                    <span className="tiny muted">{st.kind === 'team' ? 'Team store' : st.kind === 'league' ? 'League store' : 'Player store'} · {count} items</span>
                  </span>
                </Link>
              );
            })}
          </div>
        </>
      ) : (
        <div className="section stack-sm">
          {myOrders.length === 0 && <Empty emoji="📦" title="No orders yet" />}
          {myOrders.map((o) => (
            <div key={o.id} className="card">
              <div className="row between">
                <b>Order {o.id.slice(-6).toUpperCase()}</b>
                <span className="tag green">{o.status === 'paid' ? 'Paid' : o.status}</span>
              </div>
              <div className="tiny muted">{ago(o.at)} · {o.payment}</div>
              {o.items.map((i) => (
                <div key={i.productId + (i.size ?? '')} className="row between small" style={{ marginTop: 4 }}>
                  <span>{i.qty} × {i.name}{i.size ? ` (${i.size})` : ''}</span>
                  <span>{money(i.qty * i.price)}</span>
                </div>
              ))}
              <div className="row between bold" style={{ marginTop: 6 }}><span>Total</span><span>{money(o.total)}</span></div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function StoreScreen() {
  const { id = '' } = useParams();
  const v = useView();
  const st = v.stores.find((x) => x.id === id);
  if (!st) return <div className="screen no-nav"><TopBar title="Store" /><Empty emoji="🤷" title="Store not found" /></div>;
  const products = v.products.filter((p) => p.storeId === st.id);
  return (
    <div className="screen no-nav">
      <TopBar title={st.name} sub={`${SPORT_BY_ID[st.sport].emoji} ${st.kind === 'team' ? 'Team' : st.kind === 'league' ? 'League' : 'Player'} store`} right={<CartButton />} />
      <div className="hero" style={{ background: `linear-gradient(135deg, ${st.colors[0]}, ${st.colors[1]})`, minHeight: 90 }}>
        <h2>{st.name}</h2>
        <div className="small bold" style={{ opacity: 0.9 }}>Official merch · {products.length} items</div>
      </div>
      {products.length === 0 ? (
        <Empty emoji="🛍️" title="Nothing for sale yet" />
      ) : (
        <div className="grid2 section">{products.map((p) => <ProductTile key={p.id} p={p} />)}</div>
      )}
    </div>
  );
}

export function ProductScreen() {
  const { id = '' } = useParams();
  const nav = useNavigate();
  const v = useView();
  const s = useApp();
  const p = v.products.find((x) => x.id === id);
  const [size, setSize] = useState<string | undefined>(p?.sizes?.[2] ?? p?.sizes?.[0]);
  const [qty, setQty] = useState(1);
  if (!p) return <div className="screen no-nav"><TopBar title="Product" /><Empty emoji="🤷" title="Product not found" /></div>;
  const st = v.stores.find((x) => x.id === p.storeId);
  const inCart = s.cart.filter((c) => c.productId === p.id).reduce((n, c) => n + c.qty, 0);
  const max = Math.max(0, p.stock - inCart);

  return (
    <div className="screen no-nav">
      <TopBar title={p.name} sub={st?.name} right={<CartButton />} />
      <div style={{ maxWidth: 360, margin: '0 auto' }}>
        <ProductArt kind={p.kind} colors={p.colors} photo={p.photo} />
      </div>
      <div className="section">
        <h2>{p.name}</h2>
        <div className="row between">
          <span className="display" style={{ fontSize: 28 }}>{money(p.price)}</span>
          <span className="small muted bold">{p.stock > 0 ? `${p.stock} in stock` : 'Sold out'}</span>
        </div>
      </div>
      {p.sizes && p.sizes.length > 0 && (
        <Field label="Size">
          <div className="chips">
            {p.sizes.map((sz) => (
              <button key={sz} className={`chip${size === sz ? ' on' : ''}`} onClick={() => setSize(sz)}>{sz}</button>
            ))}
          </div>
        </Field>
      )}
      {st?.mine ? (
        <p className="small muted center">This is your product. Fans buy it from your store.</p>
      ) : (
        <>
          <div className="list-item">
            <b className="grow">Quantity</b>
            <Stepper value={Math.min(qty, Math.max(1, max))} onChange={setQty} min={1} max={Math.max(1, max)} />
          </div>
          <button
            className="btn grad block section"
            disabled={max <= 0}
            onClick={() => {
              s.addToCart(p.id, Math.min(qty, max), size);
              s.showToast(`Added to cart 🛒`);
            }}
          >
            {max <= 0 ? (p.stock <= 0 ? 'Sold out' : 'All stock is in your cart') : `Add to cart · ${money(p.price * Math.min(qty, max))}`}
          </button>
          {inCart > 0 && <button className="btn soft block" style={{ marginTop: 8 }} onClick={() => nav('/cart')}>Go to cart ({inCart})</button>}
        </>
      )}
    </div>
  );
}

export function Cart() {
  const nav = useNavigate();
  const v = useView();
  const s = useApp();
  const [payment, setPayment] = useState(PAYMENTS[0].id);
  const [paying, setPaying] = useState(false);
  const lines = s.cart.map((c, i) => ({ ...c, i, p: v.products.find((p) => p.id === c.productId) }));
  const total = lines.reduce((n, l) => n + (l.p ? l.p.price * l.qty : 0), 0);

  return (
    <div className="screen no-nav">
      <TopBar title="Cart" />
      {lines.length === 0 ? (
        <Empty emoji="🛒" title="Your cart is empty" action={<button className="btn grad sm" onClick={() => nav('/store')}>Shop merch</button>} />
      ) : (
        <>
          <div className="card" style={{ padding: '4px 12px' }}>
            {lines.map((l) =>
              l.p ? (
                <div key={l.i} className="list-item">
                  <div style={{ width: 56 }}><ProductArt kind={l.p.kind} colors={l.p.colors} photo={l.p.photo} /></div>
                  <span className="grow">
                    <b className="small">{l.p.name}</b>
                    <div className="tiny muted">{l.size ? `Size ${l.size} · ` : ''}{money(l.p.price)}</div>
                  </span>
                  <Stepper value={l.qty} onChange={(n) => s.setCartQty(l.i, n)} min={0} max={l.p.stock} />
                </div>
              ) : null,
            )}
          </div>
          <div className="small bold" style={{ margin: '14px 0 6px' }}>Pay with</div>
          <div className="stack-sm">
            {PAYMENTS.map((p) => (
              <button key={p.id} className={`option${payment === p.id ? ' on' : ''}`} style={{ width: '100%', flexDirection: 'row', justifyContent: 'flex-start', gap: 10 }} onClick={() => setPayment(p.id)}>
                <span style={{ fontSize: 22 }}>{p.emoji}</span> {p.label}
              </button>
            ))}
          </div>
          <div className="card section">
            <div className="row between small"><span>Items</span><span>{money(total)}</span></div>
            <div className="row between small muted"><span>Delivery</span><span>Free</span></div>
            <div className="row between bold" style={{ marginTop: 4 }}><span>Total</span><span>{money(total)}</span></div>
          </div>
          <DemoNotice />
          <button
            className="btn grad block"
            disabled={paying || total <= 0}
            onClick={() => {
              setPaying(true);
              window.setTimeout(() => {
                const id = s.checkout(payment, v.products);
                setPaying(false);
                if (id) {
                  s.showToast('Order placed 🛍️');
                  nav('/store?tab=orders', { replace: true });
                }
              }, 900);
            }}
          >
            {paying ? 'Confirming…' : `Pay ${money(total)}`}
          </button>
        </>
      )}
    </div>
  );
}

export function MyStore() {
  const nav = useNavigate();
  const s = useApp();
  const profile = s.profile!;
  const [name, setName] = useState(`${profile.name.split(' ')[0]}'s Store`);
  const [colors, setColors] = useState<[string, string]>(TEAM_COLORS[0]);
  const [adding, setAdding] = useState(false);
  const sales = s.orders.filter((o) => o.sale);
  const earned = sales.reduce((n, o) => n + o.total - o.fee, 0);

  if (!s.myStore) {
    return (
      <div className="screen no-nav">
        <TopBar title="Open your store" />
        <div className="hero cool">
          <div style={{ fontSize: 40 }}>🏪</div>
          <h2>Sell your own merch</h2>
          <p className="small" style={{ opacity: 0.9 }}>Jerseys with your number, caps, signed cards. Fans and followers can buy them from your profile.</p>
        </div>
        <div className="section">
          <Field label="Store name">
            <input className="input" value={name} maxLength={32} onChange={(e) => setName(e.target.value)} />
          </Field>
          <Field label="Colours">
            <div className="chips">
              {TEAM_COLORS.map((c) => (
                <button
                  key={c.join()}
                  onClick={() => setColors(c)}
                  aria-label={`Colours ${c.join(' and ')}`}
                  style={{ width: 42, height: 42, borderRadius: 14, flexShrink: 0, background: `linear-gradient(135deg, ${c[0]} 55%, ${c[1]} 55%)`, outline: colors === c ? '3px solid var(--ink)' : 'none', outlineOffset: 2 }}
                />
              ))}
            </div>
          </Field>
          <p className="tiny muted">The app keeps {MERCH_FEE * 100}% of each sale. You keep the rest.</p>
          <button className="btn grad block section" disabled={name.trim().length < 3} onClick={() => { s.openStore(name.trim(), colors); s.showToast('Store open! Add your first product.'); setAdding(true); }}>
            Open store
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="screen no-nav">
      <TopBar title={s.myStore.name} sub="Your store" right={<button className="btn grad sm" onClick={() => setAdding(true)}>+ Product</button>} />
      <div className="grid3">
        <div className="stat"><div className="v">{s.myProducts.length}</div><div className="l">Products</div></div>
        <div className="stat"><div className="v">{sales.length}</div><div className="l">Sales</div></div>
        <div className="stat"><div className="v">{money(Math.round(earned * 100) / 100)}</div><div className="l">You earned</div></div>
      </div>
      {s.myProducts.length === 0 && !adding && <Empty emoji="👕" title="No products yet" action={<button className="btn grad sm" onClick={() => setAdding(true)}>Add a product</button>} />}
      {adding && <AddProduct onDone={() => setAdding(false)} colors={s.myStore.colors} />}
      {s.myProducts.length > 0 && (
        <>
          <div className="section-head section"><h3>Products</h3></div>
          <div className="grid2">
            {s.myProducts.map((p) => (
              <div key={p.id} style={{ position: 'relative' }}>
                <ProductTile p={p} />
                <button
                  className="icon-btn"
                  style={{ position: 'absolute', top: 14, right: 14, background: '#fff' }}
                  aria-label={`Remove ${p.name}`}
                  onClick={() => confirm(`Remove ${p.name}?`) && s.removeProduct(p.id)}
                >
                  <ITrash />
                </button>
              </div>
            ))}
          </div>
        </>
      )}
      <div className="section-head section"><h3>Recent sales</h3></div>
      {sales.length === 0 ? (
        <p className="small muted">Sales show up here. More followers means more buyers: keep posting highlights!</p>
      ) : (
        <div className="card" style={{ padding: '4px 12px' }}>
          {sales.slice(0, 20).map((o) => (
            <div key={o.id} className="list-item">
              <span className="emoji-badge">💸</span>
              <span className="grow">
                <b className="small">{o.buyer}</b>
                <div className="tiny muted">{o.items.map((i) => `${i.name}${i.size ? ` (${i.size})` : ''}`).join(', ')} · {ago(o.at)}</div>
              </span>
              <span className="bold">+{money(Math.round((o.total - o.fee) * 100) / 100)}</span>
            </div>
          ))}
        </div>
      )}
      <button className="btn ghost block section" onClick={() => nav('/store')}>Browse other stores</button>
    </div>
  );
}

function AddProduct({ onDone, colors }: { onDone: () => void; colors: [string, string] }) {
  const s = useApp();
  const profile = s.profile!;
  const [kind, setKind] = useState<ProductKind>('jersey');
  const [name, setName] = useState(`${profile.name.split(' ').slice(-1)[0]} #${profile.avatar.number} Jersey`);
  const [price, setPrice] = useState(35);
  const [stock, setStock] = useState(20);
  const [photo, setPhoto] = useState<string | undefined>();
  const fileRef = useRef<HTMLInputElement>(null);

  return (
    <div className="card section">
      <h3 style={{ marginBottom: 10 }}>New product</h3>
      <div style={{ width: 140, margin: '0 auto 10px' }}>
        <ProductArt kind={kind} colors={colors} photo={photo} />
      </div>
      <div className="chips">
        {(Object.keys(KIND_NAMES) as ProductKind[]).map((k) => (
          <button
            key={k}
            className={`chip${kind === k ? ' on' : ''}`}
            onClick={() => {
              setKind(k);
              setName(`${profile.name.split(' ').slice(-1)[0]} ${k === 'jersey' ? `#${profile.avatar.number} ` : ''}${KIND_NAMES[k]}`);
            }}
          >
            {KIND_NAMES[k]}
          </button>
        ))}
      </div>
      <Field label="Name">
        <input className="input" value={name} maxLength={40} onChange={(e) => setName(e.target.value)} />
      </Field>
      <div className="grid2">
        <Field label="Price ($)">
          <Stepper value={price} onChange={setPrice} min={1} max={500} />
        </Field>
        <Field label="Stock">
          <Stepper value={stock} onChange={setStock} min={1} max={999} />
        </Field>
      </div>
      <button className="btn soft sm" onClick={() => fileRef.current?.click()}>{photo ? 'Change photo' : '📷 Add a photo (optional)'}</button>
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        hidden
        onChange={async (e) => {
          const f = e.target.files?.[0];
          if (f) setPhoto(await imageFileToDataUrl(f, 600, 0.8));
        }}
      />
      <div className="btn-row" style={{ marginTop: 12 }}>
        <button className="btn ghost" onClick={onDone}>Cancel</button>
        <button
          className="btn grad"
          disabled={name.trim().length < 2}
          onClick={() => {
            s.addProduct({ name: name.trim(), kind, price, stock, colors, photo, sizes: SIZED.includes(kind) ? SIZES : undefined });
            s.showToast('Product added');
            onDone();
          }}
        >
          Add product
        </button>
      </div>
    </div>
  );
}
