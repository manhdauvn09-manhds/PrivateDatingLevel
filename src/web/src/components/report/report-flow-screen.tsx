import React, { useState } from 'react';
import { useReportUser } from '@/hooks/use-report';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { toast } from 'sonner';

const REASONS = [
  'Quấy rối',
  'Spam',
  'Giả mạo hồ sơ',
  'Nội dung không phù hợp',
  'Chia sẻ thông tin cá nhân',
  'Khác',
];

export function ReportFlowScreen({ reportedUser, onDone }: { reportedUser: string; onDone: () => void }) {
  const [step, setStep] = useState(1);
  const [reason, setReason] = useState('');
  const [description, setDescription] = useState('');
  const [evidence, setEvidence] = useState<File[]>([]);
  const report = useReportUser();

  const handleNext = () => setStep((s) => s + 1);
  const handleBack = () => setStep((s) => s - 1);

  const handleSubmit = async () => {
    try {
      await report.mutateAsync({ reportedUser, reason, description, evidence });
      toast.success('Đã gửi báo cáo thành công.');
      onDone();
    } catch {
      toast.error('Có lỗi xảy ra. Thử lại?');
    }
  };

  return (
    <main className="mx-auto max-w-md p-6">
      <h1 className="text-xl font-bold mb-4">Báo cáo người dùng</h1>
      <div className="mb-2">Bước {step}/4</div>
      {step === 1 && (
        <div>
          <div className="mb-2">Chọn lý do báo cáo:</div>
          <ul className="space-y-2 mb-4">
            {REASONS.map((r) => (
              <li key={r}>
                <label className="flex items-center gap-2">
                  <input type="radio" name="reason" value={r} checked={reason === r} onChange={() => setReason(r)} />
                  {r}
                </label>
              </li>
            ))}
          </ul>
          <Button onClick={handleNext} disabled={!reason}>Tiếp tục</Button>
        </div>
      )}
      {step === 2 && (
        <div>
          <div className="mb-2">Mô tả chi tiết (tối đa 1000 ký tự):</div>
          <Textarea value={description} onChange={e => setDescription(e.target.value)} maxLength={1000} rows={4} />
          <div className="flex gap-2 mt-4">
            <Button variant="outline" onClick={handleBack}>Quay lại</Button>
            <Button onClick={handleNext} disabled={!description.trim()}>Tiếp tục</Button>
          </div>
        </div>
      )}
      {step === 3 && (
        <div>
          <div className="mb-2">Thêm ảnh minh chứng (tùy chọn):</div>
          <input type="file" multiple accept="image/*" onChange={e => setEvidence(Array.from(e.target.files ?? []))} />
          <div className="flex gap-2 mt-4">
            <Button variant="outline" onClick={handleBack}>Quay lại</Button>
            <Button onClick={handleNext}>Tiếp tục</Button>
          </div>
        </div>
      )}
      {step === 4 && (
        <div>
          <div className="mb-2">Xác nhận gửi báo cáo?</div>
          <ul className="mb-2 text-sm">
            <li><b>Lý do:</b> {reason}</li>
            <li><b>Mô tả:</b> {description}</li>
            <li><b>Số ảnh minh chứng:</b> {evidence.length}</li>
          </ul>
          <div className="flex gap-2 mt-4">
            <Button variant="outline" onClick={handleBack}>Quay lại</Button>
            <Button onClick={handleSubmit} disabled={report.status === 'pending'}>Gửi báo cáo</Button>
          </div>
        </div>
      )}
    </main>
  );
}
