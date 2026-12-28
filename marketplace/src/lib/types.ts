export type ProfileLite = {
  id: string;
  username: string;
  display_name: string;
  avatar_path: string | null;
  is_verified: boolean;
  account_type?: string;
};

export type Listing = {
  id: string;
  owner_id: string | null;
  kind: "need" | "offer";
  category: string;
  subcategory: string;
  title: string;
  description: string;
  city: string;
  price_cents: number;
  currency: string;
  starts_on: string | null;
  ends_on: string | null;
  photos: string[];
  status: "open" | "closed";
  is_sample: boolean;
  created_at: string;
  owner?: ProfileLite | null;
};

export type Deal = {
  id: string;
  listing_id: string;
  application_id: string;
  buyer_id: string;
  seller_id: string;
  title: string;
  terms: string;
  terms_version: number;
  price_cents: number;
  currency: string;
  fee_bps: number;
  fee_cents: number;
  starts_on: string | null;
  ends_on: string | null;
  stage: string;
  buyer_agreed_at: string | null;
  seller_agreed_at: string | null;
  objection_deadline: string | null;
  stage_changed_at: string;
  created_at: string;
  completed_at: string | null;
};

export type Payment = {
  id: string;
  deal_id: string;
  provider: string;
  provider_ref: string;
  amount_cents: number;
  currency: string;
  status: string;
  fee_cents: number | null;
  payout_cents: number | null;
  note: string | null;
  created_at: string;
  updated_at: string;
};

export type Check = {
  id: string;
  deal_id: string;
  kind: "deal" | "proof" | "dispute";
  result: "pass" | "needs_review";
  reason: string;
  source: string;
  raised_by: string | null;
  from_stage: string | null;
  model: string | null;
  status: "open" | "closed";
  human_decision: string | null;
  decided_by: string | null;
  decided_at: string | null;
  decision_note: string | null;
  created_at: string;
};

export type Proof = {
  id: string;
  deal_id: string;
  kind: "photo" | "video" | "link";
  storage_path: string | null;
  url: string | null;
  note: string;
  taken_on: string | null;
  created_at: string;
};

export type Message = {
  id: string;
  deal_id: string;
  sender_id: string | null;
  kind: "user" | "system" | "staff";
  body: string;
  created_at: string;
};

export const PROFILE_LITE = "id, username, display_name, avatar_path, is_verified, account_type";
