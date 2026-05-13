"use client";

// PII-safe avatar wrapper.
// Rules (WEB_FRONTEND_DESIGN.md §13):
//   • Never render real names/emails — only opaque pseudo IDs / nicknames.
//   • The default fallback is the first letter of the supplied nickname,
//     never derived from email.
import * as React from "react";

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { cn } from "@/lib/utils";

interface PrivateAvatarProps {
  /** Nickname or generated handle — must already be PII-redacted upstream. */
  nickname: string;
  /** Pre-signed avatar URL or undefined for fallback. */
  src?: string;
  className?: string;
  size?: "sm" | "md" | "lg";
}

const SIZES: Record<NonNullable<PrivateAvatarProps["size"]>, string> = {
  sm: "h-8 w-8 text-xs",
  md: "h-10 w-10 text-sm",
  lg: "h-14 w-14 text-base",
};

export function PrivateAvatar({ nickname, src, className, size = "md" }: PrivateAvatarProps) {
  const initial = (nickname?.trim().charAt(0) || "?").toUpperCase();
  return (
    <Avatar className={cn(SIZES[size], className)}>
      {src ? <AvatarImage src={src} alt="" /> : null}
      <AvatarFallback aria-label={`Avatar of ${nickname}`}>{initial}</AvatarFallback>
    </Avatar>
  );
}
