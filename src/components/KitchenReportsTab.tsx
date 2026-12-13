import React, { useMemo, useState } from 'react';
import { FileSpreadsheet, FileText, Printer, Table2 } from 'lucide-react';
import {
  KITCHEN_LOAN_STATUS_META,
  normalizeKitchenStatus,
} from '../data/kitchenEquipmentData';
import { MANAGER_NAME, MANAGER_POSITION } from '../data/seedData';
import {
  EquipmentLoan,
  InventoryItem,
  KitchenMaintenanceRecord,
  KitchenStockItem,
  KitchenStockTransaction,
} from '../types/eoffice';
import {
  escapeHtml,
  exportToCsvUtf8,
  exportToExcel,
  exportToGoogleDocsFile,
  exportToGoogleSheetsClipboardAndDownload,
  renderOfficialHeaderHtml,
  renderSignatureBlockHtml,
} from '../utils/exportUtils';
import { formatThaiDate } from '../utils/leaveCalculator';

type KitchenReportKey =
  | 'all_assets'
  | 'borrowed_items'
  | 'overdue_loans'
  | 'damaged_assets'
  | 'repair_costs'
  | 'stock_balance'
  | 'by_person'
  | 'by_department'
  | 'monthly'
  | 'annual';

const REPORT_DEFS: { key: KitchenReportKey; no: number; title: string; subtitle: string }[] = [
  { key: 'all_assets', no: 1, title: 'รายงานทะเบียนอุปกรณ์ทั้งหมด', subtitle: 'ครุภัณฑ์และเครื่องครัว 5 หมวด พร้อมมูลค่าและสถานะ' },
  { key: 'borrowed_items', no: 2, title: 'รายงานอุปกรณ์ที่ถูกยืม', subtitle: 'รายการที่อยู่ระหว่างการยืมใช้งานปัจจุบัน' },
  { key: 'overdue_loans', no: 3, title: 'รายงานอุปกรณ์ค้างคืน', subtitle: 'ใบยืมที่เกินกำหนดส่งคืนเพื่อติดตามทวงถาม' },
  { key: 'damaged_assets', no: 4, title: 'รายงานอุปกรณ์ชำรุด', subtitle: 'อุปกรณ์สถานะชำรุด อยู่ระหว่างซ่อม รอจำหน่าย หรือสูญหาย' },
  { key: 'repair_costs', no: 5, title: 'รายงานค่าใช้จ่ายการซ่อม', subtitle: 'รายละเอียดใบแจ้งซ่อมและค่าใช้จ่ายซ่อมบำรุง' },
  { key: 'stock_balance', no: 6, title: 'รายงานสต็อกวัสดุคงเหลือ', subtitle: 'ยอดคงเหลือภาชนะและวัสดุสิ้นเปลือง พร้อมจุดแจ้งเตือน' },
  { key: 'by_person', no: 7, title: 'รายงานการยืมตามบุคคล', subtitle: 'สรุปสถิติการยืม-คืนแยกตามผู้ยืมรายบุคคล' },
  { key: 'by_department', no: 8, title: 'รายงานการยืมตามหน่วยงาน', subtitle: 'สรุปสถิติการเบิกยืมแยกตามฝ่าย / หน่วยงาน' },
  { key: 'monthly', no: 9, title: 'รายงานประจำเดือน', subtitle: 'สรุปกิจกรรมการยืม-คืน แจ้งซ่อม และเบิกวัสดุประจำเดือน' },
  { key: 'annual', no: 10, title: 'รายงานประจำปี', subtitle: 'ภาพรวมการบริหารจัดการอุปกรณ์ครัวและค่าใช้จ่ายตลอดปี' },
];

interface KitchenReportsTabProps {
  items: InventoryItem[];
  loans: EquipmentLoan[];
  maintenanceLogs: KitchenMaintenanceRecord[];
  stockItems: KitchenStockItem[];
  stockTxns: KitchenStockTransaction[];
  onPrintPreview: (
    title: string,
    fileName: string,
    htmlContent: string,
    orientation?: 'portrait' | 'landscape'
  ) => void;
}

export const KitchenReportsTab: React.FC<KitchenReportsTabProps> = ({
  items,
  loans,
  maintenanceLogs,
  stockItems,
  stockTxns,
  onPrintPreview,
}) => {
  const today = new Date();
  const [selectedKey, setSelectedKey] = useState<KitchenReportKey>('all_assets');
  const [selectedMonth, setSelectedMonth] = useState(today.toISOString().slice(0, 7));
  const [selectedYear, setSelectedYear] = useState(String(today.getFullYear()));
  const [toastMsg, setToastMsg] = useState('');

  const todayIso = today.toISOString().slice(0, 10);

  const reportRows = useMemo((): Record<string, string | number>[] => {
    switch (selectedKey) {
      case 'all_assets':
        return items.map((i) => ({
          รหัสอุปกรณ์: i.code,
          เลขทะเบียน: i.registryNumber || '-',
          ชื่ออุปกรณ์: i.name,
          หมวดอุปกรณ์: i.category,
          ประเภท: i.subType || '-',
          ยี่ห้อรุ่น: [i.brand, i.model].filter(Boolean).join(' ') || '-',
          จำนวนทั้งหมด: i.totalStock,
          คงเหลือพร้อมยืม: i.availableStock,
          หน่วย: i.unit,
          มูลค่าต่อหน่วย: Number(i.costPrice || 0),
          ผู้รับผิดชอบ: i.custodianName || '-',
          สถานะ: normalizeKitchenStatus(i),
        }));

      case 'borrowed_items':
        return loans
          .filter((l) => l.status === 'borrowed')
          .map((l) => ({
            เลขที่ใบยืม: l.docNumber,
            ผู้ยืม: l.borrowerName,
            หน่วยงาน: l.borrowerDepartment || '-',
            วันที่ยืม: formatThaiDate(l.borrowDate),
            กำหนดคืน: formatThaiDate(l.dueDate),
            รายการอุปกรณ์: l.items.map((it) => `${it.itemName} (${it.quantity} ${it.unit})`).join(', '),
            วัตถุประสงค์: l.purpose,
            สถานะ: l.dueDate < todayIso ? 'เกินกำหนดคืน' : 'กำลังยืม',
          }));

      case 'overdue_loans':
        return loans
          .filter((l) => l.status === 'borrowed' && l.dueDate && l.dueDate < todayIso)
          .map((l) => {
            const diffDays = Math.max(
              1,
              Math.floor((Date.now() - new Date(l.dueDate).getTime()) / 86400000)
            );
            return {
              เลขที่ใบยืม: l.docNumber,
              ผู้ยืม: l.borrowerName,
              เบอร์โทร: l.borrowerPhone || '-',
              หน่วยงาน: l.borrowerDepartment || '-',
              กำหนดคืน: formatThaiDate(l.dueDate),
              เกินกำหนดวัน: diffDays,
              รายการอุปกรณ์: l.items.map((it) => `${it.itemName} (${it.quantity})`).join(', '),
            };
          });

      case 'damaged_assets':
        return items
          .filter((i) => {
            const st = normalizeKitchenStatus(i);
            return st === 'ชำรุด' || st === 'อยู่ระหว่างซ่อม' || st === 'รอจำหน่าย' || st === 'สูญหาย';
          })
          .map((i) => ({
            รหัสอุปกรณ์: i.code,
            ชื่ออุปกรณ์: i.name,
            หมวดอุปกรณ์: i.category,
            สถานที่เก็บ: i.location || '-',
            ผู้รับผิดชอบ: i.custodianName || '-',
            สถานะ: normalizeKitchenStatus(i),
            หมายเหตุ: i.notes || '-',
          }));

      case 'repair_costs':
        return maintenanceLogs.map((m) => ({
          เลขที่แจ้งซ่อม: m.docNumber,
          วันที่แจ้ง: formatThaiDate(m.reportDate),
          อุปกรณ์: m.assetName,
          อาการเสีย: m.issueDescription,
          ความเร่งด่วน: m.urgency,
          ผู้แจ้ง: m.reporterName,
          ร้านหรือช่างซ่อม: m.vendorOrTechnician || '-',
          ค่าซ่อมบาท: Number(m.repairCost || 0),
          สถานะงาน: m.status,
        }));

      case 'stock_balance':
        return stockItems.map((s) => ({
          รหัสวัสดุ: s.code,
          กลุ่ม: s.stockGroup,
          ประเภท: s.subType,
          ชื่อรายการ: s.name,
          รับเข้าสะสม: s.totalReceived,
          เบิกจ่ายสะสม: s.totalIssued,
          คงเหลือ: s.currentStock,
          เกณฑ์ขั้นต่ำ: s.minStock,
          หน่วย: s.unit,
          สถานะสต็อก: s.currentStock <= s.minStock ? 'สต็อกใกล้หมด' : 'ปกติ',
        }));

      case 'by_person': {
        const map = new Map<
          string,
          { person: string; dept: string; totalLoans: number; active: number; returned: number; overdue: number }
        >();
        for (const l of loans) {
          const key = l.borrowerName || 'ไม่ระบุ';
          const cur = map.get(key) || {
            person: key,
            dept: l.borrowerDepartment || '-',
            totalLoans: 0,
            active: 0,
            returned: 0,
            overdue: 0,
          };
          cur.totalLoans += 1;
          if (l.status === 'borrowed') {
            cur.active += 1;
            if (l.dueDate && l.dueDate < todayIso) cur.overdue += 1;
          } else if (l.status === 'returned') {
            cur.returned += 1;
          }
          map.set(key, cur);
        }
        return Array.from(map.values()).map((r) => ({
          ชื่อสกุลผู้ยืม: r.person,
          หน่วยงาน: r.dept,
          จำนวนครั้งที่ยืม: r.totalLoans,
          กำลังยืม: r.active,
          คืนแล้ว: r.returned,
          ค้างส่งคืน: r.overdue,
        }));
      }

      case 'by_department': {
        const map = new Map<
          string,
          { dept: string; totalLoans: number; active: number; returned: number; totalUnits: number }
        >();
        for (const l of loans) {
          const key = l.borrowerDepartment || 'ไม่ระบุหน่วยงาน';
          const cur = map.get(key) || {
            dept: key,
            totalLoans: 0,
            active: 0,
            returned: 0,
            totalUnits: 0,
          };
          cur.totalLoans += 1;
          cur.totalUnits += l.items.reduce((s, it) => s + Number(it.quantity || 0), 0);
          if (l.status === 'borrowed') cur.active += 1;
          else if (l.status === 'returned') cur.returned += 1;
          map.set(key, cur);
        }
        return Array.from(map.values()).map((r) => ({
          หน่วยงาน: r.dept,
          จำนวนใบยืม: r.totalLoans,
          จำนวนชิ้นรวม: r.totalUnits,
          กำลังยืม: r.active,
          คืนแล้ว: r.returned,
        }));
      }

      case 'monthly': {
        const mLoans = loans.filter((l) => (l.borrowDate || '').startsWith(selectedMonth));
        const mMaint = maintenanceLogs.filter((m) => (m.reportDate || '').startsWith(selectedMonth));
        const mTxns = stockTxns.filter((t) => (t.txnDate || '').startsWith(selectedMonth));
        return [
          ...mLoans.map((l) => ({
            ประเภทกิจกรรม: 'ยืม-คืนอุปกรณ์',
            วันที่: formatThaiDate(l.borrowDate),
            เลขที่อ้างอิง: l.docNumber,
            ผู้เกี่ยวข้อง: l.borrowerName,
            รายละเอียด: l.items.map((it) => `${it.itemName} (${it.quantity})`).join(', '),
            สถานะหรือมูลค่า: (KITCHEN_LOAN_STATUS_META[l.status] || KITCHEN_LOAN_STATUS_META.borrowed).shortLabel,
          })),
          ...mMaint.map((m) => ({
            ประเภทกิจกรรม: 'แจ้งซ่อมอุปกรณ์',
            วันที่: formatThaiDate(m.reportDate),
            เลขที่อ้างอิง: m.docNumber,
            ผู้เกี่ยวข้อง: m.reporterName,
            รายละเอียด: `${m.assetName}: ${m.issueDescription}`,
            สถานะหรือมูลค่า: `${m.status} (${Number(m.repairCost || 0).toLocaleString('th-TH')} ฿)`,
          })),
          ...mTxns.map((t) => ({
            ประเภทกิจกรรม: t.txnType === 'in' ? 'รับเข้าวัสดุครัว' : 'เบิกจ่ายวัสดุครัว',
            วันที่: formatThaiDate(t.txnDate),
            เลขที่อ้างอิง: t.stockCode,
            ผู้เกี่ยวข้อง: t.actorName,
            รายละเอียด: `${t.stockName} (${t.quantity} ${t.unit})`,
            สถานะหรือมูลค่า: `คงเหลือ ${t.balanceAfter} ${t.unit}`,
          })),
        ];
      }

      case 'annual': {
        const yLoans = loans.filter((l) => (l.borrowDate || '').startsWith(selectedYear));
        const yMaint = maintenanceLogs.filter((m) => (m.reportDate || '').startsWith(selectedYear));
        const yTxns = stockTxns.filter((t) => (t.txnDate || '').startsWith(selectedYear));
        const rows: Record<string, string | number>[] = [];
        for (let m = 1; m <= 12; m++) {
          const ym = `${selectedYear}-${String(m).padStart(2, '0')}`;
          const mLoans = yLoans.filter((l) => (l.borrowDate || '').startsWith(ym));
          const mMaint = yMaint.filter((mt) => (mt.reportDate || '').startsWith(ym));
          const mCost = mMaint.reduce((s, mt) => s + Number(mt.repairCost || 0), 0);
          const mIssueTxns = yTxns.filter(
            (t) => t.txnType === 'out' && (t.txnDate || '').startsWith(ym)
          );
          rows.push({
            เดือน: ym,
            จำนวนใบยืม: mLoans.length,
            คืนแล้ว: mLoans.filter((l) => l.status === 'returned').length,
            งานแจ้งซ่อม: mMaint.length,
            ค่าใช้จ่ายซ่อมบาท: mCost,
            ครั้งที่เบิกวัสดุ: mIssueTxns.length,
          });
        }
        return rows;
      }
    }
  }, [selectedKey, items, loans, maintenanceLogs, stockItems, stockTxns, selectedMonth, selectedYear, todayIso]);

  const activeDef = REPORT_DEFS.find((d) => d.key === selectedKey) || REPORT_DEFS[0];
  const cols = reportRows.length > 0 ? Object.keys(reportRows[0]) : [];
  const fileBase = `kitchen_${selectedKey}_${todayIso}`;

  const notify = (msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => setToastMsg(''), 3500);
  };

  const handlePrintPdf = () => {
    const header = renderOfficialHeaderHtml(
      activeDef.title,
      `${activeDef.subtitle} (${reportRows.length} รายการ)`
    );
    const tableHtml =
      reportRows.length === 0
        ? '<p style="text-align:center;color:#64748b;padding:24px 0;">ไม่มีข้อมูลในรายงานนี้</p>'
        : `
          <table style="width:100%;border-collapse:collapse;font-size:12px;">
            <thead>
              <tr style="background:#f1f5f9;">
                <th style="border:1px solid #cbd5e1;padding:6px;text-align:center;">ลำดับ</th>
                ${cols
                  .map(
                    (c) =>
                      `<th style="border:1px solid #cbd5e1;padding:6px;text-align:left;">${escapeHtml(c)}</th>`
                  )
                  .join('')}
              </tr>
            </thead>
            <tbody>
              ${reportRows
                .map(
                  (row, idx) => `
                  <tr>
                    <td style="border:1px solid #cbd5e1;padding:6px;text-align:center;">${idx + 1}</td>
                    ${cols
                      .map(
                        (c) =>
                          `<td style="border:1px solid #cbd5e1;padding:6px;">${escapeHtml(String(row[c] ?? ''))}</td>`
                      )
                      .join('')}
                  </tr>`
                )
                .join('')}
            </tbody>
          </table>
        `;
    const signHtml = `
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-top:16px;">
        ${renderSignatureBlockHtml('ผู้จัดทำรายงาน / ผู้ดูแลพัสดุครัว', undefined, 'เจ้าหน้าที่พัสดุครัว', 'ฝ่ายโรงทานและสวัสดิการ')}
        ${renderSignatureBlockHtml('ผู้อนุมัติ', undefined, MANAGER_NAME, MANAGER_POSITION)}
      </div>
    `;
    onPrintPreview(activeDef.title, fileBase, `${header}${tableHtml}${signHtml}`, 'landscape');
  };

  return (
    <div className="space-y-4">
      {toastMsg && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-800 font-medium">
          {toastMsg}
        </div>
      )}

      {/* 10 Reports Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
        {REPORT_DEFS.map((def) => {
          const active = selectedKey === def.key;
          return (
            <button
              key={def.key}
              type="button"
              onClick={() => setSelectedKey(def.key)}
              className={`text-left border rounded-xl p-3 transition-colors ${
                active
                  ? 'border-[#0F2744] bg-[#0F2744] text-white'
                  : 'border-slate-200 bg-white hover:border-slate-300 text-slate-900'
              }`}
            >
              <div
                className={`text-[11px] font-mono font-semibold ${
                  active ? 'text-blue-200' : 'text-slate-500'
                }`}
              >
                รายงานที่ {def.no}/10
              </div>
              <div className="text-xs font-semibold mt-0.5 line-clamp-1">{def.title}</div>
              <div
                className={`text-[11px] mt-0.5 line-clamp-1 ${
                  active ? 'text-slate-200' : 'text-slate-500'
                }`}
              >
                {def.subtitle}
              </div>
            </button>
          );
        })}
      </div>

      {/* Report Header & Export Actions */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">
            {activeDef.no}. {activeDef.title}{' '}
            <span className="font-mono text-xs text-slate-500 tabular-nums">
              ({reportRows.length} รายการ)
            </span>
          </h3>
          <p className="text-xs text-slate-500">{activeDef.subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {selectedKey === 'monthly' && (
            <input
              type="month"
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              className="h-8 px-2.5 border border-slate-300 rounded-lg text-xs font-mono"
            />
          )}
          {selectedKey === 'annual' && (
            <select
              value={selectedYear}
              onChange={(e) => setSelectedYear(e.target.value)}
              className="h-8 px-2.5 border border-slate-300 rounded-lg text-xs font-mono"
            >
              {[today.getFullYear() - 1, today.getFullYear(), today.getFullYear() + 1].map((y) => (
                <option key={y} value={String(y)}>
                  ปี {y + 543} ({y})
                </option>
              ))}
            </select>
          )}

          <button
            type="button"
            onClick={() => {
              exportToExcel(reportRows, activeDef.title, fileBase);
              notify('ส่งออกไฟล์ Excel (.xlsx) เรียบร้อยแล้ว');
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100 whitespace-nowrap"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            Excel
          </button>
          <button
            type="button"
            onClick={() => {
              exportToCsvUtf8(reportRows, fileBase);
              notify('ส่งออกไฟล์ CSV เรียบร้อยแล้ว');
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap"
          >
            <Table2 className="w-3.5 h-3.5" />
            CSV
          </button>
          <button
            type="button"
            onClick={() => {
              void exportToGoogleSheetsClipboardAndDownload(reportRows, activeDef.title, fileBase);
              notify('คัดลอกตารางสำหรับ Google Sheets และดาวน์โหลด Excel แล้ว');
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-blue-800 bg-blue-50 border border-blue-200 rounded-lg hover:bg-blue-100 whitespace-nowrap"
          >
            <Table2 className="w-3.5 h-3.5" />
            Google Sheets
          </button>
          <button
            type="button"
            onClick={() => {
              const tableDocHtml = `${renderOfficialHeaderHtml(activeDef.title, `${reportRows.length} รายการ`)}<table><thead><tr><th>ลำดับ</th>${cols
                .map((c) => `<th>${escapeHtml(c)}</th>`)
                .join('')}</tr></thead><tbody>${reportRows
                .map(
                  (r, i) =>
                    `<tr><td>${i + 1}</td>${cols
                      .map((c) => `<td>${escapeHtml(String(r[c] ?? ''))}</td>`)
                      .join('')}</tr>`
                )
                .join('')}</tbody></table>`;
              exportToGoogleDocsFile(activeDef.title, tableDocHtml, fileBase, 'landscape');
              notify('ส่งออกเอกสารสำหรับ Google Docs เรียบร้อยแล้ว');
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-indigo-800 bg-indigo-50 border border-indigo-200 rounded-lg hover:bg-indigo-100 whitespace-nowrap"
          >
            <FileText className="w-3.5 h-3.5" />
            Google Docs
          </button>
          <button
            type="button"
            onClick={handlePrintPdf}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-[#0F2744] rounded-lg hover:bg-[#16365C] whitespace-nowrap"
          >
            <Printer className="w-3.5 h-3.5" />
            PDF / พิมพ์ทางการ
          </button>
        </div>
      </div>

      {/* Report Data Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {reportRows.length === 0 ? (
          <div className="p-10 text-center text-xs text-slate-500">
            ไม่พบข้อมูลสำหรับ "{activeDef.title}" ในช่วงเวลาที่เลือก
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="py-2.5 px-3 font-semibold text-center w-12">ลำดับ</th>
                  {cols.map((col) => (
                    <th key={col} className="py-2.5 px-3 font-semibold whitespace-nowrap">
                      {col}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {reportRows.map((row, idx) => (
                  <tr key={idx} className="hover:bg-slate-50">
                    <td className="py-2.5 px-3 text-center font-mono text-slate-500 tabular-nums">
                      {idx + 1}
                    </td>
                    {cols.map((col) => {
                      const val = row[col];
                      const isNum = typeof val === 'number';
                      return (
                        <td
                          key={col}
                          className={`py-2.5 px-3 ${
                            isNum ? 'font-mono tabular-nums text-slate-900' : 'text-slate-800'
                          }`}
                        >
                          {isNum ? val.toLocaleString('th-TH') : String(val ?? '-')}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
