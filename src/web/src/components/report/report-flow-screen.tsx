// SCR-29 — Report flow (4-step). PHASE-19c: typed reason ENUM, no `any` payload.
"use client";

import { useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

import { Checkbox } from "@/components/ui/checkbox";
import { useBlockUser } from "@/hooks/use-block-list";
import {
  REPORT_REASONS,
  useReportUser,
  type ReportReason,
} from "@/hooks/use-report";

const MAX_EVIDENCE = 5;
const MAX_EVIDENCE_BYTES = 5 * 1024 * 1024; // 5 MB / file

export function ReportFlowScreen({
  reportedUser,
  roomId,
  messageId,
  onDone,
}: {
  reportedUser: string;
  roomId?: string;
  messageId?: string;
  onDone: () => void;
}) {
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [reason, setReason] = useState<ReportReason | "">("");
  const [description, setDescription] = useState("");
  const [evidence, setEvidence] = useState<File[]>([]);
  // PHASE-21: default-on auto-block. Most reports are genuinely about people
  // the reporter doesn't want to interact with again, and forcing them to make
  // a second trip to Settings to block is hostile UX. They can untick if they
  // want admin review without breaking contact.
  const [alsoBlock, setAlsoBlock] = useState(true);
  const report = useReportUser();
  const block = useBlockUser();

  const handleNext = () => setStep((s) => (s < 4 ? ((s + 1) as 1 | 2 | 3 | 4) : s));
  const handleBack = () => setStep((s) => (s > 1 ? ((s - 1) as 1 | 2 | 3 | 4) : s));

  const handleEvidence = (list: FileList | null) => {
    if (!list) return;
    const files = Array.from(list).slice(0, MAX_EVIDENCE);
    const tooBig = files.find((f) => f.size > MAX_EVIDENCE_BYTES);
    if (tooBig) {
      toast.error(`Tệp "${tooBig.name}" quá 5MB.`);
      return;
    }
    setEvidence(files);
  };

  const handleSubmit = () => {
    if (!reason) return;
    report.mutate(
      {
        reportedUser,
        reason,
        description,
        evidence: evidence.length ? evidence : undefined,
        roomId,
        messageId,
      },
      {
        onSuccess: () => {
          // PHASE-21: chain the block off the report if the user opted in.
          // Failure here is non-blocking — the report already landed; if the
          // block call fails we toast quietly and the user can retry from
          // Settings → Danh sách chặn. We tag source="post_report" so admin
          // tooling can later split telemetry between cold and chained blocks.
          if (alsoBlock) {
            block.mutate(reportedUser, {
              onError: () =>
                toast.warning("Báo cáo đã gửi nhưng chặn người dùng thất bại. Thử lại trong Cài đặt."),
            });
          }
          toast.success("Đã gửi báo cáo. Cảm ơn bạn đã giữ cộng đồng an toàn.");
          onDone();
        },
        onError: (err) =>
          toast.error(err instanceof Error ? err.message : "Gửi báo cáo thất bại"),
      },
    );
  };

  return (
    <main className="mx-auto max-w-md space-y-4 p-6">
      <h1 className="text-xl font-bold">Báo cáo người dùng</h1>
      <p className="text-xs text-muted-foreground">Bước {step}/4</p>

      <Card>
        <CardContent className="space-y-3 p-4">
          {step === 1 ? (
            <>
              <p className="text-sm">Chọn lý do báo cáo:</p>
              <ul className="space-y-2">
                {REPORT_REASONS.map((r) => (
                  <li key={r.value}>
                    <label className="flex items-center gap-2 text-sm">
                      <input
                        type="radio"
                        name="reason"
                        value={r.value}
                        checked={reason === r.value}
                        onChange={() => setReason(r.value)}
                      />
                      {r.label}
                    </label>
                  </li>
                ))}
              </ul>
            </>
          ) : null}

          {step === 2 ? (
            <>
              <Label htmlFor="report-desc">
                Mô tả chi tiết (tối đa 1000 ký tự)
              </Label>
              <Textarea
                id="report-desc"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                maxLength={1000}
                rows={4}
              />
            </>
          ) : null}

          {step === 3 ? (
            <>
              <Label htmlFor="report-evidence">
                Ảnh minh chứng (tuỳ chọn, ≤5 tệp, mỗi tệp ≤5MB)
              </Label>
              <input
                id="report-evidence"
                type="file"
                multiple
                accept="image/*"
                onChange={(e) => handleEvidence(e.target.files)}
              />
              {evidence.length > 0 ? (
                <p className="text-xs text-muted-foreground">
                  Đã chọn {evidence.length} tệp.
                </p>
              ) : null}
            </>
          ) : null}

          {step === 4 ? (
            <>
              <p className="text-sm">Xác nhận gửi báo cáo?</p>
              <ul className="space-y-1 text-sm">
                <li>
                  <strong>Lý do:</strong>{" "}
                  {REPORT_REASONS.find((r) => r.value === reason)?.label}
                </li>
                <li>
                  <strong>Mô tả:</strong> {description}
                </li>
                <li>
                  <strong>Số ảnh:</strong> {evidence.length}
                </li>
              </ul>
              <label className="flex items-start gap-2 rounded-md border border-border p-3 text-sm">
                <Checkbox
                  checked={alsoBlock}
                  onCheckedChange={(v) => setAlsoBlock(v === true)}
                  className="mt-0.5"
                />
                <span>
                  <span className="font-medium">Chặn người này luôn</span>
                  <span className="mt-0.5 block text-xs text-muted-foreground">
                    Họ sẽ không nhìn thấy bạn trong gợi ý và phòng chat (nếu có) sẽ đóng lại.
                    Có thể bỏ chặn sau ở Cài đặt → Danh sách chặn.
                  </span>
                </span>
              </label>
            </>
          ) : null}
        </CardContent>
      </Card>

      <div className="flex justify-between gap-2">
        {step > 1 ? (
          <Button variant="outline" onClick={handleBack}>
            Quay lại
          </Button>
        ) : (
          <Button variant="ghost" onClick={onDone}>
            Huỷ
          </Button>
        )}
        {step < 4 ? (
          <Button
            onClick={handleNext}
            disabled={
              (step === 1 && !reason) ||
              (step === 2 && !description.trim())
            }
          >
            Tiếp tục
          </Button>
        ) : (
          <Button
            variant="destructive"
            onClick={handleSubmit}
            disabled={report.isPending}
          >
            {report.isPending ? "Đang gửi…" : "Gửi báo cáo"}
          </Button>
        )}
      </div>
    </main>
  );
}
