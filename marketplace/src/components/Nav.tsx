"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { HomeIcon, ListIcon, PlusIcon, ShieldIcon, UserIcon } from "@/components/icons";

type Item = { href: string; label: string; icon: React.ReactNode; match: (p: string) => boolean };

function items(isStaff: boolean): Item[] {
  const list: Item[] = [
    { href: "/", label: "Home", icon: <HomeIcon />, match: (p) => p === "/" || p.startsWith("/listings") },
    { href: "/post", label: "Post", icon: <PlusIcon />, match: (p) => p.startsWith("/post") },
    { href: "/activity", label: "Activity", icon: <ListIcon />, match: (p) => p.startsWith("/activity") || p.startsWith("/deals") },
    { href: "/profile", label: "Profile", icon: <UserIcon />, match: (p) => p.startsWith("/profile") || p.startsWith("/u/") },
  ];
  if (isStaff) list.push({ href: "/review", label: "Review", icon: <ShieldIcon />, match: (p) => p.startsWith("/review") });
  return list;
}

export function TopNav({ isStaff }: { isStaff: boolean }) {
  const path = usePathname();
  return (
    <nav aria-label="Main" className="hidden items-center gap-1 md:flex">
      {items(isStaff).map((it) => (
        <Link
          key={it.href}
          href={it.href}
          aria-current={it.match(path) ? "page" : undefined}
          className={`rounded-full px-4 py-2 text-sm font-bold transition ${it.match(path) ? "bg-sun text-plum" : "text-cream/85 hover:bg-white/10"}`}
        >
          {it.label}
        </Link>
      ))}
    </nav>
  );
}

export function BottomNav({ isStaff }: { isStaff: boolean }) {
  const path = usePathname();
  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-white/10 bg-plum pb-[env(safe-area-inset-bottom)] md:hidden"
    >
      <ul className="mx-auto flex max-w-lg justify-around">
        {items(isStaff).map((it) => {
          const active = it.match(path);
          return (
            <li key={it.href} className="flex-1">
              <Link
                href={it.href}
                aria-current={active ? "page" : undefined}
                className={`flex flex-col items-center gap-0.5 py-2.5 text-[11px] font-bold ${active ? "text-sun" : "text-cream/70"}`}
              >
                <span className={it.href === "/post" ? "rounded-full bg-orange p-1.5 text-white" : ""}>{it.icon}</span>
                {it.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
