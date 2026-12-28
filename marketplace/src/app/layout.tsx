import type { Metadata, Viewport } from "next";
import Link from "next/link";
import { Bricolage_Grotesque, Inter } from "next/font/google";
import "./globals.css";
import { BottomNav, TopNav } from "@/components/Nav";
import { Avatar } from "@/components/ui";
import { APP_NAME } from "@/lib/constants";
import { getMe } from "@/lib/supabase/server";
import { providerName } from "@/lib/payments/provider";

const display = Bricolage_Grotesque({ subsets: ["latin"], weight: ["600", "800"], variable: "--font-display-family" });
const body = Inter({ subsets: ["latin"], variable: "--font-body-family" });

export const metadata: Metadata = {
  title: { default: APP_NAME, template: `%s · ${APP_NAME}` },
  description: "Post what you need or what you offer: ad space, talent, media teams and sponsorships. The buyer pays first, and the money is held until the work is proven.",
};

export const viewport: Viewport = { themeColor: "#2b0f3a", width: "device-width", initialScale: 1 };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const me = await getMe();
  const provider = providerName();
  return (
    <html lang="en" className={`${display.variable} ${body.variable}`}>
      <body className="min-h-dvh antialiased">
        <div className="bg-sun px-4 py-1.5 text-center text-xs font-bold text-plum">
          {provider === "sandbox"
            ? "Test mode: payments are simulated and no real money moves."
            : "Test mode: Stripe test payments only. Use Stripe's test cards."}
        </div>
        <header className="sticky top-0 z-30 bg-plum text-cream">
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3">
            <Link href="/" className="font-display text-lg font-extrabold tracking-tight sm:text-xl">
              <span className="text-sun">●</span> {APP_NAME}
            </Link>
            <TopNav isStaff={Boolean(me?.is_staff)} />
            {me ? (
              <Link href="/profile" className="flex items-center gap-2 text-sm font-semibold text-cream/90" aria-label="Your profile">
                <span className="hidden sm:inline">@{me.username}</span>
                <Avatar path={me.avatar_path} name={me.display_name} size={34} />
              </Link>
            ) : (
              <div className="flex items-center gap-2">
                <Link href="/login" className="rounded-full px-3 py-2 text-sm font-bold text-cream/90 hover:bg-white/10">Sign in</Link>
                <Link href="/signup" className="rounded-full bg-orange px-4 py-2 text-sm font-bold text-white">Join free</Link>
              </div>
            )}
          </div>
        </header>
        <main className="mx-auto max-w-6xl px-4 pb-28 pt-5 md:pb-12">{children}</main>
        <BottomNav isStaff={Boolean(me?.is_staff)} />
      </body>
    </html>
  );
}
