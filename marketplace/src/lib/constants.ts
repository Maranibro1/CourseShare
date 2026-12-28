// Shared labels and settings that both the server and the browser use.
export const APP_NAME = process.env.NEXT_PUBLIC_APP_NAME || "Media & Sponsorship";

export const CATEGORIES = {
  ad_space: {
    label: "Ad space",
    subs: { bus: "Bus advertising", shop_wall: "Shop wall", livestream: "Livestream ad time" },
  },
  people: {
    label: "People",
    subs: { athlete: "Athlete", actor: "Actor", musician: "Musician", creator: "Creator" },
  },
  media_teams: {
    label: "Media teams",
    subs: { film_crew: "Film crew", storyteller: "Storyteller" },
  },
  sponsorships: {
    label: "Sponsorships",
    subs: { talent_seeking: "Talent looking for a sponsor", brand_offer: "Brand sponsorship offer" },
  },
} as const;

export type Category = keyof typeof CATEGORIES;
export const CATEGORY_KEYS = Object.keys(CATEGORIES) as Category[];

export function subLabel(category: string, sub: string): string {
  const c = CATEGORIES[category as Category];
  return (c?.subs as Record<string, string> | undefined)?.[sub] ?? sub;
}
export function categoryLabel(category: string): string {
  return CATEGORIES[category as Category]?.label ?? category;
}

export const ACCOUNT_TYPES = {
  company: "Company or brand",
  ad_space_owner: "Ad space owner",
  talent: "Talent (athlete, actor, musician, creator)",
  media_team: "Media team",
  sports_organisation: "Sports organisation",
} as const;
export type AccountType = keyof typeof ACCOUNT_TYPES;

export const STAGES: Record<string, { label: string; tone: "plum" | "orange" | "sun" | "green" | "grey" | "red" }> = {
  agreeing: { label: "Agreeing terms", tone: "sun" },
  awaiting_payment: { label: "Waiting for payment", tone: "sun" },
  checking: { label: "Payment secured · checking", tone: "plum" },
  in_review: { label: "With a reviewer", tone: "orange" },
  in_progress: { label: "Work in progress", tone: "plum" },
  proof_checking: { label: "Checking proof", tone: "plum" },
  proof_submitted: { label: "Proof accepted · time to object", tone: "sun" },
  releasing: { label: "Paying the seller", tone: "plum" },
  completed: { label: "Completed", tone: "green" },
  refunding: { label: "Refunding the buyer", tone: "orange" },
  refunded: { label: "Refunded", tone: "grey" },
  cancelled: { label: "Cancelled", tone: "grey" },
};

export const PAID_STAGES = new Set([
  "checking", "in_review", "in_progress", "proof_checking", "proof_submitted", "releasing", "completed", "refunding", "refunded",
]);
