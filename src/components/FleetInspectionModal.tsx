import React, { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, ClipboardCheck, Stethoscope, Wrench, X } from 'lucide-react';
import {
  DAILY_INSPECTION_TEMPLATE,
  INSPECTION_GROUP_LABELS,
  VEHICLE_REPAIR_PRESETS,
} from '../data/fleetData';
import { ORG_ID } from '../data/seedData';
import {
  ElectronicSignature,
  InspectionCheckGroup,
  InspectionCheckItem,
  InventoryItem,
  RepairRequest,
  StaffMember,
  Vehicle,
  VehicleInspection,
} from '../types/eoffice';
import { getNextThaiRunningNumber } from '../utils/leaveCalculator';
import { SignaturePadModal } from './SignaturePadModal';

interface FleetInspectionModalProps {
  open: boolean;
  initialVehicle: Vehicle | null;
  vehicles: Vehicle[];
  medicalItems: InventoryItem[];
  currentStaff: StaffMember | null;
  repairs: RepairRequest[];
  onClose: () => void;
  onSaveInspection: (
    inspection: VehicleInspection,
    updatedMileage?: number,
    autoRepair?: RepairRequest
  ) => Promise<void>;
}

const GROUPS_ORDER: InspectionCheckGroup[] = [
  'engine_body',
  'emergency_gear',
  'medical_equipment',
];

const SHIFT_OPTIONS = [
  'เวรเช้า (08:00 - 16:00 น.)',
  'เวรบ่าย (16:00 - 24:00 น.)',
  'เวรดึก (24:00 - 08:00 น.)',
  'ตรวจเช็คพิเศษก่อนออกภารกิจ',
];

export const FleetInspectionModal: React.FC<FleetInspectionModalProps> = ({
  open,
  initialVehicle,
  vehicles,
  medicalItems,
  currentStaff,
  repairs,
  onClose,
  onSaveInspection,
}) => {
  const [vehicleId, setVehicleId] = useState('');
  const [inspectionDate, setInspectionDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [shiftLabel, setShiftLabel] = useState(SHIFT_OPTIONS[0]);
  const [mileageStr, setMileageStr] = useState('');
  const [checklist, setChecklist] = useState<InspectionCheckItem[]>(() =>
    DAILY_INSPECTION_TEMPLATE.map((item) => ({ ...item, status: 'normal', remark: '' }))
  );
  const [notes, setNotes] = useState('');
  const [inspectSig, setInspectSig] = useState<ElectronicSignature | undefined>(undefined);
  const [sigOpen, setSigOpen] = useState(false);
  const [autoCreateRepair, setAutoCreateRepair] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    const target = initialVehicle || vehicles[0];
    setVehicleId(target?.id || '');
    setInspectionDate(new Date().toISOString().slice(0, 10));
    setShiftLabel(SHIFT_OPTIONS[0]);
    setMileageStr(target?.mileage !== undefined ? String(target.mileage) : '');
    setChecklist(
      DAILY_INSPECTION_TEMPLATE.map((item) => ({ ...item, status: 'normal', remark: '' }))
    );
    setNotes('');
    setInspectSig(undefined);
    setAutoCreateRepair(true);
  }, [open, initialVehicle, vehicles]);

  if (!open) return null;

  const selectedVehicle = vehicles.find((v) => v.id === vehicleId) || vehicles[0];
  const onboardMedItems = medicalItems.filter(
    (m) => m.assignedVehicleId && m.assignedVehicleId === selectedVehicle?.id
  );
  const issueItems = checklist.filter((c) => c.status === 'fail' || c.status === 'warning');
  const hasFail = checklist.some((c) => c.status === 'fail');

  const handleVehicleChange = (newId: string) => {
    setVehicleId(newId);
    const found = vehicles.find((v) => v.id === newId);
    if (found && found.mileage !== undefined) {
      setMileageStr(String(found.mileage));
    }
  };

  const updateItem = (no: number, field: 'status' | 'remark', val: string) => {
    setChecklist((prev) =>
      prev.map((item) => (item.no === no ? { ...item, [field]: val } : item))
    );
  };

  const markGroupNormal = (group: InspectionCheckGroup) => {
    setChecklist((prev) =>
      prev.map((item) => (item.group === group ? { ...item, status: 'normal' } : item))
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedVehicle) return;
    setSaving(true);
    try {
      const parsedMileage = mileageStr.trim() ? Number(mileageStr) : undefined;
      const validMileage =
        parsedMileage !== undefined && !Number.isNaN(parsedMileage) && parsedMileage >= 0
          ? parsedMileage
          : undefined;

      const record: VehicleInspection = {
        id: `insp_${Date.now()}`,
        orgId: ORG_ID,
        vehicleId: selectedVehicle.id,
        callsign: selectedVehicle.callsign,
        plateNumber: selectedVehicle.plateNumber,
        inspectionDate,
        shiftLabel,
        mileageAtInspection: validMileage,
        inspectorName: currentStaff?.fullName || '-',
        checklist,
        overallStatus: issueItems.length > 0 ? 'needs_repair' : 'pass',
        notes: notes.trim() || undefined,
        inspectorSignature: inspectSig,
        createdBy: currentStaff?.id || 'local',
      };

      let autoRepair: RepairRequest | undefined;
      if (autoCreateRepair && issueItems.length > 0) {
        const existingNums = repairs.map((r) =>
          r.docNumber.startsWith('ซ่อม-') ? r.docNumber.slice(5) : r.docNumber
        );
        const docNumber = `ซ่อม-${getNextThaiRunningNumber(existingNums)}`;
        const details = issueItems
          .map(
            (i) =>
              `[${i.status === 'fail' ? 'ชำรุด' : 'ควรระวัง'}] ${i.label}${i.remark ? ` (${i.remark})` : ''}`
          )
          .join('; ');
        autoRepair = {
          id: `rep_${Date.now()}`,
          orgId: ORG_ID,
          docNumber,
          category: 'vehicle',
          subCategory: hasFail ? 'พบชำรุดจากการตรวจประจำวัน' : 'ตรวจพบจุดควรระวัง',
          assetName: `${selectedVehicle.callsign} (${selectedVehicle.plateNumber})`,
          locationOrPlate: selectedVehicle.plateNumber,
          issueDescription: details.slice(0, 950),
          estimatedCost: 0,
          status: 'pending',
          reporterName: currentStaff?.fullName || '-',
          repairNotes: `ส่งต่ออัตโนมัติจากใบตรวจสภาพ ${inspectionDate} (${shiftLabel})`,
          createdBy: currentStaff?.id || 'local',
        };
      }

      await onSaveInspection(record, validMileage, autoRepair);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
        <div className="bg-white border border-slate-200 rounded-xl w-full max-w-3xl max-h-[92vh] flex flex-col overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between shrink-0">
            <div className="flex items-center gap-2">
              <ClipboardCheck className="w-5 h-5 text-blue-900" />
              <h3 className="font-display text-base font-semibold text-slate-900">
                ตรวจสภาพรถประจำวัน 3 หมวด (16 รายการมาตรฐาน)
              </h3>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <form onSubmit={handleSubmit} className="p-5 space-y-4 overflow-y-auto">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">เลือกยานพาหนะ *</label>
                <select
                  required
                  value={vehicleId}
                  onChange={(e) => handleVehicleChange(e.target.value)}
                  className="w-full h-9 px-3 text-xs bg-white border border-slate-300 rounded-lg"
                >
                  {vehicles.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.callsign} ({v.plateNumber})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">วันที่ตรวจเช็ค *</label>
                <input
                  type="date"
                  required
                  value={inspectionDate}
                  onChange={(e) => setInspectionDate(e.target.value)}
                  className="w-full h-9 px-3 text-xs border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">ผลัดเวร / รอบตรวจ</label>
                <select
                  value={shiftLabel}
                  onChange={(e) => setShiftLabel(e.target.value)}
                  className="w-full h-9 px-3 text-xs bg-white border border-slate-300 rounded-lg"
                >
                  {SHIFT_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">เลขไมล์ ณ เวลาตรวจ (กม.)</label>
                <input
                  type="number"
                  min={0}
                  value={mileageStr}
                  onChange={(e) => setMileageStr(e.target.value)}
                  className="w-full h-9 px-3 text-xs font-mono border border-slate-300 rounded-lg tabular-nums"
                />
              </div>
            </div>

            {/* Linked Medical Equipment on Board */}
            {onboardMedItems.length > 0 && (
              <div className="p-3 bg-blue-50/70 border border-blue-200 rounded-lg space-y-1.5">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-blue-950">
                  <Stethoscope className="w-4 h-4 text-blue-800" />
                  ครุภัณฑ์การแพทย์ที่ผูกประจำรถคันนี้ ({onboardMedItems.length} รายการ)
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs">
                  {onboardMedItems.map((m) => (
                    <div key={m.id} className="text-slate-700">
                      <span className="font-mono font-medium text-blue-900">{m.code}</span> · {m.name} (
                      <span
                        className={
                          (m.operationalStatus || 'ใช้งานปกติ') === 'ใช้งานปกติ'
                            ? 'text-emerald-700 font-medium'
                            : 'text-red-700 font-medium'
                        }
                      >
                        {m.operationalStatus || m.condition}
                      </span>
                      )
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* 3 Inspection Groups */}
            <div className="space-y-4">
              {GROUPS_ORDER.map((groupKey) => {
                const meta = INSPECTION_GROUP_LABELS[groupKey];
                const items = checklist.filter((i) => i.group === groupKey);
                return (
                  <div key={groupKey} className="border border-slate-200 rounded-xl overflow-hidden">
                    <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2">
                      <div>
                        <div className="text-xs font-semibold text-slate-900">{meta.title}</div>
                        <div className="text-[11px] text-slate-500">{meta.subtitle}</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => markGroupNormal(groupKey)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-emerald-800 bg-white border border-emerald-200 rounded-md hover:bg-emerald-50 whitespace-nowrap"
                      >
                        <CheckCircle2 className="w-3 h-3" />
                        ปกติทั้งหมวด
                      </button>
                    </div>
                    <div className="divide-y divide-slate-100">
                      {items.map((item) => (
                        <div
                          key={item.no}
                          className="p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                        >
                          <div className="text-xs font-medium text-slate-800">
                            <span className="font-mono text-slate-400 mr-2 tabular-nums">
                              {String(item.no).padStart(2, '0')}.
                            </span>
                            {item.label}
                          </div>
                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            <div className="flex items-center gap-1 p-0.5 bg-slate-100 rounded-md">
                              {(
                                [
                                  ['normal', 'ปกติ'],
                                  ['warning', 'ควรระวัง'],
                                  ['fail', 'ชำรุด'],
                                ] as const
                              ).map(([st, lbl]) => (
                                <button
                                  key={st}
                                  type="button"
                                  onClick={() => updateItem(item.no, 'status', st)}
                                  className={`px-2.5 py-1 text-[11px] font-medium rounded transition-colors ${
                                    item.status === st
                                      ? st === 'normal'
                                        ? 'bg-emerald-700 text-white'
                                        : st === 'warning'
                                          ? 'bg-amber-600 text-white'
                                          : 'bg-red-700 text-white'
                                      : 'text-slate-600 hover:bg-white/60'
                                  }`}
                                >
                                  {lbl}
                                </button>
                              ))}
                            </div>
                            <input
                              type="text"
                              value={item.remark || ''}
                              onChange={(e) => updateItem(item.no, 'remark', e.target.value)}
                              placeholder="หมายเหตุ..."
                              className="h-7 px-2.5 text-xs border border-slate-300 rounded-md w-36"
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Auto-create Repair option if fail/warning */}
            {issueItems.length > 0 && (
              <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg space-y-1.5">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-900">
                  <AlertTriangle className="w-4 h-4 text-amber-700" />
                  พบรายการผิดปกติ / ชำรุด {issueItems.length} รายการ
                </div>
                <label className="flex items-center gap-2 text-xs text-amber-950 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={autoCreateRepair}
                    onChange={(e) => setAutoCreateRepair(e.target.checked)}
                    className="rounded border-amber-400"
                  />
                  เปิดใบแจ้งซ่อมรถออนไลน์อัตโนมัติทันที (ส่งเข้าคิวซ่อมบำรุง)
                </label>
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">บันทึกเพิ่มเติมของเวรปฏิบัติการ</label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full p-2.5 text-xs border border-slate-300 rounded-lg"
                placeholder="รายละเอียดอาการผิดปกติหรือข้อสังเกตเพิ่มเติม..."
              />
            </div>

            <div className="flex items-center justify-between p-3 border border-slate-200 rounded-lg">
              <span className="text-xs text-slate-700">
                {inspectSig
                  ? `ลงนามผู้ตรวจแล้ว (${inspectSig.signerName}) · SHA-256: ${inspectSig.sha256.slice(0, 14)}...`
                  : 'ลงลายเซ็นอิเล็กทรอนิกส์ผู้ตรวจสภาพรถ'}
              </span>
              <button
                type="button"
                onClick={() => setSigOpen(true)}
                className="px-3 py-1.5 text-xs font-medium text-blue-900 bg-blue-50 border border-blue-200 rounded-lg hover:bg-blue-100"
              >
                {inspectSig ? 'เซ็นใหม่' : 'ลงลายมือชื่อผู้ตรวจ'}
              </button>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-sm border border-slate-300 rounded-lg hover:bg-slate-50"
              >
                ยกเลิก
              </button>
              <button
                type="submit"
                disabled={saving || vehicles.length === 0}
                className="px-5 py-2 text-sm font-medium text-white bg-[#0F2744] rounded-lg hover:bg-[#16365C] disabled:opacity-60"
              >
                {saving ? 'กำลังบันทึก...' : 'บันทึกผลตรวจสภาพ 3 หมวด'}
              </button>
            </div>
          </form>
        </div>
      </div>

      <SignaturePadModal
        open={sigOpen}
        title="ลงลายมือชื่อผู้ตรวจสภาพรถ"
        signerName={currentStaff?.fullName || ''}
        signerPosition={currentStaff?.position || ''}
        documentRef={`INSPECT-${inspectionDate}`}
        savedSignatureDataUrl={currentStaff?.signatureDataUrl}
        onClose={() => setSigOpen(false)}
        onConfirm={(sig) => setInspectSig(sig)}
      />
    </>
  );
};

interface FleetQuickRepairModalProps {
  open: boolean;
  initialVehicle: Vehicle | null;
  vehicles: Vehicle[];
  repairs: RepairRequest[];
  currentStaff: StaffMember | null;
  onClose: () => void;
  onCreateRepair: (repair: RepairRequest, markVehicleMaintenance: boolean) => Promise<void>;
}

export const FleetQuickRepairModal: React.FC<FleetQuickRepairModalProps> = ({
  open,
  initialVehicle,
  vehicles,
  repairs,
  currentStaff,
  onClose,
  onCreateRepair,
}) => {
  const [vehicleId, setVehicleId] = useState('');
  const [subCategory, setSubCategory] = useState(VEHICLE_REPAIR_PRESETS[0].subCategory);
  const [issueDescription, setIssueDescription] = useState('');
  const [estimatedCost, setEstimatedCost] = useState('0');
  const [markVehicleMaintenance, setMarkVehicleMaintenance] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    const v = initialVehicle || vehicles[0];
    setVehicleId(v?.id || '');
    setSubCategory(VEHICLE_REPAIR_PRESETS[0].subCategory);
    setIssueDescription('');
    setEstimatedCost('0');
    setMarkVehicleMaintenance(false);
  }, [open, initialVehicle, vehicles]);

  if (!open) return null;

  const selectedVehicle = vehicles.find((v) => v.id === vehicleId) || vehicles[0];

  const handlePresetClick = (preset: (typeof VEHICLE_REPAIR_PRESETS)[number]) => {
    setSubCategory(preset.subCategory);
    setIssueDescription(preset.issueTitle);
    setEstimatedCost(String(preset.defaultCost));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedVehicle) return;
    setSaving(true);
    try {
      const existingNums = repairs.map((r) =>
        r.docNumber.startsWith('ซ่อม-') ? r.docNumber.slice(5) : r.docNumber
      );
      const docNumber = `ซ่อม-${getNextThaiRunningNumber(existingNums)}`;
      const payload: RepairRequest = {
        id: `rep_${Date.now()}`,
        orgId: ORG_ID,
        docNumber,
        category: 'vehicle',
        subCategory: subCategory.trim() || 'แจ้งซ่อมทั่วไป',
        assetName: `${selectedVehicle.callsign} (${selectedVehicle.plateNumber})`,
        locationOrPlate: selectedVehicle.plateNumber,
        issueDescription: issueDescription.trim(),
        estimatedCost: Math.max(0, Number(estimatedCost) || 0),
        status: 'pending',
        reporterName: currentStaff?.fullName || '-',
        repairNotes: selectedVehicle.station ? `จุดจอด: ${selectedVehicle.station}` : undefined,
        createdBy: currentStaff?.id || 'local',
      };
      await onCreateRepair(payload, markVehicleMaintenance);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-xl max-h-[90vh] flex flex-col overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Wrench className="w-5 h-5 text-red-700" />
            <h3 className="font-display text-base font-semibold text-slate-900">
              แจ้งซ่อมยานพาหนะออนไลน์ (ด่วน)
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 overflow-y-auto">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">เลือกรถที่พบปัญหา *</label>
            <select
              required
              value={vehicleId}
              onChange={(e) => setVehicleId(e.target.value)}
              className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-lg"
            >
              {vehicles.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.callsign} · {v.plateNumber} ({v.station})
                </option>
              ))}
            </select>
          </div>

          <div>
            <div className="text-xs font-medium text-slate-700 mb-1.5">เลือกอาการเสียด่วน (Quick Presets)</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              {VEHICLE_REPAIR_PRESETS.map((preset) => (
                <button
                  key={preset.issueTitle}
                  type="button"
                  onClick={() => handlePresetClick(preset)}
                  className="text-left px-3 py-2 text-xs border border-slate-200 rounded-lg hover:border-blue-300 hover:bg-blue-50/50 transition-colors"
                >
                  <div className="font-medium text-slate-900">{preset.issueTitle}</div>
                  <div className="text-[11px] text-slate-500">{preset.subCategory}</div>
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">หมวดงานซ่อม</label>
              <input
                type="text"
                required
                value={subCategory}
                onChange={(e) => setSubCategory(e.target.value)}
                className="w-full h-9 px-3 text-xs border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">ประมาณการค่าซ่อมเบื้องต้น (บาท)</label>
              <input
                type="number"
                min={0}
                value={estimatedCost}
                onChange={(e) => setEstimatedCost(e.target.value)}
                className="w-full h-9 px-3 text-xs font-mono border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">รายละเอียดอาการชำรุด *</label>
            <textarea
              rows={3}
              required
              value={issueDescription}
              onChange={(e) => setIssueDescription(e.target.value)}
              placeholder="ระบุอาการ ลักษณะปัญหา หรือตำแหน่งที่พบ..."
              className="w-full p-2.5 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          <label className="flex items-center gap-2 text-xs text-slate-800 cursor-pointer">
            <input
              type="checkbox"
              checked={markVehicleMaintenance}
              onChange={(e) => setMarkVehicleMaintenance(e.target.checked)}
              className="rounded border-slate-300"
            />
            เปลี่ยนสถานะรถเป็น "ซ่อมบำรุง / งดใช้" ชั่วคราวทันที
          </label>

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm border border-slate-300 rounded-lg"
            >
              ยกเลิก
            </button>
            <button
              type="submit"
              disabled={saving || vehicles.length === 0}
              className="px-5 py-2 text-sm font-medium text-white bg-red-700 rounded-lg hover:bg-red-800 disabled:opacity-60"
            >
              {saving ? 'กำลังส่งแจ้งซ่อม...' : 'ส่งเรื่องแจ้งซ่อมออนไลน์'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
