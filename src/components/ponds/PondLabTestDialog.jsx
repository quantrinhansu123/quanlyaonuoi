import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import PondLabTestPanel from './PondLabTestPanel';

/**
 * Hộp thoại nhập / xem phiếu kiểm nghiệm kháng sinh cho một ao.
 */
export default function PondLabTestDialog({
  open,
  onClose,
  pond,
  cycles = [],
  selectedCycleId = '',
  canEditDelete = false,
}) {
  if (!pond) return null;

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose?.()}>
      <DialogContent className="w-[min(96vw,72rem)] sm:max-w-6xl max-h-[92vh] overflow-y-auto p-5 sm:p-6">
        <DialogHeader>
          <DialogTitle>Kiểm nghiệm KS — Ao {pond.code}</DialogTitle>
        </DialogHeader>
        <PondLabTestPanel
          pond={pond}
          cycles={cycles}
          selectedCycleId={selectedCycleId}
          canEditDelete={canEditDelete}
          compact
        />
      </DialogContent>
    </Dialog>
  );
}
