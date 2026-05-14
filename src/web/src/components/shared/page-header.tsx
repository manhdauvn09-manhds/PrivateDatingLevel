import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import * as React from "react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface PageHeaderProps {
  title: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  /** Optional back link rendered as a chevron-left button before the title. */
  backHref?: string;
  className?: string;
}

export function PageHeader({
  title,
  description,
  actions,
  backHref,
  className,
}: PageHeaderProps) {
  return (
    <header
      className={cn(
        "flex flex-col gap-3 pb-4 md:flex-row md:items-center md:justify-between",
        className,
      )}
    >
      <div className="flex items-start gap-2">
        {backHref ? (
          <Button asChild variant="ghost" size="icon" aria-label="Quay lại">
            <Link href={backHref}>
              <ArrowLeft className="h-4 w-4" aria-hidden />
            </Link>
          </Button>
        ) : null}
        <div className="space-y-1">
          <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
          {description ? (
            <p className="text-sm text-muted-foreground">{description}</p>
          ) : null}
        </div>
      </div>
      {actions ? <div className="flex items-center gap-2">{actions}</div> : null}
    </header>
  );
}
