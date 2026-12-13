import React, { useMemo, useState } from 'react';
import { BookOpen, FileSpreadsheet, Printer, QrCode } from 'lucide-react';
import * as XLSX from 'xlsx';
import {
  buildAssetQrUrl,
  computeMedicalAlerts,
  generateQrDataUrl,
  MEDICAL_ALERT_META,
} from '../data/medicalEquipmentData';
import { FOUNDATION_LOGO_PATH, FOUNDATION_NAME, MANAGER_NAME, MANAGER_POSITION } from '../data/seedData';
import {
  EquipmentLoan,
  InventoryItem,
  MedicalMaintenanceLog,
  RepairRequest,
} from '../types/eoffice';
import { escapeHtml, exportToExcel, renderOfficialHeaderHtml } from '../utils/exportUtils';
import { formatThaiDate } from '../utils/leaveCalculator';

export type MedicalReportType =
  | 'all_assets'
  | 'by_category'
  | 'by_ambulance'
  | 'maintenance_history'
  | 'pm_due'
  | 'damaged_assets'
  | 'loans_tracking'
  | 'annual_audit'
  | 'asset_valuation';

const MEDICAL_REPORT_DEFS: { key: MedicalReportType; title: string; subtitle: string }[] = [
  { key: 'all_assets', title: '1. ทะเบียนครุภัณฑ์ทั้งหมด', subtitle: 'รายละเอียดครบชุด รหัส เลขทะเบียน S/N มูลค่า และผู้รับผิดชอบ' },
  { key: 'by_category', title: '2. รายงานแยกตามประเภท', subtitle: 'สรุปจำนวนและมูลค่ารวมแยกตาม 7 หมวดครุภัณฑ์การแพทย์' },
  { key: 'by_ambulance', title: '3. รายงานแยกตามรถพยาบาล', subtitle: 'รายการเครื่องมือแพทย์ที่ติดตั้งประจำรถพยาบาลแต่ละคัน' },
  { key: 'maintenance_history', title: '4. รายงานการซ่อมบำรุง', subtitle: 'ประวัติการตรวจ Daily/Monthly/PM และใบแจ้งซ่อมเครื่องมือ' },
  { key: 'pm_due', title: '5. ครุภัณฑ์ใกล้ครบกำหนด PM', subtitle: 'รายการที่ครบกำหนดหรือใกล้ถึงรอบ PM / สอบเทียบ / แบตเตอรี่' },
  { key: 'damaged_assets', title: '6. รายงานครุภัณฑ์ชำรุด', subtitle: 'ครุภัณฑ์สถานะส่งซ่อม ชำรุด พักใช้งาน และประวัติคืนสภาพชำรุด/สูญหาย' },
  { key: 'loans_tracking', title: '7. รายงานการยืม-คืน', subtitle: 'ประวัติการยืม ค้างคืน (Overdue) ชำรุด และสูญหาย' },
  { key: 'annual_audit', title: '8. รายงานตรวจนับประจำปี', subtitle: 'แบบฟอร์มตรวจนับครุภัณฑ์จริง (Physical Count Audit Sheet)' },
  { key: 'asset_valuation', title: '9. รายงานมูลค่าครุภัณฑ์รวม', subtitle: 'สรุปต้นทุนการจัดหาแยกตามวิธีการได้มา (จัดซื้อ/บริจาค/โอนย้าย)' },
];

interface MedicalReportsTabProps {
  items: InventoryItem[];
  loans: EquipmentLoan[];
  logs: MedicalMaintenanceLog[];
  repairs: RepairRequest[];
  onPrintPreview: (
    title: string,
    fileName: string,
    html: string,
    orientation?: 'portrait' | 'landscape'
  ) => void;
}

export const MedicalReportsTab: React.FC<MedicalReportsTabProps> = ({
  items,
  loans,
  logs,
  repairs,
  onPrintPreview,
}) => {
  const [selectedReport, setSelectedReport] = useState<MedicalReportType>('all_assets');
  const [printingQrBatch, setPrintingQrBatch] = useState(false);

  const todayIso = new Date().toISOString().slice(0, 10);

  const buildReportRows = (type: MedicalReportType): Record<string, string | number>[] => {
    switch (type) {
      case 'all_assets':
        return items.map((i, idx) => ({
          ลำดับ: idx + 1,
          รหัสครุภัณฑ์: i.code,
          เลขทะเบียน: i.registryNumber || '-',
          ชื่อครุภัณฑ์: i.name,
          ประเภท: i.category,
          ชนิด: i.subType || '-',
          ยี่ห้อรุ่น: [i.brand, i.model].filter(Boolean).join(' ') || '-',
          SerialNumber: i.serialNumber || '-',
          รถพยาบาลประจำ: i.assignedVehicleCallsign || i.installLocation || i.location || '-',
          ผู้รับผิดชอบ: i.custodianName || '-',
          จำนวน: `${i.availableStock}/${i.totalStock} ${i.unit}`,
          ราคาทุนบาท: i.costPrice || 0,
          สถานะ: i.operationalStatus || i.condition,
        }));

      case 'by_category': {
        const grouped = new Map<string, { count: number; qty: number; value: number; normal: number; issue: number }>();
        for (const item of items) {
          const cur = grouped.get(item.category) || { count: 0, qty: 0, value: 0, normal: 0, issue: 0 };
          cur.count += 1;
          cur.qty += item.totalStock;
          cur.value += (item.costPrice || 0) * (item.totalStock || 1);
          if ((item.operationalStatus || 'ใช้งานปกติ') === 'ใช้งานปกติ') cur.normal += 1;
          else cur.issue += 1;
          grouped.set(item.category, cur);
        }
        return Array.from(grouped.entries()).map(([cat, stat], idx) => ({
          ลำดับ: idx + 1,
          ประเภทครุภัณฑ์: cat,
          จำนวนรายการ: stat.count,
          จำนวนชิ้นรวม: stat.qty,
          ใช้งานปกติ: stat.normal,
          ส่งซ่อมหรือชำรุด: stat.issue,
          มูลค่ารวมบาท: stat.value,
        }));
      }

      case 'by_ambulance':
        return [...items]
          .sort((a, b) =>
            (a.assignedVehicleCallsign || 'ZZZ').localeCompare(b.assignedVehicleCallsign || 'ZZZ', 'th')
          )
          .map((i, idx) => ({
            ลำดับ: idx + 1,
            รถพยาบาลหรือจุดติดตั้ง: i.assignedVehicleCallsign || i.installLocation || i.location || 'คลังกลาง',
            รหัสครุภัณฑ์: i.code,
            ชื่อครุภัณฑ์: i.name,
            ชนิด: i.subType || i.category,
            SerialNumber: i.serialNumber || '-',
            ผู้รับผิดชอบ: i.custodianName || '-',
            ตรวจล่าสุด: i.lastCheckedAt ? formatThaiDate(i.lastCheckedAt) : '-',
            สถานะ: i.operationalStatus || i.condition,
          }));

      case 'maintenance_history': {
        const logRows = logs.map((l) => ({
          แหล่งที่มา: l.checkTier === 'daily' ? 'ตรวจประจำวัน' : l.checkTier === 'monthly' ? 'ตรวจประจำเดือน' : 'PM ประจำปี',
          วันที่: formatThaiDate(l.performedDate),
          รหัสหรือเลขที่: l.assetCode,
          ชื่อครุภัณฑ์: l.assetName,
          ประเภทงาน: l.logType,
          ผู้ดำเนินการ: l.vendorOrTechnician || l.inspectorName,
          ค่าใช้จ่ายบาท: l.cost || 0,
          ผลตรวจ: l.overallResult === 'pass' ? 'ผ่าน' : l.overallResult === 'warning' ? 'เฝ้าระวัง' : 'ไม่ผ่าน',
        }));
        const medRepairs = repairs
          .filter((r) => r.category === 'medical')
          .map((r) => ({
            แหล่งที่มา: 'ใบแจ้งซ่อม',
            วันที่: r.createdAt ? formatThaiDate(r.createdAt) : '-',
            รหัสหรือเลขที่: r.docNumber,
            ชื่อครุภัณฑ์: r.assetName,
            ประเภทงาน: r.subCategory,
            ผู้ดำเนินการ: r.reporterName,
            ค่าใช้จ่ายบาท: r.estimatedCost || 0,
            ผลตรวจ: r.status,
          }));
        return [...logRows, ...medRepairs];
      }

      case 'pm_due': {
        const alerts = computeMedicalAlerts(items, 60);
        return alerts.map((a, idx) => ({
          ลำดับ: idx + 1,
          รหัสครุภัณฑ์: a.asset.code,
          ชื่อครุภัณฑ์: a.asset.name,
          ประเภทการแจ้งเตือน: MEDICAL_ALERT_META[a.alertType].label,
          วันครบกำหนด: formatThaiDate(a.dueDate),
          คงเหลือวัน: a.daysRemaining < 0 ? `เกินกำหนด ${Math.abs(a.daysRemaining)} วัน` : `${a.daysRemaining} วัน`,
          รถพยาบาลหรือจุดติดตั้ง: a.asset.assignedVehicleCallsign || a.asset.installLocation || '-',
          ผู้รับผิดชอบ: a.asset.custodianName || '-',
        }));
      }

      case 'damaged_assets':
        return items
          .filter(
            (i) =>
              i.operationalStatus === 'ชำรุด' ||
              i.operationalStatus === 'ส่งซ่อม' ||
              i.operationalStatus === 'พักใช้งาน'
          )
          .map((i, idx) => ({
            ลำดับ: idx + 1,
            รหัสครุภัณฑ์: i.code,
            ชื่อครุภัณฑ์: i.name,
            SerialNumber: i.serialNumber || '-',
            สถานะ: i.operationalStatus || i.condition,
            สถานที่หรือรถพยาบาล: i.assignedVehicleCallsign || i.installLocation || '-',
            ผู้รับผิดชอบ: i.custodianName || '-',
            หมายเหตุ: i.notes || '-',
          }));

      case 'loans_tracking':
        return loans.map((l) => {
          const isOverdue = l.status === 'borrowed' && l.dueDate < todayIso;
          return {
            เลขที่เอกสาร: l.docNumber,
            ผู้ยืม: l.borrowerName,
            หน่วยงาน: l.borrowerDepartment || '-',
            รายการที่ยืม: l.items.map((x) => `${x.itemCode} ${x.itemName} (${x.quantity})`).join(', '),
            วันที่ยืม: formatThaiDate(l.borrowDate),
            กำหนดคืน: formatThaiDate(l.dueDate),
            วันคืนจริง: l.returnDate ? formatThaiDate(l.returnDate) : '-',
            สถานะและสภาพ:
              l.status === 'returned'
                ? `คืนแล้ว (${l.returnedCondition || 'ปกติ'})`
                : isOverdue
                  ? 'ค้างคืน (Overdue)'
                  : 'กำลังยืม',
          };
        });

      case 'annual_audit':
        return items.map((i, idx) => ({
          ลำดับ: idx + 1,
          รหัสครุภัณฑ์: i.code,
          เลขทะเบียน: i.registryNumber || '-',
          ชื่อครุภัณฑ์: i.name,
          SerialNumber: i.serialNumber || '-',
          จำนวนตามทะเบียน: `${i.totalStock} ${i.unit}`,
          จุดติดตั้งหรือรถพยาบาล: i.assignedVehicleCallsign || i.installLocation || '-',
          ผลการตรวจนับจริง: '___ พบครบ  ___ ชำรุด  ___ สูญหาย',
          ลงชื่อผู้ตรวจนับ: '',
        }));

      case 'asset_valuation':
        return items.map((i, idx) => {
          const unitCost = i.costPrice || 0;
          const totalVal = unitCost * (i.totalStock || 1);
          return {
            ลำดับ: idx + 1,
            รหัสครุภัณฑ์: i.code,
            ชื่อครุภัณฑ์: i.name,
            วิธีการได้มา: i.acquisitionMethod || 'จัดซื้อ',
            วันที่ได้รับ: i.receivedDate ? formatThaiDate(i.receivedDate) : '-',
            จำนวน: `${i.totalStock} ${i.unit}`,
            ราคาต่อหน่วยบาท: unitCost,
            มูลค่ารวมบาท: totalVal,
            ผู้จำหน่ายหรือผู้บริจาค: i.vendorOrDonor || '-',
          };
        });
    }
  };

  const activeDef = MEDICAL_REPORT_DEFS.find((d) => d.key === selectedReport)!;
  const rows = useMemo(() => buildReportRows(selectedReport), [selectedReport, items, loans, logs, repairs]);
  const cols = rows.length > 0 ? Object.keys(rows[0]) : [];

  const totalPortfolioValue = items.reduce(
    (sum, i) => sum + (i.costPrice || 0) * (i.totalStock || 1),
    0
  );

  const handleExportSingleExcel = () => {
    exportToExcel(rows, activeDef.title, `medical_report_${selectedReport}`);
  };

  const handleExportWorkbookAll9 = () => {
    const wb = XLSX.utils.book_new();
    for (const def of MEDICAL_REPORT_DEFS) {
      const sheetRows = buildReportRows(def.key);
      const ws = XLSX.utils.json_to_sheet(
        sheetRows.length > 0 ? sheetRows : [{ ข้อความ: 'ไม่มีข้อมูลในรายงานนี้' }]
      );
      XLSX.utils.book_append_sheet(wb, ws, def.title.slice(0, 31));
    }
    XLSX.writeFile(wb, `ทะเบียนครุภัณฑ์การแพทย์_ครบ9รายงาน_${todayIso}.xlsx`);
  };

  const handlePrintReport = () => {
    const headerCells = cols
      .map((c) => `<th style="border:1px solid #cbd5e1;padding:6px 8px;background:#f1f5f9;">${escapeHtml(c)}</th>`)
      .join('');
    const bodyRows = rows
      .map(
        (r) =>
          `<tr>${cols
            .map((c) => `<td style="border:1px solid #cbd5e1;padding:5px 8px;">${escapeHtml(String(r[c] ?? ''))}</td>`)
            .join('')}</tr>`
      )
      .join('');

    const html = `
      ${renderOfficialHeaderHtml(activeDef.title)}
      <p style="font-size:13px;color:#475569;margin-bottom:8px;">
        ${escapeHtml(activeDef.subtitle)} · จำนวน ${rows.length} รายการ · มูลค่าทะเบียนรวม ${totalPortfolioValue.toLocaleString('th-TH')} บาท
      </p>
      <table style="width:100%;border-collapse:collapse;font-size:11.5px;">
        <thead><tr>${headerCells}</tr></thead>
        <tbody>${bodyRows || `<tr><td colspan="1" style="padding:16px;text-align:center;">ไม่มีข้อมูล</td></tr>`}</tbody>
      </table>
      <div style="margin-top:24px;display:flex;justify-content:flex-end;">
        <div style="text-align:center;font-size:12px;">
          <div>ลงชื่อ ....................................................... ผู้ตรวจรับรอง</div>
          <div style="margin-top:4px;font-weight:600;">(${escapeHtml(MANAGER_NAME)})</div>
          <div style="color:#475569;">${escapeHtml(MANAGER_POSITION)}</div>
        </div>
      </div>
    `;
    onPrintPreview(activeDef.title, `medical_report_${selectedReport}`, html, 'landscape');
  };

  const handlePrintAllQrSheet = async () => {
    if (items.length === 0) return;
    setPrintingQrBatch(true);
    try {
      const cardsHtml = await Promise.all(
        items.map(async (item) => {
          const qr = await generateQrDataUrl(buildAssetQrUrl(item.id));
          return `
            <div style="border:1.5px solid #0F2744;border-radius:8px;padding:10px;display:flex;gap:10px;align-items:center;break-inside:avoid;">
              <img src="${qr}" style="width:82px;height:82px;border:1px solid #cbd5e1;padding:2px;" />
              <div style="font-size:11px;line-height:1.4;min-width:0;">
                <div style="font-weight:700;color:#0F2744;font-family:monospace;font-size:12px;">${escapeHtml(item.code)}</div>
                <div style="font-weight:600;color:#0f172a;">${escapeHtml(item.name)}</div>
                <div style="color:#475569;">S/N: ${escapeHtml(item.serialNumber || '-')}</div>
                <div style="color:#475569;">จุดประจำ: ${escapeHtml(item.assignedVehicleCallsign || item.installLocation || '-')}</div>
              </div>
            </div>
          `;
        })
      );

      const html = `
        ${renderOfficialHeaderHtml('สติกเกอร์ QR Code ทะเบียนครุภัณฑ์ทางการแพทย์ (พิมพ์ติดเครื่อง)')}
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-top:12px;">
          ${cardsHtml.join('')}
        </div>
      `;
      onPrintPreview('สติกเกอร์ QR Code ครุภัณฑ์ทั้งหมด', 'medical_qr_stickers', html, 'portrait');
    } finally {
      setPrintingQrBatch(false);
    }
  };

  const handlePrintRegulationSop = () => {
    const html = `
      ${renderOfficialHeaderHtml('ระเบียบการควบคุม ดูแล และบำรุงรักษาครุภัณฑ์ทางการแพทย์')}
      <div style="font-size:13px;line-height:1.65;color:#0f172a;">
        <p><strong>1. วัตถุประสงค์:</strong> เพื่อควบคุม ดูแล ติดตามสถานะความพร้อมใช้งาน และมาตรฐานการสอบเทียบครุภัณฑ์ทางการแพทย์บนรถพยาบาล รถกู้ชีพ ห้องปฐมพยาบาล และศูนย์ปฏิบัติการของ${FOUNDATION_NAME} ให้พร้อมช่วยเหลือผู้ป่วยฉุกเฉินตลอด 24 ชั่วโมง</p>
        <p><strong>2. การขึ้นทะเบียนและรหัสครุภัณฑ์:</strong> ครุภัณฑ์ทางการแพทย์ทุกชิ้นที่ได้มาจากการจัดซื้อ รับบริจาค หรือโอนย้าย ต้องลงทะเบียนเลขรหัสครุภัณฑ์ (เช่น RK-MED-XXX) หมายเลขเครื่อง (Serial Number) ติดป้าย QR Code และกำหนดผู้รับผิดชอบหลัก</p>
        <p><strong>3. มาตรฐานการตรวจสอบและบำรุงรักษา 3 ระดับ:</strong></p>
        <ul style="margin-left:18px;">
          <li><strong>ตรวจประจำวัน (Daily Check):</strong> ตรวจความพร้อมตัวเครื่อง ระดับแบตเตอรี่ อุปกรณ์ประกอบครบชุด และทำความสะอาดฆ่าเชื้อหลังปฏิบัติงาน</li>
          <li><strong>ตรวจประจำเดือน (Monthly Check):</strong> ทดสอบการทำงานเต็มระบบ ตรวจสอบความสมบูรณ์ของแบตเตอรี่ และวันครบกำหนดสอบเทียบ</li>
          <li><strong>บำรุงรักษาประจำปี (Annual PM & Calibration):</strong> ดำเนินการ Preventive Maintenance และสอบเทียบมาตรฐานโดยวิศวกรหรือศูนย์บริการที่ได้รับรอง พร้อมเปลี่ยนอะไหล่ตามรอบ</li>
        </ul>
        <p><strong>4. ระบบยืม-คืนและการรายงานชำรุด/สูญหาย:</strong> การนำครุภัณฑ์ออกจากคลังหรือย้ายรถประจำต้องบันทึกรายการยืม-คืนและสภาพหลังคืนทุกครั้ง หากพบชำรุดหรือสูญหายให้แจ้งซ่อมและรายงานผู้บังคับบัญชาทันที</p>
        <div style="margin-top:24px;display:flex;justify-content:flex-end;">
          <div style="text-align:center;">
            <img src="${FOUNDATION_LOGO_PATH}" style="width:42px;height:42px;object-fit:contain;margin:0 auto 6px;" />
            <div style="font-weight:600;">(${escapeHtml(MANAGER_NAME)})</div>
            <div style="font-size:12px;color:#475569;">${escapeHtml(MANAGER_POSITION)}</div>
          </div>
        </div>
      </div>
    `;
    onPrintPreview('ระเบียบควบคุมครุภัณฑ์ทางการแพทย์', 'medical_equipment_sop', html, 'portrait');
  };

  return (
    <div className="space-y-4">
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-display text-sm font-semibold text-slate-900">
            ศูนย์รายงานมาตรฐานครุภัณฑ์ทางการแพทย์ (9 รายงาน + QR Sticker + ระเบียบปฏิบัติ)
          </h3>
          <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
            ส่งออก Excel (.xlsx) รายรายงาน หรือรวมครบ 9 ชีตในไฟล์เดียว พร้อมพิมพ์ PDF A4
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportWorkbookAll9}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100 whitespace-nowrap"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            ดาวน์โหลด Excel ครบ 9 รายงาน
          </button>
          <button
            type="button"
            disabled={printingQrBatch || items.length === 0}
            onClick={() => void handlePrintAllQrSheet()}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap disabled:opacity-50"
          >
            <QrCode className="w-3.5 h-3.5" />
            {printingQrBatch ? 'กำลังสร้าง QR...' : 'พิมพ์ป้าย QR ทั้งหมด'}
          </button>
          <button
            type="button"
            onClick={handlePrintRegulationSop}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap"
          >
            <BookOpen className="w-3.5 h-3.5" />
            ระเบียบควบคุมครุภัณฑ์
          </button>
        </div>
      </div>

      {/* 9 Report Picker */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
        {MEDICAL_REPORT_DEFS.map((rep) => (
          <button
            key={rep.key}
            type="button"
            onClick={() => setSelectedReport(rep.key)}
            className={`text-left p-3 rounded-xl border transition-colors ${
              selectedReport === rep.key
                ? 'bg-[#0F2744] text-white border-[#0F2744]'
                : 'bg-white text-slate-900 border-slate-200 hover:border-slate-300'
            }`}
          >
            <div className="font-display text-xs font-semibold">{rep.title}</div>
            <div
              className={`text-[11px] mt-1 line-clamp-1 ${
                selectedReport === rep.key ? 'text-blue-200' : 'text-slate-500'
              }`}
            >
              {rep.subtitle}
            </div>
          </button>
        ))}
      </div>

      {/* Active Report Toolbar + Preview */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 bg-slate-50">
          <div>
            <div className="text-sm font-semibold text-slate-900">{activeDef.title}</div>
            <div className="text-xs text-slate-500 tabular-nums">
              พบข้อมูล {rows.length} รายการ
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handlePrintReport}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-[#0F2744] rounded-lg hover:bg-[#16365C] whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" />
              พิมพ์ / PDF
            </button>
            <button
              type="button"
              onClick={handleExportSingleExcel}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100 whitespace-nowrap"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              Excel (.xlsx)
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                {cols.map((c) => (
                  <th key={c} className="py-2.5 px-3 whitespace-nowrap">
                    {c}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs text-slate-800">
              {rows.length === 0 ? (
                <tr>
                  <td
                    colSpan={Math.max(1, cols.length)}
                    className="py-10 text-center text-slate-500"
                  >
                    ไม่มีข้อมูลในรายงานนี้
                  </td>
                </tr>
              ) : (
                rows.map((r, i) => (
                  <tr key={i} className="hover:bg-slate-50/70">
                    {cols.map((c) => (
                      <td key={c} className="py-2 px-3 tabular-nums">
                        {typeof r[c] === 'number' && c.includes('บาท')
                          ? (r[c] as number).toLocaleString('th-TH')
                          : String(r[c] ?? '')}
                      </td>
                    ))}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
