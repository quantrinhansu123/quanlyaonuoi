import { useCallback, useEffect, useMemo, useState } from 'react';
import { format } from 'date-fns';
import { FlaskConical, Plus, Save, Trash2, Pencil, AlertTriangle } from 'lucide-react';
import { base44 } from '@/api/base44Client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { formatSupabaseError } from '@/lib/supabaseErrors';
import {
  DEFAULT_LAB_CUSTOMER,
  DEFAULT_LAB_NAME,
  LAB_ANALYTES,
  countDetectedAnalytes,
  defaultAnalyteResults,
  formatAnalyteResultDisplay,
  isAnalyteDetected,
  mergeAnalyteResults,
  normalizeAnalyteResultInput,
} from '@/lib/pondLabTestAnalytes';
import { cn } from '@/lib/utils';

function cycleChoiceLine(c, cycles) {
  if (!c) return '';
  const i = Math.max(0, (cycles || []).findIndex((x) => String(x.id) === String(c.id)));
  const title = c.name?.trim() || (c.stock_date ? `Thả ${c.stock_date}` : `Chu kỳ ${i + 1}`);
  const fish = c.total_fish != null ? Number(c.total_fish).toLocaleString() : null;
  const parts = [
    title,
    c.stock_date ? `ngày thả ${c.stock_date}` : null,
    fish ? `${fish} con` : null,
    c.status ? c.status : null,
  ].filter(Boolean);
  return parts.join(' · ');
}

function emptyForm(pond, cycleId) {
  const today = format(new Date(), 'yyyy-MM-dd');
  return {
    id: null,
    pond_cycle_id: cycleId ? String(cycleId) : '',
    report_code: '',
    lab_name: DEFAULT_LAB_NAME,
    customer_name: DEFAULT_LAB_CUSTOMER,
    sample_info: pond?.owner_name ? `Mẫu cá – ${pond.owner_name}, ${pond?.code || ''}` : '',
    address: pond?.location || '',
    sample_received_date: today,
    result_date: today,
    analytes: defaultAnalyteResults(),
    notes: '',
  };
}

export default function PondLabTestPanel({
  pond,
  cycles = [],
  selectedCycleId = '',
  canEditDelete = false,
  compact = false,
}) {
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState(() => emptyForm(pond, selectedCycleId));

  const loadRecords = useCallback(async () => {
    if (!pond?.id) {
      setRecords([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const rows = await base44.entities.PondLabTest.filter({ pond_id: pond.id }, '-result_date', 100);
      setRecords(rows || []);
    } catch (e) {
      setError(formatSupabaseError(e));
      setRecords([]);
    }
    setLoading(false);
  }, [pond?.id]);

  useEffect(() => {
    void loadRecords();
  }, [loadRecords]);

  const cycleItems = useMemo(
    () => [
      { value: '__none__', label: '— Không gắn chu kỳ —' },
      ...cycles.map((c) => ({
        value: String(c.id),
        label: cycleChoiceLine(c, cycles),
        cycle: c,
      })),
    ],
    [cycles]
  );

  const selectedCycleValue = form.pond_cycle_id ? String(form.pond_cycle_id) : '__none__';

  const selectedCycleTriggerLabel = useMemo(() => {
    if (!form.pond_cycle_id) return '— Không gắn chu kỳ —';
    const it = cycleItems.find((x) => x.value === String(form.pond_cycle_id));
    if (it?.label) return it.label;
    const c = cycles.find((x) => String(x.id) === String(form.pond_cycle_id));
    if (c) return cycleChoiceLine(c, cycles);
    return 'Chu kỳ đã chọn';
  }, [form.pond_cycle_id, cycleItems, cycles]);

  const openNew = () => {
    setForm(emptyForm(pond, selectedCycleId || ''));
    setFormOpen(true);
    setError('');
  };

  const openEdit = (row) => {
    setForm({
      id: row.id,
      pond_cycle_id: row.pond_cycle_id != null ? String(row.pond_cycle_id) : '',
      report_code: row.report_code || '',
      lab_name: row.lab_name || DEFAULT_LAB_NAME,
      customer_name: row.customer_name || DEFAULT_LAB_CUSTOMER,
      sample_info: row.sample_info || '',
      address: row.address || '',
      sample_received_date: row.sample_received_date || '',
      result_date: row.result_date || '',
      analytes: mergeAnalyteResults(row.analytes),
      notes: row.notes || '',
    });
    setFormOpen(true);
    setError('');
  };

  const setAnalyteResult = (key, value) => {
    setForm((prev) => ({
      ...prev,
      analytes: prev.analytes.map((r) =>
        r.key === key ? { ...r, result: normalizeAnalyteResultInput(value) } : r
      ),
    }));
  };

  const handleSave = async () => {
    if (!canEditDelete || !pond?.id) return;
    if (!form.result_date) {
      setError('Nhập ngày trả kết quả.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      const payload = {
        pond_id: pond.id,
        pond_cycle_id: form.pond_cycle_id && form.pond_cycle_id !== '__none__' ? form.pond_cycle_id : null,
        report_code: form.report_code?.trim() || null,
        lab_name: form.lab_name?.trim() || DEFAULT_LAB_NAME,
        customer_name: form.customer_name?.trim() || null,
        sample_info: form.sample_info?.trim() || null,
        address: form.address?.trim() || null,
        sample_received_date: form.sample_received_date || null,
        result_date: form.result_date,
        analytes: form.analytes,
        notes: form.notes?.trim() || null,
      };
      if (form.id) {
        await base44.entities.PondLabTest.update(form.id, payload);
      } else {
        await base44.entities.PondLabTest.create(payload);
      }
      setFormOpen(false);
      await loadRecords();
    } catch (e) {
      setError(formatSupabaseError(e));
    }
    setSaving(false);
  };

  const handleDelete = async (row) => {
    if (!canEditDelete || !row?.id) return;
    const ok = window.confirm(`Xóa phiếu kiểm nghiệm ${row.report_code || row.result_date || ''}?`);
    if (!ok) return;
    setError('');
    try {
      await base44.entities.PondLabTest.delete(row.id);
      if (form.id === row.id) setFormOpen(false);
      await loadRecords();
    } catch (e) {
      setError(formatSupabaseError(e));
    }
  };

  const detectedCount = countDetectedAnalytes(form.analytes);

  return (
    <div className={cn('space-y-4', compact && 'space-y-3')}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-foreground flex items-center gap-2">
            <FlaskConical className="w-4 h-4 text-emerald-600" />
            Kiểm nghiệm kháng sinh
          </h3>
          <p className="text-xs text-muted-foreground mt-0.5">
            Phiếu kết quả phòng lab (15 chỉ tiêu LC-MS/MS) — theo từng ao
          </p>
        </div>
        {canEditDelete ? (
          <Button type="button" size="sm" className="gap-1.5" onClick={openNew}>
            <Plus className="w-3.5 h-3.5" />
            Thêm phiếu
          </Button>
        ) : null}
      </div>

      {error ? (
        <p className="text-xs text-red-600 bg-red-50 border border-red-200 rounded px-2 py-1.5">{error}</p>
      ) : null}

      {formOpen && canEditDelete ? (
        <div className="rounded-xl border border-border bg-muted/20 p-4 space-y-4">
          <p className="text-xs font-bold text-muted-foreground uppercase tracking-wide">
            {form.id ? 'Sửa phiếu kiểm nghiệm' : 'Phiếu kiểm nghiệm mới'}
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <Label className="text-xs">Mã phiếu / Code</Label>
              <Input
                className="mt-1 h-9"
                value={form.report_code}
                onChange={(e) => setForm((p) => ({ ...p, report_code: e.target.value }))}
                placeholder="VD: CT261907-019"
              />
            </div>
            <div>
              <Label className="text-xs">Phòng lab</Label>
              <Input
                className="mt-1 h-9"
                value={form.lab_name}
                onChange={(e) => setForm((p) => ({ ...p, lab_name: e.target.value }))}
              />
            </div>
            <div className="sm:col-span-2">
              <Label className="text-xs">Khách hàng</Label>
              <Input
                className="mt-1 h-9"
                value={form.customer_name}
                onChange={(e) => setForm((p) => ({ ...p, customer_name: e.target.value }))}
              />
            </div>
            <div className="sm:col-span-2">
              <Label className="text-xs">Thông tin mẫu</Label>
              <Input
                className="mt-1 h-9"
                value={form.sample_info}
                onChange={(e) => setForm((p) => ({ ...p, sample_info: e.target.value }))}
                placeholder="Mẫu cá – Hộ nuôi, ao …"
              />
            </div>
            <div className="sm:col-span-2">
              <Label className="text-xs">Địa chỉ</Label>
              <Input
                className="mt-1 h-9"
                value={form.address}
                onChange={(e) => setForm((p) => ({ ...p, address: e.target.value }))}
              />
            </div>
            {cycles.length > 0 ? (
              <div className="sm:col-span-2">
                <Label className="text-xs">Chu kỳ (tuỳ chọn)</Label>
                <Select
                  value={selectedCycleValue}
                  onValueChange={(v) => setForm((p) => ({ ...p, pond_cycle_id: v === '__none__' ? '' : v }))}
                >
                  <SelectTrigger className="mt-1 h-auto min-h-9 py-2 text-left">
                    <SelectValue placeholder="Chọn chu kỳ…">{selectedCycleTriggerLabel}</SelectValue>
                  </SelectTrigger>
                  <SelectContent className="max-w-[min(96vw,36rem)]">
                    {cycleItems.map((it) => (
                      <SelectItem key={it.value} value={it.value} className="whitespace-normal">
                        {it.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            ) : null}
            <div>
              <Label className="text-xs">Ngày nhận mẫu</Label>
              <Input
                type="date"
                className="mt-1 h-9"
                value={form.sample_received_date}
                onChange={(e) => setForm((p) => ({ ...p, sample_received_date: e.target.value }))}
              />
            </div>
            <div>
              <Label className="text-xs">Ngày trả kết quả *</Label>
              <Input
                type="date"
                className="mt-1 h-9"
                value={form.result_date}
                onChange={(e) => setForm((p) => ({ ...p, result_date: e.target.value }))}
              />
            </div>
          </div>

          <div className="overflow-x-auto rounded-lg border border-border bg-card">
            <table className="w-full text-xs min-w-[640px]">
              <thead>
                <tr className="bg-muted/50 border-b border-border">
                  <th className="text-left px-2 py-2 font-bold text-muted-foreground w-8">#</th>
                  <th className="text-left px-2 py-2 font-bold text-muted-foreground">Chỉ tiêu</th>
                  <th className="text-left px-2 py-2 font-bold text-muted-foreground w-28">Kết quả (ppb)</th>
                  <th className="text-right px-2 py-2 font-bold text-muted-foreground w-20">LOD</th>
                  <th className="text-left px-2 py-2 font-bold text-muted-foreground w-24">PP</th>
                </tr>
              </thead>
              <tbody>
                {form.analytes.map((row, idx) => {
                  const detected = isAnalyteDetected(row.result);
                  const meta = LAB_ANALYTES.find((a) => a.key === row.key);
                  return (
                    <tr key={row.key} className={cn('border-b border-border/60', detected && 'bg-amber-50/80')}>
                      <td className="px-2 py-1.5 text-muted-foreground">{idx + 1}</td>
                      <td className="px-2 py-1.5 font-medium">{row.name}</td>
                      <td className="px-2 py-1.5">
                        <Input
                          className={cn('h-8 text-xs', detected && 'border-amber-400 bg-amber-50 font-bold')}
                          value={row.result === 'ND' ? '' : row.result}
                          placeholder="ND"
                          onChange={(e) => setAnalyteResult(row.key, e.target.value)}
                        />
                      </td>
                      <td className="px-2 py-1.5 text-right text-muted-foreground">{meta?.lod ?? row.lod}</td>
                      <td className="px-2 py-1.5 text-muted-foreground">{meta?.method ?? row.method}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {detectedCount > 0 ? (
            <p className="text-xs text-amber-700 flex items-center gap-1.5 bg-amber-50 border border-amber-200 rounded px-2 py-1.5">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              Có {detectedCount} chỉ tiêu phát hiện dương tính — kiểm tra lại trước khi lưu.
            </p>
          ) : null}

          <div>
            <Label className="text-xs">Ghi chú</Label>
            <Textarea
              className="mt-1 min-h-[60px]"
              value={form.notes}
              onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))}
            />
          </div>

          <div className="flex flex-wrap gap-2 justify-end">
            <Button type="button" variant="outline" size="sm" onClick={() => setFormOpen(false)} disabled={saving}>
              Hủy
            </Button>
            <Button type="button" size="sm" className="gap-1.5" onClick={handleSave} disabled={saving}>
              <Save className="w-3.5 h-3.5" />
              {saving ? 'Đang lưu…' : 'Lưu phiếu'}
            </Button>
          </div>
        </div>
      ) : null}

      <div className="rounded-xl border border-border overflow-hidden">
        {loading ? (
          <p className="text-sm text-muted-foreground p-4">Đang tải…</p>
        ) : records.length === 0 ? (
          <p className="text-sm text-muted-foreground p-4">Chưa có phiếu kiểm nghiệm cho ao này.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm min-w-[640px]">
              <thead>
                <tr className="bg-muted/40 border-b border-border">
                  <th className="text-left px-3 py-2 text-xs font-bold text-muted-foreground">Ngày KQ</th>
                  <th className="text-left px-3 py-2 text-xs font-bold text-muted-foreground">Mã phiếu</th>
                  <th className="text-left px-3 py-2 text-xs font-bold text-muted-foreground">Mẫu</th>
                  <th className="text-center px-3 py-2 text-xs font-bold text-muted-foreground">Phát hiện</th>
                  <th className="text-left px-3 py-2 text-xs font-bold text-muted-foreground">Chi tiết (+)</th>
                  {canEditDelete ? (
                    <th className="text-center px-3 py-2 text-xs font-bold text-muted-foreground w-24">Thao tác</th>
                  ) : null}
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {records.map((r) => {
                  const analytes = mergeAnalyteResults(r.analytes);
                  const detected = analytes.filter((a) => isAnalyteDetected(a.result));
                  return (
                    <tr key={r.id} className="hover:bg-muted/20 align-top">
                      <td className="px-3 py-2.5 whitespace-nowrap font-medium">{r.result_date || '—'}</td>
                      <td className="px-3 py-2.5 whitespace-nowrap">{r.report_code || '—'}</td>
                      <td className="px-3 py-2.5 text-muted-foreground max-w-[200px] truncate" title={r.sample_info || ''}>
                        {r.sample_info || '—'}
                      </td>
                      <td className="px-3 py-2.5 text-center">
                        {detected.length > 0 ? (
                          <span className="inline-flex items-center rounded-full bg-amber-100 text-amber-800 text-[10px] font-bold px-2 py-0.5">
                            {detected.length}
                          </span>
                        ) : (
                          <span className="text-emerald-600 text-xs font-semibold">OK</span>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-xs text-muted-foreground">
                        {detected.length > 0
                          ? detected.map((d) => `${d.name}: ${formatAnalyteResultDisplay(d.result)}`).join(' · ')
                          : 'Tất cả ND'}
                      </td>
                      {canEditDelete ? (
                        <td className="px-3 py-2.5">
                          <div className="flex items-center justify-center gap-1">
                            <Button type="button" variant="ghost" size="icon" className="h-8 w-8" onClick={() => openEdit(r)}>
                              <Pencil className="w-3.5 h-3.5" />
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8 text-red-600 hover:text-red-700"
                              onClick={() => handleDelete(r)}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </Button>
                          </div>
                        </td>
                      ) : null}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
