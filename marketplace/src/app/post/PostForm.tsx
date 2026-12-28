"use client";
import { useState } from "react";
import { ActionForm, SubmitButton } from "@/components/forms";
import { PhotoPicker } from "@/components/PhotoPicker";
import { CATEGORIES, CATEGORY_KEYS, type Category } from "@/lib/constants";
import { createListing } from "@/app/actions/listings";

export function PostForm({ userId, defaultKind, city, currency }: {
  userId: string; defaultKind: "need" | "offer" | null; city: string; currency: string;
}) {
  const [kind, setKind] = useState<"need" | "offer" | null>(defaultKind);
  const [category, setCategory] = useState<Category>("ad_space");
  return (
    <ActionForm action={createListing} className="space-y-6">
      <fieldset className="card p-5">
        <legend className="sr-only">Need or offer</legend>
        <p className="label">What are you posting?</p>
        <div className="grid grid-cols-2 gap-3">
          {(["need", "offer"] as const).map((k) => (
            <label
              key={k}
              className={`cursor-pointer rounded-3xl border-2 p-4 transition ${kind === k ? "border-orange bg-orange/5" : "border-plum/10 bg-white"}`}
            >
              <input type="radio" name="kind" value={k} checked={kind === k} onChange={() => setKind(k)} className="sr-only" required />
              <span className="block font-display text-2xl font-extrabold text-plum">{k === "need" ? "I need" : "I offer"}</span>
              <span className="mt-1 block text-sm text-plum/70">
                {k === "need" ? "You're buying: ad space, talent, a crew or a sponsorship." : "You're selling: your ad space, talent, media work or a sponsorship."}
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      <div className="card space-y-4 p-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="category">Category</label>
            <select id="category" name="category" className="field" value={category} onChange={(e) => setCategory(e.target.value as Category)}>
              {CATEGORY_KEYS.map((k) => <option key={k} value={k}>{CATEGORIES[k].label}</option>)}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="subcategory">Type</label>
            <select id="subcategory" name="subcategory" className="field" key={category}>
              {Object.entries(CATEGORIES[category].subs).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </div>
        </div>
        <div>
          <label className="label" htmlFor="title">Title</label>
          <input id="title" name="title" className="field" required minLength={3} maxLength={120}
            placeholder={kind === "offer" ? "e.g. Back of a city bus for 4 weeks" : "e.g. Need a film crew for a product launch"} />
        </div>
        <div>
          <label className="label" htmlFor="description">Details</label>
          <textarea id="description" name="description" className="field min-h-36" required minLength={10} maxLength={5000}
            placeholder="What exactly is included, where, how many people will see it, what you expect…" />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="price">{kind === "need" ? "Budget" : "Price"} ({currency})</label>
            <input id="price" name="price" className="field" inputMode="decimal" required placeholder="25000" />
            <p className="hint">Applicants can propose a different price.</p>
          </div>
          <div>
            <label className="label" htmlFor="city">City</label>
            <input id="city" name="city" className="field" required defaultValue={city} maxLength={80} />
          </div>
          <div>
            <label className="label" htmlFor="starts_on">Start date <span className="font-normal text-plum/50">(optional)</span></label>
            <input id="starts_on" name="starts_on" type="date" className="field" />
          </div>
          <div>
            <label className="label" htmlFor="ends_on">End date <span className="font-normal text-plum/50">(optional)</span></label>
            <input id="ends_on" name="ends_on" type="date" className="field" />
          </div>
        </div>
      </div>

      <div className="card p-5">
        <PhotoPicker userId={userId} name="photos" />
      </div>

      <SubmitButton className="btn-primary w-full sm:w-auto" pendingText="Posting…">Post listing</SubmitButton>
      <p className="text-sm text-plum/60">Posting is free. The app only takes a fee when a deal completes.</p>
    </ActionForm>
  );
}
