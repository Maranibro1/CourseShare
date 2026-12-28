"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/browser";
import { addProof, submitProof } from "@/app/actions/deals";
import { FormMessage, type ActionState } from "@/components/forms";

const PHOTO = ["image/jpeg", "image/png", "image/webp", "image/gif"];
const VIDEO = ["video/mp4", "video/quicktime", "video/webm"];
const MAX = 50 * 1024 * 1024;

type Row = { id: string; file?: File; url?: string; kind: "photo" | "video" | "link"; note: string; taken_on: string };

// The seller picks photos, videos or links. Files go straight to the deal's private proof folder,
// then the server records them and asks the AI to compare them with the terms.
export function ProofUploader({ dealId, mode, adSpace }: { dealId: string; mode: "submit" | "add"; adSpace: boolean }) {
  const [rows, setRows] = useState<Row[]>([]);
  const [link, setLink] = useState("");
  const [note, setNote] = useState("");
  const [state, setState] = useState<ActionState>(null);
  const [busy, startBusy] = useTransition();
  const router = useRouter();
  const today = new Date().toISOString().slice(0, 10);

  function addFiles(files: FileList | null) {
    if (!files) return;
    const next: Row[] = [];
    for (const f of Array.from(files)) {
      const kind = PHOTO.includes(f.type) ? "photo" : VIDEO.includes(f.type) ? "video" : null;
      if (!kind) { setState({ error: "Use JPG, PNG, WebP or GIF photos, or MP4, MOV or WebM videos." }); continue; }
      if (f.size > MAX) { setState({ error: "Each file must be under 50 MB." }); continue; }
      next.push({ id: crypto.randomUUID(), file: f, kind, note: "", taken_on: today });
    }
    setRows((r) => [...r, ...next].slice(0, 12));
  }

  function addLink() {
    if (!/^https?:\/\/\S+$/.test(link.trim())) { setState({ error: "Links must start with http:// or https://" }); return; }
    setRows((r) => [...r, { id: crypto.randomUUID(), url: link.trim(), kind: "link" as const, note: "", taken_on: today }].slice(0, 12));
    setLink("");
  }

  function send() {
    setState(null);
    startBusy(async () => {
      const supabase = createClient();
      const items = [];
      for (const r of rows) {
        if (r.file) {
          const ext = (r.file.name.split(".").pop() || r.file.type.split("/")[1]).toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 5) || "bin";
          const path = `${dealId}/${crypto.randomUUID()}.${ext === "jpeg" ? "jpg" : ext}`;
          const { error } = await supabase.storage.from("proof").upload(path, r.file, { contentType: r.file.type });
          if (error) { setState({ error: `Upload failed: ${error.message}` }); return; }
          items.push({ kind: r.kind, path, note: r.note, taken_on: r.taken_on });
        } else if (r.url) {
          items.push({ kind: "link", url: r.url, note: r.note, taken_on: r.taken_on });
        }
      }
      const result = mode === "submit" ? await submitProof(dealId, items, note) : await addProof(dealId, items);
      setState(result);
      if (result?.ok) { setRows([]); setNote(""); router.refresh(); }
    });
  }

  return (
    <div className="space-y-4">
      {adSpace && (
        <p className="rounded-2xl bg-sun/30 p-3 text-sm text-plum">
          For ad space, upload <b>dated photos of the advert in place</b>, taken from where people see it, and set the date each was taken.
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <label className="btn-ghost btn-sm cursor-pointer">
          + Photos or videos
          <input type="file" multiple accept={[...PHOTO, ...VIDEO].join(",")} className="sr-only" onChange={(e) => { addFiles(e.target.files); e.target.value = ""; }} />
        </label>
        <div className="flex min-w-0 flex-1 gap-2">
          <input value={link} onChange={(e) => setLink(e.target.value)} placeholder="https:// link to a post or video" className="field min-w-0 py-2" aria-label="Proof link" />
          <button type="button" className="btn-ghost btn-sm" onClick={addLink}>Add link</button>
        </div>
      </div>
      {rows.length > 0 && (
        <ul className="space-y-2">
          {rows.map((r) => (
            <li key={r.id} className="grid gap-2 rounded-2xl bg-cream p-3 sm:grid-cols-[1fr_9rem_auto] sm:items-center">
              <div className="min-w-0">
                <p className="truncate text-sm font-bold text-plum">{r.kind === "link" ? r.url : `${r.kind === "photo" ? "📷" : "🎬"} ${r.file?.name}`}</p>
                <input value={r.note} onChange={(e) => setRows((all) => all.map((x) => x.id === r.id ? { ...x, note: e.target.value } : x))}
                  placeholder="Caption (where, what it shows)" className="field mt-1 py-2 text-sm" maxLength={1000} aria-label="Caption" />
              </div>
              <label className="text-xs font-bold text-plum/70">
                Date taken
                <input type="date" value={r.taken_on} max={today} onChange={(e) => setRows((all) => all.map((x) => x.id === r.id ? { ...x, taken_on: e.target.value } : x))} className="field mt-1 py-2 text-sm" />
              </label>
              <button type="button" className="text-sm font-bold text-red-700" onClick={() => setRows((all) => all.filter((x) => x.id !== r.id))}>Remove</button>
            </li>
          ))}
        </ul>
      )}
      {mode === "submit" && (
        <textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={1000} className="field min-h-20" placeholder="Anything the buyer should know (optional)" aria-label="Note" />
      )}
      <button type="button" className="btn-primary" disabled={busy || (mode === "add" && rows.length === 0)} onClick={send}>
        {busy ? "Uploading…" : mode === "submit" ? "Send proof" : "Add for the reviewer"}
      </button>
      <FormMessage state={state} />
    </div>
  );
}
