// SCR-21 + SCR-22 — Voice Call screen (masked). PHASE-15 ships UI scaffold;
// WebRTC signalling + Mediasoup SFU pitch-shift đợi backend voice-svc.
//
// State machine:
//   idle → permission → connecting → ringing → in_call → ended
//                        ↓
//                       error
//
// `mask indicator` luôn ON ở UI để nhắc người dùng tiếng nói được biến đổi
// server-side; client KHÔNG thể tắt mask (server enforce).
"use client";

import { ArrowLeft, Mic, MicOff, PhoneOff, ShieldCheck, Volume2, VolumeX } from "lucide-react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { LoadingPage } from "@/components/shared/loading-page";
import { PrivateAvatar } from "@/components/shared/private-avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useFriendRoom } from "@/hooks/use-rooms";
import {
  formatDuration,
  probeMicPermission,
  VOICE_CALL_MAX_MS,
  type MicPermissionState,
} from "@/lib/voice";

type CallState =
  | "permission"
  | "connecting"
  | "ringing"
  | "in_call"
  | "ended"
  | "error";

export default function VoiceCallPage() {
  const params = useParams<{ roomId: string }>();
  const roomId = params.roomId ?? "";
  const router = useRouter();
  const room = useFriendRoom(roomId);

  const [state, setState] = useState<CallState>("permission");
  const [permission, setPermission] = useState<MicPermissionState>("prompt");
  const [muted, setMuted] = useState(false);
  const [speakerOn, setSpeakerOn] = useState(true);
  const [elapsedMs, setElapsedMs] = useState(0);
  const streamRef = useRef<MediaStream | null>(null);
  const startedAtRef = useRef<number>(0);
  const tickRef = useRef<number | null>(null);

  const stopAll = useCallback(() => {
    if (tickRef.current != null) {
      window.clearInterval(tickRef.current);
      tickRef.current = null;
    }
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  }, []);

  // Acquire mic + simulate connection. Real signalling will replace this.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const perm = await probeMicPermission();
      if (cancelled) return;
      setPermission(perm);
      if (perm !== "granted" && perm !== "prompt") {
        setState("error");
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        setState("connecting");
        // TODO: open WS signalling, exchange SDP via room-svc, attach tracks
        // to RTCPeerConnection and route through Mediasoup SFU. For now the
        // UI just transitions to a fake `in_call` after a short delay so the
        // screen can be exercised end-to-end.
        window.setTimeout(() => {
          if (cancelled) return;
          setState("in_call");
          startedAtRef.current = Date.now();
          tickRef.current = window.setInterval(() => {
            const dt = Date.now() - startedAtRef.current;
            setElapsedMs(dt);
            if (dt >= VOICE_CALL_MAX_MS) endCall("Đã đạt thời lượng tối đa.");
          }, 500);
        }, 800);
      } catch {
        setState("error");
      }
    })();
    return () => {
      cancelled = true;
      stopAll();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const endCall = useCallback(
    (reason?: string) => {
      stopAll();
      setState("ended");
      if (reason) toast.info(reason);
    },
    [stopAll],
  );

  const toggleMute = useCallback(() => {
    setMuted((m) => {
      const next = !m;
      streamRef.current?.getAudioTracks().forEach((t) => (t.enabled = !next));
      return next;
    });
  }, []);

  if (room.isLoading) return <LoadingPage />;
  if (!room.data) {
    return (
      <main className="mx-auto max-w-md p-6 text-center">
        <p>Không tìm thấy phòng.</p>
      </main>
    );
  }

  const partner = room.data;
  const blockedByLevel = partner.current_level < 3;

  if (blockedByLevel) {
    return (
      <main className="mx-auto max-w-md p-6 text-center">
        <p className="text-sm text-muted-foreground">
          Voice call chỉ khả dụng từ cấp 3 trở lên.
        </p>
        <Button asChild className="mt-3" variant="ghost">
          <Link href={`/rooms/${encodeURIComponent(roomId)}`}>
            <ArrowLeft className="mr-1 h-4 w-4" aria-hidden /> Về chat
          </Link>
        </Button>
      </main>
    );
  }

  return (
    <main className="mx-auto flex h-[calc(100vh-7rem)] max-w-md flex-col items-center justify-between p-6">
      <header className="flex w-full items-center gap-3">
        <Button asChild variant="ghost" size="icon" aria-label="Quay lại chat">
          <Link href={`/rooms/${encodeURIComponent(roomId)}`}>
            <ArrowLeft className="h-4 w-4" aria-hidden />
          </Link>
        </Button>
        <Badge variant="secondary" className="ml-auto flex items-center gap-1">
          <ShieldCheck className="h-3 w-3" aria-hidden />
          Giọng được biến đổi
        </Badge>
      </header>

      <section className="flex flex-col items-center gap-3" aria-live="polite">
        <PrivateAvatar
          nickname={partner.partner_nickname ?? "?"}
          src={partner.partner_avatar_url}
          size="lg"
        />
        <h1 className="text-xl font-semibold">{partner.partner_nickname ?? "Ẩn danh"}</h1>
        <p className="text-sm text-muted-foreground">
          {state === "permission" && "Đang xin quyền micro…"}
          {state === "connecting" && "Đang kết nối…"}
          {state === "ringing" && "Đang đổ chuông…"}
          {state === "in_call" && `Đang gọi · ${formatDuration(elapsedMs)}`}
          {state === "ended" && "Cuộc gọi đã kết thúc"}
          {state === "error" && "Không thể bắt đầu cuộc gọi"}
        </p>

        {state === "error" ? (
          <p className="max-w-xs text-center text-xs text-destructive">
            {permission === "denied" && "Bạn chưa cho phép truy cập micro."}
            {permission === "no_device" && "Không tìm thấy thiết bị micro."}
            {permission === "in_use" && "Micro đang được ứng dụng khác sử dụng."}
            {permission === "unsupported" && "Trình duyệt không hỗ trợ ghi âm."}
          </p>
        ) : null}
      </section>

      <footer className="flex w-full items-center justify-center gap-3">
        <Button
          variant={muted ? "default" : "outline"}
          size="icon"
          onClick={toggleMute}
          aria-pressed={muted}
          aria-label={muted ? "Bật mic" : "Tắt mic"}
          disabled={state !== "in_call"}
        >
          {muted ? <MicOff className="h-5 w-5" aria-hidden /> : <Mic className="h-5 w-5" aria-hidden />}
        </Button>
        <Button
          variant="destructive"
          size="lg"
          onClick={() => {
            endCall();
            router.replace(`/rooms/${encodeURIComponent(roomId)}`);
          }}
          aria-label="Kết thúc cuộc gọi"
        >
          <PhoneOff className="mr-2 h-5 w-5" aria-hidden /> Kết thúc
        </Button>
        <Button
          variant={speakerOn ? "default" : "outline"}
          size="icon"
          onClick={() => setSpeakerOn((v) => !v)}
          aria-pressed={speakerOn}
          aria-label={speakerOn ? "Tắt loa" : "Bật loa"}
          disabled={state !== "in_call"}
        >
          {speakerOn ? <Volume2 className="h-5 w-5" aria-hidden /> : <VolumeX className="h-5 w-5" aria-hidden />}
        </Button>
      </footer>
    </main>
  );
}
