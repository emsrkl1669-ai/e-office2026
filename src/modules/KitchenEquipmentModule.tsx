import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  BarChart3,
  Box,
  CheckCircle2,
  Edit3,
  LayoutDashboard,
  Package,
  Plus,
  Printer,
  QrCode,
  Search,
  Trash2,
  Wrench,
} from 'lucide-react';
import { KitchenAssetModal } from '../components/KitchenAssetModal';
import { KitchenDashboardTab } from '../components/KitchenDashboardTab';
import {
  KitchenBorrowCreateModal,
  KitchenLoanActionModal,
} from '../components/KitchenLoanFlowModal';
import { KitchenMaintenanceTab } from '../components/KitchenMaintenanceTab';
import {
  KitchenAssetProfileModal,
  KitchenQrScannerModal,
} from '../components/KitchenQrModal';
import { KitchenReportsTab } from '../components/KitchenReportsTab';
import { KitchenStockTab } from '../components/KitchenStockTab';
import { useEOffice } from '../context/EOfficeContext';
import {
  buildStarterKitchenAssets,
  buildStarterKitchenStock,
  KITCHEN_CATEGORIES,
  KITCHEN_LOAN_STATUS_META,
  KITCHEN_OPERATIONAL_STATUSES,
  KITCHEN_STATUS_STYLE,
  normalizeKitchenStatus,
} from '../data/kitchenEquipmentData';
import { MANAGER_NAME, MANAGER_POSITION, ORG_ID } from '../data/seedData';
import {
  ElectronicSignature,
  EquipmentLoan,
  InventoryItem,
  KitchenMaintenanceRecord,
  KitchenStockItem,
  KitchenStockTransaction,
  LoanChecklistEntry,
  LoanLineItem,
  LoanReturnCondition,
} from '../types/eoffice';
import {
  escapeHtml,
  renderOfficialHeaderHtml,
  renderSignatureBlockHtml,
} from '../utils/exportUtils';
import { formatThaiDate, getNextThaiRunningNumber } from '../utils/leaveCalculator';

type KitchenSubTab =
  | 'dashboard'
  | 'registry'
  | 'loans'
  | 'maintenance'
  | 'stock'
  | 'reports';

type LoanFilter = 'all' | 'pending' | 'borrowed' | 'overdue' | 'returned' | 'rejected';

interface KitchenEquipmentModuleProps {
  initialAssetId?: string | null;
  onConsumeInitialAssetId?: () => void;
}

export const KitchenEquipmentModule: React.FC<KitchenEquipmentModuleProps> = ({
  initialAssetId,
  onConsumeInitialAssetId,
}) => {
  const {
    kitchenItems,
    kitchenLoans,
    kitchenMaintenance,
    kitchenStockItems,
    kitchenStockTxns,
    staff,
    currentStaff,
    canApproveTier1,
    canApproveTier2,
    canManageRegistry,
    saveRecord,
    removeRecord,
    pushNotification,
    openPrintPreview,
  } = useEOffice();

  const [subTab, setSubTab] = useState<KitchenSubTab>('dashboard');
  const [toastMsg, setToastMsg] = useState('');

  // Registry filters & modals
  const [searchTerm, setSearchTerm] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [assetModalOpen, setAssetModalOpen] = useState(false);
  const [editingAsset, setEditingAsset] = useState<InventoryItem | null>(null);
  const [profileAsset, setProfileAsset] = useState<InventoryItem | null>(null);
  const [qrScannerOpen, setQrScannerOpen] = useState(false);

  // Loan filters & modals
  const [loanFilter, setLoanFilter] = useState<LoanFilter>('all');
  const [loanSearch, setLoanSearch] = useState('');
  const [borrowCreateOpen, setBorrowCreateOpen] = useState(false);
  const [borrowInitialAsset, setBorrowInitialAsset] = useState<InventoryItem | null>(null);
  const [actionLoan, setActionLoan] = useState<EquipmentLoan | null>(null);

  const canEditAssets =
    canManageRegistry ||
    currentStaff?.role === 'Admin' ||
    currentStaff?.role === 'Manager' ||
    currentStaff?.role === 'Supervisor' ||
    currentStaff?.role === 'Registrar';

  const canDeleteAssets =
    currentStaff?.role === 'Admin' ||
    currentStaff?.role === 'Manager' ||
    currentStaff?.role === 'Registrar';

  const showToast = (msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => setToastMsg(''), 4000);
  };

  // QR deep-link support (?kitchenAssetId=...)
  useEffect(() => {
    if (!initialAssetId) return;
    const found = kitchenItems.find(
      (i) => i.id === initialAssetId || i.code === initialAssetId
    );
    if (found) {
      setSubTab('registry');
      setProfileAsset(found);
      onConsumeInitialAssetId?.();
    }
  }, [initialAssetId, kitchenItems, onConsumeInitialAssetId]);

  const todayIso = new Date().toISOString().slice(0, 10);

  const filteredAssets = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return kitchenItems.filter((i) => {
      if (categoryFilter !== 'all' && i.category !== categoryFilter) return false;
      const st = normalizeKitchenStatus(i);
      if (statusFilter !== 'all' && st !== statusFilter) return false;
      if (!q) return true;
      return (
        i.code.toLowerCase().includes(q) ||
        i.name.toLowerCase().includes(q) ||
        (i.registryNumber || '').toLowerCase().includes(q) ||
        (i.serialNumber || '').toLowerCase().includes(q) ||
        (i.custodianName || '').toLowerCase().includes(q) ||
        (i.location || '').toLowerCase().includes(q)
      );
    });
  }, [kitchenItems, categoryFilter, statusFilter, searchTerm]);

  const filteredLoans = useMemo(() => {
    const q = loanSearch.trim().toLowerCase();
    return [...kitchenLoans]
      .sort((a, b) => (b.borrowDate || '').localeCompare(a.borrowDate || ''))
      .filter((l) => {
        const isOverdue = l.status === 'borrowed' && Boolean(l.dueDate && l.dueDate < todayIso);
        if (
          loanFilter === 'pending' &&
          !(l.status === 'pending_supervisor' || l.status === 'pending_manager' || l.status === 'approved')
        ) {
          return false;
        }
        if (loanFilter === 'borrowed' && l.status !== 'borrowed') return false;
        if (loanFilter === 'overdue' && !isOverdue) return false;
        if (loanFilter === 'returned' && l.status !== 'returned') return false;
        if (loanFilter === 'rejected' && l.status !== 'rejected') return false;
        if (!q) return true;
        return (
          l.docNumber.toLowerCase().includes(q) ||
          l.borrowerName.toLowerCase().includes(q) ||
          (l.borrowerDepartment || '').toLowerCase().includes(q) ||
          l.purpose.toLowerCase().includes(q)
        );
      });
  }, [kitchenLoans, loanFilter, loanSearch, todayIso]);

  const handleSeedStarterData = async () => {
    const uid = currentStaff?.id || 'local';
    const starterAssets = buildStarterKitchenAssets(uid);
    const starterStock = buildStarterKitchenStock(uid);
    for (const a of starterAssets) {
      await saveRecord('kitchen_items', a, true);
    }
    for (const s of starterStock) {
      await saveRecord('kitchen_stock', s, true);
    }
    showToast('นำเข้าข้อมูลตั้งต้นอุปกรณ์ครัว 6 รายการ และสต็อกภาชนะ-วัสดุ 6 รายการเรียบร้อย');
  };

  const handleSaveAsset = async (item: InventoryItem, isNew: boolean) => {
    await saveRecord('kitchen_items', item, isNew);
    if (profileAsset && profileAsset.id === item.id) {
      setProfileAsset(item);
    }
    showToast(isNew ? `ขึ้นทะเบียนอุปกรณ์ ${item.code} เรียบร้อย` : `อัปเดตข้อมูล ${item.code} เรียบร้อย`);
  };

  const handleDeleteAsset = async (item: InventoryItem) => {
    await removeRecord('kitchen_items', item.id);
    if (profileAsset?.id === item.id) setProfileAsset(null);
    showToast(`ลบรายการ ${item.code} เรียบร้อยแล้ว`);
  };

  const decrementStockForLoan = async (lines: LoanLineItem[]) => {
    for (const line of lines) {
      const target = kitchenItems.find((i) => i.id === line.itemId);
      if (!target) continue;
      const nextAvail = Math.max(0, target.availableStock - line.quantity);
      const nextStatus = nextAvail === 0 ? 'ถูกยืม' : normalizeKitchenStatus(target);
      await saveRecord(
        'kitchen_items',
        {
          ...target,
          availableStock: nextAvail,
          operationalStatus: nextStatus,
          condition: nextStatus,
        },
        false
      );
    }
  };

  const handleCreateLoan = async (payload: {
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
  }) => {
    const nextNum = getNextThaiRunningNumber(
      kitchenLoans.map((l) => (l.docNumber.startsWith('ยค-') ? l.docNumber.slice(3) : l.docNumber))
    );
    const docNumber = `ยค-${nextNum}`;
    const loan: EquipmentLoan = {
      id: `kloan_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      orgId: ORG_ID,
      docNumber,
      borrowerName: payload.borrowerName,
      borrowerPosition: payload.borrowerPosition || undefined,
      borrowerDepartment: payload.borrowerDepartment || undefined,
      borrowerPhone: payload.borrowerPhone || undefined,
      purpose: payload.purpose,
      borrowDate: payload.borrowDate,
      dueDate: payload.dueDate,
      issueDate: payload.directIssue ? payload.borrowDate : undefined,
      issuedByName: payload.directIssue ? currentStaff?.fullName : undefined,
      items: payload.items,
      status: payload.directIssue ? 'borrowed' : 'pending_supervisor',
      borrowerSignature: payload.borrowerSignature,
      preBorrowChecked: payload.directIssue ? true : undefined,
      preBorrowCheckItems: payload.preBorrowCheckItems,
      preBorrowPhotoUrl: payload.preBorrowPhotoUrl,
      preBorrowNotes: payload.preBorrowNotes,
      createdBy: currentStaff?.id || 'local',
    };
    await saveRecord('kitchen_loans', loan, true);
    if (payload.directIssue) {
      await decrementStockForLoan(payload.items);
    }
    await pushNotification(
      payload.directIssue
        ? `จ่ายอุปกรณ์ครัวแล้ว ${docNumber}`
        : `คำขอยืมอุปกรณ์ครัวใหม่ ${docNumber}`,
      `${payload.borrowerName} ขอยืม ${payload.items.length} รายการ (${payload.purpose})`,
      'loan'
    );
    showToast(
      payload.directIssue
        ? `บันทึกและจ่ายอุปกรณ์ ${docNumber} เรียบร้อย`
        : `ส่งคำขอยืม ${docNumber} เข้าสู่ขั้นตอนพิจารณาแล้ว`
    );
  };

  const handleSupervisorDecision = async (
    loan: EquipmentLoan,
    decision: 'approve' | 'reject',
    sig: ElectronicSignature,
    note: string
  ) => {
    const updated: EquipmentLoan = {
      ...loan,
      status: decision === 'approve' ? 'pending_manager' : 'rejected',
      supervisorSignature: sig,
      supervisorNote: note.trim() || undefined,
      rejectionReason: decision === 'reject' ? note.trim() || 'หัวหน้าฝ่ายไม่อนุมัติ' : undefined,
    };
    await saveRecord('kitchen_loans', updated, false);
    await pushNotification(
      `ขั้นที่ 1 ใบยืมครัว ${loan.docNumber}`,
      decision === 'approve'
        ? `หัวหน้าฝ่ายเห็นควรอนุมัติ ส่งต่อผู้ดูแลพัสดุ/ผู้จัดการ`
        : `หัวหน้าฝ่ายไม่อนุมัติคำขอ`,
      'approval'
    );
    showToast(`บันทึกการพิจารณาหัวหน้าฝ่ายใบยืม ${loan.docNumber} เรียบร้อย`);
  };

  const handleManagerDecision = async (
    loan: EquipmentLoan,
    decision: 'approve' | 'reject',
    sig: ElectronicSignature,
    note: string
  ) => {
    const updated: EquipmentLoan = {
      ...loan,
      status: decision === 'approve' ? 'approved' : 'rejected',
      approverSignature: sig,
      rejectionReason: decision === 'reject' ? note.trim() || 'ไม่อนุมัติ' : undefined,
    };
    await saveRecord('kitchen_loans', updated, false);
    await pushNotification(
      `ขั้นที่ 2 ใบยืมครัว ${loan.docNumber}`,
      decision === 'approve' ? `อนุมัติแล้ว พร้อมตรวจสภาพและจ่ายอุปกรณ์` : `ไม่อนุมัติใบยืมอุปกรณ์ครัว`,
      'approval'
    );
    showToast(`บันทึกการอนุมัติใบยืม ${loan.docNumber} เรียบร้อย`);
  };

  const handleIssueHandover = async (
    loan: EquipmentLoan,
    sig: ElectronicSignature,
    checkItems: LoanChecklistEntry[],
    photoUrl?: string,
    notes?: string
  ) => {
    const updated: EquipmentLoan = {
      ...loan,
      status: 'borrowed',
      issueDate: new Date().toISOString().slice(0, 10),
      issuedByName: sig.signerName,
      issuedBySignature: sig,
      preBorrowChecked: true,
      preBorrowCheckItems: checkItems,
      preBorrowPhotoUrl: photoUrl || undefined,
      preBorrowNotes: notes?.trim() || undefined,
    };
    await saveRecord('kitchen_loans', updated, false);
    await decrementStockForLoan(loan.items);
    await pushNotification(
      `จ่ายอุปกรณ์ครัวแล้ว ${loan.docNumber}`,
      `ตรวจสภาพก่อนยืมและจ่ายอุปกรณ์ให้ ${loan.borrowerName} เรียบร้อย`,
      'loan'
    );
    showToast(`จ่ายอุปกรณ์ตามใบยืม ${loan.docNumber} และตัดสต็อกเรียบร้อย`);
  };

  const handleReturnEquipment = async (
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
  ) => {
    const returnDate = new Date().toISOString().slice(0, 10);
    const updatedLoan: EquipmentLoan = {
      ...loan,
      status: 'returned',
      returnDate,
      returnedCondition: payload.returnedCondition,
      returnedByName: payload.staffSignature.signerName,
      postReturnChecked: true,
      postReturnCheckItems: payload.postReturnCheckItems,
      returnPhotoUrl: payload.returnPhotoUrl || undefined,
      damageDescription: payload.damageDescription.trim() || undefined,
      estimatedDamageCost: payload.estimatedDamageCost,
      returnNotes: payload.returnNotes.trim() || undefined,
      staffSignature: payload.staffSignature,
    };
    await saveRecord('kitchen_loans', updatedLoan, false);

    // Update kitchen_items stock & status
    for (const line of loan.items) {
      const target = kitchenItems.find((i) => i.id === line.itemId);
      if (!target) continue;
      const isLost = payload.returnedCondition === 'สูญหาย';
      const nextAvail = isLost
        ? target.availableStock
        : Math.min(target.totalStock, target.availableStock + line.quantity);
      const nextStatus =
        payload.returnedCondition === 'สูญหาย'
          ? 'สูญหาย'
          : payload.returnedCondition === 'ชำรุด'
            ? payload.autoCreateRepair
              ? 'อยู่ระหว่างซ่อม'
              : 'ชำรุด'
            : 'พร้อมใช้งาน';
      await saveRecord(
        'kitchen_items',
        {
          ...target,
          availableStock: nextAvail,
          operationalStatus: nextStatus,
          condition: nextStatus,
        },
        false
      );
    }

    // Auto-create repair ticket when damaged
    if (payload.autoCreateRepair && payload.returnedCondition === 'ชำรุด') {
      const firstLine = loan.items[0];
      const nextRepairNum = getNextThaiRunningNumber(
        kitchenMaintenance.map((m) =>
          m.docNumber.startsWith('ซค-') ? m.docNumber.slice(3) : m.docNumber
        )
      );
      const maintRecord: KitchenMaintenanceRecord = {
        id: `kmaint_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        orgId: ORG_ID,
        docNumber: `ซค-${nextRepairNum}`,
        assetId: firstLine?.itemId,
        assetCode: firstLine?.itemCode,
        assetName: loan.items.map((i) => i.itemName).join(', '),
        reportDate: returnDate,
        reporterName: payload.staffSignature.signerName,
        issueDescription:
          payload.damageDescription.trim() ||
          `พบความเสียหายจากการตรวจรับคืนใบยืม ${loan.docNumber}`,
        photoUrl: payload.returnPhotoUrl || undefined,
        urgency: 'เร่งด่วน',
        repairCost: payload.estimatedDamageCost || 0,
        status: 'รอรับเรื่อง',
        sourceLoanId: loan.id,
        createdBy: currentStaff?.id || 'local',
      };
      await saveRecord('kitchen_maintenance', maintRecord, true);
    }

    await pushNotification(
      `รับคืนอุปกรณ์ครัว ${loan.docNumber}`,
      `ตรวจรับคืนสภาพ: ${payload.returnedCondition}${
        payload.estimatedDamageCost > 0
          ? ` (ประเมินค่าซ่อม ${payload.estimatedDamageCost.toLocaleString('th-TH')} บาท)`
          : ''
      }`,
      payload.returnedCondition === 'ปกติ' ? 'loan' : 'kitchen_alert'
    );
    showToast(`ตรวจรับคืนใบยืม ${loan.docNumber} (${payload.returnedCondition}) เรียบร้อย`);
  };

  const handleSaveMaintenance = async (
    record: KitchenMaintenanceRecord,
    isNew: boolean,
    linkedAsset?: InventoryItem
  ) => {
    await saveRecord('kitchen_maintenance', record, isNew);

    const targetAsset =
      linkedAsset ||
      (record.assetId ? kitchenItems.find((i) => i.id === record.assetId) : undefined);
    if (targetAsset) {
      const nextStatus =
        record.status === 'ซ่อมเสร็จ' || record.status === 'ปิดงาน'
          ? 'พร้อมใช้งาน'
          : 'อยู่ระหว่างซ่อม';
      await saveRecord(
        'kitchen_items',
        {
          ...targetAsset,
          operationalStatus: nextStatus,
          condition: nextStatus,
        },
        false
      );
    }

    if (isNew) {
      await pushNotification(
        `แจ้งซ่อมอุปกรณ์ครัว ${record.docNumber}`,
        `${record.assetName} (${record.urgency}) — ${record.issueDescription}`,
        record.urgency === 'ฉุกเฉิน' ? 'kitchen_alert' : 'repair'
      );
    }
    showToast(`บันทึกงานแจ้งซ่อม ${record.docNumber} (${record.status}) เรียบร้อย`);
  };

  const handleRecordStockTxn = async (
    updatedItem: KitchenStockItem,
    txn: KitchenStockTransaction
  ) => {
    // Save kitchen_stock FIRST so Firestore exists() check on kitchen_stock_txns passes
    await saveRecord('kitchen_stock', updatedItem, false);
    await saveRecord('kitchen_stock_txns', txn, true);

    if (updatedItem.currentStock <= updatedItem.minStock) {
      await pushNotification(
        `สต็อกใกล้หมด: ${updatedItem.name}`,
        `คงเหลือ ${updatedItem.currentStock} ${updatedItem.unit} (เกณฑ์ขั้นต่ำ ${updatedItem.minStock})`,
        'kitchen_alert'
      );
    }
    showToast(
      `${txn.txnType === 'in' ? 'รับเข้า' : 'เบิกจ่าย'} ${txn.stockName} ${txn.quantity} ${txn.unit} เรียบร้อย`
    );
  };

  const handlePrintLoanSlip = (loan: EquipmentLoan) => {
    const header = renderOfficialHeaderHtml('ใบยืม-คืนอุปกรณ์ครัวและโรงทาน', `เลขที่ ${loan.docNumber}`);
    const statusMeta = KITCHEN_LOAN_STATUS_META[loan.status] || KITCHEN_LOAN_STATUS_META.borrowed;
    const rowsHtml = loan.items
      .map(
        (it, idx) => `
      <tr>
        <td style="border:1px solid #cbd5e1;padding:6px;text-align:center;">${idx + 1}</td>
        <td style="border:1px solid #cbd5e1;padding:6px;font-family:monospace;">${escapeHtml(it.itemCode)}</td>
        <td style="border:1px solid #cbd5e1;padding:6px;">${escapeHtml(it.itemName)}</td>
        <td style="border:1px solid #cbd5e1;padding:6px;text-align:right;">${it.quantity}</td>
        <td style="border:1px solid #cbd5e1;padding:6px;text-align:center;">${escapeHtml(it.unit)}</td>
      </tr>`
      )
      .join('');

    const html = `
      ${header}
      <div style="font-size:13px;line-height:1.7;margin-bottom:12px;">
        <div><strong>ผู้ขอยืม:</strong> ${escapeHtml(loan.borrowerName)} ${
          loan.borrowerPosition ? `(${escapeHtml(loan.borrowerPosition)})` : ''
        } &nbsp;|&nbsp; <strong>หน่วยงาน:</strong> ${escapeHtml(loan.borrowerDepartment || '-')} &nbsp;|&nbsp; <strong>โทร:</strong> ${escapeHtml(loan.borrowerPhone || '-')}</div>
        <div><strong>วัตถุประสงค์:</strong> ${escapeHtml(loan.purpose)}</div>
        <div><strong>วันที่ยืม:</strong> ${escapeHtml(formatThaiDate(loan.borrowDate))} &nbsp;|&nbsp; <strong>กำหนดคืน:</strong> ${escapeHtml(formatThaiDate(loan.dueDate))} &nbsp;|&nbsp; <strong>สถานะ:</strong> ${escapeHtml(statusMeta.label)}</div>
        ${
          loan.returnDate
            ? `<div><strong>วันที่คืนจริง:</strong> ${escapeHtml(formatThaiDate(loan.returnDate))} &nbsp;|&nbsp; <strong>สภาพรับคืน:</strong> ${escapeHtml(loan.returnedCondition || 'ปกติ')} &nbsp;|&nbsp; <strong>ค่าประเมินความเสียหาย:</strong> ${Number(loan.estimatedDamageCost || 0).toLocaleString('th-TH')} บาท</div>`
            : ''
        }
      </div>
      <table style="width:100%;border-collapse:collapse;font-size:13px;margin-bottom:14px;">
        <thead>
          <tr style="background:#f1f5f9;">
            <th style="border:1px solid #cbd5e1;padding:6px;width:48px;">ลำดับ</th>
            <th style="border:1px solid #cbd5e1;padding:6px;">รหัสอุปกรณ์</th>
            <th style="border:1px solid #cbd5e1;padding:6px;text-align:left;">รายการอุปกรณ์</th>
            <th style="border:1px solid #cbd5e1;padding:6px;width:72px;">จำนวน</th>
            <th style="border:1px solid #cbd5e1;padding:6px;width:72px;">หน่วย</th>
          </tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
      </table>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-top:16px;">
        ${renderSignatureBlockHtml(
          'ผู้ขอยืมอุปกรณ์',
          loan.borrowerSignature,
          loan.borrowerName,
          loan.borrowerPosition || loan.borrowerDepartment || 'ผู้ยืม'
        )}
        ${renderSignatureBlockHtml(
          'ผู้อนุมัติ',
          loan.approverSignature,
          MANAGER_NAME,
          MANAGER_POSITION
        )}
      </div>
    `;
    openPrintPreview(`ใบยืมอุปกรณ์ครัว ${loan.docNumber}`, `kitchen_loan_${loan.docNumber}`, html);
  };

  const overdueCount = kitchenLoans.filter(
    (l) => l.status === 'borrowed' && l.dueDate && l.dueDate < todayIso
  ).length;
  const openMaintCount = kitchenMaintenance.filter((m) => m.status !== 'ปิดงาน').length;
  const lowStockCount = kitchenStockItems.filter((s) => s.currentStock <= s.minStock).length;

  return (
    <div className="space-y-4">
      {/* Header Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-semibold text-slate-900">
            ระบบบริหารจัดการอุปกรณ์ครัว โรงทาน และระบบยืม-คืน
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            ทะเบียน 5 หมวด · ระบบยืม-คืน 4 ขั้นตอนพร้อมตรวจสภาพ · แจ้งซ่อม Mobile · สต็อกภาชนะ-วัสดุ · QR Code · รายงาน 10 รูปแบบ
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setQrScannerOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#0F2744] bg-slate-50 border border-slate-300 rounded-lg hover:bg-slate-100 whitespace-nowrap"
          >
            <QrCode className="w-3.5 h-3.5" />
            สแกน QR อุปกรณ์
          </button>
          <button
            type="button"
            onClick={() => {
              setBorrowInitialAsset(null);
              setBorrowCreateOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#0F2744] rounded-lg hover:bg-[#16365C] whitespace-nowrap"
          >
            <ArrowLeftRight className="w-3.5 h-3.5" />
            ขอยืมอุปกรณ์ครัว
          </button>
        </div>
      </div>

      {/* Toast Notification */}
      {toastMsg && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-800 font-medium flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
          <span>{toastMsg}</span>
        </div>
      )}

      {/* 6 Sub-Navigation Tabs */}
      <div className="bg-white border border-slate-200 rounded-xl px-3 pt-2 flex items-center gap-1 overflow-x-auto">
        {[
          { key: 'dashboard', label: 'ภาพรวมผู้บริหาร', icon: LayoutDashboard },
          { key: 'registry', label: `ทะเบียนอุปกรณ์ (${kitchenItems.length})`, icon: Package },
          {
            key: 'loans',
            label: `ยืม-คืน 4 ขั้นตอน (${kitchenLoans.length})`,
            icon: ArrowLeftRight,
            badge: overdueCount,
          },
          {
            key: 'maintenance',
            label: `แจ้งซ่อมอุปกรณ์ (${kitchenMaintenance.length})`,
            icon: Wrench,
            badge: openMaintCount,
          },
          {
            key: 'stock',
            label: `สต็อกภาชนะ-วัสดุ (${kitchenStockItems.length})`,
            icon: Box,
            badge: lowStockCount,
          },
          { key: 'reports', label: 'รายงาน 10 รูปแบบ', icon: BarChart3 },
        ].map((t) => {
          const Icon = t.icon;
          const active = subTab === t.key;
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => setSubTab(t.key as KitchenSubTab)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                active
                  ? 'border-[#0F2744] text-[#0F2744] font-semibold'
                  : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{t.label}</span>
              {typeof t.badge === 'number' && t.badge > 0 && (
                <span className="font-mono text-[10px] font-bold text-red-700">({t.badge})</span>
              )}
            </button>
          );
        })}
      </div>

      {/* Tab 1: Executive Dashboard */}
      {subTab === 'dashboard' && (
        <KitchenDashboardTab
          items={kitchenItems}
          loans={kitchenLoans}
          maintenanceLogs={kitchenMaintenance}
          stockItems={kitchenStockItems}
          onNavigateTab={(t) => setSubTab(t)}
          onOpenAssetProfile={(item) => setProfileAsset(item)}
          onOpenQrScanner={() => setQrScannerOpen(true)}
          onSeedStarterData={handleSeedStarterData}
          canEdit={canEditAssets}
        />
      )}

      {/* Tab 2: Asset Registry + QR */}
      {subTab === 'registry' && (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 flex-1">
              <div className="relative flex-1 min-w-[210px] max-w-xs">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="ค้นหารหัส, เลขทะเบียน, ชื่ออุปกรณ์, ผู้รับผิดชอบ..."
                  className="w-full h-9 pl-9 pr-3 border border-slate-300 rounded-lg text-xs"
                />
              </div>
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="h-9 px-2.5 border border-slate-300 rounded-lg text-xs"
              >
                <option value="all">ทุกหมวดอุปกรณ์ (5 หมวด)</option>
                {KITCHEN_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="h-9 px-2.5 border border-slate-300 rounded-lg text-xs"
              >
                <option value="all">ทุกสถานะ (6 สถานะ)</option>
                {KITCHEN_OPERATIONAL_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>

            {canEditAssets && (
              <button
                type="button"
                onClick={() => {
                  setEditingAsset(null);
                  setAssetModalOpen(true);
                }}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#0F2744] rounded-lg hover:bg-[#16365C] whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                เพิ่มอุปกรณ์ครัวใหม่
              </button>
            )}
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            {filteredAssets.length === 0 ? (
              <div className="p-10 text-center space-y-2">
                <Package className="w-8 h-8 text-slate-300 mx-auto" />
                <div className="text-sm font-medium text-slate-700">
                  ไม่พบอุปกรณ์ครัวในทะเบียนตามเงื่อนไขที่เลือก
                </div>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <tr>
                      <th className="py-2.5 px-3 font-semibold">รหัส / เลขทะเบียน</th>
                      <th className="py-2.5 px-3 font-semibold">ชื่ออุปกรณ์ & ยี่ห้อ/รุ่น</th>
                      <th className="py-2.5 px-3 font-semibold">หมวด / ประเภท</th>
                      <th className="py-2.5 px-3 font-semibold text-right">คงเหลือ / ทั้งหมด</th>
                      <th className="py-2.5 px-3 font-semibold text-right">มูลค่า (฿)</th>
                      <th className="py-2.5 px-3 font-semibold">สถานที่ / ผู้รับผิดชอบ</th>
                      <th className="py-2.5 px-3 font-semibold">สถานะ</th>
                      <th className="py-2.5 px-3 font-semibold text-right">จัดการ & QR</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredAssets.map((item) => {
                      const st = normalizeKitchenStatus(item);
                      const style = KITCHEN_STATUS_STYLE[st];
                      return (
                        <tr key={item.id} className="hover:bg-slate-50">
                          <td className="py-2.5 px-3 whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => setProfileAsset(item)}
                              className="font-mono font-bold text-[#0F2744] hover:underline"
                            >
                              {item.code}
                            </button>
                            {item.registryNumber && (
                              <div className="font-mono text-[11px] text-slate-500">
                                {item.registryNumber}
                              </div>
                            )}
                          </td>
                          <td className="py-2.5 px-3">
                            <button
                              type="button"
                              onClick={() => setProfileAsset(item)}
                              className="text-left font-medium text-slate-900 hover:text-[#0F2744]"
                            >
                              {item.name}
                            </button>
                            <div className="text-[11px] text-slate-500">
                              {[item.brand, item.model].filter(Boolean).join(' ') || '-'}
                              {item.serialNumber ? ` · S/N: ${item.serialNumber}` : ''}
                            </div>
                          </td>
                          <td className="py-2.5 px-3 text-slate-700">
                            <div>{item.category}</div>
                            <div className="text-[11px] text-slate-500">{item.subType || '-'}</div>
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono font-semibold tabular-nums whitespace-nowrap">
                            {item.availableStock} / {item.totalStock} {item.unit}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                            {typeof item.costPrice === 'number' && item.costPrice > 0
                              ? item.costPrice.toLocaleString('th-TH')
                              : '-'}
                          </td>
                          <td className="py-2.5 px-3 text-slate-700">
                            <div className="truncate max-w-[180px]">{item.location || '-'}</div>
                            <div className="text-[11px] text-slate-500 truncate max-w-[180px]">
                              {item.custodianName || '-'}
                            </div>
                          </td>
                          <td className="py-2.5 px-3 whitespace-nowrap">
                            <span className={`font-semibold ${style.textClass}`}>{style.label}</span>
                          </td>
                          <td className="py-2.5 px-3">
                            <div className="flex items-center justify-end gap-1">
                              <button
                                type="button"
                                onClick={() => setProfileAsset(item)}
                                className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-[#0F2744] bg-slate-50 border border-slate-300 rounded hover:bg-slate-100 whitespace-nowrap"
                                title="ดูโปรไฟล์ & QR Code"
                              >
                                <QrCode className="w-3 h-3" />
                                QR
                              </button>
                              {item.availableStock > 0 && st === 'พร้อมใช้งาน' && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setBorrowInitialAsset(item);
                                    setBorrowCreateOpen(true);
                                  }}
                                  className="px-2 py-1 text-[11px] font-medium text-blue-800 bg-blue-50 border border-blue-200 rounded hover:bg-blue-100 whitespace-nowrap"
                                >
                                  ยืม
                                </button>
                              )}
                              {canEditAssets && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingAsset(item);
                                    setAssetModalOpen(true);
                                  }}
                                  className="p-1 text-slate-600 hover:bg-slate-100 rounded"
                                  title="แก้ไข"
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                </button>
                              )}
                              {canDeleteAssets && (
                                <button
                                  type="button"
                                  onClick={() => handleDeleteAsset(item)}
                                  className="p-1 text-red-600 hover:bg-red-50 rounded"
                                  title="ลบ"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Tab 3: 4-Step Borrow & Return Workflow */}
      {subTab === 'loans' && (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 flex-1">
              <div className="relative flex-1 min-w-[200px] max-w-xs">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={loanSearch}
                  onChange={(e) => setLoanSearch(e.target.value)}
                  placeholder="ค้นหาเลขที่ใบยืม, ชื่อผู้ยืม, หน่วยงาน..."
                  className="w-full h-9 pl-9 pr-3 border border-slate-300 rounded-lg text-xs"
                />
              </div>
              <select
                value={loanFilter}
                onChange={(e) => setLoanFilter(e.target.value as LoanFilter)}
                className="h-9 px-2.5 border border-slate-300 rounded-lg text-xs"
              >
                <option value="all">ทุกสถานะ ({kitchenLoans.length})</option>
                <option value="pending">รออนุมัติ / รอจ่าย (ขั้นที่ 1-3)</option>
                <option value="borrowed">กำลังถูกยืม (ขั้นที่ 4)</option>
                <option value="overdue">ค้างส่งคืน (เกินกำหนด)</option>
                <option value="returned">คืนแล้ว</option>
                <option value="rejected">ไม่อนุมัติ</option>
              </select>
            </div>

            <button
              type="button"
              onClick={() => {
                setBorrowInitialAsset(null);
                setBorrowCreateOpen(true);
              }}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#0F2744] rounded-lg hover:bg-[#16365C] whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              สร้างใบขอยืมอุปกรณ์ (4 ขั้นตอน)
            </button>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            {filteredLoans.length === 0 ? (
              <div className="p-10 text-center text-xs text-slate-500">
                ยังไม่มีใบยืม-คืนอุปกรณ์ครัวในระบบ
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <tr>
                      <th className="py-2.5 px-3 font-semibold">เลขที่ใบยืม</th>
                      <th className="py-2.5 px-3 font-semibold">ผู้ยืม / หน่วยงาน</th>
                      <th className="py-2.5 px-3 font-semibold">รายการอุปกรณ์ที่ยืม</th>
                      <th className="py-2.5 px-3 font-semibold">วันที่ยืม - กำหนดคืน</th>
                      <th className="py-2.5 px-3 font-semibold">ขั้นตอน / สถานะ</th>
                      <th className="py-2.5 px-3 font-semibold text-right">ดำเนินการ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredLoans.map((loan) => {
                      const isOverdue =
                        loan.status === 'borrowed' && Boolean(loan.dueDate && loan.dueDate < todayIso);
                      const meta = KITCHEN_LOAN_STATUS_META[loan.status] || KITCHEN_LOAN_STATUS_META.borrowed;
                      return (
                        <tr key={loan.id} className="hover:bg-slate-50">
                          <td className="py-2.5 px-3 font-mono font-bold text-[#0F2744] whitespace-nowrap">
                            {loan.docNumber}
                          </td>
                          <td className="py-2.5 px-3">
                            <div className="font-medium text-slate-900">{loan.borrowerName}</div>
                            <div className="text-[11px] text-slate-500">
                              {loan.borrowerDepartment || '-'}
                              {loan.borrowerPhone ? ` · ${loan.borrowerPhone}` : ''}
                            </div>
                          </td>
                          <td className="py-2.5 px-3">
                            <div className="text-slate-900">
                              {loan.items
                                .map((it) => `${it.itemName} (${it.quantity} ${it.unit})`)
                                .join(', ')}
                            </div>
                            <div className="text-[11px] text-slate-500 truncate max-w-xs">
                              {loan.purpose}
                            </div>
                          </td>
                          <td className="py-2.5 px-3 font-mono tabular-nums whitespace-nowrap text-slate-700">
                            <div>ยืม {formatThaiDate(loan.borrowDate)}</div>
                            <div className={isOverdue ? 'text-red-700 font-semibold' : ''}>
                              คืน {formatThaiDate(loan.dueDate)}
                            </div>
                          </td>
                          <td className="py-2.5 px-3">
                            <span
                              className={`font-semibold whitespace-nowrap ${
                                isOverdue ? 'text-red-700' : meta.textClass
                              }`}
                            >
                              {isOverdue
                                ? 'เกินกำหนดคืน'
                                : loan.status === 'returned'
                                  ? `คืนแล้ว (${loan.returnedCondition || 'ปกติ'})`
                                  : meta.label}
                            </span>
                          </td>
                          <td className="py-2.5 px-3">
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => setActionLoan(loan)}
                                className="px-2.5 py-1.5 text-[11px] font-medium text-white bg-[#0F2744] rounded-lg hover:bg-[#16365C] whitespace-nowrap"
                              >
                                {loan.status === 'returned' || loan.status === 'rejected'
                                  ? 'ดูรายละเอียด'
                                  : loan.status === 'borrowed'
                                    ? 'ตรวจรับคืน'
                                    : 'พิจารณา / จ่ายของ'}
                              </button>
                              <button
                                type="button"
                                onClick={() => handlePrintLoanSlip(loan)}
                                className="p-1.5 text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-100"
                                title="พิมพ์ใบยืม-คืน PDF"
                              >
                                <Printer className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Tab 4: Mobile-Friendly Maintenance */}
      {subTab === 'maintenance' && (
        <KitchenMaintenanceTab
          items={kitchenItems}
          maintenanceLogs={kitchenMaintenance}
          currentStaff={currentStaff}
          canManage={canEditAssets}
          onSaveMaintenance={handleSaveMaintenance}
          onDeleteMaintenance={async (id) => {
            await removeRecord('kitchen_maintenance', id);
            showToast('ลบใบแจ้งซ่อมเรียบร้อยแล้ว');
          }}
        />
      )}

      {/* Tab 5: Tableware & Consumables Stock */}
      {subTab === 'stock' && (
        <KitchenStockTab
          stockItems={kitchenStockItems}
          stockTxns={kitchenStockTxns}
          currentStaff={currentStaff}
          canEdit={canEditAssets}
          onSaveStockItem={async (item, isNew) => {
            await saveRecord('kitchen_stock', item, isNew);
            showToast(isNew ? `เพิ่มรายการ ${item.name} เรียบร้อย` : `อัปเดต ${item.name} เรียบร้อย`);
          }}
          onRecordStockTxn={handleRecordStockTxn}
          onDeleteStockItem={async (id) => {
            await removeRecord('kitchen_stock', id);
            showToast('ลบรายการสต็อกวัสดุเรียบร้อยแล้ว');
          }}
        />
      )}

      {/* Tab 6: 10 Reports */}
      {subTab === 'reports' && (
        <KitchenReportsTab
          items={kitchenItems}
          loans={kitchenLoans}
          maintenanceLogs={kitchenMaintenance}
          stockItems={kitchenStockItems}
          stockTxns={kitchenStockTxns}
          onPrintPreview={openPrintPreview}
        />
      )}

      {/* Modals */}
      <KitchenAssetModal
        open={assetModalOpen}
        editingItem={editingAsset}
        existingCount={kitchenItems.length}
        staff={staff}
        currentUserId={currentStaff?.id || 'local'}
        onClose={() => setAssetModalOpen(false)}
        onSave={handleSaveAsset}
      />

      <KitchenAssetProfileModal
        asset={profileAsset}
        loans={kitchenLoans}
        maintenanceLogs={kitchenMaintenance}
        canEdit={canEditAssets}
        onClose={() => setProfileAsset(null)}
        onEdit={(item) => {
          setProfileAsset(null);
          setEditingAsset(item);
          setAssetModalOpen(true);
        }}
        onBorrowAsset={(item) => {
          setProfileAsset(null);
          setBorrowInitialAsset(item);
          setBorrowCreateOpen(true);
        }}
        onReportRepair={(item) => {
          setProfileAsset(null);
          setSubTab('maintenance');
          showToast(`เปิดแท็บแจ้งซ่อมสำหรับ ${item.code} ${item.name}`);
        }}
        onPrintSticker={(title, fileName, html) => openPrintPreview(title, fileName, html)}
      />

      <KitchenQrScannerModal
        open={qrScannerOpen}
        items={kitchenItems}
        onClose={() => setQrScannerOpen(false)}
        onSelectAsset={(asset) => {
          setQrScannerOpen(false);
          setProfileAsset(asset);
        }}
      />

      <KitchenBorrowCreateModal
        open={borrowCreateOpen}
        items={kitchenItems}
        staff={staff}
        currentStaff={currentStaff}
        initialAsset={borrowInitialAsset}
        canDirectIssue={canEditAssets}
        onClose={() => setBorrowCreateOpen(false)}
        onSubmitLoan={handleCreateLoan}
      />

      <KitchenLoanActionModal
        loan={actionLoan}
        currentStaff={currentStaff}
        canSupervisorReview={canApproveTier1}
        canManagerApprove={canApproveTier2 || canManageRegistry}
        canIssueEquipment={canEditAssets || actionLoan?.createdBy === currentStaff?.id}
        onClose={() => setActionLoan(null)}
        onSupervisorDecision={handleSupervisorDecision}
        onManagerDecision={handleManagerDecision}
        onIssueHandover={handleIssueHandover}
        onReturnEquipment={handleReturnEquipment}
      />
    </div>
  );
};
