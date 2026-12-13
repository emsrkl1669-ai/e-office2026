import React, { useMemo, useState } from 'react';
import { Camera, CheckCircle2, Edit3, Plus, Search, Trash2, Wrench, X } from 'lucide-react';
import {
  compressKitchenImageFile,
  KITCHEN_MAINTENANCE_STATUSES,
  KITCHEN_MAINTENANCE_URGENCIES,
} from '../data/kitchenEquipmentData';
import { ORG_ID } from '../data/seedData';
import {
  InventoryItem,
  KitchenMaintenanceRecord,
  KitchenMaintenanceStatus,
  KitchenMaintenanceUrgency,
  StaffMember,
} from '../types/eoffice';
import { formatThaiDate, getNextThaiRunningNumber } from '../utils/leaveCalculator';

interface KitchenMaintenanceTabProps {
  items: InventoryItem[];
  maintenanceLogs: KitchenMaintenanceRecord[];
  currentStaff: StaffMember | null;
  canManage: boolean;
  onSaveMaintenance: (
    record: KitchenMaintenanceRecord,
    isNew: boolean,
    linkedAsset?: InventoryItem
  ) => Promise<void>;
  onDeleteMaintenance: (id: string) => Promise<void>;
}

const STATUS_BADGE: Record<KitchenMaintenanceStatus, string> = {
  รอรับเรื่อง: 'text-amber-700',
  ดำเนินการ: 'text-blue-700',
  ส่งซ่อม: 'text-indigo-700',
  ซ่อมเสร็จ: 'text-emerald-700',
  ปิดงาน: 'text-slate-600',
};

const URGENCY_COLOR: Record<KitchenMaintenanceUrgency, string> = {
  ปกติ: 'text-slate-700',
  เร่งด่วน: 'text-amber-700 font-semibold',
  ฉุกเฉิน: 'text-red-700 font-bold',
};

export const KitchenMaintenanceTab: React.FC<KitchenMaintenanceTabProps> = ({
  items,
  maintenanceLogs,
  currentStaff,
  canManage,
  onSaveMaintenance,
  onDeleteMaintenance,
}) => {
  const [statusFilter, setStatusFilter] = useState<'all' | KitchenMaintenanceStatus>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<KitchenMaintenanceRecord | null>(null);

  const [reportDate, setReportDate] = useState('');
  const [reporterName, setReporterName] = useState('');
  const [reporterPhone, setReporterPhone] = useState('');
  const [selectedAssetId, setSelectedAssetId] = useState('');
  const [assetName, setAssetName] = useState('');
  const [issueDescription, setIssueDescription] = useState('');
  const [photoUrl, setPhotoUrl] = useState('');
  const [urgency, setUrgency] = useState<KitchenMaintenanceUrgency>('ปกติ');
  const [repairCost, setRepairCost] = useState<number>(0);
  const [vendorOrTechnician, setVendorOrTechnician] = useState('');
  const [status, setStatus] = useState<KitchenMaintenanceStatus>('รอรับเรื่อง');
  const [completedDate, setCompletedDate] = useState('');
  const [resolutionNotes, setResolutionNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const openCreate = () => {
    setEditing(null);
    setReportDate(new Date().toISOString().slice(0, 10));
    setReporterName(currentStaff?.fullName || '');
    setReporterPhone(currentStaff?.phone || '');
    setSelectedAssetId('');
    setAssetName('');
    setIssueDescription('');
    setPhotoUrl('');
    setUrgency('ปกติ');
    setRepairCost(0);
    setVendorOrTechnician('');
    setStatus('รอรับเรื่อง');
    setCompletedDate('');
    setResolutionNotes('');
    setError('');
    setModalOpen(true);
  };

  const openEdit = (rec: KitchenMaintenanceRecord) => {
    setEditing(rec);
    setReportDate(rec.reportDate);
    setReporterName(rec.reporterName);
    setReporterPhone(rec.reporterPhone || '');
    setSelectedAssetId(rec.assetId || '');
    setAssetName(rec.assetName);
    setIssueDescription(rec.issueDescription);
    setPhotoUrl(rec.photoUrl || '');
    setUrgency(rec.urgency);
    setRepairCost(Number(rec.repairCost || 0));
    setVendorOrTechnician(rec.vendorOrTechnician || '');
    setStatus(rec.status);
    setCompletedDate(rec.completedDate || '');
    setResolutionNotes(rec.resolutionNotes || '');
    setError('');
    setModalOpen(true);
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressKitchenImageFile(file, 720, 0.65);
      setPhotoUrl(compressed);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ไม่สามารถอัปโหลดรูปภาพได้');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!assetName.trim() || !issueDescription.trim() || !reporterName.trim()) {
      setError('กรุณากรอกรายการอุปกรณ์ อาการเสีย และชื่อผู้แจ้ง');
      return;
    }
    setSaving(true);
    try {
      const linkedAsset = items.find((i) => i.id === selectedAssetId);
      const nextNum = getNextThaiRunningNumber(
        maintenanceLogs.map((m) => (m.docNumber.startsWith('ซค-') ? m.docNumber.slice(3) : m.docNumber))
      );
      const docNumber = editing?.docNumber || `ซค-${nextNum}`;
      const record: KitchenMaintenanceRecord = {
        id: editing?.id || `kmaint_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        orgId: ORG_ID,
        docNumber,
        assetId: linkedAsset?.id || editing?.assetId || undefined,
        assetCode: linkedAsset?.code || editing?.assetCode || undefined,
        assetName: assetName.trim(),
        category: linkedAsset?.category || editing?.category || undefined,
        reportDate: reportDate || new Date().toISOString().slice(0, 10),
        reporterName: reporterName.trim(),
        reporterPhone: reporterPhone.trim() || undefined,
        issueDescription: issueDescription.trim(),
        photoUrl: photoUrl || undefined,
        urgency,
        repairCost: Math.max(0, Number(repairCost) || 0),
        vendorOrTechnician: vendorOrTechnician.trim() || undefined,
        status: editing ? status : 'รอรับเรื่อง',
        completedDate:
          status === 'ซ่อมเสร็จ' || status === 'ปิดงาน'
            ? completedDate || new Date().toISOString().slice(0, 10)
            : completedDate || undefined,
        resolutionNotes: resolutionNotes.trim() || undefined,
        sourceLoanId: editing?.sourceLoanId,
        createdBy: editing?.createdBy || currentStaff?.id || 'local',
        createdAt: editing?.createdAt,
      };
      await onSaveMaintenance(record, !editing, linkedAsset);
      setModalOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ไม่สามารถบันทึกใบแจ้งซ่อมได้');
    } finally {
      setSaving(false);
    }
  };

  const filtered = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return [...maintenanceLogs]
      .sort((a, b) => (b.reportDate || '').localeCompare(a.reportDate || ''))
      .filter((m) => {
        if (statusFilter !== 'all' && m.status !== statusFilter) return false;
        if (!q) return true;
        return (
          m.docNumber.toLowerCase().includes(q) ||
          m.assetName.toLowerCase().includes(q) ||
          (m.assetCode || '').toLowerCase().includes(q) ||
          m.reporterName.toLowerCase().includes(q) ||
          m.issueDescription.toLowerCase().includes(q)
        );
      });
  }, [maintenanceLogs, statusFilter, searchTerm]);

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 flex-1">
          <div className="relative flex-1 min-w-[200px] max-w-xs">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="ค้นหาเลขที่แจ้งซ่อม, อุปกรณ์, ผู้แจ้ง..."
              className="w-full h-9 pl-9 pr-3 border border-slate-300 rounded-lg text-xs"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | KitchenMaintenanceStatus)}
            className="h-9 px-2.5 border border-slate-300 rounded-lg text-xs"
          >
            <option value="all">ทุกสถานะงาน (5 ขั้น)</option>
            {KITCHEN_MAINTENANCE_STATUSES.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#0F2744] rounded-lg hover:bg-[#16365C] whitespace-nowrap shrink-0"
        >
          <Plus className="w-3.5 h-3.5" />
          แจ้งซ่อมอุปกรณ์ครัว (Mobile)
        </button>
      </div>

      {/* Status Counter Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
        {KITCHEN_MAINTENANCE_STATUSES.map((st) => {
          const count = maintenanceLogs.filter((m) => m.status === st).length;
          return (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(statusFilter === st ? 'all' : st)}
              className={`text-left border rounded-xl px-3.5 py-2.5 transition-colors ${
                statusFilter === st
                  ? 'border-[#0F2744] bg-blue-50/50'
                  : 'border-slate-200 bg-white hover:border-slate-300'
              }`}
            >
              <div className="text-[11px] text-slate-500">{st}</div>
              <div className={`font-display text-lg font-bold tabular-nums mt-0.5 ${STATUS_BADGE[st]}`}>
                {count} งาน
              </div>
            </button>
          );
        })}
      </div>

      {/* Maintenance Cards / List */}
      {filtered.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-2">
          <Wrench className="w-8 h-8 text-slate-300 mx-auto" />
          <div className="text-sm font-medium text-slate-700">ยังไม่มีรายการแจ้งซ่อมอุปกรณ์ครัว</div>
          <p className="text-xs text-slate-500">
            กดปุ่ม "แจ้งซ่อมอุปกรณ์ครัว" เพื่อบันทึกอาการเสีย ถ่ายรูปจากมือถือ และติดตามงานซ่อม 5 สถานะ
          </p>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-200 overflow-hidden">
          {filtered.map((m) => (
            <div key={m.id} className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-3 hover:bg-slate-50/70">
              <div className="flex items-start gap-3 min-w-0">
                {m.photoUrl ? (
                  <img
                    src={m.photoUrl}
                    alt={m.assetName}
                    className="w-14 h-14 rounded-lg border border-slate-200 object-cover shrink-0 bg-slate-50"
                  />
                ) : (
                  <div className="w-14 h-14 rounded-lg border border-slate-200 bg-slate-50 flex items-center justify-center shrink-0 text-slate-400">
                    <Wrench className="w-5 h-5" />
                  </div>
                )}
                <div className="min-w-0 space-y-1 text-xs">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono font-bold text-[#0F2744]">{m.docNumber}</span>
                    {m.assetCode && <span className="font-mono text-slate-500">({m.assetCode})</span>}
                    <span className="font-semibold text-slate-900">{m.assetName}</span>
                    <span className={URGENCY_COLOR[m.urgency]}>· ความเร่งด่วน: {m.urgency}</span>
                  </div>
                  <div className="text-slate-700">{m.issueDescription}</div>
                  <div className="text-[11px] text-slate-500 tabular-nums">
                    แจ้งวันที่ {formatThaiDate(m.reportDate)} · ผู้แจ้ง {m.reporterName}
                    {m.reporterPhone ? ` (${m.reporterPhone})` : ''}
                    {m.repairCost > 0 ? ` · ค่าซ่อม ${m.repairCost.toLocaleString('th-TH')} บาท` : ''}
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between md:justify-end gap-3 shrink-0">
                <span className={`text-xs font-semibold whitespace-nowrap ${STATUS_BADGE[m.status]}`}>
                  {m.status}
                </span>
                <div className="flex items-center gap-1.5">
                  {canManage && (
                    <button
                      type="button"
                      onClick={() => openEdit(m)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#0F2744] bg-white border border-slate-300 rounded-lg hover:bg-slate-100 whitespace-nowrap"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      อัปเดตงาน
                    </button>
                  )}
                  {canManage && (
                    <button
                      type="button"
                      onClick={() => onDeleteMaintenance(m.id)}
                      className="p-1.5 text-red-600 hover:bg-red-50 rounded-lg"
                      title="ลบใบแจ้งซ่อม"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Modal Form */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/55 flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-xl max-h-[92vh] flex flex-col overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <h3 className="font-display text-base font-semibold text-slate-900">
                {editing ? `อัปเดตงานซ่อม ${editing.docNumber}` : 'แจ้งซ่อมอุปกรณ์ครัว / โรงทาน'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 space-y-3.5 text-xs">
              {error && (
                <div className="p-2.5 bg-red-50 border border-red-200 rounded-lg text-red-700">
                  {error}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">วันที่แจ้ง</label>
                  <input
                    type="date"
                    required
                    value={reportDate}
                    onChange={(e) => setReportDate(e.target.value)}
                    className="w-full h-9 px-3 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">ความเร่งด่วน</label>
                  <select
                    value={urgency}
                    onChange={(e) => setUrgency(e.target.value as KitchenMaintenanceUrgency)}
                    className="w-full h-9 px-2.5 border border-slate-300 rounded-lg font-medium"
                  >
                    {KITCHEN_MAINTENANCE_URGENCIES.map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">ผู้แจ้งซ่อม *</label>
                  <input
                    type="text"
                    required
                    value={reporterName}
                    onChange={(e) => setReporterName(e.target.value)}
                    className="w-full h-9 px-3 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">เบอร์โทรติดต่อ</label>
                  <input
                    type="text"
                    value={reporterPhone}
                    onChange={(e) => setReporterPhone(e.target.value)}
                    className="w-full h-9 px-3 border border-slate-300 rounded-lg font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">เลือกจากทะเบียนอุปกรณ์</label>
                <select
                  value={selectedAssetId}
                  onChange={(e) => {
                    const id = e.target.value;
                    setSelectedAssetId(id);
                    const found = items.find((i) => i.id === id);
                    if (found) setAssetName(found.name);
                  }}
                  className="w-full h-9 px-2.5 border border-slate-300 rounded-lg"
                >
                  <option value="">-- ระบุเองหรือเลือกจากทะเบียน --</option>
                  {items.map((i) => (
                    <option key={i.id} value={i.id}>
                      {i.code} · {i.name} ({i.location || '-'})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">รายการอุปกรณ์ที่ชำรุด *</label>
                <input
                  type="text"
                  required
                  value={assetName}
                  onChange={(e) => setAssetName(e.target.value)}
                  placeholder="ชื่ออุปกรณ์ครัวที่ต้องการซ่อม"
                  className="w-full h-9 px-3 border border-slate-300 rounded-lg"
                />
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">อาการเสีย / รายละเอียด *</label>
                <textarea
                  required
                  rows={3}
                  value={issueDescription}
                  onChange={(e) => setIssueDescription(e.target.value)}
                  placeholder="อธิบายอาการเสียที่พบ"
                  className="w-full p-2.5 border border-slate-300 rounded-lg"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">รูปภาพประกอบ (จากมือถือ/ไฟล์)</label>
                  <label className="inline-flex items-center gap-1.5 px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg cursor-pointer hover:bg-slate-100">
                    <Camera className="w-3.5 h-3.5" />
                    {photoUrl ? 'เปลี่ยนรูปภาพ' : 'ถ่ายรูป / แนบภาพอาการเสีย'}
                    <input type="file" accept="image/*" onChange={handlePhotoUpload} className="hidden" />
                  </label>
                  {photoUrl && (
                    <img
                      src={photoUrl}
                      alt="อาการเสีย"
                      className="mt-2 h-24 rounded-lg border border-slate-200 object-contain"
                    />
                  )}
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">ค่าซ่อม / ประมาณการ (บาท)</label>
                  <input
                    type="number"
                    min={0}
                    value={repairCost}
                    onChange={(e) => setRepairCost(Number(e.target.value))}
                    className="w-full h-9 px-3 border border-slate-300 rounded-lg font-mono"
                  />
                </div>
              </div>

              {editing && canManage && (
                <div className="border-t border-slate-200 pt-3 grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">สถานะงานซ่อม</label>
                    <select
                      value={status}
                      onChange={(e) => setStatus(e.target.value as KitchenMaintenanceStatus)}
                      className="w-full h-9 px-2.5 border border-slate-300 rounded-lg font-semibold"
                    >
                      {KITCHEN_MAINTENANCE_STATUSES.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">ช่าง / ร้านซ่อม</label>
                    <input
                      type="text"
                      value={vendorOrTechnician}
                      onChange={(e) => setVendorOrTechnician(e.target.value)}
                      className="w-full h-9 px-3 border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block font-medium text-slate-700 mb-1">บันทึกผลการซ่อม / หมายเหตุปิดงาน</label>
                    <input
                      type="text"
                      value={resolutionNotes}
                      onChange={(e) => setResolutionNotes(e.target.value)}
                      className="w-full h-9 px-3 border border-slate-300 rounded-lg"
                    />
                  </div>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 px-5 py-2 text-xs font-medium text-white bg-[#0F2744] rounded-lg hover:bg-[#16365C] disabled:opacity-50"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {saving ? 'กำลังบันทึก...' : 'บันทึกใบแจ้งซ่อม'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
