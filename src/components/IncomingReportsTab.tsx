import React, { useMemo, useState } from 'react';
import { FileSpreadsheet, FileText, Printer, Table2 } from 'lucide-react';
import {
  getDaysRemainingText,
  getTurnaroundDurationLabel,
  normalizeIncomingStatus,
} from '../data/incomingDocData';
import { MANAGER_NAME, MANAGER_POSITION } from '../data/seedData';
import { RegistryDocument } from '../types/eoffice';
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

export type IncomingReportKey =
  | 'register'
  | 'monthly'
  | 'by_agency'
  | 'pending_backlog'
  | 'urgent'
  | 'executive_summary'
  | 'annual_stats';

const REPORT_DEFS: { key: IncomingReportKey; title: string; subtitle: string }[] = [
  { key: 'register', title: '1. รายงานทะเบียนหนังสือรับ', subtitle: 'ทะเบียนหนังสือรับเข้าทั้งหมดพร้อมผู้รับผิดชอบและสถานะ' },
  { key: 'monthly', title: '2. รายงานแยกตามเดือน', subtitle: 'สรุปยอดหนังสือรับรายเดือน ค้างดำเนินการ และปิดงานแล้ว' },
  { key: 'by_agency', title: '3. รายงานแยกตามหน่วยงานต้นทาง', subtitle: 'สถิติจำนวนหนังสือรับแยกตามหน่วยงานผู้ส่ง' },
  { key: 'pending_backlog', title: '4. รายงานงานค้างดำเนินการ', subtitle: 'รายการหนังสือรอดำเนินการ ใกล้ครบกำหนด และเกินกำหนด' },
  { key: 'urgent', title: '5. รายงานหนังสือด่วน', subtitle: 'เฉพาะหนังสือด่วน ด่วนมาก และด่วนที่สุด' },
  { key: 'executive_summary', title: '6. รายงานสรุปเสนอผู้บริหาร', subtitle: 'รายงานสรุปสถานะและคำสั่งการสำหรับผู้จัดการมูลนิธิฯ' },
  { key: 'annual_stats', title: '7. รายงานสถิติหนังสือรับประจำปี', subtitle: 'สถิติรวมแยกตามปี พ.ศ. ประเภท และช่องทางการรับ' },
];

interface IncomingReportsTabProps {
  docs: RegistryDocument[];
  onPrintPreview: (
    title: string,
    fileName: string,
    html: string,
    orientation?: 'portrait' | 'landscape'
  ) => void;
}

export const IncomingReportsTab: React.FC<IncomingReportsTabProps> = ({
  docs,
  onPrintPreview,
}) => {
  const [selectedKey, setSelectedKey] = useState<IncomingReportKey>('register');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [toastMsg, setToastMsg] = useState('');

  const scopedDocs = useMemo(() => {
    return docs.filter((d) => {
      if (dateFrom && d.docDate < dateFrom) return false;
      if (dateTo && d.docDate > dateTo) return false;
      return true;
    });
  }, [docs, dateFrom, dateTo]);

  const rows = useMemo((): Record<string, string | number>[] => {
    const todayIso = new Date().toISOString().slice(0, 10);

    switch (selectedKey) {
      case 'register':
        return [...scopedDocs]
          .sort((a, b) => b.docDate.localeCompare(a.docDate))
          .map((d, idx) => ({
            ลำดับ: idx + 1,
            เลขรับ: d.docNumber,
            วันที่รับ: formatThaiDate(d.docDate),
            เลขที่ต้นทาง: d.sourceDocNo || '-',
            เรื่อง: d.subject,
            หน่วยงานต้นทาง: d.fromOrg,
            ความสำคัญ: d.priority || 'ปกติ',
            ฝ่ายรับผิดชอบ: d.assignedDept || '-',
            สถานะ: normalizeIncomingStatus(d),
          }));

      case 'monthly': {
        const map = new Map<string, { total: number; pending: number; closed: number; urgent: number }>();
        for (const d of scopedDocs) {
          const ym = (d.docDate || '').slice(0, 7) || 'ไม่ระบุ';
          const cur = map.get(ym) || { total: 0, pending: 0, closed: 0, urgent: 0 };
          cur.total += 1;
          if (normalizeIncomingStatus(d) === 'ปิดงานแล้ว') cur.closed += 1;
          else cur.pending += 1;
          if (d.priority && d.priority !== 'ปกติ') cur.urgent += 1;
          map.set(ym, cur);
        }
        return Array.from(map.entries())
          .sort((a, b) => b[0].localeCompare(a[0]))
          .map(([ym, v]) => ({
            เดือนปี: ym,
            รับทั้งหมด: v.total,
            หนังสือด่วน: v.urgent,
            ค้างดำเนินการ: v.pending,
            ปิดงานแล้ว: v.closed,
            อัตราปิดงานร้อยละ: v.total > 0 ? Math.round((v.closed / v.total) * 100) : 0,
          }));
      }

      case 'by_agency': {
        const map = new Map<string, { total: number; pending: number; closed: number }>();
        for (const d of scopedDocs) {
          const org = d.fromOrg || 'ไม่ระบุหน่วยงาน';
          const cur = map.get(org) || { total: 0, pending: 0, closed: 0 };
          cur.total += 1;
          if (normalizeIncomingStatus(d) === 'ปิดงานแล้ว') cur.closed += 1;
          else cur.pending += 1;
          map.set(org, cur);
        }
        return Array.from(map.entries())
          .sort((a, b) => b[1].total - a[1].total)
          .map(([org, v], idx) => ({
            ลำดับ: idx + 1,
            หน่วยงานต้นทาง: org,
            จำนวนหนังสือรับ: v.total,
            รอดำเนินการ: v.pending,
            ปิดงานแล้ว: v.closed,
          }));
      }

      case 'pending_backlog':
        return scopedDocs
          .filter((d) => normalizeIncomingStatus(d) !== 'ปิดงานแล้ว')
          .sort((a, b) => (a.dueDate || '9999-99-99').localeCompare(b.dueDate || '9999-99-99'))
          .map((d, idx) => ({
            ลำดับ: idx + 1,
            เลขรับ: d.docNumber,
            เรื่อง: d.subject,
            ฝ่ายรับผิดชอบ: d.assignedDept || 'ยังไม่มอบหมาย',
            ผู้รับผิดชอบ: d.assignedToName || '-',
            กำหนดแล้วเสร็จ: formatThaiDate(d.dueDate),
            การติดตามกำหนด: getDaysRemainingText(d, todayIso),
            สถานะ: normalizeIncomingStatus(d),
          }));

      case 'urgent':
        return scopedDocs
          .filter((d) => d.priority && d.priority !== 'ปกติ')
          .sort((a, b) => b.docDate.localeCompare(a.docDate))
          .map((d, idx) => ({
            ลำดับ: idx + 1,
            ระดับความด่วน: d.priority || 'ด่วน',
            เลขรับ: d.docNumber,
            วันที่รับ: formatThaiDate(d.docDate),
            เรื่อง: d.subject,
            หน่วยงานต้นทาง: d.fromOrg,
            ผู้รับผิดชอบ: d.assignedDept || d.assignedToName || '-',
            สถานะ: normalizeIncomingStatus(d),
          }));

      case 'executive_summary':
        return [...scopedDocs]
          .sort((a, b) => b.docDate.localeCompare(a.docDate))
          .map((d, idx) => ({
            ลำดับ: idx + 1,
            เลขรับ: d.docNumber,
            เรื่อง: d.subject,
            คำสั่งการผู้บริหาร: d.instructionText || d.instructionType || 'รอเสนอสั่งการ',
            ผู้รับมอบหมาย: d.assignedDept || d.assignedToName || '-',
            ระยะเวลาดำเนินการ: getTurnaroundDurationLabel(d),
            สถานะล่าสุด: normalizeIncomingStatus(d),
          }));

      case 'annual_stats': {
        const yearMap = new Map<
          string,
          { total: number; external: number; internal: number; electronic: number; paper: number; closed: number }
        >();
        for (const d of scopedDocs) {
          const adYear = parseInt((d.docDate || '').slice(0, 4), 10);
          const beYear = Number.isNaN(adYear) ? 'ไม่ระบุ' : `พ.ศ. ${adYear + 543}`;
          const cur = yearMap.get(beYear) || {
            total: 0,
            external: 0,
            internal: 0,
            electronic: 0,
            paper: 0,
            closed: 0,
          };
          cur.total += 1;
          if (d.documentCategory === 'ภายใน') cur.internal += 1;
          else cur.external += 1;
          if (['E-mail', 'PDF', 'LINE Official', 'เว็บไซต์', 'ระบบ e-Office'].includes(d.receiveChannel || '')) {
            cur.electronic += 1;
          } else {
            cur.paper += 1;
          }
          if (normalizeIncomingStatus(d) === 'ปิดงานแล้ว') cur.closed += 1;
          yearMap.set(beYear, cur);
        }
        return Array.from(yearMap.entries())
          .sort((a, b) => b[0].localeCompare(a[0]))
          .map(([yr, v]) => ({
            ปีงบประมาณ: yr,
            หนังสือรับทั้งหมด: v.total,
            หนังสือภายนอก: v.external,
            หนังสือภายใน: v.internal,
            ช่องทางกระดาษ: v.paper,
            ช่องทางอิเล็กทรอนิกส์: v.electronic,
            ปิดงานแล้ว: v.closed,
          }));
      }
    }
  }, [scopedDocs, selectedKey]);

  const activeDef = REPORT_DEFS.find((r) => r.key === selectedKey) || REPORT_DEFS[0];
  const headers = rows.length > 0 ? Object.keys(rows[0]) : [];
  const fileSlug = `incoming_report_${selectedKey}_${new Date().toISOString().slice(0, 10)}`;

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(''), 3500);
  };

  const buildReportHtml = () => {
    const bodyTable =
      rows.length === 0
        ? '<p style="text-align:center;color:#64748b;padding:24px;">ไม่พบข้อมูลตามช่วงเวลาที่เลือก</p>'
        : `
          <table>
            <thead>
              <tr>${headers.map((h) => `<th>${escapeHtml(h)}</th>`).join('')}</tr>
            </thead>
            <tbody>
              ${rows
                .map(
                  (r) =>
                    `<tr>${headers
                      .map((h) => `<td>${escapeHtml(String(r[h] ?? '-'))}</td>`)
                      .join('')}</tr>`
                )
                .join('')}
            </tbody>
          </table>
        `;

    const signatureBlock =
      selectedKey === 'executive_summary'
        ? `<div style="margin-top:24px;max-width:320px;margin-left:auto;">
            ${renderSignatureBlockHtml('ผู้จัดการมูลนิธิฯ / ผู้อนุมัติรับทราบ', undefined, MANAGER_NAME, MANAGER_POSITION)}
          </div>`
        : '';

    return `
      ${renderOfficialHeaderHtml(activeDef.title)}
      <p style="font-size:12px;color:#475569;margin-bottom:8px;">
        ${escapeHtml(activeDef.subtitle)} · จำนวน ${rows.length} รายการ
        ${dateFrom || dateTo ? ` · ช่วงวันที่ ${escapeHtml(dateFrom || '-')} ถึง ${escapeHtml(dateTo || '-')}` : ''}
      </p>
      ${bodyTable}
      ${signatureBlock}
    `;
  };

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {REPORT_DEFS.map((def) => {
          const active = def.key === selectedKey;
          return (
            <button
              key={def.key}
              type="button"
              onClick={() => setSelectedKey(def.key)}
              className={`text-left p-3.5 rounded-xl border transition-colors ${
                active
                  ? 'bg-[#0F2744] text-white border-[#0F2744]'
                  : 'bg-white text-slate-800 border-slate-200 hover:border-slate-300'
              }`}
            >
              <div className="text-xs font-semibold">{def.title}</div>
              <div className={`text-[11px] mt-1 line-clamp-2 ${active ? 'text-blue-100' : 'text-slate-500'}`}>
                {def.subtitle}
              </div>
            </button>
          );
        })}
      </div>

      {/* Filters & Export Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="font-medium text-slate-700">ช่วงวันที่รับ:</span>
          <input
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            className="h-9 px-2.5 border border-slate-300 rounded-lg"
          />
          <span className="text-slate-400">ถึง</span>
          <input
            type="date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            className="h-9 px-2.5 border border-slate-300 rounded-lg"
          />
          {(dateFrom || dateTo) && (
            <button
              type="button"
              onClick={() => {
                setDateFrom('');
                setDateTo('');
              }}
              className="px-2.5 h-9 text-xs text-slate-600 border border-slate-300 rounded-lg hover:bg-slate-50"
            >
              ล้างช่วงวันที่
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onPrintPreview(activeDef.title, fileSlug, buildReportHtml(), 'landscape')}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-white bg-[#0F2744] rounded-lg hover:bg-[#16365C] whitespace-nowrap"
          >
            <Printer className="w-3.5 h-3.5" />
            PDF / พิมพ์ A4
          </button>
          <button
            type="button"
            onClick={() => {
              exportToExcel(rows, activeDef.title, fileSlug);
              showToast('ส่งออกไฟล์ Excel (.xlsx) เรียบร้อยแล้ว');
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100 whitespace-nowrap"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            Excel
          </button>
          <button
            type="button"
            onClick={() => {
              exportToCsvUtf8(rows, fileSlug);
              showToast('ส่งออกไฟล์ CSV (UTF-8) เรียบร้อยแล้ว');
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap"
          >
            <Table2 className="w-3.5 h-3.5" />
            CSV
          </button>
          <button
            type="button"
            onClick={async () => {
              const copied = await exportToGoogleSheetsClipboardAndDownload(
                rows,
                activeDef.title,
                fileSlug
              );
              showToast(
                copied
                  ? 'คัดลอกตารางสำหรับวางใน Google Sheets พร้อมดาวน์โหลด Excel แล้ว'
                  : 'ดาวน์โหลดไฟล์สำหรับนำเข้า Google Sheets แล้ว'
              );
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-blue-900 bg-blue-50 border border-blue-200 rounded-lg hover:bg-blue-100 whitespace-nowrap"
          >
            <Table2 className="w-3.5 h-3.5" />
            Google Sheets
          </button>
          <button
            type="button"
            onClick={() => {
              exportToGoogleDocsFile(activeDef.title, buildReportHtml(), fileSlug, 'landscape');
              showToast('ส่งออกไฟล์เอกสาร (.doc) สำหรับ Google Docs / Word แล้ว');
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap"
          >
            <FileText className="w-3.5 h-3.5" />
            Google Docs
          </button>
        </div>
      </div>

      {toastMsg && (
        <div className="px-4 py-2.5 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-800">
          {toastMsg}
        </div>
      )}

      {/* Report Data Grid */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h3 className="font-display text-sm font-semibold text-slate-900">{activeDef.title}</h3>
            <p className="text-xs text-slate-500">{activeDef.subtitle}</p>
          </div>
          <span className="text-xs font-mono text-slate-600 tabular-nums">
            ทั้งหมด {rows.length} รายการ
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                {headers.map((h) => (
                  <th key={h} className="py-3 px-4 whitespace-nowrap">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs text-slate-800">
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={Math.max(1, headers.length)} className="py-10 text-center text-slate-500">
                    ไม่พบข้อมูลตามเงื่อนไขรายงานนี้
                  </td>
                </tr>
              ) : (
                rows.map((row, rIdx) => (
                  <tr key={rIdx} className="hover:bg-slate-50/70">
                    {headers.map((h) => (
                      <td key={h} className="py-2.5 px-4 tabular-nums">
                        {String(row[h] ?? '-')}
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
