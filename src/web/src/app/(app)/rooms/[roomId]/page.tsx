// SCR-18 — Chat room (`/rooms/[roomId]`).
// Layout from app/(app)/layout.tsx; do NOT wrap AppShell here.
"use client";

import { useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, CalendarPlus, HeartHandshake, Mic, Phone, Send } from "lucide-react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { CommitRequestDialog } from "@/components/shared/commit-request-dialog";
import { DissolvedPartnershipDialog } from "@/components/shared/dissolved-partnership-dialog";
import { EmptyState } from "@/components/shared/empty-state";
import { IcebreakerDrawer } from "@/components/shared/icebreaker-drawer";
import { LevelProgressBanner } from "@/components/shared/level-progress-banner";
import { LevelUpReveal } from "@/components/shared/level-up-reveal";
import { LoadingPage } from "@/components/shared/loading-page";
import { PartnerUnavailableDialog } from "@/components/shared/partner-unavailable-dialog";
import { PartnershipStatusDialog } from "@/components/shared/partnership-status-dialog";
import { PrivateAvatar } from "@/components/shared/private-avatar";
import { ScheduleDateDialog } from "@/components/shared/schedule-date-dialog";
import { VoiceNoteBubble } from "@/components/shared/voice-note-bubble";
import { VoiceNoteRecorder } from "@/components/shared/voice-note-recorder";
import { VoteDialog } from "@/components/shared/vote-dialog";
import { ReportFlowScreen } from "@/components/report/report-flow-screen";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useDissolvePartnership } from "@/hooks/use-partnership";
import { useRoomWebSocket, type WsMessage } from "@/hooks/use-room-ws";
import {
  appendIncomingMessage,
  useFriendRoom,
  useRoomMessages,
  useSendMessage,
  useSubmitVote,
} from "@/hooks/use-rooms";
import { cn } from "@/lib/utils";
import { useChatDraftStore } from "@/stores/chat-draft-store";

import type { MessageEntity } from "@/app/api/rooms/friend-rooms/[id]/messages/route";

const MAX_LEN = 2_000;
// Soft client-side rate limit so users can't paste-spam — 5 sends / 1 second.
const RATE_WINDOW_MS = 1_000;
const RATE_MAX = 5;

function formatTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" });
}

export default function ChatRoomPage() {
  const params = useParams<{ roomId: string }>();
  const roomId = params.roomId ?? "";
  const router = useRouter();
  const qc = useQueryClient();
  const room = useFriendRoom(roomId);
  const messages = useRoomMessages(roomId);
  const send = useSendMessage(roomId);
  const submitVote = useSubmitVote(roomId);
  const dissolve = useDissolvePartnership(roomId);
  const draft = useChatDraftStore((s) => s.drafts[roomId] ?? "");
  const setDraft = useChatDraftStore((s) => s.setDraft);
  const clearDraft = useChatDraftStore((s) => s.clearDraft);
  const listRef = useRef<HTMLDivElement | null>(null);
  const sentTimestamps = useRef<number[]>([]);
  const [voteOpen, setVoteOpen] = useState(false);
  const [levelUpTo, setLevelUpTo] = useState<number | null>(null);
  const [voiceNoteOpen, setVoiceNoteOpen] = useState(false);
  const [partnershipOpen, setPartnershipOpen] = useState(false);
  const [dissolvedOpen, setDissolvedOpen] = useState(false);
  const [dissolvedAt, setDissolvedAt] = useState<string | null>(null);
  const [reportOpen, setReportOpen] = useState(false);
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [commitOpen, setCommitOpen] = useState(false);
  const [partnerUnavailableOpen, setPartnerUnavailableOpen] = useState(false);

  // Send helper used by both composer + icebreaker drawer.
  const sendMessage = useCallback(
    (content: string, contentType: "text" | "icebreaker_answer" = "text") => {
      if (!content.trim()) return;
      if (content.length > MAX_LEN) {
        toast.error(`Tin nhắn quá dài (>${MAX_LEN} ký tự).`);
        return;
      }
      const now = Date.now();
      sentTimestamps.current = sentTimestamps.current.filter((t) => now - t < RATE_WINDOW_MS);
      if (sentTimestamps.current.length >= RATE_MAX) {
        toast.error("Bạn đang gửi quá nhanh, đợi một chút nhé.");
        return;
      }
      sentTimestamps.current.push(now);
      send.mutate(
        { content, content_type: contentType },
        {
          onSuccess: () => {
            if (contentType === "text") clearDraft(roomId);
          },
          onError: (err) => toast.error(err instanceof Error ? err.message : "Gửi thất bại"),
        },
      );
    },
    [clearDraft, roomId, send],
  );

  // WebSocket: react to incoming messages targeting this room.
  useRoomWebSocket({
    onMessage: useCallback(
      (msg: WsMessage) => {
        if (msg.type === "new_message") {
          const payload = msg.payload as MessageEntity | undefined;
          if (!payload || payload.room_id !== roomId) return;
          appendIncomingMessage(qc, roomId, payload);
          return;
        }
        if (msg.type === "level_up") {
          const p = msg.payload as { room_id?: string; new_level?: number } | undefined;
          if (!p || p.room_id !== roomId) return;
          setLevelUpTo(p.new_level ?? null);
          void qc.invalidateQueries({ queryKey: ["rooms", "friend-rooms", roomId] });
          return;
        }
        if (msg.type === "partnership_created") {
          const p = msg.payload as { room_id?: string } | undefined;
          if (!p || p.room_id !== roomId) return;
          toast.success("Đã ghép đôi! Mở trang ghép đôi để xem chi tiết.");
          void qc.invalidateQueries({ queryKey: ["partnership"] });
          return;
        }
        if (msg.type === "room_closed") {
          const p = msg.payload as { room_id?: string } | undefined;
          if (!p || p.room_id !== roomId) return;
          void qc.invalidateQueries({ queryKey: ["rooms", "friend-rooms"] });
          router.replace(`/rooms/${encodeURIComponent(roomId)}/closed`);
        }
      },
      [qc, roomId, router],
    ),
  });

  // Auto-scroll to bottom on new messages.
  useEffect(() => {
    const el = listRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
  }, [messages.data?.messages.length]);

  // If room comes back as closed (e.g. partner closed it before WS arrived),
  // route to the dedicated closed screen.
  useEffect(() => {
    if (room.data?.status === "closed") {
      router.replace(`/rooms/${encodeURIComponent(roomId)}/closed`);
    }
  }, [room.data?.status, roomId, router]);

  if (!roomId) return null;
  if (room.isLoading || messages.isLoading) return <LoadingPage />;
  if (room.isError || !room.data) {
    return (
      <main className="mx-auto max-w-2xl p-6">
        <EmptyState
          title="Không mở được phòng"
          description="Có thể phòng đã đóng hoặc bạn không có quyền truy cập."
          action={
            <Button asChild>
              <Link href="/rooms">Về danh sách</Link>
            </Button>
          }
        />
      </main>
    );
  }

  const items = messages.data?.messages ?? [];
  const isLevel5 = room.data.current_level >= 5;

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    sendMessage(draft.trim(), "text");
  };

  const handlePartnerUnavailable = () => {
    setPartnershipOpen(false);
    setPartnerUnavailableOpen(true);
  };

  const handleDissolveFromUnavailable = () => {
    dissolve.mutate(undefined, {
      onSuccess: (res) => {
        toast.success("Đã huỷ ghép đôi.");
        setDissolvedAt(res.dissolved_at);
        setDissolvedOpen(true);
        setPartnerUnavailableOpen(false);
      },
      onError: (err) =>
        toast.error(err instanceof Error ? err.message : "Huỷ ghép đôi thất bại"),
    });
  };

  return (
    <main className="mx-auto flex h-[calc(100vh-7rem)] w-full max-w-2xl flex-col gap-3 p-4 sm:p-6">
      <header className="flex flex-wrap items-center gap-2 border-b border-border pb-3">
        <Button asChild variant="ghost" size="icon" aria-label="Quay lại">
          <Link href="/rooms">
            <ArrowLeft className="h-4 w-4" aria-hidden />
          </Link>
        </Button>
        <PrivateAvatar
          nickname={room.data.partner_nickname ?? "?"}
          src={room.data.partner_avatar_url}
          size="sm"
        />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold">
            {room.data.partner_nickname ?? "Ẩn danh"}
          </p>
          <p className="text-xs text-muted-foreground">
            Cấp {room.data.current_level} · {room.data.status}
          </p>
        </div>
        <Badge variant="secondary" className="text-xs">
          Cấp {room.data.current_level}
        </Badge>
        {isLevel5 ? (
          <>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setScheduleOpen(true)}
              aria-label="Hẹn gặp"
            >
              <CalendarPlus className="mr-1 h-4 w-4" aria-hidden />
              Hẹn gặp
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setCommitOpen(true)}
              aria-label="Cam kết"
            >
              <HeartHandshake className="mr-1 h-4 w-4" aria-hidden />
              Cam kết
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setPartnershipOpen(true)}
            >
              Trạng thái
            </Button>
          </>
        ) : null}
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => setReportOpen(true)}
        >
          Báo cáo
        </Button>
        {room.data.current_level >= 3 ? (
          <Button asChild variant="ghost" size="icon" aria-label="Gọi thoại">
            <Link href={`/rooms/${encodeURIComponent(roomId)}/call`}>
              <Phone className="h-4 w-4" aria-hidden />
            </Link>
          </Button>
        ) : null}
      </header>

      <LevelProgressBanner
        level={room.data.current_level}
        levelStartedAt={room.data.level_started_at}
        levelEligibleAt={room.data.level_eligible_at}
        onVoteClick={() => setVoteOpen(true)}
      />

      <div
        ref={listRef}
        className="flex-1 overflow-y-auto rounded-md border border-border bg-card p-3"
        role="log"
        aria-live="polite"
      >
        {items.length === 0 ? (
          <p className="text-center text-sm text-muted-foreground">
            Chưa có tin nhắn nào — hãy chào nhau!
          </p>
        ) : (
          <ul className="flex flex-col gap-2">
            {items.map((m) => {
              const mine = m.sender_id !== room.data?.partner_id;
              return (
                <li
                  key={m.message_id}
                  className={cn(
                    "max-w-[80%] rounded-2xl px-3 py-2 text-sm",
                    mine
                      ? "ml-auto bg-primary text-primary-foreground"
                      : "mr-auto bg-muted text-foreground",
                    m.content_type === "icebreaker_answer" &&
                      "border-l-4 border-l-amber-400 italic",
                  )}
                >
                  {m.content_type === "icebreaker_answer" ? (
                    <p className="mb-0.5 text-[10px] uppercase tracking-wide opacity-70">
                      Icebreaker
                    </p>
                  ) : null}
                  {m.content_type === "voice_note" ? (
                    <VoiceNoteBubble />
                  ) : (
                    /* Text-only render; never use innerHTML — XSS guard. */
                    <p className="whitespace-pre-wrap break-words">{m.content}</p>
                  )}
                  <p className="mt-1 text-right text-[10px] opacity-70">
                    {formatTime(m.created_at)}
                    {m.is_pii_flagged ? " · ⚠ PII" : ""}
                  </p>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <form onSubmit={onSubmit} className="flex items-end gap-2">
        <IcebreakerDrawer
          level={room.data.current_level}
          disabled={room.data.current_level >= 3}
          onPick={(q) => sendMessage(q.text, "icebreaker_answer")}
        />
        <Button
          type="button"
          size="sm"
          variant="outline"
          aria-label="Ghi voice note"
          disabled={room.data.current_level < 2}
          onClick={() => setVoiceNoteOpen(true)}
        >
          <Mic className="h-4 w-4" aria-hidden />
        </Button>
        <Textarea
          value={draft}
          onChange={(e) => setDraft(roomId, e.target.value)}
          maxLength={MAX_LEN}
          rows={2}
          placeholder="Nhập tin nhắn…"
          aria-label="Soạn tin nhắn"
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              onSubmit(e);
            }
          }}
        />
        <Button type="submit" disabled={send.isPending || !draft.trim()} aria-label="Gửi">
          <Send className="h-4 w-4" aria-hidden />
        </Button>
      </form>

      {/* Sibling dialogs — NOT nested in each other's JSX. */}
      <VoteDialog
        open={voteOpen}
        onOpenChange={setVoteOpen}
        level={room.data.current_level}
        pending={submitVote.isPending}
        onSubmit={(payload) => {
          submitVote.mutate(payload, {
            onSuccess: () => {
              setVoteOpen(false);
              toast.success(
                payload.vote === "stop"
                  ? "Đã gửi vote dừng. Phòng sẽ đóng khi đối phương cũng vote."
                  : "Đã gửi vote tiếp tục. Chờ đối phương để lên cấp.",
              );
            },
            onError: (err) =>
              toast.error(err instanceof Error ? err.message : "Gửi vote thất bại"),
          });
        }}
      />

      {reportOpen && room.data.partner_id ? (
        <ReportFlowScreen
          reportedUser={room.data.partner_id}
          onDone={() => setReportOpen(false)}
        />
      ) : null}

      <ScheduleDateDialog
        open={scheduleOpen}
        onOpenChange={setScheduleOpen}
        roomId={roomId}
      />

      <CommitRequestDialog
        open={commitOpen}
        onOpenChange={setCommitOpen}
        roomId={roomId}
        onPartnershipCreated={() => router.push("/partnership")}
      />

      <PartnershipStatusDialog
        roomId={roomId}
        open={partnershipOpen}
        onClose={() => setPartnershipOpen(false)}
        onDissolved={(at) => {
          setDissolvedAt(at);
          setDissolvedOpen(true);
        }}
        onPartnerUnavailable={handlePartnerUnavailable}
      />

      <PartnerUnavailableDialog
        open={partnerUnavailableOpen}
        onOpenChange={setPartnerUnavailableOpen}
        onDissolve={handleDissolveFromUnavailable}
        pending={dissolve.isPending}
      />

      <DissolvedPartnershipDialog
        open={dissolvedOpen}
        dissolvedAt={dissolvedAt ?? ""}
        onClose={() => setDissolvedOpen(false)}
      />

      <LevelUpReveal newLevel={levelUpTo} onClose={() => setLevelUpTo(null)} />

      <VoiceNoteRecorder
        open={voiceNoteOpen}
        onOpenChange={setVoiceNoteOpen}
        roomId={roomId}
        enabled={room.data.current_level >= 2}
      />
    </main>
  );
}
