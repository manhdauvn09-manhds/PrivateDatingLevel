// AvatarUploader: file picker → preview → POST multipart → onSuccess.
// Validation:
//   - MIME whitelist (jpeg/png/webp) checked client-side; server re-validates
//     via magic bytes (gate of last resort).
//   - Size cap 5MB matches profile-svc.
"use client";

import { Loader2, Upload } from "lucide-react";
import { useCallback, useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const ALLOWED_MIME = ["image/jpeg", "image/png", "image/webp"] as const;
const MAX_BYTES = 5 * 1024 * 1024;

interface AvatarUploaderProps {
  currentUrl?: string;
  nickname: string;
  onUploaded?: (key: string, url: string) => void;
  className?: string;
}

interface UploadResponse {
  avatar_key: string;
  avatar_url: string;
}

export function AvatarUploader({ currentUrl, nickname, onUploaded, className }: AvatarUploaderProps) {
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<string | undefined>(currentUrl);

  const handleFile = useCallback(
    async (file: File) => {
      if (!ALLOWED_MIME.includes(file.type as (typeof ALLOWED_MIME)[number])) {
        toast.error("Chỉ chấp nhận ảnh JPEG / PNG / WebP.");
        return;
      }
      if (file.size > MAX_BYTES) {
        toast.error("Ảnh phải dưới 5 MB.");
        return;
      }
      const localUrl = URL.createObjectURL(file);
      setPreview(localUrl);
      setBusy(true);

      const fd = new FormData();
      fd.append("avatar", file);
      try {
        const res = await fetch("/api/profile/avatar", {
          method: "POST",
          credentials: "include",
          body: fd,
        });
        if (!res.ok) {
          let msg = "upload_failed";
          try {
            const body = (await res.json()) as { error?: string };
            msg = body.error ?? msg;
          } catch {
            /* ignore */
          }
          throw new Error(msg);
        }
        const data = (await res.json()) as UploadResponse;
        setPreview(data.avatar_url);
        onUploaded?.(data.avatar_key, data.avatar_url);
        toast.success("Đã cập nhật ảnh đại diện.");
      } catch (err) {
        // Rollback preview to whatever the server last knew about.
        setPreview(currentUrl);
        toast.error(err instanceof Error ? err.message : "Tải ảnh thất bại.");
      } finally {
        setBusy(false);
        URL.revokeObjectURL(localUrl);
      }
    },
    [currentUrl, onUploaded],
  );

  const initial = nickname.trim().charAt(0).toUpperCase() || "?";

  return (
    <div className={cn("flex items-center gap-4", className)}>
      <div className="relative h-20 w-20 overflow-hidden rounded-full border bg-muted">
        {preview ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={preview} alt="" aria-hidden className="h-full w-full object-cover" />
        ) : (
          <span className="flex h-full w-full items-center justify-center text-2xl font-semibold text-muted-foreground">
            {initial}
          </span>
        )}
        {busy ? (
          <span className="absolute inset-0 flex items-center justify-center bg-background/60">
            <Loader2 className="h-5 w-5 animate-spin" aria-hidden />
          </span>
        ) : null}
      </div>

      <label className="cursor-pointer">
        <input
          type="file"
          accept={ALLOWED_MIME.join(",")}
          className="sr-only"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void handleFile(f);
            e.target.value = "";
          }}
          disabled={busy}
        />
        <Button type="button" asChild variant="outline" disabled={busy}>
          <span>
            <Upload className="mr-2 h-4 w-4" aria-hidden />
            Tải ảnh mới
          </span>
        </Button>
      </label>
    </div>
  );
}
