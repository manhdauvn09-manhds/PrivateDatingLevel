// SCR-14 — Send Request Modal.
// Sends a friend request with optional intro message (≤ 280 chars, PII-checked).
"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Send } from "lucide-react";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useSendRequest } from "@/hooks/use-friend-requests";
import { containsPii } from "@/lib/profile/pii";

const schema = z.object({
  intro_message: z
    .string()
    .max(280, "Tối đa 280 ký tự")
    .refine((v) => !containsPii(v), "Không được chứa số điện thoại / email / link"),
});
type FormValues = z.infer<typeof schema>;

interface SendRequestDialogProps {
  receiverId: string;
  receiverNickname: string;
  triggerLabel?: string;
  /** Render-prop trigger; overrides default Button if provided. */
  trigger?: React.ReactNode;
}

export function SendRequestDialog({
  receiverId,
  receiverNickname,
  triggerLabel = "Gửi lời mời",
  trigger,
}: SendRequestDialogProps) {
  const [open, setOpen] = useState(false);
  const send = useSendRequest();
  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { intro_message: "" },
  });

  const onSubmit = form.handleSubmit((values) => {
    send.mutate(
      { receiver_id: receiverId, intro_message: values.intro_message.trim() },
      {
        onSuccess: () => {
          toast.success("Đã gửi lời mời.");
          setOpen(false);
          form.reset();
        },
        onError: (err) => {
          toast.error(err instanceof Error ? err.message : "Gửi lời mời thất bại.");
        },
      },
    );
  });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {trigger ?? (
          <Button>
            <Send className="mr-2 h-4 w-4" aria-hidden />
            {triggerLabel}
          </Button>
        )}
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Gửi lời mời tới {receiverNickname}</DialogTitle>
          <DialogDescription>
            Viết một lời chào ngắn (không bắt buộc). Tránh chia sẻ thông tin liên lạc cá nhân.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={onSubmit} className="space-y-3">
          <div className="space-y-1">
            <Label htmlFor="intro">Lời chào</Label>
            <Textarea
              id="intro"
              maxLength={280}
              rows={4}
              placeholder="Chào bạn, mình thấy chúng ta có nhiều sở thích chung…"
              {...form.register("intro_message")}
            />
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>{form.formState.errors.intro_message?.message ?? ""}</span>
              <span>{form.watch("intro_message")?.length ?? 0}/280</span>
            </div>
          </div>

          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
              Hủy
            </Button>
            <Button type="submit" disabled={send.isPending} aria-busy={send.isPending}>
              {send.isPending ? "Đang gửi…" : "Gửi"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
