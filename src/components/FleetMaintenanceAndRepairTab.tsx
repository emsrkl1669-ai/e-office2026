import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Edit3,
  FileSpreadsheet,
  PenTool,
  Plus,
  Printer,
  Trash2,
  Upload,
  Wrench,
  X,
} from 'lucide-react';
import {
  MAINTENANCE_MILEAGE_PRESETS,
  MAINTENANCE_TIME_PRESETS,
  addMonthsIso,
  compressVehicleImageFile,
} from '../data/fleetData';
import { MANAGER_NAME, MANAGER_POSITION, ORG_ID } from '../data/seedData';
import {
  ElectronicSignature,
  RepairRequest,
  RepairStatus,
  StaffMember,
  Vehicle,
  VehicleMaintenanceRecord,
  VehicleMaintenanceType,
} from '../types/eoffice';
import {
  escapeHtml,
  exportToExcel,
  renderOfficialHeaderHtml,
  renderSignatureBlockHtml,
} from '../utils/exportUtils';
import { formatThaiDate } from '../utils/leaveCalculator';
import { SignaturePadModal } from './SignaturePadModal';

interface FleetMaintenanceAndRepairTabProps {
  vehicles: Vehicle[];
  maintenance: VehicleMaintenanceRecord[];
  repairs: RepairRequest[];
  currentStaff: StaffMember | null;
  canManageFleet: boolean;
  canApproveTier2: boolean;
  onOpenQuickRepair: (vehicle?: Vehicle) => void;
  onSaveMaintenance: (
    rec: VehicleMaintenanceRecord,
    isNew: boolean,
    vehicleUpdate?: Partial<Vehicle>
  ) => Promise<void>;
  onDeleteMaintenance: (id: string) => Promise<void>;
  onUpdateRepair: (rep: RepairRequest) => Promise<void>;
  onDeleteRepair: (id: string) => Promise<void>;
  openPrintPreview: (
    title: string,
    fileName: string,
    htmlContent: string,
    orientation?: 'portrait' | 'landscape'
  ) => void;
}

const MAINT_TYPE_LABELS: Record<VehicleMaintenanceType, string> = {
  mileage_pm: 'บำรุงรักษาตามระยะทาง (กม.)',
  time_pm: 'บำรุงรักษาตามระยะเวลา',
  corrective: 'ซ่อมแซม / เปลี่ยนอะไหล่',
  inspection_fix: 'แก้ไขจากการตรวจสภาพรถ',
};

const REPAIR_STATUS_LABELS: Record<RepairStatus, string> = {
  pending: 'รอรับเรื่อง',
  in_progress: 'กำลังดำเนินการ',
  external_repair: 'ส่งซ่อมภายนอก',
  completed: 'เสร็จสิ้น',
  cancelled: 'ยกเลิก',
};

export const FleetMaintenanceAndRepairTab: React.FC<FleetMaintenanceAndRepairTabProps> = ({
  vehicles,
  maintenance,
  repairs,
  currentStaff,
  canManageFleet,
  canApproveTier2,
  onOpenQuickRepair,
  onSaveMaintenance,
  onDeleteMaintenance,
  onUpdateRepair,
  onDeleteRepair,
  openPrintPreview,
}) => {
  const [subTab, setSubTab] = useState<'maintenance' | 'repairs'>('maintenance');
  const [vehicleFilter, setVehicleFilter] = useState('all');

  // Maintenance Modal State
  const [modalOpen, setModalOpen] = useState(false);
  const [editingMaint, setEditingMaint] = useState<VehicleMaintenanceRecord | null>(null);
  const [vehicleId, setVehicleId] = useState('');
  const [maintenanceType, setMaintenanceType] = useState<VehicleMaintenanceType>('mileage_pm');
  const [scheduleCycle, setScheduleCycle] = useState(MAINTENANCE_MILEAGE_PRESETS[0].label);
  const [repairDate, setRepairDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [vendor, setVendor] = useState('');
  const [description, setDescription] = useState('');
  const [cost, setCost] = useState('0');
  const [mileageAtService, setMileageAtService] = useState('');
  const [nextDueMileage, setNextDueMileage] = useState('');
  const [nextDueDate, setNextDueDate] = useState('');
  const [status, setStatus] = useState<VehicleMaintenanceRecord['status']>('completed');
  const [receiptRef, setReceiptRef] = useState('');
  const [receiptImageUrl, setReceiptImageUrl] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  // Approvals & Repair Update Modals
  const [approveMaintTarget, setApproveMaintTarget] = useState<VehicleMaintenanceRecord | null>(null);
  const [approveRepairTarget, setApproveRepairTarget] = useState<RepairRequest | null>(null);
  const [editingRepair, setEditingRepair] = useState<RepairRequest | null>(null);
  const [repStatus, setRepStatus] = useState<RepairStatus>('pending');
  const [repCost, setRepCost] = useState('0');
  const [repNotes, setRepNotes] = useState('');

  const vehicleRepairs = useMemo(
    () =>
      repairs
        .filter((r) => r.category === 'vehicle')
        .filter((r) => {
          if (vehicleFilter === 'all') return true;
          const v = vehicles.find((item) => item.id === vehicleFilter);
          return v ? r.locationOrPlate === v.plateNumber || r.assetName.includes(v.callsign) : true;
        })
        .sort((a, b) => b.docNumber.localeCompare(a.docNumber)),
    [repairs, vehicleFilter, vehicles]
  );

  const filteredMaint = useMemo(
    () =>
      maintenance
        .filter((m) => vehicleFilter === 'all' || m.vehicleId === vehicleFilter)
        .sort((a, b) => b.repairDate.localeCompare(a.repairDate)),
    [maintenance, vehicleFilter]
  );

  const openCreateMaint = () => {
    const defaultVeh =
      (vehicleFilter !== 'all' ? vehicles.find((v) => v.id === vehicleFilter) : vehicles[0]) ||
      vehicles[0];
    const baseKm = defaultVeh?.mileage || 0;
    const today = new Date().toISOString().slice(0, 10);
    setEditingMaint(null);
    setVehicleId(defaultVeh?.id || '');
    setMaintenanceType('mileage_pm');
    setScheduleCycle(MAINTENANCE_MILEAGE_PRESETS[0].label);
    setRepairDate(today);
    setVendor('');
    setDescription(MAINTENANCE_MILEAGE_PRESETS[0].label);
    setCost('0');
    setMileageAtService(String(baseKm));
    setNextDueMileage(String(baseKm + 10000));
    setNextDueDate(addMonthsIso(today, 6));
    setStatus('completed');
    setReceiptRef('');
    setReceiptImageUrl('');
    setNotes('');
    setModalOpen(true);
  };

  const openEditMaint = (rec: VehicleMaintenanceRecord) => {
    setEditingMaint(rec);
    setVehicleId(rec.vehicleId);
    setMaintenanceType(rec.maintenanceType);
    setScheduleCycle(rec.scheduleCycle || '');
    setRepairDate(rec.repairDate);
    setVendor(rec.vendor);
    setDescription(rec.description);
    setCost(String(rec.cost));
    setMileageAtService(rec.mileageAtService !== undefined ? String(rec.mileageAtService) : '');
    setNextDueMileage(rec.nextDueMileage !== undefined ? String(rec.nextDueMileage) : '');
    setNextDueDate(rec.nextDueDate || '');
    setStatus(rec.status);
    setReceiptRef(rec.receiptRef || '');
    setReceiptImageUrl(rec.receiptImageUrl || '');
    setNotes(rec.notes || '');
    setModalOpen(true);
  };

  const applyMileagePreset = (label: string, intervalKm: number) => {
    const veh = vehicles.find((v) => v.id === vehicleId);
    const curKm = Number(mileageAtService) || veh?.mileage || 0;
    setMaintenanceType('mileage_pm');
    setScheduleCycle(label);
    setDescription(label);
    setNextDueMileage(String(curKm + intervalKm));
  };

  const applyTimePreset = (label: string, months: number) => {
    setMaintenanceType('time_pm');
    setScheduleCycle(label);
    setDescription(label);
    setNextDueDate(addMonthsIso(repairDate || new Date().toISOString().slice(0, 10), months));
  };

  const handleReceiptUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressVehicleImageFile(file, 720, 0.65);
      setReceiptImageUrl(compressed);
    } catch {
      // Ignore upload parse errors
    }
  };

  const handleSaveMaintSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetVeh = vehicles.find((v) => v.id === vehicleId);
    if (!targetVeh) return;
    setSaving(true);
    try {
      const parsedKm = mileageAtService.trim() ? Number(mileageAtService) : undefined;
      const parsedNextKm = nextDueMileage.trim() ? Number(nextDueMileage) : undefined;

      const record: VehicleMaintenanceRecord = {
        id: editingMaint ? editingMaint.id : `maint_${Date.now()}`,
        orgId: ORG_ID,
        vehicleId: targetVeh.id,
        callsign: targetVeh.callsign,
        plateNumber: targetVeh.plateNumber,
        maintenanceType,
        scheduleCycle: scheduleCycle.trim() || undefined,
        repairDate,
        vendor: vendor.trim(),
        description: description.trim(),
        cost: Math.max(0, Number(cost) || 0),
        mileageAtService: parsedKm !== undefined && !Number.isNaN(parsedKm) ? parsedKm : undefined,
        nextDueDate: nextDueDate || undefined,
        nextDueMileage:
          parsedNextKm !== undefined && !Number.isNaN(parsedNextKm) ? parsedNextKm : undefined,
        status,
        receiptRef: receiptRef.trim() || undefined,
        receiptImageUrl: receiptImageUrl || undefined,
        notes: notes.trim() || undefined,
        approverSignature: editingMaint?.approverSignature,
        createdBy: editingMaint?.createdBy || currentStaff?.id || 'local',
        createdAt: editingMaint?.createdAt,
      };

      const vehicleUpdate: Partial<Vehicle> = {};
      if (parsedKm !== undefined && parsedKm > (targetVeh.mileage || 0)) {
        vehicleUpdate.mileage = parsedKm;
      }
      if (parsedNextKm !== undefined && parsedNextKm > 0) {
        vehicleUpdate.nextPmMileage = parsedNextKm;
      }
      if (nextDueDate) {
        vehicleUpdate.nextPmDate = nextDueDate;
      }

      await onSaveMaintenance(
        record,
        !editingMaint,
        Object.keys(vehicleUpdate).length > 0 ? vehicleUpdate : undefined
      );
      setModalOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const handleApproveMaint = async (rec: VehicleMaintenanceRecord, sig: ElectronicSignature) => {
    await onSaveMaintenance({ ...rec, approverSignature: sig }, false);
  };

  const handlePrintMaint = (rec: VehicleMaintenanceRecord) => {
    const html = `
      ${renderOfficialHeaderHtml('บันทึกการบำรุงรักษา / ซ่อมบำรุงยานพาหนะ', rec.receiptRef || rec.callsign)}
      <table style="width:100%;border-collapse:collapse;font-size:14px;margin-top:12px;">
        <tr>
          <td style="width:190px;padding:8px 10px;border:1px solid #cbd5e1;background:#f8fafc;font-weight:600;">ยานพาหนะ / ทะเบียน</td>
          <td style="padding:8px 10px;border:1px solid #cbd5e1;">${escapeHtml(rec.callsign)} (${escapeHtml(rec.plateNumber)})</td>
        </tr>
        <tr>
          <td style="padding:8px 10px;border:1px solid #cbd5e1;background:#f8fafc;font-weight:600;">ประเภทการบำรุงรักษา</td>
          <td style="padding:8px 10px;border:1px solid #cbd5e1;">${escapeHtml(MAINT_TYPE_LABELS[rec.maintenanceType])} ${rec.scheduleCycle ? `(${escapeHtml(rec.scheduleCycle)})` : ''}</td>
        </tr>
        <tr>
          <td style="padding:8px 10px;border:1px solid #cbd5e1;background:#f8fafc;font-weight:600;">วันที่ดำเนินการ</td>
          <td style="padding:8px 10px;border:1px solid #cbd5e1;">${escapeHtml(formatThaiDate(rec.repairDate))}</td>
        </tr>
        <tr>
          <td style="padding:8px 10px;border:1px solid #cbd5e1;background:#f8fafc;font-weight:600;">อู่ซ่อม / ศูนย์บริการ</td>
          <td style="padding:8px 10px;border:1px solid #cbd5e1;">${escapeHtml(rec.vendor)}</td>
        </tr>
        <tr>
          <td style="padding:8px 10px;border:1px solid #cbd5e1;background:#f8fafc;font-weight:600;">รายการซ่อมบำรุง / เปลี่ยนอะไหล่</td>
          <td style="padding:8px 10px;border:1px solid #cbd5e1;">${escapeHtml(rec.description)}</td>
        </tr>
        <tr>
          <td style="padding:8px 10px;border:1px solid #cbd5e1;background:#f8fafc;font-weight:600;">ค่าใช้จ่ายรวม</td>
          <td style="padding:8px 10px;border:1px solid #cbd5e1;font-family:monospace;font-weight:700;">${rec.cost.toLocaleString('th-TH')} บาท</td>
        </tr>
        <tr>
          <td style="padding:8px 10px;border:1px solid #cbd5e1;background:#f8fafc;font-weight:600;">เลขไมล์ / กำหนดรอบถัดไป</td>
          <td style="padding:8px 10px;border:1px solid #cbd5e1;">ไมล์ ณ วันที่ซ่อม: ${rec.mileageAtService?.toLocaleString('th-TH') || '-'} กม. · รอบถัดไป: ${rec.nextDueMileage?.toLocaleString('th-TH') || '-'} กม. / ${rec.nextDueDate ? formatThaiDate(rec.nextDueDate) : '-'}</td>
        </tr>
      </table>
      <div style="margin-top:24px;display:grid;grid-template-columns:1fr 1fr;gap:20px;">
        ${renderSignatureBlockHtml('ผู้บันทึก / ผู้ควบคุมยานพาหนะ', undefined, currentStaff?.fullName)}
        ${renderSignatureBlockHtml('ผู้อนุมัติค่าใช้จ่าย', rec.approverSignature, MANAGER_NAME, MANAGER_POSITION)}
      </div>
    `;
    openPrintPreview(`ประวัติซ่อมบำรุง ${rec.callsign}`, `maint_${rec.callsign}`, html);
  };

  const handleSaveRepairEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingRepair) return;
    await onUpdateRepair({
      ...editingRepair,
      status: repStatus,
      estimatedCost: Math.max(0, Number(repCost) || 0),
      repairNotes: repNotes.trim() || undefined,
    });
    setEditingRepair(null);
  };

  return (
    <div className="space-y-4">
      {/* Sub-navigation + Filter */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg w-fit">
          <button
            type="button"
            onClick={() => setSubTab('maintenance')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
              subTab === 'maintenance' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            ประวัติ & รอบบำรุงรักษา ({filteredMaint.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('repairs')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
              subTab === 'repairs' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            แจ้งซ่อมรถออนไลน์ ({vehicleRepairs.length})
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={vehicleFilter}
            onChange={(e) => setVehicleFilter(e.target.value)}
            className="h-9 px-3 text-xs bg-white border border-slate-300 rounded-lg"
          >
            <option value="all">ทุกคันในกองรถ</option>
            {vehicles.map((v) => (
              <option key={v.id} value={v.id}>
                {v.callsign} · {v.plateNumber}
              </option>
            ))}
          </select>

          {subTab === 'maintenance' ? (
            <>
              <button
                type="button"
                onClick={() =>
                  exportToExcel(
                    filteredMaint.map((m) => ({
                      วันที่ซ่อม: formatThaiDate(m.repairDate),
                      นามเรียกขาน: m.callsign,
                      ทะเบียน: m.plateNumber,
                      ประเภท: MAINT_TYPE_LABELS[m.maintenanceType],
                      รอบบำรุงรักษา: m.scheduleCycle || '-',
                      รายละเอียด: m.description,
                      ศูนย์บริการอู่: m.vendor,
                      ค่าใช้จ่ายบาท: m.cost,
                      เลขไมล์: m.mileageAtService || 0,
                      สถานะ: m.status,
                    })),
                    'ประวัติบำรุงรักษารถ',
                    `fleet-maintenance-${new Date().toISOString().slice(0, 10)}`
                  )
                }
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100 whitespace-nowrap"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                Excel
              </button>
              {canManageFleet && (
                <button
                  type="button"
                  onClick={openCreateMaint}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#0F2744] rounded-lg hover:bg-[#16365C] whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  บันทึกบำรุงรักษา / PM
                </button>
              )}
            </>
          ) : (
            <button
              type="button"
              onClick={() => onOpenQuickRepair()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-red-700 rounded-lg hover:bg-red-800 whitespace-nowrap"
            >
              <Wrench className="w-3.5 h-3.5" />
              แจ้งซ่อมรถด่วน
            </button>
          )}
        </div>
      </div>

      {subTab === 'maintenance' ? (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4">วันที่</th>
                  <th className="py-3 px-4">รถ / ทะเบียน</th>
                  <th className="py-3 px-4">รายการซ่อมบำรุง / อู่ซ่อม</th>
                  <th className="py-3 px-4 text-right">ค่าใช้จ่าย</th>
                  <th className="py-3 px-4">รอบถัดไป</th>
                  <th className="py-3 px-4">สถานะ / อนุมัติ</th>
                  <th className="py-3 px-4 text-right">จัดการ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs text-slate-800">
                {filteredMaint.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-10 text-center text-slate-500">
                      ยังไม่มีประวัติการซ่อมบำรุงตามระยะทาง/ระยะเวลา
                    </td>
                  </tr>
                ) : (
                  filteredMaint.map((m) => (
                    <tr key={m.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4 tabular-nums whitespace-nowrap">
                        {formatThaiDate(m.repairDate)}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900">{m.callsign}</div>
                        <div className="text-slate-500">{m.plateNumber}</div>
                      </td>
                      <td className="py-3 px-4 max-w-xs">
                        <div className="font-medium text-slate-900">{m.description}</div>
                        <div className="text-slate-500">
                          {MAINT_TYPE_LABELS[m.maintenanceType]} · อู่/ศูนย์: {m.vendor}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-semibold tabular-nums whitespace-nowrap">
                        {m.cost.toLocaleString('th-TH')} ฿
                      </td>
                      <td className="py-3 px-4 tabular-nums">
                        {m.nextDueMileage ? (
                          <div>{m.nextDueMileage.toLocaleString('th-TH')} กม.</div>
                        ) : null}
                        {m.nextDueDate ? (
                          <div className="text-slate-500">{formatThaiDate(m.nextDueDate)}</div>
                        ) : null}
                        {!m.nextDueMileage && !m.nextDueDate && '-'}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span
                          className={`font-medium ${
                            m.status === 'completed'
                              ? 'text-emerald-700'
                              : m.status === 'in_progress'
                                ? 'text-blue-800'
                                : 'text-amber-700'
                          }`}
                        >
                          {m.status === 'completed'
                            ? 'เสร็จสิ้น'
                            : m.status === 'in_progress'
                              ? 'กำลังดำเนินการ'
                              : 'นัดหมายแล้ว'}
                        </span>
                        {m.approverSignature && (
                          <div className="inline-flex items-center gap-1 text-[11px] text-blue-800 ml-2">
                            <CheckCircle2 className="w-3 h-3" />
                            อนุมัติแล้ว
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          {canApproveTier2 && !m.approverSignature && (
                            <button
                              type="button"
                              onClick={() => setApproveMaintTarget(m)}
                              className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-blue-900 bg-blue-50 border border-blue-200 rounded-md hover:bg-blue-100"
                            >
                              <PenTool className="w-3 h-3" />
                              อนุมัติ
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handlePrintMaint(m)}
                            className="p-1.5 text-slate-600 hover:bg-slate-100 rounded-md"
                            title="พิมพ์ใบซ่อมบำรุง"
                          >
                            <Printer className="w-3.5 h-3.5" />
                          </button>
                          {canManageFleet && (
                            <button
                              type="button"
                              onClick={() => openEditMaint(m)}
                              className="p-1.5 text-slate-600 hover:text-blue-900 hover:bg-slate-100 rounded-md"
                              title="แก้ไข"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {canManageFleet && (
                            <button
                              type="button"
                              onClick={() => void onDeleteMaintenance(m.id)}
                              className="p-1.5 text-slate-500 hover:text-red-700 hover:bg-red-50 rounded-md"
                              title="ลบ"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4">เลขที่แจ้งซ่อม</th>
                  <th className="py-3 px-4">ยานพาหนะ / ประเภทย่อย</th>
                  <th className="py-3 px-4">อาการชำรุด / ผู้แจ้ง</th>
                  <th className="py-3 px-4 text-right">ประมาณราคา</th>
                  <th className="py-3 px-4">สถานะ 4 ขั้น</th>
                  <th className="py-3 px-4 text-right">จัดการ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs text-slate-800">
                {vehicleRepairs.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-slate-500">
                      ไม่มีรายการแจ้งซ่อมยานพาหนะในขณะนี้
                    </td>
                  </tr>
                ) : (
                  vehicleRepairs.map((rep) => (
                    <tr key={rep.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4 font-mono font-semibold text-blue-900 whitespace-nowrap">
                        {rep.docNumber}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900">{rep.assetName}</div>
                        <div className="text-slate-500">{rep.subCategory}</div>
                      </td>
                      <td className="py-3 px-4 max-w-sm">
                        <div className="text-slate-900">{rep.issueDescription}</div>
                        <div className="text-slate-500 mt-0.5">
                          แจ้งโดย: {rep.reporterName} · {formatThaiDate(rep.createdAt)}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums">
                        {rep.estimatedCost.toLocaleString('th-TH')} ฿
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span
                          className={`font-semibold ${
                            rep.status === 'completed'
                              ? 'text-emerald-700'
                              : rep.status === 'external_repair'
                                ? 'text-purple-800'
                                : rep.status === 'in_progress'
                                  ? 'text-blue-800'
                                  : rep.status === 'cancelled'
                                    ? 'text-slate-400'
                                    : 'text-amber-700'
                          }`}
                        >
                          {REPAIR_STATUS_LABELS[rep.status]}
                        </span>
                        {rep.approverSignature && (
                          <div className="inline-flex items-center gap-1 text-[11px] text-blue-800 ml-2">
                            <CheckCircle2 className="w-3 h-3" />
                            ผจก.อนุมัติ
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          {canApproveTier2 && !rep.approverSignature && (
                            <button
                              type="button"
                              onClick={() => setApproveRepairTarget(rep)}
                              className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-blue-900 bg-blue-50 border border-blue-200 rounded-md hover:bg-blue-100"
                            >
                              <PenTool className="w-3 h-3" />
                              เซ็นอนุมัติ
                            </button>
                          )}
                          {canManageFleet && (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingRepair(rep);
                                setRepStatus(rep.status);
                                setRepCost(String(rep.estimatedCost));
                                setRepNotes(rep.repairNotes || '');
                              }}
                              className="px-2.5 py-1 text-[11px] font-medium text-slate-700 border border-slate-200 rounded-md hover:bg-slate-100"
                            >
                              อัปเดตสถานะ
                            </button>
                          )}
                          {currentStaff?.role === 'Admin' && (
                            <button
                              type="button"
                              onClick={() => void onDeleteRepair(rep.id)}
                              className="p-1.5 text-slate-500 hover:text-red-700 hover:bg-red-50 rounded-md"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Maintenance Form Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-2xl max-h-[92vh] flex flex-col overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="font-display text-base font-semibold text-slate-900">
                {editingMaint ? 'แก้ไขประวัติบำรุงรักษารถ' : 'บันทึกการบำรุงรักษาและตั้งรอบ PM'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveMaintSubmit} className="p-5 space-y-4 overflow-y-auto">
              {/* Quick Presets */}
              <div className="space-y-2">
                <div className="text-xs font-medium text-slate-700">เลือกแผนบำรุงรักษาสำเร็จรูป (ตามระยะทาง / ตามเวลา)</div>
                <div className="flex flex-wrap gap-1.5">
                  {MAINTENANCE_MILEAGE_PRESETS.map((p) => (
                    <button
                      key={p.label}
                      type="button"
                      onClick={() => applyMileagePreset(p.label, p.intervalKm)}
                      className="px-2.5 py-1 text-[11px] bg-slate-100 hover:bg-blue-50 text-slate-800 border border-slate-200 rounded-md"
                    >
                      {p.label} (+{p.intervalKm.toLocaleString('th-TH')} กม.)
                    </button>
                  ))}
                  {MAINTENANCE_TIME_PRESETS.map((p) => (
                    <button
                      key={p.label}
                      type="button"
                      onClick={() => applyTimePreset(p.label, p.months)}
                      className="px-2.5 py-1 text-[11px] bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 rounded-md"
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">ยานพาหนะ *</label>
                  <select
                    required
                    value={vehicleId}
                    onChange={(e) => {
                      setVehicleId(e.target.value);
                      const v = vehicles.find((item) => item.id === e.target.value);
                      if (v?.mileage !== undefined) setMileageAtService(String(v.mileage));
                    }}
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
                  <label className="block text-xs font-medium text-slate-700 mb-1">ประเภทบำรุงรักษา</label>
                  <select
                    value={maintenanceType}
                    onChange={(e) => setMaintenanceType(e.target.value as VehicleMaintenanceType)}
                    className="w-full h-9 px-3 text-xs bg-white border border-slate-300 rounded-lg"
                  >
                    {(Object.keys(MAINT_TYPE_LABELS) as VehicleMaintenanceType[]).map((k) => (
                      <option key={k} value={k}>
                        {MAINT_TYPE_LABELS[k]}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">วันที่ดำเนินการ *</label>
                  <input
                    type="date"
                    required
                    value={repairDate}
                    onChange={(e) => setRepairDate(e.target.value)}
                    className="w-full h-9 px-3 text-xs border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">อู่ซ่อม / ศูนย์บริการ *</label>
                  <input
                    type="text"
                    required
                    value={vendor}
                    onChange={(e) => setVendor(e.target.value)}
                    placeholder="เช่น ศูนย์บริการโตโยต้าสมุทรปราการ"
                    className="w-full h-9 px-3 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">ค่าใช้จ่าย (บาท) *</label>
                  <input
                    type="number"
                    min={0}
                    required
                    value={cost}
                    onChange={(e) => setCost(e.target.value)}
                    className="w-full h-9 px-3 text-sm font-mono border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">รายละเอียดรายการซ่อมบำรุง *</label>
                <textarea
                  rows={2}
                  required
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full p-2.5 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">ไมล์ขณะซ่อม (กม.)</label>
                  <input
                    type="number"
                    min={0}
                    value={mileageAtService}
                    onChange={(e) => setMileageAtService(e.target.value)}
                    className="w-full h-9 px-2.5 text-xs font-mono border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">รอบถัดไป (กม.)</label>
                  <input
                    type="number"
                    min={0}
                    value={nextDueMileage}
                    onChange={(e) => setNextDueMileage(e.target.value)}
                    className="w-full h-9 px-2.5 text-xs font-mono border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">รอบถัดไป (วันที่)</label>
                  <input
                    type="date"
                    value={nextDueDate}
                    onChange={(e) => setNextDueDate(e.target.value)}
                    className="w-full h-9 px-2.5 text-xs border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">สถานะ</label>
                  <select
                    value={status}
                    onChange={(e) =>
                      setStatus(e.target.value as VehicleMaintenanceRecord['status'])
                    }
                    className="w-full h-9 px-2.5 text-xs bg-white border border-slate-300 rounded-lg"
                  >
                    <option value="scheduled">นัดหมายแล้ว</option>
                    <option value="in_progress">กำลังซ่อม</option>
                    <option value="completed">เสร็จสิ้น</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">เลขที่ใบเสร็จ / เอกสารอ้างอิง</label>
                  <input
                    type="text"
                    value={receiptRef}
                    onChange={(e) => setReceiptRef(e.target.value)}
                    className="w-full h-9 px-3 text-xs border border-slate-300 rounded-lg"
                  />
                </div>
                <div className="flex items-center gap-2">
                  <label className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-blue-900 bg-blue-50 border border-blue-200 rounded-lg cursor-pointer hover:bg-blue-100">
                    <Upload className="w-3.5 h-3.5" />
                    แนบรูปใบเสร็จ
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleReceiptUpload}
                      className="hidden"
                    />
                  </label>
                  {receiptImageUrl && (
                    <span className="text-xs text-emerald-700">แนบไฟล์ใบเสร็จแล้ว</span>
                  )}
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 text-sm border border-slate-300 rounded-lg"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 text-sm font-medium text-white bg-[#0F2744] rounded-lg hover:bg-[#16365C]"
                >
                  {saving ? 'กำลังบันทึก...' : 'บันทึกประวัติบำรุงรักษา'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Repair Status Update Modal */}
      {editingRepair && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveRepairEdit}
            className="bg-white border border-slate-200 rounded-xl w-full max-w-md p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-semibold text-slate-900">
                อัปเดตสถานะงานซ่อม {editingRepair.docNumber}
              </h3>
              <button
                type="button"
                onClick={() => setEditingRepair(null)}
                className="p-1 text-slate-500 hover:bg-slate-100 rounded"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">สถานะงานซ่อม</label>
              <select
                value={repStatus}
                onChange={(e) => setRepStatus(e.target.value as RepairStatus)}
                className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-lg"
              >
                <option value="pending">รอรับเรื่อง</option>
                <option value="in_progress">กำลังดำเนินการ</option>
                <option value="external_repair">ส่งซ่อมภายนอก</option>
                <option value="completed">เสร็จสิ้น</option>
                <option value="cancelled">ยกเลิก</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">ค่าใช้จ่ายจริง / ประมาณการ (บาท)</label>
              <input
                type="number"
                min={0}
                value={repCost}
                onChange={(e) => setRepCost(e.target.value)}
                className="w-full h-10 px-3 text-sm font-mono border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">บันทึกการซ่อม / ชื่ออู่</label>
              <textarea
                rows={2}
                value={repNotes}
                onChange={(e) => setRepNotes(e.target.value)}
                className="w-full p-2.5 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingRepair(null)}
                className="px-4 py-2 text-xs border border-slate-300 rounded-lg"
              >
                ยกเลิก
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-medium text-white bg-[#0F2744] rounded-lg"
              >
                บันทึกสถานะ
              </button>
            </div>
          </form>
        </div>
      )}

      <SignaturePadModal
        open={Boolean(approveMaintTarget)}
        title="ลงนามอนุมัติการซ่อมบำรุงรถ (ผู้จัดการมูลนิธิฯ)"
        signerName={currentStaff?.role === 'Manager' ? currentStaff.fullName : MANAGER_NAME}
        signerPosition={currentStaff?.role === 'Manager' ? currentStaff.position : MANAGER_POSITION}
        documentRef={approveMaintTarget?.callsign || 'MAINT'}
        savedSignatureDataUrl={currentStaff?.signatureDataUrl}
        onClose={() => setApproveMaintTarget(null)}
        onConfirm={(sig) => {
          if (approveMaintTarget) void handleApproveMaint(approveMaintTarget, sig);
        }}
      />

      <SignaturePadModal
        open={Boolean(approveRepairTarget)}
        title="ลงนามอนุมัติใบแจ้งซ่อมรถ (ผู้จัดการมูลนิธิฯ)"
        signerName={currentStaff?.role === 'Manager' ? currentStaff.fullName : MANAGER_NAME}
        signerPosition={currentStaff?.role === 'Manager' ? currentStaff.position : MANAGER_POSITION}
        documentRef={approveRepairTarget?.docNumber || 'REPAIR'}
        savedSignatureDataUrl={currentStaff?.signatureDataUrl}
        onClose={() => setApproveRepairTarget(null)}
        onConfirm={(sig) => {
          if (approveRepairTarget) {
            void onUpdateRepair({ ...approveRepairTarget, approverSignature: sig });
          }
        }}
      />
    </div>
  );
};
