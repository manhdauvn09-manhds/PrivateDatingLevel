// SCR-20 — Voice note recorder dialog.
// Backend voice-note storage chưa có (PHASE-15 plan ghi chú); upload sẽ gọi
// stub BFF `/voice-notes` trả 501 — UI phải xử lý lỗi rõ ràng cho user.
"use client";

import { Mic, Send, Square, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { formatDuration, probeMicPermission, VOICE_NOTE_MAX_MS } from "@/lib/voice";

interface VoiceNoteRecorderProps {
  open: boolean;
  onOpenChange: (next: boolean) => void;
  roomId: string;
  /** Server-side requirement: voice notes only at level >= 2. */
  enabled: boolean;
}

type RecordState = "idle" | "permission" | "recording" | "ready" | "uploading" | "error";

export function VoiceNoteRecorder({
  open,
  onOpenChange,
  roomId,
  enabled,
}: VoiceNoteRecorderProps) {
  const [state, setState] = useState<RecordState>("idle");
  const [permission, setPermission] = useState<string>("");
  const [elapsedMs, setElapsedMs] = useState(0);
  const [blob, setBlob] = useState<Blob | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const startedAtRef = useRef<number>(0);
  const tickRef = useRef<number | null>(null);

  // Reset whenever dialog closes; also stops any active stream.
  useEffect(() => {
    if (!open) {
      stopAll();
      setState("idle");
      setBlob(null);
      setElapsedMs(0);
    }
    return () => stopAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  function stopAll() {
    if (tickRef.current != null) {
      window.clearInterval(tickRef.current);
      tickRef.current = null;
    }
    if (recorderRef.current && recorderRef.current.state !== "inactive") {
      try {
        recorderRef.current.stop();
      } catch {
        /* noop */
      }
    }
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    recorderRef.current = null;
  }

  async function startRecording() {
    setState("permission");
    const perm = await probeMicPermission();
    setPermission(perm);
    if (perm !== "granted" && perm !== "prompt") {
      setState("error");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const rec = new MediaRecorder(stream);
      const chunks: BlobPart[] = [];
      rec.ondataavailable = (e) => {
        if (e.data.size > 0) chunks.push(e.data);
      };
      rec.onstop = () => {
        const out = new Blob(chunks, { type: rec.mimeType || "audio/webm" });
        setBlob(out);
        setState("ready");
      };
      recorderRef.current = rec;
      startedAtRef.current = Date.now();
      setElapsedMs(0);
      rec.start();
      setState("recording");
      tickRef.current = window.setInterval(() => {
        const now = Date.now();
        const dt = now - startedAtRef.current;
        setElapsedMs(dt);
        if (dt >= VOICE_NOTE_MAX_MS) stopRecording();
      }, 250);
    } catch {
      setState("error");
    }
  }

  function stopRecording() {
    if (tickRef.current != null) {
      window.clearInterval(tickRef.current);
      tickRef.current = null;
    }
    recorderRef.current?.stop();
    streamRef.current?.getTracks().forEach((t) => t.stop());
  }

  async function upload() {
    if (!blob) return;
    setState("uploading");
    const fd = new FormData();
    fd.append("audio", blob, "voice-note.webm");
    fd.append("duration_ms", String(elapsedMs));
    try {
      const res = await fetch(
        `/api/rooms/friend-rooms/${encodeURIComponent(roomId)}/voice-notes`,
        { method: "POST", body: fd, credentials: "include" },
      );
      if (res.status === 501) {
        toast.warning("Voice note chưa khả dụng — backend đang phát triển.");
      } else if (!res.ok) {
        toast.error(`Tải lên thất bại (${res.status}).`);
      } else {
        toast.success("Đã gửi voice note.");
        onOpenChange(false);
        return;
      }
      setState("ready");
    } catch {
      toast.error("Tải lên thất bại — kiểm tra kết nối.");
      setState("ready");
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Mic className="h-5 w-5" aria-hidden /> Ghi voice note
          </DialogTitle>
          <DialogDescription>
            Tối đa {VOICE_NOTE_MAX_MS / 1000}s. Voice note chỉ khả dụng từ cấp 2.
          </DialogDescription>
        </DialogHeader>

        {!enabled ? (
          <p className="text-sm text-muted-foreground">
            Hai bạn cần ở cấp 2 trở lên để gửi voice note.
          </p>
        ) : (
          <div className="flex flex-col items-center gap-3 py-2">
            <p
              className="font-mono text-3xl tabular-nums"
              aria-live="polite"
              aria-label={`Đã ghi ${formatDuration(elapsedMs)}`}
            >
              {formatDuration(elapsedMs)}
            </p>

            {state === "error" ? (
              <p className="text-sm text-destructive">
                {permission === "denied" && "Bạn chưa cho phép truy cập micro."}
                {permission === "no_device" && "Không tìm thấy thiết bị micro."}
                {permission === "in_use" && "Micro đang được ứng dụng khác sử dụng."}
                {permission === "unsupported" && "Trình duyệt không hỗ trợ ghi âm."}
                {!["denied", "no_device", "in_use", "unsupported"].includes(permission) &&
                  "Không thể ghi âm."}
              </p>
            ) : null}

            <div className="flex gap-2">
              {state === "idle" || state === "error" || state === "permission" ? (
                <Button onClick={startRecording} disabled={state === "permission"}>
                  <Mic className="mr-1 h-4 w-4" aria-hidden /> Bắt đầu
                </Button>
              ) : null}
              {state === "recording" ? (
                <Button variant="destructive" onClick={stopRecording}>
                  <Square className="mr-1 h-4 w-4" aria-hidden /> Dừng
                </Button>
              ) : null}
              {state === "ready" ? (
                <>
                  <Button variant="ghost" onClick={() => { setBlob(null); setState("idle"); setElapsedMs(0); }}>
                    <X className="mr-1 h-4 w-4" aria-hidden /> Huỷ
                  </Button>
                  <Button onClick={upload}>
                    <Send className="mr-1 h-4 w-4" aria-hidden /> Gửi
                  </Button>
                </>
              ) : null}
              {state === "uploading" ? <Button disabled>Đang gửi…</Button> : null}
            </div>

            {blob ? (
              <audio
                controls
                src={URL.createObjectURL(blob)}
                className="w-full"
                aria-label="Nghe lại bản ghi"
              />
            ) : null}
          </div>
        )}

        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>Đóng</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
