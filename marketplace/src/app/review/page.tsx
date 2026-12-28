import Link from "next/link";
import { notFound } from "next/navigation";
import { EmptyState, Notice, PageTitle, StagePill } from "@/components/ui";
import { formatDateTime, money } from "@/lib/format";
import { createClient, getMe } from "@/lib/supabase/server";

export const metadata = { title: "Review desk" };

const KIND = { deal: "Deal check", proof: "Proof check", dispute: "Problem raised" } as Record<string, string>;
const DECIDED = { approve: "Approved: the deal moves on.", more_info: "Asked for more information.", refund: "Refund started." } as Record<string, string>;

export default async function ReviewDesk({ searchParams }: { searchParams: Promise<{ decided?: string }> }) {
  const me = await getMe();
  if (!me?.is_staff) notFound();
  const { decided } = await searchParams;
  const supabase = await createClient();
  const [{ data: open }, { data: recent }] = await Promise.all([
    supabase.from("checks").select("id, kind, reason, source, created_at, deal:deals(id, title, stage, price_cents, currency)")
      .eq("status", "open").order("created_at", { ascending: true }).limit(200),
    supabase.from("checks").select("id, kind, human_decision, decision_note, decided_at, decided_by, deal:deals(id, title)")
      .eq("status", "closed").not("decided_by", "is", null).order("decided_at", { ascending: false }).limit(20),
  ]);
  type Row = { id: string; kind: string; reason: string; source: string; created_at: string; deal: { id: string; title: string; stage: string; price_cents: number; currency: string } | null };
  type Done = { id: string; kind: string; human_decision: string; decision_note: string; decided_at: string; deal: { id: string; title: string } | null };
  const rows = (open ?? []) as unknown as Row[];
  return (
    <div className="space-y-8">
      <PageTitle sub="Staff only. Flagged checks and problems wait here. The money stays held until you decide.">Review desk</PageTitle>
      {decided && DECIDED[decided] && <Notice tone="green">{DECIDED[decided]}</Notice>}
      {rows.length === 0 ? (
        <EmptyState title="Nothing waiting">Every flagged check and problem has been decided.</EmptyState>
      ) : (
        <ul className="space-y-3">
          {rows.map((r) => r.deal && (
            <li key={r.id}>
              <Link href={`/review/${r.id}`} className="card block p-4 hover:ring-2 hover:ring-orange">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className={`chip ${r.kind === "dispute" ? "bg-red-600 text-white" : "bg-orange text-white"}`}>{KIND[r.kind]}</span>
                  <StagePill stage={r.deal.stage} />
                </div>
                <p className="mt-2 font-display text-lg font-extrabold text-plum">{r.deal.title}</p>
                <p className="text-sm text-plum/65">{money(r.deal.price_cents, r.deal.currency)} held · waiting since {formatDateTime(r.created_at)}</p>
                <p className="mt-1 line-clamp-2 text-sm text-plum/80">{r.reason}</p>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {(recent ?? []).length > 0 && (
        <section>
          <h2 className="mb-3 font-display text-xl font-extrabold text-plum">Recently decided</h2>
          <ul className="space-y-2 text-sm">
            {((recent ?? []) as unknown as Done[]).map((d) => (
              <li key={d.id} className="rounded-2xl bg-white p-3 text-plum/80">
                <b>{d.deal?.title}</b> · {KIND[d.kind]} · {d.human_decision} · {formatDateTime(d.decided_at)} · “{d.decision_note}”
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
