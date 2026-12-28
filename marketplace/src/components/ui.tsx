import Link from "next/link";
import { CheckBadge, StarIcon } from "@/components/icons";
import { STAGES } from "@/lib/constants";
import { mediaUrl } from "@/lib/media";

export function VerifiedBadge({ verified, withText = false }: { verified: boolean; withText?: boolean }) {
  if (!verified) return null;
  return (
    <span className="inline-flex items-center gap-1 align-middle" title="Verified by the team">
      <CheckBadge />
      {withText && <span className="text-sm font-bold text-orange-2">Verified</span>}
    </span>
  );
}

export function Avatar({ path, name, size = 40 }: { path: string | null | undefined; name: string; size?: number }) {
  const url = mediaUrl(path);
  const initials = name.split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase() || "?";
  return url ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={url} alt="" width={size} height={size} className="shrink-0 rounded-full object-cover" style={{ width: size, height: size }} />
  ) : (
    <span
      className="inline-flex shrink-0 items-center justify-center rounded-full bg-plum-2 font-display font-extrabold text-sun"
      style={{ width: size, height: size, fontSize: size * 0.38 }}
      aria-hidden="true"
    >
      {initials}
    </span>
  );
}

export function Stars({ rating, count }: { rating: number | null; count: number }) {
  if (!count) return <span className="text-sm text-plum/55">No reviews yet</span>;
  const r = Math.round(rating ?? 0);
  return (
    <span className="inline-flex items-center gap-1 text-sm text-plum/80" aria-label={`${rating} out of 5 from ${count} reviews`}>
      <span className="inline-flex">{[1, 2, 3, 4, 5].map((i) => <StarIcon key={i} filled={i <= r} />)}</span>
      <span className="font-semibold">{Number(rating).toFixed(1)}</span>
      <span className="text-plum/55">({count})</span>
    </span>
  );
}

const TONES = {
  plum: "bg-plum text-cream",
  orange: "bg-orange text-white",
  sun: "bg-sun text-plum",
  green: "bg-emerald-600 text-white",
  grey: "bg-plum/10 text-plum/70",
  red: "bg-red-600 text-white",
} as const;

export function StagePill({ stage }: { stage: string }) {
  const s = STAGES[stage] ?? { label: stage, tone: "grey" as const };
  return <span className={`chip ${TONES[s.tone]}`}>{s.label}</span>;
}

export function KindBadge({ kind }: { kind: string }) {
  return kind === "need" ? (
    <span className="chip bg-sun text-plum">I need</span>
  ) : (
    <span className="chip bg-plum text-sun">I offer</span>
  );
}

export function SampleBadge() {
  return <span className="chip border-2 border-dashed border-plum/40 bg-white/90 text-plum">SAMPLE</span>;
}

export function PageTitle({ children, sub }: { children: React.ReactNode; sub?: React.ReactNode }) {
  return (
    <div className="mb-5">
      <h1 className="font-display text-3xl font-extrabold text-plum sm:text-4xl">{children}</h1>
      {sub && <p className="mt-1 text-plum/70">{sub}</p>}
    </div>
  );
}

export function EmptyState({ title, children, href, cta }: { title: string; children?: React.ReactNode; href?: string; cta?: string }) {
  return (
    <div className="card p-8 text-center">
      <p className="font-display text-xl font-extrabold text-plum">{title}</p>
      {children && <div className="mt-2 text-plum/70">{children}</div>}
      {href && cta && <Link href={href} className="btn-primary mt-5">{cta}</Link>}
    </div>
  );
}

export function Notice({ tone = "sun", children }: { tone?: "sun" | "plum" | "orange" | "green"; children: React.ReactNode }) {
  const cls = {
    sun: "bg-sun/30 text-plum border-sun",
    plum: "bg-plum/5 text-plum border-plum/20",
    orange: "bg-orange/10 text-plum border-orange/40",
    green: "bg-emerald-50 text-emerald-900 border-emerald-300",
  }[tone];
  return <div className={`rounded-2xl border-2 px-4 py-3 text-sm ${cls}`}>{children}</div>;
}
