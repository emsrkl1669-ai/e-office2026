import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Ambulance,
  ArrowLeftRight,
  BellRing,
  CheckCircle2,
  ClipboardCheck,
  Edit3,
  Package,
  PenTool,
  Plus,
  Printer,
  QrCode,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import { MedicalAssetFormModal } from '../components/MedicalAssetFormModal';
import {
  MedicalAssetProfileModal,
  MedicalQrScannerModal,
} from '../components/MedicalAssetProfileModal';
import { MedicalMaintenanceModal } from '../components/MedicalMaintenanceModal';
import { MedicalReportsTab } from '../components/MedicalReportsTab';
import { SignaturePadModal } from '../components/SignaturePadModal';
import { useEOffice } from '../context/EOfficeContext';
import { MANAGER_NAME, MANAGER_POSITION, ORG_ID } from '../data/seedData';
import {
  buildStarterMedicalAssets,
  computeMedicalAlerts,
  MEDICAL_ALERT_META,
  MEDICAL_CATEGORY_CATALOG,
  MEDICAL_OPERATIONAL_STATUSES,
  MedicalAlertType,
} from '../data/medicalEquipmentData';
import {
  ElectronicSignature,
  EquipmentLoan,
  InventoryItem,
  LoanLineItem,
  LoanReturnCondition,
  MedicalMaintenanceLog,
  MedicalMaintenanceTier,
  RepairRequest,
} from '../types/eoffice';
import {
  escapeHtml,
  renderOfficialHeaderHtml,
  renderSignatureBlockHtml,
} from '../utils/exportUtils';
import { formatThaiDate, getNextThaiRunningNumber } from '../utils/leaveCalculator';

type MedicalSubTab = 'registry' | 'maintenance' | 'alerts' | 'loans' | 'reports';
type LoanSubFilter = 'all' | 'borrowed' | 'overdue' | 'lost' | 'damaged' | 'returned_ok';

interface MedicalEquipmentModuleProps {
  initialAssetId?: string | null;
  onConsumeInitialAssetId?: () => void;
}

export const MedicalEquipmentModule: React.FC<MedicalEquipmentModuleProps> = ({
  initialAssetId,
  onConsumeInitialAssetId,
}) => {
  const {
    medicalItems,
    medicalLoans,
    medicalMaintenanceLogs,
    repairs,
    vehicles,
    staff,
    currentStaff,
    canManageRegistry,
    canApproveTier2,
    saveRecord,
    removeRecord,
    pushNotification,
    openPrintPreview,
  } = useEOffice();

  const [subTab, setSubTab] = useState<MedicalSubTab>('registry');
  const [searchTerm, setSearchTerm] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [vehicleFilter, setVehicleFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');

  // Maintenance tab filters
  const [tierFilter, setTierFilter] = useState<'all' | MedicalMaintenanceTier>('all');

  // Alert tab filters
  const [alertTypeFilter, setAlertTypeFilter] = useState<'all' | MedicalAlertType>('all');
  const [alertLeadDays, setAlertLeadDays] = useState<number>(45);
  const [toastMsg, setToastMsg] = useState('');

  // Loan tab filters
  const [loanFilter, setLoanFilter] = useState<LoanSubFilter>('all');

  // Modals
  const [formModalOpen, setFormModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<InventoryItem | null>(null);
  const [profileAsset, setProfileAsset] = useState<InventoryItem | null>(null);
  const [qrScannerOpen, setQrScannerOpen] = useState(false);

  const [maintModalOpen, setMaintModalOpen] = useState(false);
  const [maintInitialAsset, setMaintInitialAsset] = useState<InventoryItem | null>(null);

  // Borrow modal
  const [borrowModalOpen, setBorrowModalOpen] = useState(false);
  const [borrowerName, setBorrowerName] = useState('');
  const [borrowerDepartment, setBorrowerDepartment] = useState('ฝ่ายปฏิบัติการกู้ชีพ EMS');
  const [borrowerPhone, setBorrowerPhone] = useState('');
  const [purpose, setPurpose] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [selectedLines, setSelectedLines] = useState<LoanLineItem[]>([]);
  const [borrowSig, setBorrowSig] = useState<ElectronicSignature | undefined>(undefined);
  const [borrowError, setBorrowError] = useState('');
  const [borrowSigPadOpen, setBorrowSigPadOpen] = useState(false);

  // Return modal
  const [returnTargetLoan, setReturnTargetLoan] = useState<EquipmentLoan | null>(null);
  const [returnCondition, setReturnCondition] = useState<LoanReturnCondition>('ปกติ');
  const [returnNotes, setReturnNotes] = useState('');
  const [returnSigPadOpen, setReturnSigPadOpen] = useState(false);

  // Manager loan approval
  const [approveLoanTarget, setApproveLoanTarget] = useState<EquipmentLoan | null>(null);

  // Quick repair modal from medical module
  const [repairAssetTarget, setRepairAssetTarget] = useState<InventoryItem | null>(null);
  const [repairIssue, setRepairIssue] = useState('');
  const [repairCost, setRepairCost] = useState(0);
  const [repairSaving, setRepairSaving] = useState(false);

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

  // Open asset profile automatically when QR deep link (?medAssetId=...) is present
  useEffect(() => {
    if (!initialAssetId) return;
    const found = medicalItems.find(
      (i) => i.id === initialAssetId || i.code === initialAssetId
    );
    if (found) {
      setSubTab('registry');
      setProfileAsset(found);
      onConsumeInitialAssetId?.();
    }
  }, [initialAssetId, medicalItems, onConsumeInitialAssetId]);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => setToastMsg(''), 4000);
  };

  const todayIso = new Date().toISOString().slice(0, 10);

  const allAlerts = useMemo(
    () => computeMedicalAlerts(medicalItems, alertLeadDays),
    [medicalItems, alertLeadDays]
  );

  const overdueLoans = useMemo(
    () =>
      medicalLoans.filter(
        (l) => l.status === 'borrowed' && l.dueDate && l.dueDate < todayIso
      ),
    [medicalLoans, todayIso]
  );

  const lostLoans = useMemo(
    () => medicalLoans.filter((l) => l.returnedCondition === 'สูญหาย'),
    [medicalLoans]
  );

  const damagedLoans = useMemo(
    () => medicalLoans.filter((l) => l.returnedCondition === 'ชำรุด'),
    [medicalLoans]
  );

  // KPI metrics
  const kpiStats = useMemo(() => {
    const totalCount = medicalItems.length;
    const totalUnits = medicalItems.reduce((s, i) => s + (i.totalStock || 0), 0);
    const totalValue = medicalItems.reduce(
      (s, i) => s + (i.costPrice || 0) * (i.totalStock || 1),
      0
    );
    const readyCount = medicalItems.filter(
      (i) => (i.operationalStatus || 'ใช้งานปกติ') === 'ใช้งานปกติ'
    ).length;
    const issueCount = medicalItems.filter((i) => {
      const st = i.operationalStatus || 'ใช้งานปกติ';
      return st === 'ส่งซ่อม' || st === 'ชำรุด';
    }).length;
    const activeBorrowed = medicalLoans.filter((l) => l.status === 'borrowed').length;

    return {
      totalCount,
      totalUnits,
      totalValue,
      readyCount,
      issueCount,
      alertCount: allAlerts.length,
      overdueAlertCount: allAlerts.filter((a) => a.severity === 'overdue').length,
      activeBorrowed,
      overdueLoanCount: overdueLoans.length,
    };
  }, [medicalItems, medicalLoans, allAlerts, overdueLoans.length]);

  const vehicleOptions = useMemo(() => {
    const set = new Set<string>();
    vehicles.forEach((v) => set.add(`${v.callsign} (${v.plateNumber})`));
    medicalItems.forEach((i) => {
      if (i.assignedVehicleCallsign) set.add(i.assignedVehicleCallsign);
    });
    return Array.from(set);
  }, [vehicles, medicalItems]);

  const filteredItems = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return [...medicalItems]
      .filter((item) => {
        if (categoryFilter !== 'all' && item.category !== categoryFilter) return false;
        if (vehicleFilter !== 'all') {
          if (vehicleFilter === '__none__') {
            if (item.assignedVehicleCallsign) return false;
          } else if (item.assignedVehicleCallsign !== vehicleFilter) {
            return false;
          }
        }
        if (statusFilter !== 'all') {
          if ((item.operationalStatus || 'ใช้งานปกติ') !== statusFilter) return false;
        }
        if (!q) return true;
        return (
          item.code.toLowerCase().includes(q) ||
          (item.registryNumber || '').toLowerCase().includes(q) ||
          item.name.toLowerCase().includes(q) ||
          item.category.toLowerCase().includes(q) ||
          (item.subType || '').toLowerCase().includes(q) ||
          (item.brand || '').toLowerCase().includes(q) ||
          (item.model || '').toLowerCase().includes(q) ||
          (item.serialNumber || '').toLowerCase().includes(q) ||
          (item.assignedVehicleCallsign || '').toLowerCase().includes(q) ||
          (item.custodianName || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => a.code.localeCompare(b.code, 'th'));
  }, [medicalItems, searchTerm, categoryFilter, vehicleFilter, statusFilter]);

  const filteredLogs = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return [...medicalMaintenanceLogs]
      .filter((log) => {
        if (tierFilter !== 'all' && log.checkTier !== tierFilter) return false;
        if (!q) return true;
        return (
          log.assetCode.toLowerCase().includes(q) ||
          log.assetName.toLowerCase().includes(q) ||
          log.inspectorName.toLowerCase().includes(q) ||
          log.logType.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => b.performedDate.localeCompare(a.performedDate));
  }, [medicalMaintenanceLogs, tierFilter, searchTerm]);

  const filteredAlerts = useMemo(() => {
    return allAlerts.filter((a) => {
      if (alertTypeFilter !== 'all' && a.alertType !== alertTypeFilter) return false;
      return true;
    });
  }, [allAlerts, alertTypeFilter]);

  const filteredLoans = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return [...medicalLoans]
      .filter((l) => {
        const isOverdue = l.status === 'borrowed' && l.dueDate < todayIso;
        if (loanFilter === 'borrowed' && l.status !== 'borrowed') return false;
        if (loanFilter === 'overdue' && !isOverdue) return false;
        if (loanFilter === 'lost' && l.returnedCondition !== 'สูญหาย') return false;
        if (loanFilter === 'damaged' && l.returnedCondition !== 'ชำรุด') return false;
        if (
          loanFilter === 'returned_ok' &&
          !(l.status === 'returned' && (!l.returnedCondition || l.returnedCondition === 'ปกติ'))
        ) {
          return false;
        }
        if (!q) return true;
        return (
          l.docNumber.toLowerCase().includes(q) ||
          l.borrowerName.toLowerCase().includes(q) ||
          (l.borrowerDepartment || '').toLowerCase().includes(q) ||
          l.purpose.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => b.docNumber.localeCompare(a.docNumber));
  }, [medicalLoans, loanFilter, searchTerm, todayIso]);

  const handleLoadStarterSamples = async () => {
    const starters = buildStarterMedicalAssets(currentStaff?.id || 'local');
    let added = 0;
    for (const item of starters) {
      const exists = medicalItems.some(
        (existing) => existing.id === item.id || existing.code === item.code
      );
      if (!exists) {
        await saveRecord('medical_items', item, true);
        added += 1;
      }
    }
    showToast(
      added > 0
        ? `นำเข้าตัวอย่างครุภัณฑ์เริ่มต้น RK-MED-001 ถึง RK-MED-005 สำเร็จ (${added} รายการ)`
        : 'มีรายการตัวอย่าง RK-MED-001 ถึง RK-MED-005 อยู่ในทะเบียนแล้ว'
    );
  };

  const handleSaveAsset = async (item: InventoryItem, isNew: boolean) => {
    await saveRecord('medical_items', item, isNew);
    if (profileAsset && profileAsset.id === item.id) {
      setProfileAsset(item);
    }
    showToast(
      isNew
        ? `ลงทะเบียนครุภัณฑ์ ${item.code} เรียบร้อยแล้ว`
        : `บันทึกการแก้ไข ${item.code} เรียบร้อยแล้ว`
    );
  };

  const handleSaveMaintenanceLog = async (
    log: MedicalMaintenanceLog,
    updatedAsset?: InventoryItem
  ) => {
    await saveRecord('medical_maintenance_logs', log, true);
    if (updatedAsset) {
      await saveRecord('medical_items', updatedAsset, false);
      if (profileAsset && profileAsset.id === updatedAsset.id) {
        setProfileAsset(updatedAsset);
      }
    }
    if (log.overallResult === 'fail') {
      await pushNotification(
        `ตรวจพบปัญหาครุภัณฑ์ ${log.assetCode}`,
        `${log.assetName} ไม่ผ่านการตรวจ${log.logType} โดย ${log.inspectorName}`,
        'medical_alert'
      );
    }
    showToast(`บันทึกการตรวจ${log.logType} (${log.assetCode}) เรียบร้อยแล้ว`);
  };

  const handleBroadcastAlerts = async () => {
    const urgentOrOverdue = allAlerts.filter((a) => a.severity !== 'upcoming');
    if (urgentOrOverdue.length === 0) {
      showToast('ไม่มีรายการเร่งด่วนหรือเกินกำหนดในขณะนี้');
      return;
    }
    await pushNotification(
      `แจ้งเตือนครุภัณฑ์การแพทย์ครบกำหนด ${urgentOrOverdue.length} รายการ`,
      urgentOrOverdue
        .slice(0, 3)
        .map((a) => `${a.asset.code} (${MEDICAL_ALERT_META[a.alertType].shortLabel})`)
        .join(', '),
      'medical_alert'
    );
    showToast(`ส่งแจ้งเตือนเข้าระบบ Real-Time แล้ว (${urgentOrOverdue.length} รายการ)`);
  };

  // Borrow Handlers
  const openBorrowModal = () => {
    setBorrowerName(currentStaff?.fullName || '');
    setBorrowerDepartment(currentStaff?.department || 'ฝ่ายปฏิบัติการกู้ชีพ EMS');
    setBorrowerPhone(currentStaff?.phone || '');
    setPurpose('');
    const nextWeek = new Date();
    nextWeek.setDate(nextWeek.getDate() + 7);
    setDueDate(nextWeek.toISOString().slice(0, 10));
    setSelectedLines([]);
    setBorrowSig(undefined);
    setBorrowError('');
    setBorrowModalOpen(true);
  };

  const toggleBorrowItem = (item: InventoryItem, qty: number) => {
    setSelectedLines((prev) => {
      if (qty <= 0) return prev.filter((l) => l.itemId !== item.id);
      const boundedQty = Math.min(qty, item.availableStock);
      const exists = prev.find((l) => l.itemId === item.id);
      if (exists) {
        return prev.map((l) => (l.itemId === item.id ? { ...l, quantity: boundedQty } : l));
      }
      return [
        ...prev,
        {
          itemId: item.id,
          itemCode: item.code,
          itemName: item.name,
          unit: item.unit,
          quantity: boundedQty,
        },
      ];
    });
  };

  const handleConfirmBorrow = async (e: React.FormEvent) => {
    e.preventDefault();
    setBorrowError('');
    if (!borrowerName.trim() || !purpose.trim()) {
      setBorrowError('กรุณาระบุชื่อผู้ยืมและวัตถุประสงค์การใช้งาน');
      return;
    }
    if (selectedLines.length === 0) {
      setBorrowError('กรุณาเลือกครุภัณฑ์ที่ต้องการยืมอย่างน้อย 1 รายการ');
      return;
    }

    const existingNums = medicalLoans.map((l) =>
      l.docNumber.startsWith('ยพ-') ? l.docNumber.slice(3) : l.docNumber
    );
    const docNum = `ยพ-${getNextThaiRunningNumber(existingNums)}`;

    const newLoan: EquipmentLoan = {
      id: `medical_loan_${Date.now()}`,
      orgId: ORG_ID,
      docNumber: docNum,
      borrowerName: borrowerName.trim(),
      borrowerDepartment: borrowerDepartment.trim() || undefined,
      borrowerPhone: borrowerPhone.trim() || undefined,
      purpose: purpose.trim(),
      borrowDate: todayIso,
      dueDate,
      items: selectedLines,
      status: 'borrowed',
      borrowerSignature: borrowSig,
      createdBy: currentStaff?.id || 'local',
    };

    for (const line of selectedLines) {
      const target = medicalItems.find((i) => i.id === line.itemId);
      if (target) {
        await saveRecord(
          'medical_items',
          {
            ...target,
            availableStock: Math.max(0, target.availableStock - line.quantity),
          },
          false
        );
      }
    }

    await saveRecord('medical_loans', newLoan, true);
    await pushNotification(
      `ยืมครุภัณฑ์ทางการแพทย์ ${newLoan.docNumber}`,
      `${newLoan.borrowerName} ยืม ${selectedLines.length} รายการ`,
      'loan'
    );
    setBorrowModalOpen(false);
    setSubTab('loans');
    showToast(`บันทึกใบยืม ${newLoan.docNumber} และตัดสต็อกเรียบร้อยแล้ว`);
  };

  const handleCompleteReturnWithSig = async (staffSig: ElectronicSignature) => {
    if (!returnTargetLoan) return;
    const loan = returnTargetLoan;

    for (const line of loan.items) {
      const target = medicalItems.find((i) => i.id === line.itemId);
      if (!target) continue;
      if (returnCondition === 'ปกติ') {
        await saveRecord(
          'medical_items',
          {
            ...target,
            availableStock: Math.min(target.totalStock, target.availableStock + line.quantity),
          },
          false
        );
      } else if (returnCondition === 'ชำรุด') {
        await saveRecord(
          'medical_items',
          {
            ...target,
            availableStock: Math.min(target.totalStock, target.availableStock + line.quantity),
            operationalStatus: 'ชำรุด',
            condition: 'ชำรุดจากการยืมใช้งาน',
          },
          false
        );
      } else if (returnCondition === 'สูญหาย') {
        await saveRecord(
          'medical_items',
          {
            ...target,
            totalStock: Math.max(0, target.totalStock - line.quantity),
            operationalStatus: target.totalStock - line.quantity <= 0 ? 'พักใช้งาน' : target.operationalStatus,
            notes: `${target.notes ? `${target.notes} | ` : ''}สูญหายจากใบยืม ${loan.docNumber}`,
          },
          false
        );
      }
    }

    const updatedLoan: EquipmentLoan = {
      ...loan,
      status: 'returned',
      returnDate: todayIso,
      returnedCondition: returnCondition,
      returnedByName: currentStaff?.fullName || staffSig.signerName,
      returnNotes: returnNotes.trim() || undefined,
      staffSignature: staffSig,
    };

    await saveRecord('medical_loans', updatedLoan, false);
    await pushNotification(
      `รับคืนครุภัณฑ์ ${loan.docNumber} (${returnCondition})`,
      `ตรวจรับคืนโดย ${currentStaff?.fullName || staffSig.signerName}`,
      returnCondition === 'ปกติ' ? 'loan' : 'medical_alert'
    );
    setReturnTargetLoan(null);
    setReturnNotes('');
    showToast(`บันทึกการคืน ${loan.docNumber} สภาพ "${returnCondition}" เรียบร้อยแล้ว`);
  };

  const handleApproveLoan = async (loan: EquipmentLoan, approverSig: ElectronicSignature) => {
    await saveRecord(
      'medical_loans',
      {
        ...loan,
        approverSignature: approverSig,
      },
      false
    );
    await pushNotification(
      `อนุมัติใบยืม-คืน ${loan.docNumber}`,
      `อนุมัติโดย ${approverSig.signerName}`,
      'approval'
    );
  };

  const handleSubmitQuickRepair = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!repairAssetTarget || !repairIssue.trim()) return;
    setRepairSaving(true);
    try {
      const existingNums = repairs.map((r) =>
        r.docNumber.startsWith('ซ่อม-') ? r.docNumber.slice(5) : r.docNumber
      );
      const docNum = `ซ่อม-${getNextThaiRunningNumber(existingNums)}`;
      const payload: RepairRequest = {
        id: `rep_${Date.now()}`,
        orgId: ORG_ID,
        docNumber: docNum,
        category: 'medical',
        subCategory: repairAssetTarget.subType || repairAssetTarget.category,
        assetName: `${repairAssetTarget.code} ${repairAssetTarget.name}`,
        locationOrPlate:
          repairAssetTarget.assignedVehicleCallsign ||
          repairAssetTarget.installLocation ||
          repairAssetTarget.location ||
          '-',
        issueDescription: repairIssue.trim(),
        estimatedCost: Number(repairCost) || 0,
        status: 'pending',
        reporterName: currentStaff?.fullName || '-',
        createdBy: currentStaff?.id || 'local',
      };
      await saveRecord('repairs', payload, true);
      await saveRecord(
        'medical_items',
        {
          ...repairAssetTarget,
          operationalStatus: 'ส่งซ่อม',
          condition: 'ส่งซ่อมบำรุง',
        },
        false
      );
      await pushNotification(
        `ส่งซ่อมครุภัณฑ์ ${repairAssetTarget.code}`,
        `${payload.docNumber}: ${payload.issueDescription}`,
        'repair'
      );
      setRepairAssetTarget(null);
      setRepairIssue('');
      setRepairCost(0);
      showToast(`เปิดใบแจ้งซ่อม ${docNum} และปรับสถานะเป็น "ส่งซ่อม" แล้ว`);
    } finally {
      setRepairSaving(false);
    }
  };

  const printLoanSlip = (loan: EquipmentLoan) => {
    const rowsHtml = loan.items
      .map(
        (l, idx) => `
          <tr>
            <td style="border:1px solid #cbd5e1;padding:6px;text-align:center;">${idx + 1}</td>
            <td style="border:1px solid #cbd5e1;padding:6px;font-family:monospace;">${escapeHtml(l.itemCode)}</td>
            <td style="border:1px solid #cbd5e1;padding:6px;">${escapeHtml(l.itemName)}</td>
            <td style="border:1px solid #cbd5e1;padding:6px;text-align:right;">${l.quantity} ${escapeHtml(l.unit)}</td>
          </tr>`
      )
      .join('');

    const html = `
      ${renderOfficialHeaderHtml('ใบยืม-คืนครุภัณฑ์ทางการแพทย์', loan.docNumber)}
      <div style="font-size:13px;line-height:1.6;margin-bottom:12px;">
        <div><strong>ผู้ขอยืม:</strong> ${escapeHtml(loan.borrowerName)} ${
      loan.borrowerDepartment ? `(${escapeHtml(loan.borrowerDepartment)})` : ''
    } · <strong>โทร:</strong> ${escapeHtml(loan.borrowerPhone || '-')}</div>
        <div><strong>วัตถุประสงค์:</strong> ${escapeHtml(loan.purpose)}</div>
        <div><strong>วันที่ยืม:</strong> ${escapeHtml(formatThaiDate(loan.borrowDate))} · <strong>กำหนดคืน:</strong> ${escapeHtml(formatThaiDate(loan.dueDate))} · <strong>สถานะ:</strong> ${
      loan.status === 'returned'
        ? `คืนแล้วเมื่อ ${formatThaiDate(loan.returnDate)} (สภาพ: ${escapeHtml(loan.returnedCondition || 'ปกติ')})`
        : 'กำลังยืมใช้งาน'
    }</div>
        ${loan.returnNotes ? `<div><strong>หมายเหตุการคืน:</strong> ${escapeHtml(loan.returnNotes)}</div>` : ''}
      </div>
      <table style="width:100%;border-collapse:collapse;font-size:12.5px;">
        <thead>
          <tr style="background:#f1f5f9;">
            <th style="border:1px solid #cbd5e1;padding:6px;width:45px;text-align:center;">ลำดับ</th>
            <th style="border:1px solid #cbd5e1;padding:6px;width:120px;">รหัสครุภัณฑ์</th>
            <th style="border:1px solid #cbd5e1;padding:6px;">รายการครุภัณฑ์ทางการแพทย์</th>
            <th style="border:1px solid #cbd5e1;padding:6px;width:95px;text-align:right;">จำนวน</th>
          </tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
      </table>
      <div style="margin-top:24px;display:grid;grid-template-columns:1fr 1fr 1fr;gap:12px;">
        ${renderSignatureBlockHtml('ผู้ยืมครุภัณฑ์', loan.borrowerSignature, loan.borrowerName)}
        ${renderSignatureBlockHtml('เจ้าหน้าที่ผู้ตรวจรับคืน', loan.staffSignature, loan.returnedByName || 'เจ้าหน้าที่คลังเวชภัณฑ์')}
        ${renderSignatureBlockHtml('ผู้อนุมัติ (ผู้จัดการ)', loan.approverSignature, MANAGER_NAME, MANAGER_POSITION)}
      </div>
    `;
    openPrintPreview(`ใบยืม-คืนครุภัณฑ์ ${loan.docNumber}`, `med_loan_${loan.docNumber}`, html);
  };

  const hasAnyStarterCode = medicalItems.some((i) => i.code.startsWith('RK-MED-00'));

  return (
    <div className="space-y-5">
      {/* Top Action Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-semibold text-slate-900">
            ระบบทะเบียนครุภัณฑ์ทางการแพทย์
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            ควบคุมดูแลอุปกรณ์กู้ชีพบนรถพยาบาล ห้องปฐมพยาบาล และศูนย์ปฏิบัติการ · ตรวจ PM / Calibration · QR Code · ยืม-คืน
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setQrScannerOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap"
          >
            <QrCode className="w-3.5 h-3.5 text-[#0F2744]" />
            สแกน / ค้นหา QR
          </button>
          <button
            type="button"
            onClick={openBorrowModal}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#0F2744] bg-blue-50 border border-blue-200 rounded-lg hover:bg-blue-100 whitespace-nowrap"
          >
            <ArrowLeftRight className="w-3.5 h-3.5" />
            ยืม-คืนครุภัณฑ์
          </button>
          {canEditAssets && (
            <button
              type="button"
              onClick={() => {
                setEditingItem(null);
                setFormModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#0F2744] rounded-lg hover:bg-[#16365C] whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              เพิ่มครุภัณฑ์ใหม่
            </button>
          )}
        </div>
      </div>

      {toastMsg && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-800 flex items-center justify-between">
          <span>{toastMsg}</span>
          <button
            type="button"
            onClick={() => setToastMsg('')}
            className="text-emerald-700 hover:underline"
          >
            ปิด
          </button>
        </div>
      )}

      {/* 4-Metric KPI Strip (Single Elevation) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">รายการครุภัณฑ์ในทะเบียน</div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="font-display text-2xl font-bold text-slate-900 tabular-nums">
              {kpiStats.totalCount}
            </span>
            <span className="text-xs text-slate-500 tabular-nums">
              รายการ ({kpiStats.totalUnits} ชิ้น)
            </span>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">มูลค่าครุภัณฑ์รวม</div>
          <div className="mt-1 flex items-baseline gap-1.5">
            <span className="font-display text-2xl font-bold text-slate-900 tabular-nums">
              {kpiStats.totalValue.toLocaleString('th-TH')}
            </span>
            <span className="text-xs text-slate-500">บาท</span>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">ความพร้อมใช้งาน</div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="font-display text-2xl font-bold text-emerald-700 tabular-nums">
              {kpiStats.readyCount}
            </span>
            <span className="text-xs text-slate-500 tabular-nums">
              ปกติ ·{' '}
              <span className={kpiStats.issueCount > 0 ? 'text-amber-700 font-semibold' : ''}>
                {kpiStats.issueCount} ส่งซ่อม/ชำรุด
              </span>
            </span>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">แจ้งเตือนครบกำหนด & ยืม-คืน</div>
          <div className="mt-1 flex items-baseline gap-2">
            <span
              className={`font-display text-2xl font-bold tabular-nums ${
                kpiStats.overdueAlertCount > 0 ? 'text-red-700' : 'text-amber-700'
              }`}
            >
              {kpiStats.alertCount}
            </span>
            <span className="text-xs text-slate-500 tabular-nums">
              แจ้งเตือน · ยืมอยู่ {kpiStats.activeBorrowed}
              {kpiStats.overdueLoanCount > 0 ? (
                <span className="text-red-700 font-semibold">
                  {' '}
                  (ค้างคืน {kpiStats.overdueLoanCount})
                </span>
              ) : null}
            </span>
          </div>
        </div>
      </div>

      {/* Main Segmented Navigation Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-2 flex items-center gap-1.5 overflow-x-auto">
        {(
          [
            { key: 'registry', label: `ทะเบียนครุภัณฑ์ (${medicalItems.length})` },
            {
              key: 'maintenance',
              label: `ตรวจสอบ & บำรุงรักษา (${medicalMaintenanceLogs.length})`,
            },
            { key: 'alerts', label: `แจ้งเตือนอัตโนมัติ (${allAlerts.length})` },
            { key: 'loans', label: `ยืม-คืน & ติดตาม (${medicalLoans.length})` },
            { key: 'reports', label: 'รายงานมาตรฐาน (9 รูปแบบ)' },
          ] as { key: MedicalSubTab; label: string }[]
        ).map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setSubTab(t.key)}
            className={`px-3.5 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
              subTab === t.key
                ? 'bg-[#0F2744] text-white'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* TAB 1: REGISTRY */}
      {subTab === 'registry' && (
        <div className="space-y-4">
          {/* Filter Bar */}
          <div className="bg-white border border-slate-200 rounded-xl p-3.5 flex flex-col lg:flex-row gap-2.5">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="ค้นหารหัส RK-MED, เลขทะเบียน, ชื่อครุภัณฑ์, S/N, ยี่ห้อ, รถพยาบาล, ผู้รับผิดชอบ..."
                className="w-full h-9 pl-9 pr-3 text-xs border border-slate-300 rounded-lg"
              />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="h-9 px-2.5 text-xs bg-white border border-slate-300 rounded-lg"
              >
                <option value="all">ทุกประเภทครุภัณฑ์</option>
                {MEDICAL_CATEGORY_CATALOG.map((c) => (
                  <option key={c.category} value={c.category}>
                    {c.category}
                  </option>
                ))}
              </select>

              <select
                value={vehicleFilter}
                onChange={(e) => setVehicleFilter(e.target.value)}
                className="h-9 px-2.5 text-xs bg-white border border-slate-300 rounded-lg"
              >
                <option value="all">ทุกจุดติดตั้ง / รถพยาบาล</option>
                <option value="__none__">คลังกลาง / ไม่ประจำรถ</option>
                {vehicleOptions.map((v) => (
                  <option key={v} value={v}>
                    {v}
                  </option>
                ))}
              </select>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="h-9 px-2.5 text-xs bg-white border border-slate-300 rounded-lg"
              >
                <option value="all">ทุกสถานะ</option>
                {MEDICAL_OPERATIONAL_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>

              {canEditAssets && !hasAnyStarterCode && (
                <button
                  type="button"
                  onClick={() => void handleLoadStarterSamples()}
                  className="inline-flex items-center gap-1.5 h-9 px-3 text-xs font-medium text-blue-900 bg-blue-50 border border-blue-200 rounded-lg hover:bg-blue-100 whitespace-nowrap"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  นำเข้าตัวอย่าง RK-MED-001..005
                </button>
              )}
            </div>
          </div>

          {/* Registry Table */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                    <th className="py-3 px-3.5">รหัส / เลขทะเบียน</th>
                    <th className="py-3 px-3.5">ครุภัณฑ์ / ยี่ห้อ / S/N</th>
                    <th className="py-3 px-3.5">ประเภท / ชนิด</th>
                    <th className="py-3 px-3.5">รถพยาบาล / จุดติดตั้ง</th>
                    <th className="py-3 px-3.5 text-right">คงเหลือ / มูลค่า</th>
                    <th className="py-3 px-3.5">สถานะ & รอบตรวจ</th>
                    <th className="py-3 px-3.5 text-right">จัดการ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {filteredItems.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-12 px-4 text-center">
                        <Package className="w-9 h-9 text-slate-300 mx-auto mb-2" />
                        <div className="text-sm font-medium text-slate-700">
                          {medicalItems.length === 0
                            ? 'ยังไม่มีข้อมูลทะเบียนครุภัณฑ์ทางการแพทย์'
                            : 'ไม่พบครุภัณฑ์ที่ตรงกับเงื่อนไขการค้นหา'}
                        </div>
                        <div className="text-xs text-slate-500 mt-1">
                          เริ่มต้นเพิ่มครุภัณฑ์ใหม่ หรือนำเข้าชุดข้อมูลตัวอย่างมาตรฐาน RK-MED-001 ถึง RK-MED-005
                        </div>
                        {canEditAssets && medicalItems.length === 0 && (
                          <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                            <button
                              type="button"
                              onClick={() => void handleLoadStarterSamples()}
                              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-blue-900 bg-blue-50 border border-blue-200 rounded-lg hover:bg-blue-100"
                            >
                              <Sparkles className="w-3.5 h-3.5" />
                              นำเข้าตัวอย่างเริ่มต้น 5 รายการ (RK-MED-001..005)
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingItem(null);
                                setFormModalOpen(true);
                              }}
                              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#0F2744] rounded-lg hover:bg-[#16365C]"
                            >
                              <Plus className="w-3.5 h-3.5" />
                              ลงทะเบียนครุภัณฑ์ใหม่
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ) : (
                    filteredItems.map((item) => {
                      const opStatus = item.operationalStatus || 'ใช้งานปกติ';
                      const itemAlerts = computeMedicalAlerts([item], alertLeadDays);
                      return (
                        <tr key={item.id} className="hover:bg-slate-50/80">
                          <td className="py-3 px-3.5 whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => setProfileAsset(item)}
                              className="font-mono font-bold text-[#0F2744] hover:underline block text-left"
                            >
                              {item.code}
                            </button>
                            <div className="text-[11px] font-mono text-slate-500">
                              {item.registryNumber || '-'}
                            </div>
                          </td>
                          <td className="py-3 px-3.5 max-w-xs">
                            <div className="flex items-center gap-2.5">
                              {item.imageDataUrl ? (
                                <img
                                  src={item.imageDataUrl}
                                  alt={item.name}
                                  className="w-10 h-10 rounded-lg object-cover border border-slate-200 shrink-0 bg-white"
                                />
                              ) : (
                                <div className="w-10 h-10 rounded-lg border border-slate-200 bg-slate-50 flex items-center justify-center text-slate-400 shrink-0">
                                  <Package className="w-4 h-4" />
                                </div>
                              )}
                              <div className="min-w-0">
                                <button
                                  type="button"
                                  onClick={() => setProfileAsset(item)}
                                  className="font-semibold text-slate-900 hover:text-[#0F2744] text-left truncate block max-w-[230px]"
                                >
                                  {item.name}
                                </button>
                                <div className="text-[11px] text-slate-500 truncate">
                                  {[item.brand, item.model].filter(Boolean).join(' ') || '-'}
                                  {item.serialNumber ? ` · S/N: ${item.serialNumber}` : ''}
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className="py-3 px-3.5">
                            <div className="font-medium text-slate-800">{item.category}</div>
                            <div className="text-[11px] text-slate-500">{item.subType || '-'}</div>
                          </td>
                          <td className="py-3 px-3.5">
                            <div className="font-medium text-slate-800 flex items-center gap-1">
                              {item.assignedVehicleCallsign ? (
                                <>
                                  <Ambulance className="w-3.5 h-3.5 text-blue-800 shrink-0" />
                                  <span>{item.assignedVehicleCallsign}</span>
                                </>
                              ) : (
                                <span>{item.installLocation || item.location || '-'}</span>
                              )}
                            </div>
                            <div className="text-[11px] text-slate-500 truncate max-w-[180px]">
                              ผู้รับผิดชอบ: {item.custodianName || '-'}
                            </div>
                          </td>
                          <td className="py-3 px-3.5 text-right font-mono tabular-nums whitespace-nowrap">
                            <div className="font-semibold text-slate-900">
                              {item.availableStock}/{item.totalStock} {item.unit}
                            </div>
                            <div className="text-[11px] text-slate-500">
                              {typeof item.costPrice === 'number' && item.costPrice > 0
                                ? `${item.costPrice.toLocaleString('th-TH')} ฿`
                                : '-'}
                            </div>
                          </td>
                          <td className="py-3 px-3.5 whitespace-nowrap">
                            <div
                              className={`font-semibold ${
                                opStatus === 'ใช้งานปกติ'
                                  ? 'text-emerald-700'
                                  : opStatus === 'ส่งซ่อม'
                                    ? 'text-amber-700'
                                    : opStatus === 'ชำรุด'
                                      ? 'text-red-700'
                                      : 'text-slate-600'
                              }`}
                            >
                              {opStatus}
                            </div>
                            <div className="text-[11px] text-slate-500 tabular-nums">
                              {itemAlerts.length > 0 ? (
                                <span className="text-amber-700 font-medium">
                                  แจ้งเตือน {itemAlerts.length} รายการ
                                </span>
                              ) : item.nextPmDate ? (
                                `PM: ${formatThaiDate(item.nextPmDate)}`
                              ) : (
                                'ปกติ'
                              )}
                            </div>
                          </td>
                          <td className="py-3 px-3.5 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => setProfileAsset(item)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium text-[#0F2744] bg-slate-100 hover:bg-slate-200 rounded-lg"
                                title="ดูรายละเอียดและ QR Code"
                              >
                                <QrCode className="w-3.5 h-3.5" />
                                QR/ข้อมูล
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setMaintInitialAsset(item);
                                  setMaintModalOpen(true);
                                }}
                                className="p-1.5 text-slate-600 hover:text-emerald-800 hover:bg-emerald-50 rounded-lg"
                                title="ตรวจความพร้อม / PM"
                              >
                                <ClipboardCheck className="w-4 h-4" />
                              </button>
                              {canEditAssets && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingItem(item);
                                    setFormModalOpen(true);
                                  }}
                                  className="p-1.5 text-slate-600 hover:text-blue-900 hover:bg-slate-100 rounded-lg"
                                  title="แก้ไขข้อมูล"
                                >
                                  <Edit3 className="w-4 h-4" />
                                </button>
                              )}
                              {canDeleteAssets && (
                                <button
                                  type="button"
                                  onClick={() => removeRecord('medical_items', item.id)}
                                  className="p-1.5 text-slate-500 hover:text-red-700 hover:bg-red-50 rounded-lg"
                                  title="ลบครุภัณฑ์"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: MAINTENANCE & INSPECTION (3 TIERS) */}
      {subTab === 'maintenance' && (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-sm font-semibold text-slate-900">
                ระบบตรวจสอบและบำรุงรักษา 3 ระดับ (Daily · Monthly · Annual PM)
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                ตรวจความพร้อมประจำวัน · สอบเทียบและทดสอบระบบประจำเดือน · บำรุงรักษา PM และเปลี่ยนอะไหล่ประจำปี
              </p>
            </div>
            <button
              type="button"
              disabled={medicalItems.length === 0}
              onClick={() => {
                setMaintInitialAsset(medicalItems[0] || null);
                setMaintModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#0F2744] rounded-lg hover:bg-[#16365C] whitespace-nowrap disabled:opacity-50"
            >
              <ClipboardCheck className="w-3.5 h-3.5" />
              บันทึกตรวจเช็ก / PM ใหม่
            </button>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
              {(
                [
                  { key: 'all', label: 'ทั้งหมด' },
                  { key: 'daily', label: 'ตรวจประจำวัน (Daily)' },
                  { key: 'monthly', label: 'ตรวจประจำเดือน (Monthly)' },
                  { key: 'annual', label: 'บำรุงรักษาประจำปี (PM)' },
                ] as const
              ).map((t) => (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => setTierFilter(t.key)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap ${
                    tierFilter === t.key ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
            <div className="relative w-full sm:w-64">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="ค้นหารหัส, ชื่อครุภัณฑ์, ผู้ตรวจ..."
                className="w-full h-9 pl-9 pr-3 text-xs border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                    <th className="py-3 px-4">วันที่ตรวจ</th>
                    <th className="py-3 px-4">ครุภัณฑ์</th>
                    <th className="py-3 px-4">รอบตรวจ / ประเภทงาน</th>
                    <th className="py-3 px-4">ผู้ตรวจ / บริษัทช่าง</th>
                    <th className="py-3 px-4 text-right">ค่าใช้จ่าย</th>
                    <th className="py-3 px-4">ผลการตรวจ</th>
                    <th className="py-3 px-4 text-right">จัดการ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {filteredLogs.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-10 text-center text-slate-500">
                        ยังไม่มีประวัติการตรวจบำรุงรักษา
                      </td>
                    </tr>
                  ) : (
                    filteredLogs.map((log) => (
                      <tr key={log.id} className="hover:bg-slate-50/70">
                        <td className="py-3 px-4 font-mono tabular-nums whitespace-nowrap">
                          {formatThaiDate(log.performedDate)}
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-mono font-semibold text-[#0F2744]">
                            {log.assetCode}
                          </div>
                          <div className="text-slate-900 font-medium">{log.assetName}</div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-medium text-slate-800">{log.logType}</div>
                          <div className="text-[11px] text-slate-500">
                            {log.checkTier === 'daily'
                              ? 'ตรวจประจำวัน'
                              : log.checkTier === 'monthly'
                                ? 'ตรวจประจำเดือน'
                                : 'บำรุงรักษาประจำปี'}
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="text-slate-800">{log.inspectorName}</div>
                          {log.vendorOrTechnician && (
                            <div className="text-[11px] text-slate-500">
                              ช่าง/บริษัท: {log.vendorOrTechnician}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums">
                          {typeof log.cost === 'number' && log.cost > 0
                            ? `${log.cost.toLocaleString('th-TH')} ฿`
                            : '-'}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <span
                            className={`font-semibold ${
                              log.overallResult === 'pass'
                                ? 'text-emerald-700'
                                : log.overallResult === 'warning'
                                  ? 'text-amber-700'
                                  : 'text-red-700'
                            }`}
                          >
                            {log.overallResult === 'pass'
                              ? 'ผ่านมาตรฐาน'
                              : log.overallResult === 'warning'
                                ? 'พบข้อสังเกต'
                                : 'ชำรุด/ไม่ผ่าน'}
                          </span>
                          {log.nextDueDate && (
                            <div className="text-[11px] text-slate-500 tabular-nums">
                              ถัดไป: {formatThaiDate(log.nextDueDate)}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          {canDeleteAssets && (
                            <button
                              type="button"
                              onClick={() => removeRecord('medical_maintenance_logs', log.id)}
                              className="p-1.5 text-slate-500 hover:text-red-700 hover:bg-red-50 rounded-lg"
                              title="ลบบันทึก"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: AUTO ALERTS (6 TYPES) */}
      {subTab === 'alerts' && (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-sm font-semibold text-slate-900">
                ระบบแจ้งเตือนอัตโนมัติ (6 หมวดมาตรฐานเครื่องมือแพทย์)
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                แจ้งเตือนล่วงหน้าและรายการเกินกำหนด: สอบเทียบ · PM · หมดประกัน · ใบอนุญาต อย. · แบตเตอรี่เสื่อม · อายุครุภัณฑ์
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={alertLeadDays}
                onChange={(e) => setAlertLeadDays(Number(e.target.value))}
                className="h-9 px-2.5 text-xs bg-white border border-slate-300 rounded-lg"
              >
                <option value={0}>เฉพาะเกินกำหนดแล้ว</option>
                <option value={30}>แจ้งเตือนล่วงหน้า 30 วัน</option>
                <option value={45}>แจ้งเตือนล่วงหน้า 45 วัน</option>
                <option value={90}>แจ้งเตือนล่วงหน้า 90 วัน</option>
              </select>
              <button
                type="button"
                onClick={() => void handleBroadcastAlerts()}
                className="inline-flex items-center gap-1.5 h-9 px-3 text-xs font-medium text-white bg-[#0F2744] rounded-lg hover:bg-[#16365C] whitespace-nowrap"
              >
                <BellRing className="w-3.5 h-3.5" />
                ส่งแจ้งเตือน Real-Time
              </button>
            </div>
          </div>

          {/* 6 Alert Type Filter Cards */}
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-2.5">
            {(Object.keys(MEDICAL_ALERT_META) as MedicalAlertType[]).map((type) => {
              const count = allAlerts.filter((a) => a.alertType === type).length;
              const active = alertTypeFilter === type;
              return (
                <button
                  key={type}
                  type="button"
                  onClick={() => setAlertTypeFilter(active ? 'all' : type)}
                  className={`p-3 rounded-xl border text-left transition-colors ${
                    active
                      ? 'bg-[#0F2744] text-white border-[#0F2744]'
                      : 'bg-white text-slate-900 border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <div className="font-display text-lg font-bold tabular-nums">{count}</div>
                  <div
                    className={`text-xs font-medium mt-0.5 ${
                      active ? 'text-blue-100' : 'text-slate-700'
                    }`}
                  >
                    {MEDICAL_ALERT_META[type].shortLabel}
                  </div>
                </button>
              );
            })}
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                    <th className="py-3 px-4">ความเร่งด่วน</th>
                    <th className="py-3 px-4">ประเภทการแจ้งเตือน</th>
                    <th className="py-3 px-4">ครุภัณฑ์ / รถประจำ</th>
                    <th className="py-3 px-4">วันครบกำหนด</th>
                    <th className="py-3 px-4">ข้อแนะนำดำเนินการ</th>
                    <th className="py-3 px-4 text-right">จัดการ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {filteredAlerts.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-10 text-center text-slate-500">
                        <CheckCircle2 className="w-8 h-8 text-emerald-600 mx-auto mb-2" />
                        ไม่พบครุภัณฑ์ที่ใกล้ครบกำหนดหรือเกินกำหนดในช่วงเวลาที่เลือก
                      </td>
                    </tr>
                  ) : (
                    filteredAlerts.map((al) => (
                      <tr key={al.id} className="hover:bg-slate-50/70">
                        <td className="py-3 px-4 whitespace-nowrap">
                          <span
                            className={`font-mono font-semibold tabular-nums inline-flex items-center gap-1 ${
                              al.severity === 'overdue'
                                ? 'text-red-700'
                                : al.severity === 'urgent'
                                  ? 'text-amber-700'
                                  : 'text-blue-900'
                            }`}
                          >
                            <AlertTriangle className="w-3.5 h-3.5" />
                            {al.daysRemaining < 0
                              ? `เกิน ${Math.abs(al.daysRemaining)} วัน`
                              : al.daysRemaining === 0
                                ? 'ครบกำหนดวันนี้'
                                : `อีก ${al.daysRemaining} วัน`}
                          </span>
                        </td>
                        <td className="py-3 px-4 font-medium text-slate-900">
                          {MEDICAL_ALERT_META[al.alertType].label}
                        </td>
                        <td className="py-3 px-4">
                          <button
                            type="button"
                            onClick={() => setProfileAsset(al.asset)}
                            className="font-mono font-semibold text-[#0F2744] hover:underline"
                          >
                            {al.asset.code}
                          </button>
                          <div className="text-slate-900">{al.asset.name}</div>
                          <div className="text-[11px] text-slate-500">
                            {al.asset.assignedVehicleCallsign || al.asset.installLocation || '-'}
                          </div>
                        </td>
                        <td className="py-3 px-4 font-mono tabular-nums whitespace-nowrap">
                          {formatThaiDate(al.dueDate)}
                        </td>
                        <td className="py-3 px-4 text-slate-600">
                          {MEDICAL_ALERT_META[al.alertType].actionHint}
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setMaintInitialAsset(al.asset);
                                setMaintModalOpen(true);
                              }}
                              className="px-2.5 py-1.5 text-[11px] font-medium text-white bg-[#0F2744] rounded-lg hover:bg-[#16365C]"
                            >
                              บันทึกตรวจ/PM
                            </button>
                            <button
                              type="button"
                              onClick={() => setProfileAsset(al.asset)}
                              className="px-2.5 py-1.5 text-[11px] font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50"
                            >
                              โปรไฟล์
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: LOANS & OVERDUE/LOST/DAMAGED TRACKING */}
      {subTab === 'loans' && (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
              {(
                [
                  { key: 'all', label: `ทั้งหมด (${medicalLoans.length})` },
                  {
                    key: 'borrowed',
                    label: `กำลังยืม (${medicalLoans.filter((l) => l.status === 'borrowed').length})`,
                  },
                  { key: 'overdue', label: `ค้างคืน (${overdueLoans.length})` },
                  { key: 'damaged', label: `ชำรุด (${damagedLoans.length})` },
                  { key: 'lost', label: `สูญหาย (${lostLoans.length})` },
                  { key: 'returned_ok', label: 'คืนปกติแล้ว' },
                ] as { key: LoanSubFilter; label: string }[]
              ).map((f) => (
                <button
                  key={f.key}
                  type="button"
                  onClick={() => setLoanFilter(f.key)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap ${
                    loanFilter === f.key ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <div className="relative flex-1 sm:w-60">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="ค้นหาเลขที่ยืม, ผู้ยืม, หน่วยงาน..."
                  className="w-full h-9 pl-9 pr-3 text-xs border border-slate-300 rounded-lg"
                />
              </div>
              <button
                type="button"
                onClick={openBorrowModal}
                className="inline-flex items-center gap-1.5 h-9 px-3 text-xs font-medium text-white bg-[#0F2744] rounded-lg hover:bg-[#16365C] whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                ทำรายการยืมใหม่
              </button>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                    <th className="py-3 px-4">เลขที่ใบยืม</th>
                    <th className="py-3 px-4">ผู้ยืม / หน่วยงาน</th>
                    <th className="py-3 px-4">รายการที่ยืม</th>
                    <th className="py-3 px-4">วันที่ยืม / กำหนดคืน</th>
                    <th className="py-3 px-4">สถานะ & สภาพคืน</th>
                    <th className="py-3 px-4 text-right">จัดการ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {filteredLoans.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-10 text-center text-slate-500">
                        ไม่พบรายการยืม-คืนในหมวดที่เลือก
                      </td>
                    </tr>
                  ) : (
                    filteredLoans.map((loan) => {
                      const isOverdue = loan.status === 'borrowed' && loan.dueDate < todayIso;
                      return (
                        <tr key={loan.id} className="hover:bg-slate-50/70">
                          <td className="py-3 px-4 font-mono font-semibold text-blue-900 whitespace-nowrap">
                            {loan.docNumber}
                          </td>
                          <td className="py-3 px-4">
                            <div className="font-medium text-slate-900">{loan.borrowerName}</div>
                            <div className="text-[11px] text-slate-500">
                              {loan.borrowerDepartment || '-'}
                              {loan.borrowerPhone ? ` · ${loan.borrowerPhone}` : ''}
                            </div>
                          </td>
                          <td className="py-3 px-4 max-w-xs">
                            <div className="text-slate-900">
                              {loan.items
                                .map((l) => `${l.itemCode} ${l.itemName} (${l.quantity} ${l.unit})`)
                                .join(', ')}
                            </div>
                            <div className="text-[11px] text-slate-500">{loan.purpose}</div>
                          </td>
                          <td className="py-3 px-4 tabular-nums whitespace-nowrap">
                            <div>ยืม: {formatThaiDate(loan.borrowDate)}</div>
                            <div className={isOverdue ? 'text-red-700 font-semibold' : 'text-slate-500'}>
                              กำหนดคืน: {formatThaiDate(loan.dueDate)}
                            </div>
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap">
                            {loan.status === 'returned' ? (
                              <div>
                                <span
                                  className={`font-semibold ${
                                    loan.returnedCondition === 'สูญหาย' ||
                                    loan.returnedCondition === 'ชำรุด'
                                      ? 'text-red-700'
                                      : 'text-emerald-700'
                                  }`}
                                >
                                  คืนแล้ว ({loan.returnedCondition || 'ปกติ'})
                                </span>
                                <div className="text-[11px] text-slate-500 tabular-nums">
                                  เมื่อ {formatThaiDate(loan.returnDate)}
                                </div>
                              </div>
                            ) : isOverdue ? (
                              <span className="font-semibold text-red-700">
                                ค้างคืนเกินกำหนด (Overdue)
                              </span>
                            ) : (
                              <span className="font-semibold text-amber-700">กำลังยืมใช้งาน</span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1">
                              {loan.status === 'borrowed' && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setReturnTargetLoan(loan);
                                    setReturnCondition('ปกติ');
                                    setReturnNotes('');
                                  }}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100"
                                >
                                  <RotateCcw className="w-3.5 h-3.5" />
                                  รับคืน
                                </button>
                              )}
                              {canApproveTier2 && !loan.approverSignature && (
                                <button
                                  type="button"
                                  onClick={() => setApproveLoanTarget(loan)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium text-blue-900 bg-blue-50 border border-blue-200 rounded-lg hover:bg-blue-100"
                                >
                                  <PenTool className="w-3.5 h-3.5" />
                                  อนุมัติ
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => printLoanSlip(loan)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-100"
                              >
                                <Printer className="w-3.5 h-3.5" />
                                พิมพ์ใบยืม
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: 9 STANDARD REPORTS */}
      {subTab === 'reports' && (
        <MedicalReportsTab
          items={medicalItems}
          loans={medicalLoans}
          logs={medicalMaintenanceLogs}
          repairs={repairs}
          onPrintPreview={openPrintPreview}
        />
      )}

      {/* MODALS */}
      <MedicalAssetFormModal
        open={formModalOpen}
        editingItem={editingItem}
        existingItems={medicalItems}
        vehicles={vehicles}
        staff={staff}
        currentStaffName={currentStaff?.fullName || '-'}
        currentUserId={currentStaff?.id || 'local'}
        onClose={() => {
          setFormModalOpen(false);
          setEditingItem(null);
        }}
        onSave={handleSaveAsset}
      />

      <MedicalAssetProfileModal
        asset={profileAsset}
        maintenanceLogs={medicalMaintenanceLogs}
        repairs={repairs}
        loans={medicalLoans}
        canEdit={canEditAssets}
        onClose={() => setProfileAsset(null)}
        onEdit={(asset) => {
          setProfileAsset(null);
          setEditingItem(asset);
          setFormModalOpen(true);
        }}
        onLogCheck={(asset) => {
          setProfileAsset(null);
          setMaintInitialAsset(asset);
          setMaintModalOpen(true);
        }}
        onCreateRepair={(asset) => {
          setProfileAsset(null);
          setRepairAssetTarget(asset);
          setRepairIssue('');
          setRepairCost(0);
        }}
        onPrintSticker={(title, fileName, html) =>
          openPrintPreview(title, fileName, html, 'portrait')
        }
      />

      <MedicalQrScannerModal
        open={qrScannerOpen}
        items={medicalItems}
        onClose={() => setQrScannerOpen(false)}
        onSelectAsset={(asset) => {
          setQrScannerOpen(false);
          setProfileAsset(asset);
        }}
      />

      <MedicalMaintenanceModal
        open={maintModalOpen}
        initialAsset={maintInitialAsset}
        items={medicalItems}
        currentStaffName={currentStaff?.fullName || '-'}
        currentStaffPosition={currentStaff?.position || 'เจ้าหน้าที่'}
        currentUserId={currentStaff?.id || 'local'}
        savedSignatureDataUrl={currentStaff?.signatureDataUrl}
        onClose={() => {
          setMaintModalOpen(false);
          setMaintInitialAsset(null);
        }}
        onSaveLog={handleSaveMaintenanceLog}
      />

      {/* Borrow Modal */}
      {borrowModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/55 flex items-center justify-center p-4">
          <form
            onSubmit={handleConfirmBorrow}
            className="bg-white border border-slate-200 rounded-xl w-full max-w-2xl max-h-[92vh] flex flex-col overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <h3 className="font-display text-base font-semibold text-slate-900">
                ทำรายการยืมครุภัณฑ์ทางการแพทย์
              </h3>
              <button
                type="button"
                onClick={() => setBorrowModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">ผู้ยืม *</label>
                  <input
                    type="text"
                    required
                    value={borrowerName}
                    onChange={(e) => setBorrowerName(e.target.value)}
                    className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">หน่วยงานผู้ยืม</label>
                  <input
                    type="text"
                    value={borrowerDepartment}
                    onChange={(e) => setBorrowerDepartment(e.target.value)}
                    className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">เบอร์ติดต่อ</label>
                  <input
                    type="text"
                    value={borrowerPhone}
                    onChange={(e) => setBorrowerPhone(e.target.value)}
                    className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    วัตถุประสงค์ / รถพยาบาลหรือภารกิจ *
                  </label>
                  <input
                    type="text"
                    required
                    value={purpose}
                    onChange={(e) => setPurpose(e.target.value)}
                    placeholder="เช่น ประจำจุดออกเหตุ / ยืมใช้ชั่วคราว"
                    className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">วันกำหนดคืน *</label>
                  <input
                    type="date"
                    required
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div>
                <div className="text-xs font-semibold text-slate-800 mb-2">
                  เลือกครุภัณฑ์ที่ต้องการยืม (แสดงเฉพาะรายการที่มีคงเหลือ)
                </div>
                <div className="max-h-52 overflow-y-auto border border-slate-200 rounded-lg divide-y divide-slate-100">
                  {medicalItems.filter((i) => i.availableStock > 0).length === 0 ? (
                    <div className="p-6 text-center text-xs text-slate-500">
                      ไม่มีครุภัณฑ์พร้อมให้ยืมในขณะนี้
                    </div>
                  ) : (
                    medicalItems
                      .filter((i) => i.availableStock > 0)
                      .map((item) => {
                        const selected = selectedLines.find((l) => l.itemId === item.id);
                        return (
                          <div
                            key={item.id}
                            className="px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs"
                          >
                            <div className="min-w-0">
                              <div className="font-mono font-semibold text-[#0F2744]">
                                {item.code}
                              </div>
                              <div className="font-medium text-slate-900 truncate">{item.name}</div>
                              <div className="text-[11px] text-slate-500 tabular-nums">
                                คงเหลือ {item.availableStock} {item.unit}
                              </div>
                            </div>
                            <input
                              type="number"
                              min={0}
                              max={item.availableStock}
                              value={selected?.quantity || 0}
                              onChange={(e) => toggleBorrowItem(item, Number(e.target.value))}
                              className="w-20 h-8 px-2 text-right font-mono border border-slate-300 rounded-lg"
                            />
                          </div>
                        );
                      })
                  )}
                </div>
              </div>

              <div className="flex items-center justify-between p-3 bg-slate-50 border border-slate-200 rounded-lg text-xs">
                <span>ลงนามผู้ยืมครุภัณฑ์</span>
                {borrowSig ? (
                  <span className="text-emerald-700 font-medium inline-flex items-center gap-1">
                    <CheckCircle2 className="w-4 h-4" />
                    ลงนามแล้ว ({borrowSig.signerName})
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => setBorrowSigPadOpen(true)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 font-medium text-blue-900 bg-white border border-blue-200 rounded-lg hover:bg-blue-50"
                  >
                    <PenTool className="w-3.5 h-3.5" />
                    ลงนามผู้ยืม
                  </button>
                )}
              </div>

              {borrowError && <p className="text-xs text-red-700">{borrowError}</p>}
            </div>

            <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setBorrowModalOpen(false)}
                className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg"
              >
                ยกเลิก
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-medium text-white bg-[#0F2744] rounded-lg hover:bg-[#16365C]"
              >
                ยืนยันการยืม
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Return Assessment Modal */}
      {returnTargetLoan && (
        <div className="fixed inset-0 z-50 bg-slate-900/55 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <h3 className="font-display text-base font-semibold text-slate-900">
                ตรวจรับคืนครุภัณฑ์ {returnTargetLoan.docNumber}
              </h3>
              <button
                type="button"
                onClick={() => setReturnTargetLoan(null)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4 text-xs">
              <div>
                <div className="font-semibold text-slate-800 mb-2">
                  สภาพครุภัณฑ์เมื่อตรวจรับคืน *
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {(['ปกติ', 'ชำรุด', 'สูญหาย'] as LoanReturnCondition[]).map((cond) => (
                    <button
                      key={cond}
                      type="button"
                      onClick={() => setReturnCondition(cond)}
                      className={`py-2.5 px-3 rounded-lg border font-semibold transition-colors ${
                        returnCondition === cond
                          ? cond === 'ปกติ'
                            ? 'bg-emerald-700 text-white border-emerald-700'
                            : cond === 'ชำรุด'
                              ? 'bg-amber-600 text-white border-amber-600'
                              : 'bg-red-700 text-white border-red-700'
                          : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      {cond}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  หมายเหตุการคืน / อาการชำรุดหรือสาเหตุสูญหาย
                </label>
                <textarea
                  rows={3}
                  value={returnNotes}
                  onChange={(e) => setReturnNotes(e.target.value)}
                  placeholder="ระบุสภาพอุปกรณ์ หรือรายละเอียดเพิ่มเติม"
                  className="w-full p-2.5 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setReturnTargetLoan(null)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg"
                >
                  ยกเลิก
                </button>
                <button
                  type="button"
                  onClick={() => setReturnSigPadOpen(true)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#0F2744] rounded-lg hover:bg-[#16365C]"
                >
                  <PenTool className="w-3.5 h-3.5" />
                  ลงนามตรวจรับคืน
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Quick Repair Ticket Modal */}
      {repairAssetTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/55 flex items-center justify-center p-4">
          <form
            onSubmit={handleSubmitQuickRepair}
            className="bg-white border border-slate-200 rounded-xl w-full max-w-md overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <div className="flex items-center gap-2">
                <Wrench className="w-4 h-4 text-amber-700" />
                <h3 className="font-display text-base font-semibold text-slate-900">
                  ส่งซ่อมครุภัณฑ์ {repairAssetTarget.code}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setRepairAssetTarget(null)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3.5 text-xs">
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
                <div className="font-semibold text-slate-900">{repairAssetTarget.name}</div>
                <div className="text-slate-500 mt-0.5">
                  S/N: {repairAssetTarget.serialNumber || '-'} · จุดติดตั้ง:{' '}
                  {repairAssetTarget.assignedVehicleCallsign ||
                    repairAssetTarget.installLocation ||
                    '-'}
                </div>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  อาการชำรุด / เหตุผลส่งซ่อม *
                </label>
                <textarea
                  rows={3}
                  required
                  value={repairIssue}
                  onChange={(e) => setRepairIssue(e.target.value)}
                  placeholder="ระบุอาการเสีย หรือรายการที่ต้องส่งศูนย์ซ่อม"
                  className="w-full p-2.5 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  ประมาณการค่าซ่อม (บาท)
                </label>
                <input
                  type="number"
                  min={0}
                  value={repairCost}
                  onChange={(e) => setRepairCost(Number(e.target.value))}
                  className="w-full h-10 px-3 text-sm font-mono border border-slate-300 rounded-lg"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setRepairAssetTarget(null)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  disabled={repairSaving}
                  className="px-4 py-2 text-xs font-medium text-white bg-amber-700 rounded-lg hover:bg-amber-800 disabled:opacity-60"
                >
                  {repairSaving ? 'กำลังบันทึก...' : 'เปิดใบแจ้งซ่อม'}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Signature Pad Modals */}
      <SignaturePadModal
        open={borrowSigPadOpen}
        title="ลงนามผู้ยืมครุภัณฑ์ทางการแพทย์"
        signerName={borrowerName || currentStaff?.fullName || 'ผู้ยืม'}
        signerPosition={borrowerDepartment || currentStaff?.position || 'เจ้าหน้าที่'}
        documentRef="MED-LOAN"
        savedSignatureDataUrl={currentStaff?.signatureDataUrl}
        onClose={() => setBorrowSigPadOpen(false)}
        onConfirm={(sig) => setBorrowSig(sig)}
      />

      <SignaturePadModal
        open={returnSigPadOpen}
        title="ลงนามเจ้าหน้าที่ตรวจรับคืนครุภัณฑ์"
        signerName={currentStaff?.fullName || 'เจ้าหน้าที่คลังเวชภัณฑ์'}
        signerPosition={currentStaff?.position || 'เจ้าหน้าที่'}
        documentRef={returnTargetLoan?.docNumber || 'MED-RETURN'}
        savedSignatureDataUrl={currentStaff?.signatureDataUrl}
        onClose={() => setReturnSigPadOpen(false)}
        onConfirm={(sig) => void handleCompleteReturnWithSig(sig)}
      />

      <SignaturePadModal
        open={Boolean(approveLoanTarget)}
        title="ลงนามอนุมัติใบยืม-คืนครุภัณฑ์ (ผู้จัดการ)"
        signerName={currentStaff?.role === 'Manager' ? currentStaff.fullName : MANAGER_NAME}
        signerPosition={
          currentStaff?.role === 'Manager' ? currentStaff.position : MANAGER_POSITION
        }
        documentRef={approveLoanTarget?.docNumber || 'MED-APPROVE'}
        savedSignatureDataUrl={currentStaff?.signatureDataUrl}
        onClose={() => setApproveLoanTarget(null)}
        onConfirm={(sig) => {
          if (approveLoanTarget) {
            void handleApproveLoan(approveLoanTarget, sig);
          }
          setApproveLoanTarget(null);
        }}
      />
    </div>
  );
};
