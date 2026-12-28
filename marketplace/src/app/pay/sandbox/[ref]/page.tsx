import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ActionForm, SubmitButton } from "@/components/forms";
import { sandboxCheckout } from "@/app/actions/deals";
import { money } from "@/lib/format";
import { providerName } from "@/lib/payments/provider";
import { createClient, getMe } from "@/lib/supabase/server";

export const metadata = { title: "Test checkout" };
export const maxDuration = 120;

// Stands in for a real payment provider's checkout page while the app is in test mode.
export default async function SandboxCheckout({ params }: { params: Promise<{ ref: string }> }) {
  if (providerName() !== "sandbox") notFound();
  const { ref } = await params;
  if (!/^sbx_[0-9a-f-]{36}$/.test(ref)) notFound();
  const me = await getMe();
  if (!me) redirect(`/login?next=/pay/sandbox/${ref}`);
  const supabase = await createClient();
  const { data: pay } = await supabase.from("payments").select("id, deal_id, status, amount_cents, currency").eq("provider_ref", ref).maybeSingle();
  if (!pay) notFound();
  const { data: deal } = await supabase.from("deals").select("title, buyer_id").eq("id", pay.deal_id).single();
  if (deal?.buyer_id !== me.id) notFound();
  if (pay.status !== "pending") redirect(`/deals/${pay.deal_id}`);

  return (
    <div className="mx-auto max-w-md">
      <div className="card overflow-hidden">
        <div className="bg-plum p-5 text-cream">
          <p className="text-xs font-bold uppercase tracking-widest text-sun">Test payment provider</p>
          <p className="mt-1 font-display text-2xl font-extrabold">{money(pay.amount_cents, pay.currency)}</p>
          <p className="text-sm text-cream/80">{deal.title}</p>
        </div>
        <div className="space-y-4 p-5">
          <p className="rounded-2xl bg-sun/30 p-3 text-sm text-plum">
            This is a <b>simulated checkout</b> for testing. No card is asked for and no real money moves. Choose what the provider reports back:
          </p>
          <ActionForm action={sandboxCheckout.bind(null, ref)} className="grid gap-2">
            <SubmitButton name="outcome" value="succeed" className="btn-primary" pendingText="Confirming…">Payment succeeds</SubmitButton>
            <SubmitButton name="outcome" value="fail" className="btn-ghost">Card is declined</SubmitButton>
            <SubmitButton name="outcome" value="cancel" className="btn-ghost">I cancel the payment</SubmitButton>
          </ActionForm>
          <Link href={`/deals/${pay.deal_id}`} className="block text-center text-sm font-bold text-plum/60 underline">Back to the deal</Link>
        </div>
      </div>
    </div>
  );
}
