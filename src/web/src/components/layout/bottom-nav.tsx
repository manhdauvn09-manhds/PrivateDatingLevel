"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";

import { cn } from "@/lib/utils";

import { NAV_ITEMS } from "./nav-items";

interface BottomNavProps {
  className?: string;
}

export function BottomNav({ className }: BottomNavProps) {
  const t = useTranslations("nav");
  const pathname = usePathname();

  const items = NAV_ITEMS.filter((i) => i.mobile);

  return (
    <nav
      className={cn(
        "fixed inset-x-0 bottom-0 z-30 border-t border-border bg-background/95 backdrop-blur",
        "flex justify-around px-2 py-2",
        className,
      )}
      aria-label="Primary mobile"
    >
      {items.map((item) => {
        const Icon = item.icon;
        const active = pathname?.startsWith(item.href) ?? false;
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex flex-1 flex-col items-center gap-0.5 rounded-md py-1 text-xs",
              active ? "text-primary" : "text-muted-foreground",
            )}
          >
            <Icon className="h-5 w-5" aria-hidden />
            <span className="text-[11px] leading-none">{t(item.i18nKey)}</span>
          </Link>
        );
      })}
    </nav>
  );
}
