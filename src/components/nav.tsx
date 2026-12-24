"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const items = [
  { href: "/", label: "Today", also: ["/day", "/classes", "/mark"] },
  { href: "/timetable", label: "Timetable", also: [] },
  { href: "/courses", label: "Courses", also: [] },
  { href: "/settings", label: "Settings", also: ["/terms", "/host"] },
];

export function Nav() {
  const path = usePathname();
  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 border-t border-line bg-card pb-[env(safe-area-inset-bottom)] sm:static sm:border-0 sm:bg-transparent sm:pb-0"
    >
      <ul className="flex sm:gap-1">
        {items.map(({ href, label, also }) => {
          const active = path === href || [...also, ...(href === "/" ? [] : [href])].some((p) => path.startsWith(p));
          return (
            <li key={href} className="flex-1">
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className="block py-4 text-center font-medium text-soft aria-[current]:text-brand sm:rounded-lg sm:px-4 sm:py-2 sm:aria-[current]:bg-tint"
              >
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
