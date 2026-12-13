import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  ClipboardCheck,
  PenTool,
  Plus,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import {
  compressKitchenImageFile,
  createDefaultChecklist,
  KITCHEN_LOAN_STATUS_META,
  KITCHEN_POST_RETURN_LABELS,
  KITCHEN_PRE_BORROW_LABELS,
  normalizeKitchenStatus,
} from '../data/kitchenEquipmentData';
import { MANAGER_NAME, MANAGER_POSITION, ORG_ID } from '../data/seedData';
import {
  ElectronicSignature,
  EquipmentLoan,
  InventoryItem,
  LoanChecklistEntry,
  LoanLineItem,
  LoanReturnCondition,
  StaffMember,
} from '../types/eoffice';
import { formatThaiDate } from '../utils/leaveCalculator';
import { SignaturePadModal } from './SignaturePadModal';

/* -------------------------------------------------------------------------- */
/* 1. Create Kitchen Borrow Request Modal                                     */
/* -------------------------------------------------------------------------- */

interface KitchenBorrowCreateModalProps {
  open: boolean;
  items: InventoryItem[];
  staff: StaffMember[];
  currentStaff: StaffMember | null;
  initialAsset?: InventoryItem | null;
  canDirectIssue: boolean;
  onClose: () => void;
  onSubmitLoan: (payload: {
    borrowerName: string;
    borrowerPosition: string;
    borrowerDepartment: string;
    borrowerPhone: string;
    purpose: string;
    borrowDate: string;
    dueDate: string;
    items: LoanLineItem[];
    borrowerSignature?: ElectronicSignature;
    directIssue: boolean;
    preBorrowCheckItems?: LoanChecklistEntry[];
    preBorrowPhotoUrl?: string;
    preBorrowNotes?: string;
  }) => Promise<void>;
}

export const KitchenBorrowCreateModal: React.FC<KitchenBorrowCreateModalProps> = ({
  open,
  items,
  staff,
  currentStaff,
  initialAsset,
  canDirectIssue,
  onClose,
  onSubmitLoan,
}) => {
  const [borrowerName, setBorrowerName] = useState('');
  const [borrowerPosition, setBorrowerPosition] = useState('');
  const [borrowerDepartment, setBorrowerDepartment] = useState('');
  const [borrowerPhone, setBorrowerPhone] = useState('');
  const [purpose, setPurpose] = useState('');
  const [borrowDate, setBorrowDate] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [lines, setLines] = useState<LoanLineItem[]>([]);
  const [borrowerSig, setBorrowerSig] = useState<ElectronicSignature | undefined>(undefined);
  const [sigOpen, setSigOpen] = useState(false);

  // Optional direct-issue pre-borrow check
  const [directIssue, setDirectIssue] = useState(false);
  const [preCheckItems, setPreCheckItems] = useState<LoanChecklistEntry[]>([]);
  const [prePhotoUrl, setPrePhotoUrl] = useState('');
  const [preNotes, setPreNotes] = useState('');

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    const today = new Date().toISOString().slice(0, 10);
    const nextDue = new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10);
    setBorrowerName(currentStaff?.fullName || '');
    setBorrowerPosition(currentStaff?.position || '');
    setBorrowerDepartment(currentStaff?.department || 'ฝ่ายโรงทานและสวัสดิการ');
    setBorrowerPhone(currentStaff?.phone || '');
    setPurpose('');
    setBorrowDate(today);
    setDueDate(nextDue);
    setBorrowerSig(undefined);
    setDirectIssue(false);
    setPreCheckItems(createDefaultChecklist(KITCHEN_PRE_BORROW_LABELS, true));
    setPrePhotoUrl('');
    setPreNotes('');
    setError('');
    if (initialAsset && initialAsset.availableStock > 0) {
      setLines([
        {
          itemId: initialAsset.id,
          itemCode: initialAsset.code,
          itemName: initialAsset.name,
          unit: initialAsset.unit,
          quantity: 1,
        },
      ]);
    } else {
      setLines([]);
    }
  }, [open, currentStaff, initialAsset]);

  if (!open) return null;

  const availableItems = items.filter(
    (i) =>
      i.availableStock > 0 &&
      (normalizeKitchenStatus(i) === 'พร้อมใช้งาน' || normalizeKitchenStatus(i) === 'ถูกยืม')
  );

  const handleAddLine = (itemId: string) => {
    const asset = items.find((i) => i.id === itemId);
    if (!asset) return;
    if (lines.some((l) => l.itemId === asset.id)) return;
    setLines((prev) => [
      ...prev,
      {
        itemId: asset.id,
        itemCode: asset.code,
        itemName: asset.name,
        unit: asset.unit,
        quantity: 1,
      },
    ]);
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressKitchenImageFile(file, 720, 0.65);
      setPrePhotoUrl(compressed);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ไม่สามารถอัปโหลดรูปภาพได้');
    }
  };

  const handleStaffAutocomplete = (nameVal: string) => {
    setBorrowerName(nameVal);
    const matched = staff.find((s) => s.fullName === nameVal);
    if (matched) {
      setBorrowerPosition(matched.position || '');
      setBorrowerDepartment(matched.department || '');
      setBorrowerPhone(matched.phone || '');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!borrowerName.trim() || !purpose.trim() || !borrowDate || !dueDate) {
      setError('กรุณากรอกข้อมูลผู้ยืม วัตถุประสงค์ วันที่ยืม และกำหนดคืนให้ครบถ้วน');
      return;
    }
    if (lines.length === 0) {
      setError('กรุณาเลือกอุปกรณ์ครัวที่ต้องการยืมอย่างน้อย 1 รายการ');
      return;
    }
    for (const line of lines) {
      const asset = items.find((i) => i.id === line.itemId);
      if (!asset || line.quantity <= 0 || line.quantity > asset.availableStock) {
        setError(`จำนวนของ "${line.itemName}" เกินกว่ายอดคงเหลือพร้อมยืม`);
        return;
      }
    }

    setSaving(true);
    try {
      await onSubmitLoan({
        borrowerName: borrowerName.trim(),
        borrowerPosition: borrowerPosition.trim(),
        borrowerDepartment: borrowerDepartment.trim(),
        borrowerPhone: borrowerPhone.trim(),
        purpose: purpose.trim(),
        borrowDate,
        dueDate,
        items: lines,
        borrowerSignature: borrowerSig,
        directIssue,
        preBorrowCheckItems: directIssue ? preCheckItems : undefined,
        preBorrowPhotoUrl: directIssue ? prePhotoUrl || undefined : undefined,
        preBorrowNotes: directIssue ? preNotes.trim() || undefined : undefined,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ไม่สามารถบันทึกใบยืมได้');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/55 flex items-center justify-center p-3 sm:p-4">
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-3xl max-h-[92vh] flex flex-col overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
          <h3 className="font-display text-base font-semibold text-slate-900">
            บันทึกใบขอยืมอุปกรณ์ครัว / โรงทาน (ขั้นที่ 1/4)
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 space-y-4 text-sm">
          {error && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700">
              {error}
            </div>
          )}

          {/* Borrower Info */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                ชื่อ-สกุลผู้ยืม <span className="text-red-600">*</span>
              </label>
              <input
                type="text"
                required
                list="kitchen-borrower-staff"
                value={borrowerName}
                onChange={(e) => handleStaffAutocomplete(e.target.value)}
                className="w-full h-9 px-3 border border-slate-300 rounded-lg text-xs"
              />
              <datalist id="kitchen-borrower-staff">
                {staff
                  .filter((s) => s.status === 'Active')
                  .map((s) => (
                    <option key={s.id} value={s.fullName} />
                  ))}
              </datalist>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">ตำแหน่ง</label>
              <input
                type="text"
                value={borrowerPosition}
                onChange={(e) => setBorrowerPosition(e.target.value)}
                placeholder="เช่น เจ้าหน้าที่กู้ชีพ / อาสาสมัคร"
                className="w-full h-9 px-3 border border-slate-300 rounded-lg text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">หน่วยงาน / ฝ่าย</label>
              <input
                type="text"
                value={borrowerDepartment}
                onChange={(e) => setBorrowerDepartment(e.target.value)}
                className="w-full h-9 px-3 border border-slate-300 rounded-lg text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">เบอร์โทรศัพท์</label>
              <input
                type="text"
                value={borrowerPhone}
                onChange={(e) => setBorrowerPhone(e.target.value)}
                placeholder="08X-XXX-XXXX"
                className="w-full h-9 px-3 border border-slate-300 rounded-lg font-mono text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">วันที่ขอยืม</label>
              <input
                type="date"
                required
                value={borrowDate}
                onChange={(e) => setBorrowDate(e.target.value)}
                className="w-full h-9 px-3 border border-slate-300 rounded-lg text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                กำหนดส่งคืน <span className="text-red-600">*</span>
              </label>
              <input
                type="date"
                required
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full h-9 px-3 border border-slate-300 rounded-lg text-xs"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">
                วัตถุประสงค์ / กิจกรรม <span className="text-red-600">*</span>
              </label>
              <input
                type="text"
                required
                value={purpose}
                onChange={(e) => setPurpose(e.target.value)}
                placeholder="เช่น ออกโรงทานช่วยเหลือผู้ประสบภัย / งานทำบุญประจำปีมูลนิธิฯ"
                className="w-full h-9 px-3 border border-slate-300 rounded-lg text-xs"
              />
            </div>
          </div>

          {/* Select Items */}
          <div className="border border-slate-200 rounded-xl p-4 space-y-3 bg-slate-50/50">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="text-xs font-semibold text-slate-900">
                รายการอุปกรณ์ที่ต้องการยืม (เลือกได้หลายรายการ)
              </div>
              <select
                value=""
                onChange={(e) => {
                  if (e.target.value) handleAddLine(e.target.value);
                }}
                className="h-9 px-2.5 border border-slate-300 rounded-lg bg-white text-xs sm:max-w-xs"
              >
                <option value="">+ เพิ่มอุปกรณ์จากทะเบียน...</option>
                {availableItems.map((i) => (
                  <option key={i.id} value={i.id} disabled={lines.some((l) => l.itemId === i.id)}>
                    {i.code} · {i.name} (ว่าง {i.availableStock} {i.unit})
                  </option>
                ))}
              </select>
            </div>

            {lines.length === 0 ? (
              <div className="text-center py-4 text-xs text-slate-500 bg-white border border-dashed border-slate-300 rounded-lg">
                ยังไม่ได้เลือกอุปกรณ์จากรายการด้านบน
              </div>
            ) : (
              <div className="divide-y divide-slate-200 border border-slate-200 rounded-lg bg-white overflow-hidden">
                {lines.map((line) => {
                  const asset = items.find((i) => i.id === line.itemId);
                  const maxQty = asset?.availableStock ?? line.quantity;
                  return (
                    <div key={line.itemId} className="px-3 py-2 flex items-center justify-between gap-2 text-xs">
                      <div className="min-w-0">
                        <div className="font-mono font-semibold text-[#0F2744]">{line.itemCode}</div>
                        <div className="font-medium text-slate-900 truncate">{line.itemName}</div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <input
                          type="number"
                          min={1}
                          max={maxQty}
                          value={line.quantity}
                          onChange={(e) => {
                            const qty = Math.max(1, Math.min(maxQty, Number(e.target.value) || 1));
                            setLines((prev) =>
                              prev.map((l) =>
                                l.itemId === line.itemId ? { ...l, quantity: qty } : l
                              )
                            );
                          }}
                          className="w-16 h-8 px-2 border border-slate-300 rounded-lg text-center font-mono"
                        />
                        <span className="text-slate-600 w-10">{line.unit}</span>
                        <button
                          type="button"
                          onClick={() =>
                            setLines((prev) => prev.filter((l) => l.itemId !== line.itemId))
                          }
                          className="p-1.5 text-red-600 hover:bg-red-50 rounded-lg"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Borrower E-Signature */}
          <div className="border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="text-xs font-semibold text-slate-900">
                ลายเซ็นอิเล็กทรอนิกส์ผู้ขอยืม
              </div>
              <div className="text-xs text-slate-500 mt-0.5">
                {borrowerSig
                  ? `ลงนามแล้วโดย ${borrowerSig.signerName}`
                  : 'ลงนามรับรองคำขอยืมอุปกรณ์'}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setSigOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#0F2744] bg-slate-50 border border-slate-300 rounded-lg hover:bg-slate-100 whitespace-nowrap"
            >
              <PenTool className="w-3.5 h-3.5" />
              {borrowerSig ? 'แก้ไขลายเซ็น' : 'ลงลายเซ็นผู้ยืม'}
            </button>
          </div>

          {/* Direct Issue Option for Storekeeper / Admin */}
          {canDirectIssue && (
            <div className="border border-slate-200 rounded-xl p-4 space-y-3 bg-slate-50/50">
              <label className="flex items-center gap-2 text-xs font-semibold text-slate-900 cursor-pointer">
                <input
                  type="checkbox"
                  checked={directIssue}
                  onChange={(e) => setDirectIssue(e.target.checked)}
                  className="rounded border-slate-300"
                />
                จ่ายอุปกรณ์ทันที (สำหรับผู้ดูแลพัสดุ / ผู้บริหาร — ข้ามการรอคิวและบันทึกตรวจสภาพก่อนยืมทันที)
              </label>

              {directIssue && (
                <div className="space-y-2.5 pt-2 border-t border-slate-200 text-xs">
                  <div className="font-semibold text-slate-800">ตรวจสภาพอุปกรณ์ก่อนส่งมอบ</div>
                  {preCheckItems.map((row, idx) => (
                    <label key={row.label} className="flex items-center gap-2 text-slate-700">
                      <input
                        type="checkbox"
                        checked={row.checked}
                        onChange={(e) =>
                          setPreCheckItems((prev) =>
                            prev.map((r, i) => (i === idx ? { ...r, checked: e.target.checked } : r))
                          )
                        }
                      />
                      <span>{row.label}</span>
                    </label>
                  ))}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                    <div>
                      <label className="block text-slate-600 mb-1">ภาพถ่ายสภาพก่อนยืม</label>
                      <label className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white border border-slate-300 rounded-lg cursor-pointer hover:bg-slate-50">
                        <Camera className="w-3.5 h-3.5" />
                        {prePhotoUrl ? 'อัปโหลดภาพใหม่' : 'ถ่ายรูป / อัปโหลด'}
                        <input type="file" accept="image/*" onChange={handlePhotoUpload} className="hidden" />
                      </label>
                    </div>
                    <div>
                      <label className="block text-slate-600 mb-1">หมายเหตุสภาพก่อนยืม</label>
                      <input
                        type="text"
                        value={preNotes}
                        onChange={(e) => setPreNotes(e.target.value)}
                        className="w-full h-8 px-2.5 border border-slate-300 rounded-lg bg-white"
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
            >
              ยกเลิก
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 text-xs font-medium text-white bg-[#0F2744] rounded-lg hover:bg-[#16365C] disabled:opacity-50"
            >
              {saving
                ? 'กำลังบันทึก...'
                : directIssue
                  ? 'อนุมัติและจ่ายอุปกรณ์ทันที'
                  : 'ส่งคำขอยืมอุปกรณ์ (ขั้นที่ 1)'}
            </button>
          </div>
        </form>
      </div>

      <SignaturePadModal
        open={sigOpen}
        title="ลงลายเซ็นผู้ขอยืมอุปกรณ์"
        signerName={borrowerName || currentStaff?.fullName || 'ผู้ขอยืมอุปกรณ์'}
        signerPosition={borrowerPosition || currentStaff?.position || 'ผู้ขอยืมอุปกรณ์'}
        documentRef="ใบยืมอุปกรณ์ครัว (ยค)"
        onClose={() => setSigOpen(false)}
        onConfirm={(sig) => {
          setBorrowerSig(sig);
          setSigOpen(false);
        }}
      />
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 2. Loan 4-Step Approval, Pre-Borrow Inspection & Post-Return Modal         */
/* -------------------------------------------------------------------------- */

interface KitchenLoanActionModalProps {
  loan: EquipmentLoan | null;
  currentStaff: StaffMember | null;
  canSupervisorReview: boolean;
  canManagerApprove: boolean;
  canIssueEquipment: boolean;
  onClose: () => void;
  onSupervisorDecision: (
    loan: EquipmentLoan,
    decision: 'approve' | 'reject',
    sig: ElectronicSignature,
    note: string
  ) => Promise<void>;
  onManagerDecision: (
    loan: EquipmentLoan,
    decision: 'approve' | 'reject',
    sig: ElectronicSignature,
    note: string
  ) => Promise<void>;
  onIssueHandover: (
    loan: EquipmentLoan,
    sig: ElectronicSignature,
    checkItems: LoanChecklistEntry[],
    photoUrl?: string,
    notes?: string
  ) => Promise<void>;
  onReturnEquipment: (
    loan: EquipmentLoan,
    payload: {
      returnedCondition: LoanReturnCondition;
      returnNotes: string;
      damageDescription: string;
      estimatedDamageCost: number;
      postReturnCheckItems: LoanChecklistEntry[];
      returnPhotoUrl?: string;
      staffSignature: ElectronicSignature;
      autoCreateRepair: boolean;
    }
  ) => Promise<void>;
}

export const KitchenLoanActionModal: React.FC<KitchenLoanActionModalProps> = ({
  loan,
  currentStaff,
  canSupervisorReview,
  canManagerApprove,
  canIssueEquipment,
  onClose,
  onSupervisorDecision,
  onManagerDecision,
  onIssueHandover,
  onReturnEquipment,
}) => {
  const [noteText, setNoteText] = useState('');
  const [preCheckItems, setPreCheckItems] = useState<LoanChecklistEntry[]>([]);
  const [prePhotoUrl, setPrePhotoUrl] = useState('');

  // Return state
  const [returnedCondition, setReturnedCondition] = useState<LoanReturnCondition>('ปกติ');
  const [postCheckItems, setPostCheckItems] = useState<LoanChecklistEntry[]>([]);
  const [returnPhotoUrl, setReturnPhotoUrl] = useState('');
  const [damageDescription, setDamageDescription] = useState('');
  const [estimatedDamageCost, setEstimatedDamageCost] = useState<number>(0);
  const [autoCreateRepair, setAutoCreateRepair] = useState(true);

  const [sigAction, setSigAction] = useState<
    null | 'supervisor_approve' | 'supervisor_reject' | 'manager_approve' | 'manager_reject' | 'issue' | 'return'
  >(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!loan) return;
    setNoteText('');
    setPreCheckItems(
      loan.preBorrowCheckItems?.length
        ? loan.preBorrowCheckItems
        : createDefaultChecklist(KITCHEN_PRE_BORROW_LABELS, true)
    );
    setPrePhotoUrl(loan.preBorrowPhotoUrl || '');
    setReturnedCondition('ปกติ');
    setPostCheckItems(createDefaultChecklist(KITCHEN_POST_RETURN_LABELS, true));
    setReturnPhotoUrl('');
    setDamageDescription('');
    setEstimatedDamageCost(0);
    setAutoCreateRepair(true);
    setSigAction(null);
    setError('');
  }, [loan]);

  if (!loan) return null;

  const statusMeta = KITCHEN_LOAN_STATUS_META[loan.status] || KITCHEN_LOAN_STATUS_META.borrowed;

  const handlePhotoUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    setter: (v: string) => void
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressKitchenImageFile(file, 720, 0.65);
      setter(compressed);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ไม่สามารถอัปโหลดรูปภาพได้');
    }
  };

  const handleConfirmSignature = async (sig: ElectronicSignature) => {
    const action = sigAction;
    setSigAction(null);
    if (!action) return;
    setSaving(true);
    setError('');
    try {
      if (action === 'supervisor_approve' || action === 'supervisor_reject') {
        await onSupervisorDecision(
          loan,
          action === 'supervisor_approve' ? 'approve' : 'reject',
          sig,
          noteText
        );
      } else if (action === 'manager_approve' || action === 'manager_reject') {
        await onManagerDecision(
          loan,
          action === 'manager_approve' ? 'approve' : 'reject',
          sig,
          noteText
        );
      } else if (action === 'issue') {
        await onIssueHandover(loan, sig, preCheckItems, prePhotoUrl || undefined, noteText);
      } else if (action === 'return') {
        await onReturnEquipment(loan, {
          returnedCondition,
          returnNotes: noteText,
          damageDescription,
          estimatedDamageCost: Number(estimatedDamageCost) || 0,
          postReturnCheckItems: postCheckItems,
          returnPhotoUrl: returnPhotoUrl || undefined,
          staffSignature: sig,
          autoCreateRepair: returnedCondition === 'ชำรุด' && autoCreateRepair,
        });
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'เกิดข้อผิดพลาดในการดำเนินการ');
    } finally {
      setSaving(false);
    }
  };

  const steps = [
    { step: 1, title: '1. ผู้ขอใช้งาน & หัวหน้าฝ่าย' },
    { step: 2, title: '2. ผู้ดูแลพัสดุอนุมัติ' },
    { step: 3, title: '3. ตรวจสภาพ & จ่ายอุปกรณ์' },
    { step: 4, title: '4. ตรวจรับคืนอุปกรณ์' },
  ];

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/55 flex items-center justify-center p-3 sm:p-4">
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-3xl max-h-[92vh] flex flex-col overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
          <div>
            <div className="text-xs font-mono font-bold text-[#0F2744]">{loan.docNumber}</div>
            <h3 className="font-display text-base font-semibold text-slate-900">
              จัดการใบยืม-คืน & ตรวจสภาพอุปกรณ์ ({statusMeta.shortLabel})
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
          {error && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-red-700">{error}</div>
          )}

          {/* 4-Step Progress Bar */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {steps.map((st) => {
              const done = statusMeta.stepIndex > st.step || loan.status === 'returned';
              const active = statusMeta.stepIndex === st.step;
              return (
                <div
                  key={st.step}
                  className={`border rounded-lg px-2.5 py-2 ${
                    done
                      ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                      : active
                        ? 'border-[#0F2744] bg-blue-50/70 text-[#0F2744] font-semibold'
                        : 'border-slate-200 bg-slate-50 text-slate-500'
                  }`}
                >
                  {st.title}
                </div>
              );
            })}
          </div>

          {/* Summary Header */}
          <div className="border border-slate-200 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <span className="text-slate-500">ผู้ยืม:</span>{' '}
              <span className="font-semibold text-slate-900">{loan.borrowerName}</span>
              {loan.borrowerPosition ? ` (${loan.borrowerPosition})` : ''}
            </div>
            <div>
              <span className="text-slate-500">หน่วยงาน / โทร:</span>{' '}
              <span className="text-slate-900">
                {loan.borrowerDepartment || '-'} · {loan.borrowerPhone || '-'}
              </span>
            </div>
            <div>
              <span className="text-slate-500">วันที่ยืม - กำหนดคืน:</span>{' '}
              <span className="font-mono tabular-nums text-slate-900">
                {formatThaiDate(loan.borrowDate)} – {formatThaiDate(loan.dueDate)}
              </span>
            </div>
            <div>
              <span className="text-slate-500">วัตถุประสงค์:</span>{' '}
              <span className="text-slate-900">{loan.purpose}</span>
            </div>
            <div className="sm:col-span-2 pt-2 border-t border-slate-100">
              <div className="font-semibold text-slate-800 mb-1">รายการอุปกรณ์ที่ยืม:</div>
              <div className="space-y-1">
                {loan.items.map((it) => (
                  <div key={it.itemId} className="flex justify-between text-slate-700">
                    <span>
                      <span className="font-mono text-[#0F2744] mr-1.5">{it.itemCode}</span>
                      {it.itemName}
                    </span>
                    <span className="font-mono font-semibold tabular-nums">
                      {it.quantity} {it.unit}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Step 1: Supervisor Review */}
          {loan.status === 'pending_supervisor' && (
            <div className="border border-slate-200 rounded-xl p-4 space-y-3 bg-amber-50/40">
              <div className="font-semibold text-sm text-slate-900">
                ขั้นที่ 1: หัวหน้าฝ่ายพิจารณาคำขอยืมอุปกรณ์
              </div>
              <input
                type="text"
                value={noteText}
                onChange={(e) => setNoteText(e.target.value)}
                placeholder="ความเห็นหัวหน้าฝ่าย / เหตุผลประกอบ (ถ้ามี)"
                className="w-full h-9 px-3 border border-slate-300 rounded-lg bg-white"
              />
              {canSupervisorReview ? (
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => setSigAction('supervisor_approve')}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#0F2744] rounded-lg hover:bg-[#16365C]"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    เห็นควรอนุมัติ (ส่งต่อผู้ดูแลพัสดุ)
                  </button>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => setSigAction('supervisor_reject')}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-red-700 bg-white border border-red-300 rounded-lg hover:bg-red-50"
                  >
                    <XCircle className="w-3.5 h-3.5" />
                    ไม่อนุมัติคำขอ
                  </button>
                </div>
              ) : (
                <div className="text-slate-600">รอหัวหน้าฝ่ายหรือผู้บริหารเข้าสู่ระบบเพื่อพิจารณา</div>
              )}
            </div>
          )}

          {/* Step 2: Manager / Storekeeper Approval */}
          {loan.status === 'pending_manager' && (
            <div className="border border-slate-200 rounded-xl p-4 space-y-3 bg-indigo-50/40">
              <div className="font-semibold text-sm text-slate-900">
                ขั้นที่ 2: ผู้ดูแลพัสดุ / ผู้จัดการมูลนิธิฯ อนุมัติคำขอยืม
              </div>
              <input
                type="text"
                value={noteText}
                onChange={(e) => setNoteText(e.target.value)}
                placeholder="หมายเหตุการอนุมัติ (ถ้ามี)"
                className="w-full h-9 px-3 border border-slate-300 rounded-lg bg-white"
              />
              {canManagerApprove ? (
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => setSigAction('manager_approve')}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#0F2744] rounded-lg hover:bg-[#16365C]"
                  >
                    <PenTool className="w-3.5 h-3.5" />
                    ลงนามอนุมัติการยืม (พร้อมจ่ายอุปกรณ์)
                  </button>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => setSigAction('manager_reject')}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-red-700 bg-white border border-red-300 rounded-lg hover:bg-red-50"
                  >
                    <XCircle className="w-3.5 h-3.5" />
                    ไม่อนุมัติ
                  </button>
                </div>
              ) : (
                <div className="text-slate-600">รอผู้จัดการหรือผู้ดูแลพัสดุลงนามอนุมัติ</div>
              )}
            </div>
          )}

          {/* Step 3: Pre-Borrow Inspection & Issue Handover */}
          {loan.status === 'approved' && (
            <div className="border border-slate-200 rounded-xl p-4 space-y-3 bg-blue-50/40">
              <div className="font-semibold text-sm text-slate-900 flex items-center gap-1.5">
                <ClipboardCheck className="w-4 h-4 text-[#0F2744]" />
                ขั้นที่ 3: ตรวจสภาพอุปกรณ์ก่อนยืม & บันทึกการจ่ายอุปกรณ์
              </div>
              <div className="space-y-2 bg-white border border-slate-200 rounded-lg p-3">
                {preCheckItems.map((row, idx) => (
                  <label key={row.label} className="flex items-center gap-2 text-slate-700">
                    <input
                      type="checkbox"
                      checked={row.checked}
                      onChange={(e) =>
                        setPreCheckItems((prev) =>
                          prev.map((r, i) => (i === idx ? { ...r, checked: e.target.checked } : r))
                        )
                      }
                    />
                    <span>{row.label}</span>
                  </label>
                ))}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 mb-1 font-medium">
                    ภาพถ่ายสภาพอุปกรณ์ก่อนยืม
                  </label>
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white border border-slate-300 rounded-lg cursor-pointer hover:bg-slate-50">
                    <Camera className="w-3.5 h-3.5" />
                    {prePhotoUrl ? 'เปลี่ยนรูปภาพ' : 'ถ่ายภาพ / อัปโหลด'}
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) => handlePhotoUpload(e, setPrePhotoUrl)}
                      className="hidden"
                    />
                  </label>
                  {prePhotoUrl && (
                    <img
                      src={prePhotoUrl}
                      alt="ก่อนยืม"
                      className="mt-2 h-24 rounded-lg border border-slate-200 object-contain bg-white"
                    />
                  )}
                </div>
                <div>
                  <label className="block text-slate-700 mb-1 font-medium">
                    หมายเหตุสภาพก่อนส่งมอบ
                  </label>
                  <textarea
                    rows={3}
                    value={noteText}
                    onChange={(e) => setNoteText(e.target.value)}
                    placeholder="เช่น อุปกรณ์ครบชุด ทดสอบเปิดไฟปกติ"
                    className="w-full p-2.5 border border-slate-300 rounded-lg bg-white"
                  />
                </div>
              </div>
              {canIssueEquipment && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => setSigAction('issue')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#0F2744] rounded-lg hover:bg-[#16365C]"
                >
                  <PenTool className="w-3.5 h-3.5" />
                  ยืนยันตรวจสภาพและจ่ายอุปกรณ์ (ตัดสต็อกพร้อมใช้)
                </button>
              )}
            </div>
          )}

          {/* Step 4: Post-Return Inspection & Damage Assessment */}
          {loan.status === 'borrowed' && (
            <div className="border border-slate-200 rounded-xl p-4 space-y-3 bg-emerald-50/35">
              <div className="font-semibold text-sm text-slate-900 flex items-center gap-1.5">
                <ClipboardCheck className="w-4 h-4 text-emerald-700" />
                ขั้นที่ 4: ตรวจสภาพอุปกรณ์หลังคืน & ประเมินความเสียหาย
              </div>

              <div className="space-y-2 bg-white border border-slate-200 rounded-lg p-3">
                {postCheckItems.map((row, idx) => (
                  <label key={row.label} className="flex items-center gap-2 text-slate-700">
                    <input
                      type="checkbox"
                      checked={row.checked}
                      onChange={(e) =>
                        setPostCheckItems((prev) =>
                          prev.map((r, i) => (i === idx ? { ...r, checked: e.target.checked } : r))
                        )
                      }
                    />
                    <span>{row.label}</span>
                  </label>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-slate-700 mb-1 font-medium">สภาพอุปกรณ์ที่รับคืน</label>
                  <select
                    value={returnedCondition}
                    onChange={(e) => setReturnedCondition(e.target.value as LoanReturnCondition)}
                    className="w-full h-9 px-2.5 border border-slate-300 rounded-lg bg-white font-medium"
                  >
                    <option value="ปกติ">ปกติ (พร้อมใช้งานต่อ)</option>
                    <option value="ชำรุด">ชำรุด (ต้องซ่อมแซม)</option>
                    <option value="สูญหาย">สูญหาย (แจ้งสูญหาย)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-slate-700 mb-1 font-medium">
                    ประเมินค่าซ่อมแซม / ชดเชย (บาท)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={estimatedDamageCost}
                    onChange={(e) => setEstimatedDamageCost(Number(e.target.value))}
                    className="w-full h-9 px-3 border border-slate-300 rounded-lg font-mono bg-white"
                  />
                </div>
                <div>
                  <label className="block text-slate-700 mb-1 font-medium">ภาพถ่ายหลังรับคืน</label>
                  <label className="inline-flex items-center gap-1.5 h-9 px-3 bg-white border border-slate-300 rounded-lg cursor-pointer hover:bg-slate-50">
                    <Camera className="w-3.5 h-3.5" />
                    {returnPhotoUrl ? 'เปลี่ยนภาพ' : 'ถ่ายรูป / อัปโหลด'}
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) => handlePhotoUpload(e, setReturnPhotoUrl)}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>

              {returnPhotoUrl && (
                <img
                  src={returnPhotoUrl}
                  alt="หลังรับคืน"
                  className="h-28 rounded-lg border border-slate-200 object-contain bg-white"
                />
              )}

              {returnedCondition !== 'ปกติ' && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-lg space-y-2">
                  <div className="flex items-center gap-1.5 font-semibold text-red-800">
                    <AlertTriangle className="w-4 h-4" />
                    บันทึกความเสียหาย / อุปกรณ์สูญหาย
                  </div>
                  <input
                    type="text"
                    value={damageDescription}
                    onChange={(e) => setDamageDescription(e.target.value)}
                    placeholder="ระบุรายละเอียดความเสียหาย เช่น หัวแก๊สอุดตัน / ขาเตาหัก / สายไฟขาด"
                    className="w-full h-9 px-3 border border-red-200 rounded-lg bg-white"
                  />
                  {returnedCondition === 'ชำรุด' && (
                    <label className="flex items-center gap-2 text-red-900 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={autoCreateRepair}
                        onChange={(e) => setAutoCreateRepair(e.target.checked)}
                      />
                      <span>เปิดใบแจ้งซ่อมอุปกรณ์ครัวในระบบแจ้งซ่อมให้อัตโนมัติ</span>
                    </label>
                  )}
                </div>
              )}

              <input
                type="text"
                value={noteText}
                onChange={(e) => setNoteText(e.target.value)}
                placeholder="หมายเหตุการตรวจรับคืนเพิ่มเติม"
                className="w-full h-9 px-3 border border-slate-300 rounded-lg bg-white"
              />

              <button
                type="button"
                disabled={saving}
                onClick={() => setSigAction('return')}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-emerald-700 rounded-lg hover:bg-emerald-800"
              >
                <PenTool className="w-3.5 h-3.5" />
                ลงนามตรวจรับคืนอุปกรณ์
              </button>
            </div>
          )}

          {/* Read-only inspection history when returned or rejected */}
          {(loan.status === 'returned' || loan.status === 'rejected') && (
            <div className="border border-slate-200 rounded-xl p-4 space-y-3 bg-slate-50">
              {loan.status === 'rejected' ? (
                <div className="text-red-700">
                  <span className="font-semibold">เหตุผลที่ไม่อนุมัติ:</span>{' '}
                  {loan.rejectionReason || '-'}
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div>
                      <span className="text-slate-500">วันที่คืนจริง:</span>{' '}
                      <span className="font-mono text-slate-900">
                        {loan.returnDate ? formatThaiDate(loan.returnDate) : '-'}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500">สภาพรับคืน:</span>{' '}
                      <span className="font-semibold text-slate-900">
                        {loan.returnedCondition || 'ปกติ'}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500">ผู้ตรวจรับคืน:</span>{' '}
                      <span className="text-slate-900">{loan.returnedByName || '-'}</span>
                    </div>
                    <div>
                      <span className="text-slate-500">ค่าประเมินความเสียหาย:</span>{' '}
                      <span className="font-mono font-semibold text-slate-900">
                        {Number(loan.estimatedDamageCost || 0).toLocaleString('th-TH')} บาท
                      </span>
                    </div>
                  </div>
                  {loan.damageDescription && (
                    <div className="text-red-700">
                      <span className="font-semibold">รายละเอียดความเสียหาย:</span>{' '}
                      {loan.damageDescription}
                    </div>
                  )}
                  {(loan.preBorrowPhotoUrl || loan.returnPhotoUrl) && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                      {loan.preBorrowPhotoUrl && (
                        <div>
                          <div className="text-slate-500 mb-1">ภาพถ่ายก่อนยืม</div>
                          <img
                            src={loan.preBorrowPhotoUrl}
                            alt="ก่อนยืม"
                            className="h-32 rounded-lg border border-slate-200 bg-white object-contain"
                          />
                        </div>
                      )}
                      {loan.returnPhotoUrl && (
                        <div>
                          <div className="text-slate-500 mb-1">ภาพถ่ายหลังรับคืน</div>
                          <img
                            src={loan.returnPhotoUrl}
                            alt="หลังคืน"
                            className="h-32 rounded-lg border border-slate-200 bg-white object-contain"
                          />
                        </div>
                      )}
                    </div>
                  )}
                </>
              )}
            </div>
          )}
        </div>

        <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-100"
          >
            ปิดหน้าต่าง
          </button>
        </div>
      </div>

      <SignaturePadModal
        open={Boolean(sigAction)}
        title={
          sigAction === 'supervisor_approve'
            ? 'ลงนามหัวหน้าฝ่าย (เห็นควรอนุมัติ)'
            : sigAction === 'supervisor_reject'
              ? 'ลงนามหัวหน้าฝ่าย (ไม่อนุมัติ)'
              : sigAction === 'manager_approve'
                ? 'ลงนามผู้อนุมัติ (ผู้ดูแลพัสดุ / ผู้จัดการ)'
                : sigAction === 'manager_reject'
                  ? 'ลงนามไม่อนุมัติคำขอ'
                  : sigAction === 'issue'
                    ? 'ลงนามผู้ตรวจสภาพและจ่ายอุปกรณ์'
                    : 'ลงนามผู้ตรวจรับคืนอุปกรณ์'
        }
        signerName={
          sigAction === 'manager_approve'
            ? currentStaff?.fullName || MANAGER_NAME
            : currentStaff?.fullName || 'เจ้าหน้าที่'
        }
        signerPosition={
          sigAction === 'manager_approve'
            ? currentStaff?.position || MANAGER_POSITION
            : currentStaff?.position || 'เจ้าหน้าที่ผู้ตรวจรับ'
        }
        documentRef={loan.docNumber}
        onClose={() => setSigAction(null)}
        onConfirm={handleConfirmSignature}
      />
    </div>
  );
};
