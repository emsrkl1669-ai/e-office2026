import React, { useMemo } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  Banknote,
  Box,
  CheckCircle2,
  Clock,
  Package,
  QrCode,
  Sparkles,
  Wrench,
} from 'lucide-react';
import {
  KITCHEN_CATEGORIES,
  KITCHEN_LOAN_STATUS_META,
  KITCHEN_STATUS_STYLE,
  normalizeKitchenStatus,
} from '../data/kitchenEquipmentData';
import {
  EquipmentLoan,
  InventoryItem,
  KitchenMaintenanceRecord,
  KitchenStockItem,
} from '../types/eoffice';
import { formatThaiDate } from '../utils/leaveCalculator';

export type KitchenDashboardQuickTarget =
  | 'registry'
  | 'loans'
  | 'maintenance'
  | 'stock'
  | 'reports';

interface KitchenDashboardTabProps {
  items: InventoryItem[];
  loans: EquipmentLoan[];
  maintenanceLogs: KitchenMaintenanceRecord[];
  stockItems: KitchenStockItem[];
  onNavigateTab: (tab: KitchenDashboardQuickTarget) => void;
  onOpenAssetProfile: (item: InventoryItem) => void;
  onOpenQrScanner: () => void;
  onSeedStarterData?: () => void;
  canEdit: boolean;
}

const THAI_SHORT_MONTHS = [
  'ม.ค.',
  'ก.พ.',
  'มี.ค.',
  'เม.ย.',
  'พ.ค.',
  'มิ.ย.',
  'ก.ค.',
  'ส.ค.',
  'ก.ย.',
  'ต.ค.',
  'พ.ย.',
  'ธ.ค.',
];

function formatThaiMonthKey(ym: string): string {
  const [y, m] = ym.split('-');
  const idx = Number(m) - 1;
  const beYear = Number(y) + 543;
  if (idx >= 0 && idx < 12 && !Number.isNaN(beYear)) {
    return `${THAI_SHORT_MONTHS[idx]} ${String(beYear).slice(-2)}`;
  }
  return ym;
}

export const KitchenDashboardTab: React.FC<KitchenDashboardTabProps> = ({
  items,
  loans,
  maintenanceLogs,
  stockItems,
  onNavigateTab,
  onOpenAssetProfile,
  onOpenQrScanner,
  onSeedStarterData,
  canEdit,
}) => {
  const todayIso = new Date().toISOString().slice(0, 10);

  const metrics = useMemo(() => {
    let totalUnits = 0;
    let availableAssets = 0;
    let borrowedAssets = 0;
    let repairingAssets = 0;
    let damagedOrLostAssets = 0;
    let totalAssetValue = 0;

    for (const item of items) {
      const units = Number(item.totalStock || 0);
      totalUnits += units;
      totalAssetValue += Number(item.costPrice || 0) * Math.max(1, units);
      const st = normalizeKitchenStatus(item);
      if (st === 'พร้อมใช้งาน') availableAssets += 1;
      else if (st === 'ถูกยืม') borrowedAssets += 1;
      else if (st === 'อยู่ระหว่างซ่อม') repairingAssets += 1;
      else if (st === 'ชำรุด' || st === 'สูญหาย') damagedOrLostAssets += 1;
    }

    const activeLoans = loans.filter((l) => l.status === 'borrowed');
    const pendingApprovalLoans = loans.filter(
      (l) =>
        l.status === 'pending_supervisor' ||
        l.status === 'pending_manager' ||
        l.status === 'approved'
    );
    const overdueLoans = activeLoans.filter((l) => l.dueDate && l.dueDate < todayIso);
    const openMaintenance = maintenanceLogs.filter((m) => m.status !== 'ปิดงาน');
    const totalMaintenanceCost = maintenanceLogs.reduce(
      (sum, m) => sum + Number(m.repairCost || 0),
      0
    );
    const lowStockItems = stockItems.filter((s) => s.currentStock <= s.minStock);

    return {
      totalItems: items.length,
      totalUnits,
      availableAssets,
      borrowedAssets: Math.max(borrowedAssets, activeLoans.length > 0 ? borrowedAssets : 0),
      activeLoansCount: activeLoans.length,
      pendingApprovalCount: pendingApprovalLoans.length,
      repairingAssets,
      damagedOrLostAssets,
      overdueLoans,
      totalAssetValue,
      openMaintenanceCount: openMaintenance.length,
      totalMaintenanceCost,
      lowStockItems,
    };
  }, [items, loans, maintenanceLogs, stockItems, todayIso]);

  const monthlyLoanStats = useMemo(() => {
    const now = new Date();
    const months: string[] = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const ym = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      months.push(ym);
    }
    const counts = months.map((ym) => {
      const monthLoans = loans.filter((l) => (l.borrowDate || '').startsWith(ym));
      const maintCost = maintenanceLogs
        .filter((m) => (m.reportDate || '').startsWith(ym))
        .reduce((s, m) => s + Number(m.repairCost || 0), 0);
      return {
        ym,
        label: formatThaiMonthKey(ym),
        loanCount: monthLoans.length,
        maintCost,
      };
    });
    const maxLoans = Math.max(1, ...counts.map((c) => c.loanCount));
    return { counts, maxLoans };
  }, [loans, maintenanceLogs]);

  const categoryBreakdown = useMemo(() => {
    return KITCHEN_CATEGORIES.map((cat) => {
      const catItems = items.filter((i) => i.category === cat);
      const units = catItems.reduce((s, i) => s + Number(i.totalStock || 0), 0);
      const avail = catItems.reduce((s, i) => s + Number(i.availableStock || 0), 0);
      const val = catItems.reduce(
        (s, i) => s + Number(i.costPrice || 0) * Math.max(1, Number(i.totalStock || 0)),
        0
      );
      return { category: cat, count: catItems.length, units, avail, val };
    });
  }, [items]);

  return (
    <div className="space-y-5">
      {/* Starter Prompt when empty */}
      {items.length === 0 && stockItems.length === 0 && canEdit && onSeedStarterData && (
        <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="text-sm font-semibold text-slate-900">
              ยังไม่มีข้อมูลอุปกรณ์ครัวและสต็อกภาชนะในระบบ
            </div>
            <p className="text-xs text-slate-600 mt-0.5">
              สามารถนำเข้าชุดข้อมูลตั้งต้น (อุปกรณ์ครัว 6 รายการ และสต็อกภาชนะ-วัสดุสิ้นเปลือง 6 รายการ) หรือเพิ่มทีละรายการได้ทันที
            </p>
          </div>
          <button
            type="button"
            onClick={onSeedStarterData}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#0F2744] rounded-lg hover:bg-[#16365C] shrink-0 whitespace-nowrap"
          >
            <Sparkles className="w-3.5 h-3.5" />
            สร้างข้อมูลตั้งต้นอุปกรณ์ครัว
          </button>
        </div>
      )}

      {/* Executive KPI Grid (8 metrics across 4 columns) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <button
          type="button"
          onClick={() => onNavigateTab('registry')}
          className="text-left bg-white border border-slate-200 rounded-xl p-4 hover:border-slate-300 transition-colors"
        >
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>อุปกรณ์ทั้งหมด</span>
            <Package className="w-4 h-4 text-[#0F2744]" />
          </div>
          <div className="font-display text-2xl font-bold text-slate-900 tabular-nums mt-2">
            {metrics.totalItems} รายการ
          </div>
          <div className="text-xs text-slate-500 tabular-nums mt-1">
            รวมทั้งหมด {metrics.totalUnits.toLocaleString('th-TH')} หน่วย
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab('registry')}
          className="text-left bg-white border border-slate-200 rounded-xl p-4 hover:border-slate-300 transition-colors"
        >
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>พร้อมใช้งาน</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="font-display text-2xl font-bold text-emerald-700 tabular-nums mt-2">
            {metrics.availableAssets} รายการ
          </div>
          <div className="text-xs text-slate-500 mt-1">สถานะปกติพร้อมเบิกจ่าย</div>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab('loans')}
          className="text-left bg-white border border-slate-200 rounded-xl p-4 hover:border-slate-300 transition-colors"
        >
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>กำลังถูกยืม / รออนุมัติ</span>
            <ArrowLeftRight className="w-4 h-4 text-blue-700" />
          </div>
          <div className="font-display text-2xl font-bold text-blue-800 tabular-nums mt-2">
            {metrics.activeLoansCount} ใบยืม
          </div>
          <div className="text-xs text-slate-500 tabular-nums mt-1">
            รออนุมัติ/รอจ่าย {metrics.pendingApprovalCount} รายการ
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab('loans')}
          className="text-left bg-white border border-slate-200 rounded-xl p-4 hover:border-slate-300 transition-colors"
        >
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>ค้างส่งคืน (เกินกำหนด)</span>
            <Clock
              className={`w-4 h-4 ${
                metrics.overdueLoans.length > 0 ? 'text-red-600' : 'text-slate-400'
              }`}
            />
          </div>
          <div
            className={`font-display text-2xl font-bold tabular-nums mt-2 ${
              metrics.overdueLoans.length > 0 ? 'text-red-700' : 'text-slate-900'
            }`}
          >
            {metrics.overdueLoans.length} ใบยืม
          </div>
          <div className="text-xs text-slate-500 mt-1">
            {metrics.overdueLoans.length > 0 ? 'ต้องติดตามรับคืนด่วน' : 'ไม่มีรายการเกินกำหนด'}
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab('maintenance')}
          className="text-left bg-white border border-slate-200 rounded-xl p-4 hover:border-slate-300 transition-colors"
        >
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>อยู่ระหว่างซ่อม / แจ้งซ่อม</span>
            <Wrench className="w-4 h-4 text-amber-600" />
          </div>
          <div className="font-display text-2xl font-bold text-amber-700 tabular-nums mt-2">
            {metrics.openMaintenanceCount} งาน
          </div>
          <div className="text-xs text-slate-500 tabular-nums mt-1">
            สถานะซ่อม {metrics.repairingAssets} · ชำรุด/สูญหาย {metrics.damagedOrLostAssets}
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab('reports')}
          className="text-left bg-white border border-slate-200 rounded-xl p-4 hover:border-slate-300 transition-colors"
        >
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>มูลค่าอุปกรณ์รวม</span>
            <Banknote className="w-4 h-4 text-[#0F2744]" />
          </div>
          <div className="font-display text-xl sm:text-2xl font-bold text-slate-900 tabular-nums mt-2">
            {metrics.totalAssetValue.toLocaleString('th-TH')} ฿
          </div>
          <div className="text-xs text-slate-500 mt-1">คำนวณจากราคาทุนและจำนวน</div>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab('maintenance')}
          className="text-left bg-white border border-slate-200 rounded-xl p-4 hover:border-slate-300 transition-colors"
        >
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>ค่าใช้จ่ายซ่อมบำรุง</span>
            <Wrench className="w-4 h-4 text-slate-600" />
          </div>
          <div className="font-display text-xl sm:text-2xl font-bold text-slate-900 tabular-nums mt-2">
            {metrics.totalMaintenanceCost.toLocaleString('th-TH')} ฿
          </div>
          <div className="text-xs text-slate-500 tabular-nums mt-1">
            จากใบแจ้งซ่อม {maintenanceLogs.length} รายการ
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab('stock')}
          className="text-left bg-white border border-slate-200 rounded-xl p-4 hover:border-slate-300 transition-colors"
        >
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>สต็อกภาชนะ-วัสดุใกล้หมด</span>
            <Box
              className={`w-4 h-4 ${
                metrics.lowStockItems.length > 0 ? 'text-amber-600' : 'text-emerald-600'
              }`}
            />
          </div>
          <div
            className={`font-display text-2xl font-bold tabular-nums mt-2 ${
              metrics.lowStockItems.length > 0 ? 'text-amber-700' : 'text-slate-900'
            }`}
          >
            {metrics.lowStockItems.length} รายการ
          </div>
          <div className="text-xs text-slate-500 tabular-nums mt-1">
            วัสดุทั้งหมด {stockItems.length} รายการ
          </div>
        </button>
      </div>

      {/* Middle Analytics Row: Monthly Borrowing Chart + Category Summary */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Monthly Loan Stats */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                สถิติการยืมอุปกรณ์และค่าซ่อมบำรุง 6 เดือนล่าสุด
              </h3>
              <p className="text-xs text-slate-500">เปรียบเทียบปริมาณใบยืมอุปกรณ์ครัว-โรงทานรายเดือน</p>
            </div>
            <button
              type="button"
              onClick={onOpenQrScanner}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#0F2744] bg-slate-50 border border-slate-300 rounded-lg hover:bg-slate-100 whitespace-nowrap"
            >
              <QrCode className="w-3.5 h-3.5" />
              สแกน QR อุปกรณ์
            </button>
          </div>

          <div className="grid grid-cols-6 gap-2 items-end h-40 pt-3 border-b border-slate-200 pb-2">
            {monthlyLoanStats.counts.map((m) => {
              const pct = Math.max(8, Math.round((m.loanCount / monthlyLoanStats.maxLoans) * 100));
              return (
                <div key={m.ym} className="flex flex-col items-center justify-end h-full gap-1.5">
                  <span className="text-xs font-mono font-semibold text-[#0F2744] tabular-nums">
                    {m.loanCount}
                  </span>
                  <div className="w-full max-w-[44px] flex-1 flex items-end">
                    <div
                      className="w-full rounded-t-md bg-[#0F2744]/85 transition-all"
                      style={{ height: `${m.loanCount === 0 ? 6 : pct}%` }}
                      title={`${m.label}: ยืม ${m.loanCount} ครั้ง · ค่าซ่อม ${m.maintCost.toLocaleString('th-TH')} บาท`}
                    />
                  </div>
                  <span className="text-[11px] text-slate-600 tabular-nums whitespace-nowrap">
                    {m.label}
                  </span>
                </div>
              );
            })}
          </div>

          <div className="grid grid-cols-3 gap-3 text-xs pt-1">
            <div>
              <span className="text-slate-500">ใบยืมทั้งหมด:</span>{' '}
              <span className="font-mono font-semibold tabular-nums text-slate-900">
                {loans.length}
              </span>
            </div>
            <div>
              <span className="text-slate-500">คืนแล้ว:</span>{' '}
              <span className="font-mono font-semibold tabular-nums text-emerald-700">
                {loans.filter((l) => l.status === 'returned').length}
              </span>
            </div>
            <div>
              <span className="text-slate-500">รวมค่าซ่อม 6 เดือน:</span>{' '}
              <span className="font-mono font-semibold tabular-nums text-slate-900">
                {monthlyLoanStats.counts
                  .reduce((s, c) => s + c.maintCost, 0)
                  .toLocaleString('th-TH')}{' '}
                ฿
              </span>
            </div>
          </div>
        </div>

        {/* Category Breakdown */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">สรุปทะเบียนตามหมวดอุปกรณ์ 5 หมวด</h3>
            <button
              type="button"
              onClick={() => onNavigateTab('registry')}
              className="text-xs font-medium text-[#0F2744] hover:underline whitespace-nowrap"
            >
              ดูทะเบียนทั้งหมด
            </button>
          </div>
          <div className="divide-y divide-slate-100">
            {categoryBreakdown.map((c) => (
              <div key={c.category} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                <div className="min-w-0">
                  <div className="font-medium text-slate-900 truncate">{c.category}</div>
                  <div className="text-[11px] text-slate-500 tabular-nums">
                    พร้อมใช้ {c.avail}/{c.units} หน่วย · มูลค่า {c.val.toLocaleString('th-TH')} ฿
                  </div>
                </div>
                <span className="font-mono font-semibold text-slate-900 tabular-nums shrink-0">
                  {c.count} รายการ
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Bottom Actionable Lists: Overdue Loans + Low Stock + Recent Assets */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Overdue & Pending Approval Loans */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <AlertTriangle
                className={`w-4 h-4 ${
                  metrics.overdueLoans.length > 0 ? 'text-red-600' : 'text-amber-600'
                }`}
              />
              <h3 className="text-sm font-semibold text-slate-900">
                ติดตามใบยืมค้างคืนและรออนุมัติ
              </h3>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab('loans')}
              className="text-xs font-medium text-[#0F2744] hover:underline whitespace-nowrap"
            >
              จัดการยืม-คืน
            </button>
          </div>

          {loans.filter((l) => l.status !== 'returned' && l.status !== 'rejected').length === 0 ? (
            <div className="py-6 text-center text-xs text-slate-500">
              ไม่มีใบยืมค้างส่งคืนหรือรอดำเนินการในขณะนี้
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {loans
                .filter((l) => l.status !== 'returned' && l.status !== 'rejected')
                .slice(0, 5)
                .map((loan) => {
                  const isOverdue =
                    loan.status === 'borrowed' && loan.dueDate && loan.dueDate < todayIso;
                  const meta = KITCHEN_LOAN_STATUS_META[loan.status] || KITCHEN_LOAN_STATUS_META.borrowed;
                  return (
                    <div key={loan.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                      <div className="min-w-0">
                        <div className="font-medium text-slate-900 truncate">
                          <span className="font-mono text-[#0F2744] mr-1.5">{loan.docNumber}</span>
                          {loan.borrowerName}
                          {loan.borrowerDepartment ? ` (${loan.borrowerDepartment})` : ''}
                        </div>
                        <div className="text-[11px] text-slate-500 tabular-nums mt-0.5">
                          กำหนดคืน {formatThaiDate(loan.dueDate)} · {loan.items.length} รายการ
                        </div>
                      </div>
                      <span
                        className={`font-semibold whitespace-nowrap shrink-0 ${
                          isOverdue ? 'text-red-700' : meta.textClass
                        }`}
                      >
                        {isOverdue ? 'เกินกำหนดคืน' : meta.shortLabel}
                      </span>
                    </div>
                  );
                })}
            </div>
          )}
        </div>

        {/* Low Stock & Recent Status */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">
              แจ้งเตือนสต็อกวัสดุใกล้หมด & อุปกรณ์ต้องดูแล
            </h3>
            <button
              type="button"
              onClick={() => onNavigateTab('stock')}
              className="text-xs font-medium text-[#0F2744] hover:underline whitespace-nowrap"
            >
              คลังภาชนะ-วัสดุ
            </button>
          </div>

          {metrics.lowStockItems.length === 0 &&
          items.filter((i) => normalizeKitchenStatus(i) !== 'พร้อมใช้งาน').length === 0 ? (
            <div className="py-6 text-center text-xs text-slate-500">
              สต็อกภาชนะ-วัสดุสิ้นเปลืองและสภาพอุปกรณ์ทุกชิ้นอยู่ในเกณฑ์ปกติ
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {metrics.lowStockItems.slice(0, 4).map((stk) => (
                <div key={stk.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <div className="font-medium text-slate-900 truncate">
                      <span className="font-mono text-amber-800 mr-1.5">{stk.code}</span>
                      {stk.name}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      หมวด {stk.stockGroup} ({stk.subType}) · เกณฑ์ขั้นต่ำ {stk.minStock} {stk.unit}
                    </div>
                  </div>
                  <span className="font-mono font-semibold text-amber-700 tabular-nums shrink-0">
                    เหลือ {stk.currentStock} {stk.unit}
                  </span>
                </div>
              ))}
              {items
                .filter((i) => normalizeKitchenStatus(i) !== 'พร้อมใช้งาน')
                .slice(0, 4)
                .map((item) => {
                  const st = normalizeKitchenStatus(item);
                  const style = KITCHEN_STATUS_STYLE[st];
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onOpenAssetProfile(item)}
                      className="w-full text-left py-2.5 flex items-center justify-between gap-2 text-xs hover:bg-slate-50"
                    >
                      <div className="min-w-0">
                        <div className="font-medium text-slate-900 truncate">
                          <span className="font-mono text-[#0F2744] mr-1.5">{item.code}</span>
                          {item.name}
                        </div>
                        <div className="text-[11px] text-slate-500 truncate">
                          {item.location || '-'} · ผู้รับผิดชอบ {item.custodianName || '-'}
                        </div>
                      </div>
                      <span className={`font-semibold whitespace-nowrap shrink-0 ${style.textClass}`}>
                        {style.label}
                      </span>
                    </button>
                  );
                })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
