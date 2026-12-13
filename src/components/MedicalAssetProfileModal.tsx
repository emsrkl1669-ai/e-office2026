import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Ambulance,
  CalendarClock,
  Camera,
  CheckCircle2,
  ClipboardCheck,
  Edit3,
  Package,
  Printer,
  QrCode,
  Search,
  User,
  Wrench,
  X,
} from 'lucide-react';
import { FOUNDATION_LOGO_PATH, FOUNDATION_NAME } from '../data/seedData';
import {
  buildAssetQrUrl,
  computeMedicalAlerts,
  generateQrDataUrl,
  MEDICAL_ALERT_META,
} from '../data/medicalEquipmentData';
import {
  EquipmentLoan,
  InventoryItem,
  MedicalMaintenanceLog,
  RepairRequest,
} from '../types/eoffice';
import { escapeHtml } from '../utils/exportUtils';
import { formatThaiDate } from '../utils/leaveCalculator';

interface MedicalAssetProfileModalProps {
  asset: InventoryItem | null;
  maintenanceLogs: MedicalMaintenanceLog[];
  repairs: RepairRequest[];
  loans: EquipmentLoan[];
  canEdit: boolean;
  onClose: () => void;
  onEdit: (asset: InventoryItem) => void;
  onLogCheck: (asset: InventoryItem) => void;
  onCreateRepair: (asset: InventoryItem) => void;
  onPrintSticker: (title: string, fileName: string, html: string) => void;
}

export const MedicalAssetProfileModal: React.FC<MedicalAssetProfileModalProps> = ({
  asset,
  maintenanceLogs,
  repairs,
  loans,
  canEdit,
  onClose,
  onEdit,
  onLogCheck,
  onCreateRepair,
  onPrintSticker,
}) => {
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [activeTab, setActiveTab] = useState<'overview' | 'maintenance' | 'repairs' | 'loans'>(
    'overview'
  );

  useEffect(() => {
    if (!asset) {
      setQrDataUrl('');
      return;
    }
    let cancelled = false;
    setActiveTab('overview');
    const url = buildAssetQrUrl(asset.id);
    generateQrDataUrl(url)
      .then((dataUrl) => {
        if (!cancelled) setQrDataUrl(dataUrl);
      })
      .catch(() => {
        if (!cancelled) setQrDataUrl('');
      });
    return () => {
      cancelled = true;
    };
  }, [asset]);

  if (!asset) return null;

  const assetAlerts = computeMedicalAlerts([asset], 45);
  const assetLogs = maintenanceLogs
    .filter((l) => l.assetId === asset.id || l.assetCode === asset.code)
    .sort((a, b) => b.performedDate.localeCompare(a.performedDate));

  const assetRepairs = repairs.filter((r) => {
    if (r.category !== 'medical') return false;
    const hay = `${r.assetName} ${r.locationOrPlate || ''} ${r.issueDescription}`.toLowerCase();
    return (
      hay.includes(asset.code.toLowerCase()) ||
      hay.includes(asset.name.toLowerCase()) ||
      (asset.serialNumber ? hay.includes(asset.serialNumber.toLowerCase()) : false)
    );
  });

  const assetLoans = loans.filter((l) =>
    (l.items || []).some((line) => line.itemId === asset.id || line.itemCode === asset.code)
  );

  const opStatus = asset.operationalStatus || 'ใช้งานปกติ';

  const handlePrintQrSticker = () => {
    const html = `
      <div style="border:2px solid #0F2744;border-radius:10px;padding:16px;max-width:440px;margin:0 auto;font-family:'Sarabun',sans-serif;">
        <div style="display:flex;align-items:center;gap:10px;border-bottom:1px solid #cbd5e1;padding-bottom:8px;margin-bottom:12px;">
          <img src="${FOUNDATION_LOGO_PATH}" alt="${FOUNDATION_NAME}" style="width:42px;height:42px;object-fit:contain;" />
          <div>
            <div style="font-size:13px;font-weight:700;color:#0F2744;">${FOUNDATION_NAME}</div>
            <div style="font-size:11px;color:#475569;">ป้ายทะเบียนครุภัณฑ์ทางการแพทย์ (QR Asset Tag)</div>
          </div>
        </div>
        <div style="display:flex;gap:14px;align-items:center;">
          ${
            qrDataUrl
              ? `<img src="${qrDataUrl}" alt="QR ${escapeHtml(asset.code)}" style="width:128px;height:128px;border:1px solid #cbd5e1;padding:4px;background:#fff;" />`
              : ''
          }
          <div style="flex:1;font-size:12px;line-height:1.55;color:#0f172a;">
            <div style="font-family:monospace;font-size:15px;font-weight:700;color:#0F2744;">${escapeHtml(asset.code)}</div>
            <div style="font-weight:700;font-size:13px;margin-top:2px;">${escapeHtml(asset.name)}</div>
            <div>หมวด: ${escapeHtml(asset.category)}${asset.subType ? ` (${escapeHtml(asset.subType)})` : ''}</div>
            <div>ยี่ห้อ/รุ่น: ${escapeHtml([asset.brand, asset.model].filter(Boolean).join(' ') || '-')}</div>
            <div>S/N: <span style="font-family:monospace;">${escapeHtml(asset.serialNumber || '-')}</span></div>
            <div>ประจำ: ${escapeHtml(asset.assignedVehicleCallsign || asset.installLocation || asset.location || '-')}</div>
            <div>ผู้รับผิดชอบ: ${escapeHtml(asset.custodianName || '-')}</div>
          </div>
        </div>
        <div style="margin-top:10px;padding-top:8px;border-top:1px dashed #cbd5e1;display:flex;justify-content:space-between;font-size:10px;color:#475569;">
          <span>เลขทะเบียน: ${escapeHtml(asset.registryNumber || '-')}</span>
          <span>ครบกำหนด PM: ${escapeHtml(asset.nextPmDate ? formatThaiDate(asset.nextPmDate) : '-')}</span>
        </div>
      </div>
    `;
    onPrintSticker(`QR Sticker ${asset.code}`, `qr_tag_${asset.code}`, html);
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/55 flex items-center justify-center p-3 sm:p-4">
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3 bg-slate-50">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
              <span className="font-mono font-bold text-[#0F2744]">{asset.code}</span>
              {asset.registryNumber && (
                <>
                  <span>·</span>
                  <span className="font-mono">เลขทะเบียน {asset.registryNumber}</span>
                </>
              )}
              <span>·</span>
              <span
                className={`font-semibold ${
                  opStatus === 'ใช้งานปกติ'
                    ? 'text-emerald-700'
                    : opStatus === 'ส่งซ่อม'
                      ? 'text-amber-700'
                      : 'text-red-700'
                }`}
              >
                {opStatus}
              </span>
            </div>
            <h3 className="font-display text-base sm:text-lg font-semibold text-slate-900 truncate mt-0.5">
              {asset.name}
            </h3>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200 shrink-0"
            aria-label="ปิดหน้าต่าง"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Sub-tabs */}
        <div className="px-5 pt-3 border-b border-slate-200 flex items-center gap-2 overflow-x-auto bg-white">
          {[
            { key: 'overview', label: 'ข้อมูลครุภัณฑ์ & QR Code' },
            { key: 'maintenance', label: `ประวัติบำรุงรักษา (${assetLogs.length})` },
            { key: 'repairs', label: `ประวัติการซ่อม (${assetRepairs.length})` },
            { key: 'loans', label: `ประวัติยืม-คืน (${assetLoans.length})` },
          ].map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setActiveTab(t.key as typeof activeTab)}
              className={`px-3 py-2 text-xs font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                activeTab === t.key
                  ? 'border-[#0F2744] text-[#0F2744]'
                  : 'border-transparent text-slate-500 hover:text-slate-900'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {activeTab === 'overview' && (
            <>
              {/* Top Hero: Photo + QR Code + Key Operational Info */}
              <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
                <div className="md:col-span-4 border border-slate-200 rounded-xl bg-slate-50 p-3 flex flex-col items-center justify-center min-h-[200px]">
                  {asset.imageDataUrl ? (
                    <img
                      src={asset.imageDataUrl}
                      alt={asset.name}
                      className="w-full h-44 object-contain rounded-lg bg-white"
                    />
                  ) : (
                    <div className="text-center text-slate-400 space-y-2 py-8">
                      <Package className="w-10 h-10 mx-auto" />
                      <div className="text-xs">ยังไม่มีรูปภาพครุภัณฑ์</div>
                    </div>
                  )}
                </div>

                <div className="md:col-span-5 border border-slate-200 rounded-xl p-4 space-y-2.5 text-xs">
                  <div className="font-semibold text-slate-900 text-sm pb-1.5 border-b border-slate-100">
                    ข้อมูลประจำเครื่องและการติดตั้ง
                  </div>
                  <div className="grid grid-cols-2 gap-y-2 gap-x-3">
                    <div className="text-slate-500">ประเภท / ชนิด</div>
                    <div className="font-medium text-slate-900">
                      {asset.category}
                      {asset.subType ? ` · ${asset.subType}` : ''}
                    </div>
                    <div className="text-slate-500">ยี่ห้อ / รุ่น</div>
                    <div className="font-medium text-slate-900">
                      {[asset.brand, asset.model].filter(Boolean).join(' ') || '-'}
                    </div>
                    <div className="text-slate-500">Serial Number</div>
                    <div className="font-mono font-medium text-slate-900 break-all">
                      {asset.serialNumber || '-'}
                    </div>
                    <div className="text-slate-500 flex items-center gap-1">
                      <Ambulance className="w-3.5 h-3.5 text-slate-400" />
                      รถพยาบาลประจำ
                    </div>
                    <div className="font-medium text-blue-900">
                      {asset.assignedVehicleCallsign || 'ไม่ได้ระบุรถประจำ'}
                    </div>
                    <div className="text-slate-500">สถานที่ติดตั้ง</div>
                    <div className="font-medium text-slate-900">
                      {asset.installLocation || asset.location || '-'}
                    </div>
                    <div className="text-slate-500 flex items-center gap-1">
                      <User className="w-3.5 h-3.5 text-slate-400" />
                      ผู้รับผิดชอบหลัก
                    </div>
                    <div className="font-medium text-slate-900">{asset.custodianName || '-'}</div>
                    <div className="text-slate-500">คงเหลือ / ทั้งหมด</div>
                    <div className="font-mono font-semibold tabular-nums text-slate-900">
                      {asset.availableStock} / {asset.totalStock} {asset.unit}
                    </div>
                  </div>
                </div>

                <div className="md:col-span-3 border border-slate-200 rounded-xl p-4 flex flex-col items-center justify-between text-center bg-slate-50/50">
                  <div className="text-xs font-semibold text-slate-800 flex items-center gap-1">
                    <QrCode className="w-3.5 h-3.5 text-[#0F2744]" />
                    QR Code ครุภัณฑ์
                  </div>
                  {qrDataUrl ? (
                    <img
                      src={qrDataUrl}
                      alt={`QR ${asset.code}`}
                      className="w-32 h-32 border border-slate-200 rounded-lg bg-white p-1.5 my-2"
                    />
                  ) : (
                    <div className="w-32 h-32 border border-slate-200 rounded-lg bg-white flex items-center justify-center text-xs text-slate-400 my-2">
                      กำลังสร้าง QR...
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={handlePrintQrSticker}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#0F2744] bg-white border border-slate-300 rounded-lg hover:bg-slate-100 whitespace-nowrap"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    พิมพ์ป้าย QR Sticker
                  </button>
                </div>
              </div>

              {/* Active Alerts for this Asset */}
              {assetAlerts.length > 0 && (
                <div className="border border-amber-200 bg-amber-50/70 rounded-xl p-3.5 space-y-2">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-900">
                    <AlertTriangle className="w-4 h-4 text-amber-700" />
                    รายการแจ้งเตือนครบกำหนดของครุภัณฑ์นี้
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {assetAlerts.map((al) => (
                      <div
                        key={al.id}
                        className="bg-white border border-amber-200 rounded-lg px-3 py-2 flex items-center justify-between text-xs"
                      >
                        <div>
                          <div className="font-medium text-slate-900">
                            {MEDICAL_ALERT_META[al.alertType].label}
                          </div>
                          <div className="text-[11px] text-slate-500 tabular-nums">
                            ครบกำหนด {formatThaiDate(al.dueDate)}
                          </div>
                        </div>
                        <span
                          className={`font-mono font-semibold tabular-nums whitespace-nowrap ${
                            al.severity === 'overdue' ? 'text-red-700' : 'text-amber-700'
                          }`}
                        >
                          {al.daysRemaining < 0
                            ? `เกิน ${Math.abs(al.daysRemaining)} วัน`
                            : al.daysRemaining === 0
                              ? 'ครบกำหนดวันนี้'
                              : `อีก ${al.daysRemaining} วัน`}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Acquisition & Lifecycle Specs */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                <div className="border border-slate-200 rounded-xl p-4 space-y-2">
                  <div className="font-semibold text-slate-900 text-sm pb-1.5 border-b border-slate-100">
                    ข้อมูลการจัดหาและมูลค่า
                  </div>
                  <div className="grid grid-cols-2 gap-y-2 gap-x-3">
                    <div className="text-slate-500">วันที่ได้รับ</div>
                    <div className="tabular-nums text-slate-900">
                      {asset.receivedDate ? formatThaiDate(asset.receivedDate) : '-'}
                    </div>
                    <div className="text-slate-500">วิธีการได้มา</div>
                    <div className="text-slate-900">{asset.acquisitionMethod || '-'}</div>
                    <div className="text-slate-500">เลขที่เอกสารอ้างอิง</div>
                    <div className="font-mono text-slate-900">{asset.refDocNumber || '-'}</div>
                    <div className="text-slate-500">ราคาทุน</div>
                    <div className="font-mono font-semibold tabular-nums text-slate-900">
                      {typeof asset.costPrice === 'number'
                        ? `${asset.costPrice.toLocaleString('th-TH')} บาท`
                        : '-'}
                    </div>
                    <div className="text-slate-500">ผู้จำหน่าย / ผู้บริจาค</div>
                    <div className="text-slate-900">{asset.vendorOrDonor || '-'}</div>
                    <div className="text-slate-500">หน่วยงานรับผิดชอบ</div>
                    <div className="text-slate-900">{asset.responsibleDept || '-'}</div>
                  </div>
                </div>

                <div className="border border-slate-200 rounded-xl p-4 space-y-2">
                  <div className="font-semibold text-slate-900 text-sm pb-1.5 border-b border-slate-100 flex items-center gap-1.5">
                    <CalendarClock className="w-4 h-4 text-slate-500" />
                    รอบการบำรุงรักษาและอายุการใช้งาน
                  </div>
                  <div className="grid grid-cols-2 gap-y-2 gap-x-3">
                    <div className="text-slate-500">ครบกำหนด PM</div>
                    <div className="tabular-nums text-slate-900">
                      {asset.nextPmDate ? formatThaiDate(asset.nextPmDate) : '-'}
                    </div>
                    <div className="text-slate-500">ครบกำหนดสอบเทียบ</div>
                    <div className="tabular-nums text-slate-900">
                      {asset.nextCalibrationDate ? formatThaiDate(asset.nextCalibrationDate) : '-'}
                    </div>
                    <div className="text-slate-500">หมดอายุประกัน</div>
                    <div className="tabular-nums text-slate-900">
                      {asset.warrantyExpiryDate ? formatThaiDate(asset.warrantyExpiryDate) : '-'}
                    </div>
                    <div className="text-slate-500">หมดอายุใบอนุญาตฯ</div>
                    <div className="tabular-nums text-slate-900">
                      {asset.licenseExpiryDate ? formatThaiDate(asset.licenseExpiryDate) : '-'}
                    </div>
                    <div className="text-slate-500">เปลี่ยนแบตเตอรี่ล่าสุด</div>
                    <div className="tabular-nums text-slate-900">
                      {asset.batteryReplacedDate
                        ? `${formatThaiDate(asset.batteryReplacedDate)}${
                            asset.batteryLifespanMonths
                              ? ` (อายุ ${asset.batteryLifespanMonths} เดือน)`
                              : ''
                          }`
                        : '-'}
                    </div>
                    <div className="text-slate-500">อายุการใช้งานมาตรฐาน</div>
                    <div className="tabular-nums text-slate-900">
                      {asset.usefulLifeYears ? `${asset.usefulLifeYears} ปี` : '-'}
                    </div>
                  </div>
                </div>
              </div>

              {asset.notes && (
                <div className="border border-slate-200 rounded-xl p-3.5 text-xs text-slate-700 bg-slate-50">
                  <span className="font-semibold text-slate-900">หมายเหตุ: </span>
                  {asset.notes}
                </div>
              )}
            </>
          )}

          {activeTab === 'maintenance' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-semibold text-slate-900">
                  ประวัติการตรวจสอบและบำรุงรักษา (Daily / Monthly / Annual)
                </h4>
                <button
                  type="button"
                  onClick={() => onLogCheck(asset)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-[#0F2744] rounded-lg hover:bg-[#16365C] whitespace-nowrap"
                >
                  <ClipboardCheck className="w-3.5 h-3.5" />
                  บันทึกตรวจเช็ก / PM ใหม่
                </button>
              </div>
              {assetLogs.length === 0 ? (
                <div className="border border-slate-200 rounded-xl p-8 text-center text-xs text-slate-500">
                  ยังไม่มีประวัติการตรวจเช็กหรือบำรุงรักษาสำหรับครุภัณฑ์นี้
                </div>
              ) : (
                <div className="divide-y divide-slate-200 border border-slate-200 rounded-xl overflow-hidden">
                  {assetLogs.map((log) => (
                    <div key={log.id} className="p-3.5 bg-white text-xs space-y-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-slate-900">{log.logType}</span>
                          <span className="text-slate-400">·</span>
                          <span className="text-slate-600">
                            {log.checkTier === 'daily'
                              ? 'ตรวจประจำวัน'
                              : log.checkTier === 'monthly'
                                ? 'ตรวจประจำเดือน'
                                : 'บำรุงรักษาประจำปี'}
                          </span>
                          <span className="text-slate-400">·</span>
                          <span className="font-mono tabular-nums text-slate-700">
                            {formatThaiDate(log.performedDate)}
                          </span>
                        </div>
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
                              : 'ไม่ผ่าน / ต้องซ่อม'}
                        </span>
                      </div>
                      <div className="text-slate-600">
                        ผู้ตรวจ: {log.inspectorName}
                        {log.vendorOrTechnician ? ` · ช่าง/บริษัท: ${log.vendorOrTechnician}` : ''}
                        {typeof log.cost === 'number' && log.cost > 0
                          ? ` · ค่าใช้จ่าย ${log.cost.toLocaleString('th-TH')} บาท`
                          : ''}
                      </div>
                      {log.partsReplaced && (
                        <div className="text-slate-600">อะไหล่ที่เปลี่ยน: {log.partsReplaced}</div>
                      )}
                      {log.notes && <div className="text-slate-500">หมายเหตุ: {log.notes}</div>}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === 'repairs' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-semibold text-slate-900">
                  ประวัติการส่งซ่อมบำรุง (เชื่อมโยงระบบแจ้งซ่อม)
                </h4>
                <button
                  type="button"
                  onClick={() => onCreateRepair(asset)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-amber-700 rounded-lg hover:bg-amber-800 whitespace-nowrap"
                >
                  <Wrench className="w-3.5 h-3.5" />
                  แจ้งซ่อมครุภัณฑ์นี้
                </button>
              </div>
              {assetRepairs.length === 0 ? (
                <div className="border border-slate-200 rounded-xl p-8 text-center text-xs text-slate-500">
                  ไม่พบประวัติใบแจ้งซ่อมของครุภัณฑ์นี้
                </div>
              ) : (
                <div className="divide-y divide-slate-200 border border-slate-200 rounded-xl overflow-hidden">
                  {assetRepairs.map((r) => (
                    <div key={r.id} className="p-3.5 bg-white text-xs space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="font-mono font-semibold text-blue-900">{r.docNumber}</span>
                        <span className="font-medium text-slate-700">{r.status}</span>
                      </div>
                      <div className="font-medium text-slate-900">{r.issueDescription}</div>
                      <div className="text-slate-500 tabular-nums">
                        ผู้แจ้ง: {r.reporterName} · ประมาณการ {r.estimatedCost.toLocaleString('th-TH')} บาท
                        {r.createdAt ? ` · ${formatThaiDate(r.createdAt)}` : ''}
                      </div>
                      {r.repairNotes && (
                        <div className="text-slate-600">บันทึกช่าง: {r.repairNotes}</div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === 'loans' && (
            <div className="space-y-3">
              <h4 className="text-sm font-semibold text-slate-900">ประวัติการยืม-คืนครุภัณฑ์</h4>
              {assetLoans.length === 0 ? (
                <div className="border border-slate-200 rounded-xl p-8 text-center text-xs text-slate-500">
                  ยังไม่เคยมีการยืม-คืนครุภัณฑ์รายการนี้
                </div>
              ) : (
                <div className="divide-y divide-slate-200 border border-slate-200 rounded-xl overflow-hidden">
                  {assetLoans.map((l) => (
                    <div key={l.id} className="p-3.5 bg-white text-xs flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="font-mono font-semibold text-blue-900">
                          {l.docNumber} · {l.borrowerName}
                          {l.borrowerDepartment ? ` (${l.borrowerDepartment})` : ''}
                        </div>
                        <div className="text-slate-600 mt-0.5">
                          ยืม {formatThaiDate(l.borrowDate)} · กำหนดคืน {formatThaiDate(l.dueDate)}
                          {l.returnDate ? ` · คืนจริง ${formatThaiDate(l.returnDate)}` : ''}
                        </div>
                      </div>
                      <div className="text-right">
                        <span
                          className={`font-semibold ${
                            l.status === 'returned'
                              ? l.returnedCondition === 'สูญหาย' || l.returnedCondition === 'ชำรุด'
                                ? 'text-red-700'
                                : 'text-emerald-700'
                              : 'text-amber-700'
                          }`}
                        >
                          {l.status === 'returned'
                            ? `คืนแล้ว (${l.returnedCondition || 'ปกติ'})`
                            : 'กำลังยืม'}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onLogCheck(asset)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-white bg-[#0F2744] rounded-lg hover:bg-[#16365C] whitespace-nowrap"
            >
              <ClipboardCheck className="w-3.5 h-3.5" />
              บันทึกตรวจเช็ก / PM
            </button>
            <button
              type="button"
              onClick={() => onCreateRepair(asset)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-amber-800 bg-amber-50 border border-amber-200 rounded-lg hover:bg-amber-100 whitespace-nowrap"
            >
              <Wrench className="w-3.5 h-3.5" />
              ส่งซ่อม / แจ้งชำรุด
            </button>
            {canEdit && (
              <button
                type="button"
                onClick={() => onEdit(asset)}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-100 whitespace-nowrap"
              >
                <Edit3 className="w-3.5 h-3.5" />
                แก้ไขทะเบียน
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-100 whitespace-nowrap"
          >
            ปิดหน้าต่าง
          </button>
        </div>
      </div>
    </div>
  );
};

interface MedicalQrScannerModalProps {
  open: boolean;
  items: InventoryItem[];
  onClose: () => void;
  onSelectAsset: (asset: InventoryItem) => void;
}

export const MedicalQrScannerModal: React.FC<MedicalQrScannerModalProps> = ({
  open,
  items,
  onClose,
  onSelectAsset,
}) => {
  const [queryText, setQueryText] = useState('');
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  useEffect(() => {
    if (!open) {
      stopCamera();
      setQueryText('');
      setCameraError('');
    }
    return () => stopCamera();
  }, [open]);

  const resolveInputToAsset = (rawInput: string): InventoryItem | undefined => {
    const trimmed = rawInput.trim();
    if (!trimmed) return undefined;
    try {
      if (trimmed.includes('medAssetId=')) {
        const u = new URL(trimmed.startsWith('http') ? trimmed : `https://local/${trimmed}`);
        const id = u.searchParams.get('medAssetId');
        if (id) {
          const byId = items.find((i) => i.id === id);
          if (byId) return byId;
        }
      }
    } catch {
      // Fallback to direct text matching
    }
    const q = trimmed.toLowerCase();
    return items.find(
      (i) =>
        i.id.toLowerCase() === q ||
        i.code.toLowerCase() === q ||
        (i.registryNumber || '').toLowerCase() === q ||
        (i.serialNumber || '').toLowerCase() === q
    );
  };

  const handleStartCamera = async () => {
    setCameraError('');
    const BarcodeDetectorCtor = (
      window as unknown as {
        BarcodeDetector?: new (opts: { formats: string[] }) => {
          detect: (src: HTMLVideoElement) => Promise<{ rawValue?: string }[]>;
        };
      }
    ).BarcodeDetector;

    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError('เบราว์เซอร์นี้ไม่รองรับการเปิดกล้อง กรุณาพิมพ์รหัสครุภัณฑ์หรือวางลิงก์ QR ด้านล่าง');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
      });
      streamRef.current = stream;
      setCameraActive(true);

      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play();
        }
      }, 60);

      if (!BarcodeDetectorCtor) {
        setCameraError(
          'เปิดกล้องสำเร็จ แต่เบราว์เซอร์ไม่รองรับตัวถอดรหัส QR อัตโนมัติ กรุณาใช้รหัสครุภัณฑ์ด้านล่าง'
        );
        return;
      }

      const detector = new BarcodeDetectorCtor({ formats: ['qr_code'] });
      const scanTick = async () => {
        if (!streamRef.current || !videoRef.current) return;
        try {
          const codes = await detector.detect(videoRef.current);
          if (codes.length > 0 && codes[0].rawValue) {
            const match = resolveInputToAsset(codes[0].rawValue);
            if (match) {
              stopCamera();
              onSelectAsset(match);
              return;
            }
            setQueryText(codes[0].rawValue);
          }
        } catch {
          // Ignore frame decode error
        }
        if (streamRef.current) {
          window.setTimeout(() => void scanTick(), 350);
        }
      };
      window.setTimeout(() => void scanTick(), 500);
    } catch {
      setCameraError('ไม่สามารถเข้าถึงกล้องได้ กรุณาพิมพ์รหัสครุภัณฑ์เพื่อค้นหาข้อมูลทันที');
    }
  };

  if (!open) return null;

  const q = queryText.trim().toLowerCase();
  const matchedList = q
    ? items.filter(
        (i) =>
          i.id.toLowerCase().includes(q) ||
          i.code.toLowerCase().includes(q) ||
          i.name.toLowerCase().includes(q) ||
          (i.serialNumber || '').toLowerCase().includes(q) ||
          (i.registryNumber || '').toLowerCase().includes(q)
      )
    : items.slice(0, 6);

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/55 flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <QrCode className="w-5 h-5 text-[#0F2744]" />
            <h3 className="font-display text-base font-semibold text-slate-900">
              สแกน QR Code / ค้นหาโปรไฟล์ครุภัณฑ์
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="flex items-center justify-between gap-2 p-3 bg-slate-50 border border-slate-200 rounded-lg">
            <div className="text-xs text-slate-600">
              สแกนป้าย QR บนตัวเครื่อง หรือค้นหาด้วยรหัสครุภัณฑ์ / Serial Number
            </div>
            <button
              type="button"
              onClick={cameraActive ? stopCamera : handleStartCamera}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-[#0F2744] rounded-lg hover:bg-[#16365C] shrink-0 whitespace-nowrap"
            >
              <Camera className="w-3.5 h-3.5" />
              {cameraActive ? 'ปิดกล้อง' : 'เปิดกล้องสแกน'}
            </button>
          </div>

          {cameraActive && (
            <div className="border border-slate-200 rounded-lg overflow-hidden bg-slate-900">
              <video ref={videoRef} className="w-full h-52 object-cover" muted playsInline />
            </div>
          )}

          {cameraError && (
            <div className="p-2.5 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-800">
              {cameraError}
            </div>
          )}

          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={queryText}
              onChange={(e) => {
                const val = e.target.value;
                setQueryText(val);
                const exact = resolveInputToAsset(val);
                if (exact && val.includes('medAssetId=')) {
                  onSelectAsset(exact);
                }
              }}
              placeholder="พิมพ์รหัส เช่น RK-MED-001, S/N หรือวาง URL จาก QR..."
              className="w-full h-10 pl-9 pr-3 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          <div className="max-h-60 overflow-y-auto divide-y divide-slate-100 border border-slate-200 rounded-lg">
            {matchedList.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">
                ไม่พบครุภัณฑ์ที่ตรงกับคำค้นหา
              </div>
            ) : (
              matchedList.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectAsset(item)}
                  className="w-full px-3.5 py-2.5 text-left hover:bg-slate-50 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-mono font-semibold text-[#0F2744]">
                      {item.code}
                      {item.serialNumber ? ` · S/N: ${item.serialNumber}` : ''}
                    </div>
                    <div className="text-xs font-medium text-slate-900 truncate">{item.name}</div>
                    <div className="text-[11px] text-slate-500 truncate">
                      {item.assignedVehicleCallsign || item.installLocation || item.location || '-'}
                    </div>
                  </div>
                  <CheckCircle2 className="w-4 h-4 text-slate-400 shrink-0" />
                </button>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
