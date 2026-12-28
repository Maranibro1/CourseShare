const STEPS = [
  { key: "agree", label: "Agree" },
  { key: "pay", label: "Pay" },
  { key: "check", label: "AI check" },
  { key: "work", label: "Work" },
  { key: "proof", label: "Proof" },
  { key: "payout", label: "Payout" },
];

function position(stage: string): number {
  switch (stage) {
    case "agreeing": return 0;
    case "awaiting_payment": return 1;
    case "checking": return 2;
    case "in_progress": return 3;
    case "proof_checking": case "proof_submitted": return 4;
    case "releasing": return 5;
    case "completed": return 6;
    default: return -1;
  }
}

export function Progress({ stage }: { stage: string }) {
  const at = position(stage);
  if (at < 0) return null;
  return (
    <ol className="flex gap-1" aria-label="Deal progress">
      {STEPS.map((s, i) => (
        <li key={s.key} className="flex-1">
          <div className={`h-2 rounded-full ${i < at ? "bg-orange" : i === at ? "bg-sun" : "bg-plum/10"}`} />
          <span className={`mt-1 block text-[11px] font-bold ${i <= at ? "text-plum" : "text-plum/40"}`} aria-current={i === at ? "step" : undefined}>
            {s.label}
          </span>
        </li>
      ))}
    </ol>
  );
}
