import React, { useEffect, useState } from 'react';
import { CheckCircle2, ClipboardCheck, PenTool, X } from 'lucide-react';
import { ORG_ID } from '../data/seedData';
import {
  addDaysIso,
  MAINTENANCE_CHECK_TEMPLATES,
} from '../data/medicalEquipmentData';
import {
  ElectronicSignature,
  InventoryItem,
  MedicalMaintenanceCheckRow,
  MedicalMaintenanceLog,
  MedicalMaintenanceLogType,
  MedicalMaintenanceTier,
} from '../types/eoffice';
import { SignaturePadModal } from './SignaturePadModal';

interface MedicalMaintenanceModalProps {
  open: boolean;
  initialAsset: InventoryItem | null;
  items: InventoryItem[];
  currentStaffName: string;
  currentStaffPosition: string;
  currentUserId: string;
  savedSignatureDataUrl?: string;
  onClose: () => void;
  onSaveLog: (
    log: MedicalMaintenanceLog,
    updatedAsset?: InventoryItem
  ) => Promise<void>;
}

export const MedicalMaintenanceModal: React.FC<MedicalMaintenanceModalProps> = ({
  open,
  initialAsset,
  items,
  currentStaffName,
  currentStaffPosition,
  currentUserId,
  savedSignatureDataUrl,
  onClose,
  onSaveLog,
}) => {
  const [assetId, setAssetId] = useState('');
  const [checkTier, setCheckTier] = useState<MedicalMaintenanceTier>('daily');
  const [logType, setLogType] = useState<MedicalMaintenanceLogType>('ตรวจความพร้อม');
  const [performedDate, setPerformedDate] = useState('');
  const [vendorOrTechnician, setVendorOrTechnician] = useState('');
  const [cost, setCost] = useState(0);
  const [partsReplaced, setPartsReplaced] = useState('');
  const [nextDueDate, setNextDueDate] = useState('');
  const [notes, setNotes] = useState('');
  const [replacedBattery, setReplacedBattery] = useState(false);
  const [checkItems, setCheckItems] = useState<MedicalMaintenanceCheckRow[]>([]);
  const [sig, setSig] = useState<ElectronicSignature | undefined>(undefined);
  const [sigOpen, setSigOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    const target = initialAsset || items[0] || null;
    const today = new Date().toISOString().slice(0, 10);
    setAssetId(target?.id || '');
    setCheckTier('daily');
    setLogType('ตรวจความพร้อม');
    setPerformedDate(today);
    setVendorOrTechnician('');
    setCost(0);
    setPartsReplaced('');
    setNextDueDate('');
    setNotes('');
    setReplacedBattery(false);
    setSig(undefined);
    setCheckItems(
      MAINTENANCE_CHECK_TEMPLATES.daily.items.map((label) => ({
        label,
        status: 'pass',
        remark: '',
      }))
    );
  }, [open, initialAsset, items]);

  if (!open) return null;

  const selectedAsset = items.find((i) => i.id === assetId) || null;

  const handleTierChange = (tier: MedicalMaintenanceTier) => {
    setCheckTier(tier);
    const tpl = MAINTENANCE_CHECK_TEMPLATES[tier];
    setLogType(tpl.logType);
    setCheckItems(tpl.items.map((label) => ({ label, status: 'pass', remark: '' })));
    const baseDate = performedDate || new Date().toISOString().slice(0, 10);
    if (tier === 'annual') {
      setNextDueDate(addDaysIso(baseDate, selectedAsset?.pmCycleDays || 365));
    } else if (tier === 'monthly') {
      setNextDueDate(addDaysIso(baseDate, 30));
    } else {
      setNextDueDate('');
    }
  };

  const overallResult: 'pass' | 'warning' | 'fail' = checkItems.some((c) => c.status === 'fail')
    ? 'fail'
    : checkItems.some((c) => c.status === 'warn')
      ? 'warning'
      : 'pass';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedAsset) return;
    setSaving(true);
    try {
      const log: MedicalMaintenanceLog = {
        id: `mlog_${Date.now()}`,
        orgId: ORG_ID,
        assetId: selectedAsset.id,
        assetCode: selectedAsset.code,
        assetName: selectedAsset.name,
        checkTier,
        logType,
        performedDate,
        inspectorName: currentStaffName,
        vendorOrTechnician: vendorOrTechnician.trim() || undefined,
        checkItems,
        overallResult,
        cost: Number(cost) || 0,
        partsReplaced: partsReplaced.trim() || undefined,
        nextDueDate: nextDueDate || undefined,
        notes: notes.trim() || undefined,
        inspectorSignature: sig,
        createdBy: currentUserId || 'local',
      };

      const nextAsset: InventoryItem = {
        ...selectedAsset,
        lastCheckedAt: performedDate,
        lastCheckedBy: currentStaffName,
        ...(overallResult === 'fail'
          ? { operationalStatus: 'ชำรุด', condition: 'ชำรุด / รอซ่อม' }
          : selectedAsset.operationalStatus === 'ชำรุด' && overallResult === 'pass'
            ? { operationalStatus: 'ใช้งานปกติ', condition: 'พร้อมใช้งาน' }
            : {}),
        ...(logType === 'PM' && nextDueDate ? { nextPmDate: nextDueDate } : {}),
        ...(logType === 'Calibration' && nextDueDate
          ? { nextCalibrationDate: nextDueDate }
          : {}),
        ...(replacedBattery || logType === 'เปลี่ยนอะไหล่/แบตเตอรี่'
          ? { batteryReplacedDate: performedDate }
          : {}),
      };

      await onSaveLog(log, nextAsset);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/55 flex items-center justify-center p-3 sm:p-4">
      <form
        onSubmit={handleSubmit}
        className="bg-white border border-slate-200 rounded-xl w-full max-w-2xl max-h-[92vh] flex flex-col overflow-hidden"
      >
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
          <div className="flex items-center gap-2">
            <ClipboardCheck className="w-5 h-5 text-[#0F2744]" />
            <div>
              <h3 className="font-display text-base font-semibold text-slate-900">
                บันทึกการตรวจสอบและบำรุงรักษาครุภัณฑ์
              </h3>
              <p className="text-xs text-slate-500">
                รองรับตรวจประจำวัน (Daily) · ตรวจประจำเดือน (Monthly) · บำรุงรักษาประจำปี (Annual PM)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {/* Tier selector */}
          <div className="grid grid-cols-3 gap-2">
            {(['daily', 'monthly', 'annual'] as MedicalMaintenanceTier[]).map((tier) => (
              <button
                key={tier}
                type="button"
                onClick={() => handleTierChange(tier)}
                className={`p-2.5 rounded-lg border text-xs font-medium text-left transition-colors ${
                  checkTier === tier
                    ? 'bg-[#0F2744] text-white border-[#0F2744]'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                }`}
              >
                <div className="font-semibold">
                  {tier === 'daily'
                    ? 'ตรวจประจำวัน'
                    : tier === 'monthly'
                      ? 'ตรวจประจำเดือน'
                      : 'บำรุงรักษาประจำปี'}
                </div>
                <div
                  className={`text-[11px] mt-0.5 ${
                    checkTier === tier ? 'text-blue-200' : 'text-slate-500'
                  }`}
                >
                  {tier === 'daily'
                    ? 'ความพร้อม · แบตเตอรี่ · สะอาด'
                    : tier === 'monthly'
                      ? 'สอบเทียบ · ทดสอบระบบ'
                      : 'PM · Calibration · อะไหล่'}
                </div>
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                ครุภัณฑ์ที่ตรวจสอบ *
              </label>
              <select
                required
                value={assetId}
                onChange={(e) => setAssetId(e.target.value)}
                className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-lg"
              >
                {items.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.code} — {item.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                ประเภทงานตรวจ/บำรุงรักษา
              </label>
              <select
                value={logType}
                onChange={(e) => setLogType(e.target.value as MedicalMaintenanceLogType)}
                className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-lg"
              >
                <option value="ตรวจความพร้อม">ตรวจความพร้อม</option>
                <option value="PM">PM (Preventive Maintenance)</option>
                <option value="Calibration">Calibration (สอบเทียบ)</option>
                <option value="เปลี่ยนอะไหล่/แบตเตอรี่">เปลี่ยนอะไหล่ / แบตเตอรี่</option>
                <option value="ซ่อมบำรุง">ซ่อมบำรุง</option>
              </select>
            </div>
          </div>

          {/* Checklist Table */}
          <div className="border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-3.5 py-2 bg-slate-50 border-b border-slate-200 flex items-center justify-between text-xs font-semibold text-slate-700">
              <span>รายการตรวจสอบ ({MAINTENANCE_CHECK_TEMPLATES[checkTier].title})</span>
              <span
                className={
                  overallResult === 'pass'
                    ? 'text-emerald-700'
                    : overallResult === 'warning'
                      ? 'text-amber-700'
                      : 'text-red-700'
                }
              >
                สรุปผล:{' '}
                {overallResult === 'pass'
                  ? 'ผ่านทั้งหมด'
                  : overallResult === 'warning'
                    ? 'พบข้อสังเกต'
                    : 'ไม่ผ่าน / ต้องแก้ไข'}
              </span>
            </div>
            <div className="divide-y divide-slate-100">
              {checkItems.map((row, idx) => (
                <div key={row.label} className="p-3 space-y-2 text-xs">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <span className="font-medium text-slate-900">
                      {idx + 1}. {row.label}
                    </span>
                    <div className="inline-flex items-center gap-1 shrink-0">
                      {(
                        [
                          { val: 'pass', label: 'ปกติ/ผ่าน', activeCls: 'bg-emerald-700 text-white border-emerald-700' },
                          { val: 'warn', label: 'เฝ้าระวัง', activeCls: 'bg-amber-600 text-white border-amber-600' },
                          { val: 'fail', label: 'ชำรุด/ไม่ผ่าน', activeCls: 'bg-red-700 text-white border-red-700' },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.val}
                          type="button"
                          onClick={() =>
                            setCheckItems((prev) =>
                              prev.map((c, i) => (i === idx ? { ...c, status: opt.val } : c))
                            )
                          }
                          className={`px-2.5 py-1 rounded border text-[11px] font-medium whitespace-nowrap ${
                            row.status === opt.val
                              ? opt.activeCls
                              : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-50'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  {row.status !== 'pass' && (
                    <input
                      type="text"
                      value={row.remark || ''}
                      onChange={(e) =>
                        setCheckItems((prev) =>
                          prev.map((c, i) => (i === idx ? { ...c, remark: e.target.value } : c))
                        )
                      }
                      placeholder="ระบุรายละเอียดที่พบ..."
                      className="w-full h-8 px-2.5 text-xs border border-slate-300 rounded"
                    />
                  )}
                </div>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">วันที่ตรวจ/บำรุงรักษา</label>
              <input
                type="date"
                required
                value={performedDate}
                onChange={(e) => setPerformedDate(e.target.value)}
                className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                วันครบกำหนดรอบถัดไป
              </label>
              <input
                type="date"
                value={nextDueDate}
                onChange={(e) => setNextDueDate(e.target.value)}
                className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                ค่าใช้จ่าย (บาท)
              </label>
              <input
                type="number"
                min={0}
                value={cost}
                onChange={(e) => setCost(Number(e.target.value))}
                className="w-full h-10 px-3 text-sm font-mono border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                ช่างเทคนิค / บริษัทผู้สอบเทียบ
              </label>
              <input
                type="text"
                value={vendorOrTechnician}
                onChange={(e) => setVendorOrTechnician(e.target.value)}
                placeholder="กรณีเจ้าหน้าที่มูลนิธิตรวจเองให้เว้นว่างได้"
                className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                อะไหล่ / วัสดุสิ้นเปลืองที่เปลี่ยน
              </label>
              <input
                type="text"
                value={partsReplaced}
                onChange={(e) => setPartsReplaced(e.target.value)}
                placeholder="เช่น แบตเตอรี่, แผ่น Pad AED, ฟิวส์"
                className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={replacedBattery}
              onChange={(e) => setReplacedBattery(e.target.checked)}
              className="rounded border-slate-300"
            />
            อัปเดตวันที่เปลี่ยนแบตเตอรี่ล่าสุดของครุภัณฑ์เป็นวันที่ตรวจครั้งนี้
          </label>

          <div className="flex flex-wrap items-center justify-between gap-2 p-3 bg-slate-50 border border-slate-200 rounded-lg">
            <div className="text-xs">
              <div className="font-medium text-slate-800">ผู้ตรวจ: {currentStaffName}</div>
              <div className="text-slate-500">ลงนามรับรองผลการตรวจสอบ</div>
            </div>
            {sig ? (
              <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
                <CheckCircle2 className="w-4 h-4" />
                ลงนามแล้ว ({sig.signerName})
              </span>
            ) : (
              <button
                type="button"
                onClick={() => setSigOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-blue-900 bg-white border border-blue-200 rounded-lg hover:bg-blue-50"
              >
                <PenTool className="w-3.5 h-3.5" />
                ลงนามผู้ตรวจ
              </button>
            )}
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">หมายเหตุ</label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full p-2.5 text-sm border border-slate-300 rounded-lg"
            />
          </div>
        </div>

        <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-100"
          >
            ยกเลิก
          </button>
          <button
            type="submit"
            disabled={saving || !selectedAsset}
            className="px-4 py-2 text-xs font-medium text-white bg-[#0F2744] rounded-lg hover:bg-[#16365C] disabled:opacity-60"
          >
            {saving ? 'กำลังบันทึก...' : 'บันทึกผลการตรวจสอบ'}
          </button>
        </div>
      </form>

      <SignaturePadModal
        open={sigOpen}
        title="ลงนามผู้ตรวจสอบครุภัณฑ์"
        signerName={currentStaffName}
        signerPosition={currentStaffPosition}
        documentRef={selectedAsset?.code || 'MED-CHECK'}
        savedSignatureDataUrl={savedSignatureDataUrl}
        onClose={() => setSigOpen(false)}
        onConfirm={(s) => setSig(s)}
      />
    </div>
  );
};
