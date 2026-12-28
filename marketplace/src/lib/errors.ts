// Turns database errors into something a person can act on. Our own database functions already
// raise plain-English messages; constraint errors get a general explanation instead of codes.
export function friendlyError(error: { message?: string; code?: string } | null | undefined): string {
  if (!error) return "Something went wrong. Please try again.";
  const msg = error.message ?? "";
  switch (error.code) {
    case "23505":
      return "That already exists. If it's a username, try another one.";
    case "23514":
    case "22P02":
    case "22001":
      return "Some details aren't valid. Check the lengths and amounts and try again.";
    case "42501":
      return msg && !/permission denied/i.test(msg) ? msg : "You're not allowed to do that.";
  }
  if (/JWT|session|not authenticated/i.test(msg)) return "Please sign in again.";
  if (/fetch failed|network/i.test(msg)) return "Couldn't reach the server. Check your connection and try again.";
  return msg || "Something went wrong. Please try again.";
}
