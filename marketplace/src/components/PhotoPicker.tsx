"use client";
import { useState } from "react";
import { createClient } from "@/lib/supabase/browser";
import { mediaUrl } from "@/lib/media";

const TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];
const MAX = 8 * 1024 * 1024;

// Uploads photos straight to storage (into the person's own folder) and keeps their paths in a hidden field.
export function PhotoPicker({ userId, name, initial = [], max = 8, label = "Photos" }: {
  userId: string; name: string; initial?: string[]; max?: number; label?: string;
}) {
  const [paths, setPaths] = useState<string[]>(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onFiles(files: FileList | null) {
    if (!files?.length) return;
    setError(null);
    setBusy(true);
    const supabase = createClient();
    const added: string[] = [];
    try {
      for (const file of Array.from(files).slice(0, max - paths.length)) {
        if (!TYPES.includes(file.type)) { setError("Photos must be JPG, PNG, WebP or GIF."); continue; }
        if (file.size > MAX) { setError("Each photo must be under 8 MB."); continue; }
        const ext = file.type.split("/")[1].replace("jpeg", "jpg");
        const path = `${userId}/${crypto.randomUUID()}.${ext}`;
        const { error: upErr } = await supabase.storage.from("media").upload(path, file, { contentType: file.type });
        if (upErr) { setError(`Upload failed: ${upErr.message}`); continue; }
        added.push(path);
      }
      setPaths((p) => [...p, ...added]);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <span className="label">{label}</span>
      <input type="hidden" name={name} value={JSON.stringify(paths)} />
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
        {paths.map((p) => (
          <div key={p} className="relative aspect-square overflow-hidden rounded-2xl bg-cream-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={mediaUrl(p) ?? ""} alt="" className="h-full w-full object-cover" />
            <button
              type="button"
              onClick={() => setPaths((all) => all.filter((x) => x !== p))}
              className="absolute right-1 top-1 rounded-full bg-plum/80 px-2 py-0.5 text-xs font-bold text-cream"
              aria-label="Remove photo"
            >
              ✕
            </button>
          </div>
        ))}
        {paths.length < max && (
          <label className="flex aspect-square cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-plum/25 bg-white text-center text-sm font-bold text-plum/70 hover:border-orange">
            {busy ? "Uploading…" : <>+ Add<br />photo</>}
            <input type="file" accept={TYPES.join(",")} multiple className="sr-only" disabled={busy} onChange={(e) => { onFiles(e.target.files); e.target.value = ""; }} />
          </label>
        )}
      </div>
      {error && <p className="mt-2 text-sm font-semibold text-red-700">{error}</p>}
      <p className="hint">Large, clear photos get more applications. Up to {max}.</p>
    </div>
  );
}
