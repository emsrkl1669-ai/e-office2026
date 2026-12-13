import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  Camera,
  CheckCircle2,
  Edit3,
  Package,
  Printer,
  QrCode,
  Search,
  User,
  Wrench,
  X,
} from 'lucide-react';
import {
  buildKitchenAssetQrUrl,
  generateKitchenQrDataUrl,
  KITCHEN_LOAN_STATUS_META,
  KITCHEN_STATUS_STYLE,
  normalizeKitchenStatus,
} from '../data/kitchenEquipmentData';
import { FOUNDATION_LOGO_PATH, FOUNDATION_NAME } from '../data/seedData';
import { EquipmentLoan, InventoryItem, KitchenMaintenanceRecord } from '../types/eoffice';
import { escapeHtml } from '../utils/exportUtils';
import { formatThaiDate } from '../utils/leaveCalculator';

interface KitchenAssetProfileModalProps {
  asset: InventoryItem | null;
  loans: EquipmentLoan[];
  maintenanceLogs: KitchenMaintenanceRecord[];
  canEdit: boolean;
  onClose: () => void;
  onEdit: (asset: InventoryItem) => void;
  onBorrowAsset: (asset: InventoryItem) => void;
  onReportRepair: (asset: InventoryItem) => void;
  onPrintSticker: (title: string, fileName: string, html: string) => void;
}

export const KitchenAssetProfileModal: React.FC<KitchenAssetProfileModalProps> = ({
  asset,
  loans,
  maintenanceLogs,
  canEdit,
  onClose,
  onEdit,
  onBorrowAsset,
  onReportRepair,
  onPrintSticker,
}) => {
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [activeTab, setActiveTab] = useState<'overview' | 'loans' | 'repairs'>('overview');

  useEffect(() => {
    if (!asset) {
      setQrDataUrl('');
      return;
    }
    let cancelled = false;
    setActiveTab('overview');
    const url = buildKitchenAssetQrUrl(asset.id);
    generateKitchenQrDataUrl(url)
      .then((d) => {
        if (!cancelled) setQrDataUrl(d);
      })
      .catch(() => {
        if (!cancelled) setQrDataUrl('');
      });
    return () => {
      cancelled = true;
    };
  }, [asset]);

  if (!asset) return null;

  const status = normalizeKitchenStatus(asset);
  const statusMeta = KITCHEN_STATUS_STYLE[status];

  const assetLoans = loans
    .filter((l) =>
      (l.items || []).some((line) => line.itemId === asset.id || line.itemCode === asset.code)
    )
    .sort((a, b) => (b.borrowDate || '').localeCompare(a.borrowDate || ''));

  const assetRepairs = maintenanceLogs
    .filter(
      (m) =>
        m.assetId === asset.id ||
        (m.assetCode && m.assetCode.toLowerCase() === asset.code.toLowerCase()) ||
        m.assetName.toLowerCase().includes(asset.name.toLowerCase())
    )
    .sort((a, b) => (b.reportDate || '').localeCompare(a.reportDate || ''));

  const handlePrintQrSticker = () => {
    const html = `
      <div style="border:2px solid #0F2744;border-radius:10px;padding:16px;max-width:440px;margin:0 auto;font-family:'Sarabun',sans-serif;">
        <div style="display:flex;align-items:center;gap:10px;border-bottom:1px solid #cbd5e1;padding-bottom:8px;margin-bottom:12px;">
          <img src="${FOUNDATION_LOGO_PATH}" alt="${FOUNDATION_NAME}" style="width:42px;height:42px;object-fit:contain;" />
          <div>
            <div style="font-size:13px;font-weight:700;color:#0F2744;">${FOUNDATION_NAME}</div>
            <div style="font-size:11px;color:#475569;">ป้ายทะเบียนอุปกรณ์ครัวและโรงทาน (QR Asset Tag)</div>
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
            <div>สถานที่เก็บ: ${escapeHtml(asset.location || '-')}</div>
            <div>ผู้รับผิดชอบ: ${escapeHtml(asset.custodianName || '-')}</div>
          </div>
        </div>
        <div style="margin-top:10px;padding-top:8px;border-top:1px dashed #cbd5e1;display:flex;justify-content:space-between;font-size:10px;color:#475569;">
          <span>เลขทะเบียน: ${escapeHtml(asset.registryNumber || '-')}</span>
          <span>สถานะปัจจุบัน: ${escapeHtml(status)}</span>
        </div>
      </div>
    `;
    onPrintSticker(`QR Sticker ${asset.code}`, `qr_kitchen_${asset.code}`, html);
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/55 flex items-center justify-center p-3 sm:p-4">
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden">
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
              <span className={`font-semibold ${statusMeta.textClass}`}>{statusMeta.label}</span>
            </div>
            <h3 className="font-display text-base sm:text-lg font-semibold text-slate-900 truncate mt-0.5">
              {asset.name}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200 shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-5 pt-2.5 border-b border-slate-200 flex items-center gap-2 overflow-x-auto bg-white">
          {[
            { key: 'overview', label: 'ข้อมูลอุปกรณ์ & QR Code' },
            { key: 'loans', label: `ประวัติการยืม (${assetLoans.length})` },
            { key: 'repairs', label: `ประวัติการซ่อม (${assetRepairs.length})` },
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

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {activeTab === 'overview' && (
            <>
              <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
                <div className="md:col-span-4 border border-slate-200 rounded-xl bg-slate-50 p-3 flex items-center justify-center min-h-[190px]">
                  {asset.imageDataUrl ? (
                    <img
                      src={asset.imageDataUrl}
                      alt={asset.name}
                      className="w-full h-44 object-contain rounded-lg bg-white"
                    />
                  ) : (
                    <div className="text-center text-slate-400 space-y-1.5 py-6">
                      <Package className="w-9 h-9 mx-auto" />
                      <div className="text-xs">ยังไม่มีรูปภาพอุปกรณ์</div>
                    </div>
                  )}
                </div>

                <div className="md:col-span-5 border border-slate-200 rounded-xl p-4 space-y-2 text-xs">
                  <div className="font-semibold text-slate-900 text-sm pb-1.5 border-b border-slate-100">
                    รายละเอียดอุปกรณ์และการจัดเก็บ
                  </div>
                  <div className="grid grid-cols-2 gap-y-2 gap-x-2">
                    <div className="text-slate-500">หมวด / ประเภท</div>
                    <div className="font-medium text-slate-900">
                      {asset.category}
                      {asset.subType ? ` · ${asset.subType}` : ''}
                    </div>
                    <div className="text-slate-500">ยี่ห้อ / รุ่น</div>
                    <div className="font-medium text-slate-900">
                      {[asset.brand, asset.model].filter(Boolean).join(' ') || '-'}
                    </div>
                    <div className="text-slate-500">หมายเลขเครื่อง</div>
                    <div className="font-mono text-slate-900 break-all">
                      {asset.serialNumber || '-'}
                    </div>
                    <div className="text-slate-500">จำนวนคงเหลือ</div>
                    <div className="font-mono font-semibold tabular-nums text-slate-900">
                      {asset.availableStock} / {asset.totalStock} {asset.unit}
                    </div>
                    <div className="text-slate-500">สถานที่จัดเก็บ</div>
                    <div className="text-slate-900">{asset.location || '-'}</div>
                    <div className="text-slate-500 flex items-center gap-1">
                      <User className="w-3.5 h-3.5 text-slate-400" />
                      ผู้รับผิดชอบ
                    </div>
                    <div className="font-medium text-slate-900">{asset.custodianName || '-'}</div>
                  </div>
                </div>

                <div className="md:col-span-3 border border-slate-200 rounded-xl p-4 flex flex-col items-center justify-between text-center bg-slate-50/50">
                  <div className="text-xs font-semibold text-slate-800 flex items-center gap-1">
                    <QrCode className="w-3.5 h-3.5 text-[#0F2744]" />
                    QR Code ประจำอุปกรณ์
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

              <div className="border border-slate-200 rounded-xl p-4 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div>
                  <div className="text-slate-500">วันที่ได้รับ</div>
                  <div className="font-medium tabular-nums text-slate-900 mt-0.5">
                    {asset.receivedDate ? formatThaiDate(asset.receivedDate) : '-'}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">แหล่งที่มา</div>
                  <div className="font-medium text-slate-900 mt-0.5">
                    {asset.acquisitionMethod || '-'}
                    {asset.vendorOrDonor ? ` (${asset.vendorOrDonor})` : ''}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">มูลค่าต่อหน่วย</div>
                  <div className="font-mono font-semibold tabular-nums text-slate-900 mt-0.5">
                    {typeof asset.costPrice === 'number'
                      ? `${asset.costPrice.toLocaleString('th-TH')} บาท`
                      : '-'}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">อายุการใช้งาน</div>
                  <div className="font-medium tabular-nums text-slate-900 mt-0.5">
                    {asset.usefulLifeYears ? `${asset.usefulLifeYears} ปี` : '-'}
                  </div>
                </div>
              </div>
            </>
          )}

          {activeTab === 'loans' && (
            <div className="space-y-3">
              {assetLoans.length === 0 ? (
                <div className="border border-slate-200 rounded-xl p-8 text-center text-xs text-slate-500">
                  ยังไม่เคยมีการยืม-คืนอุปกรณ์รายการนี้
                </div>
              ) : (
                <div className="divide-y divide-slate-200 border border-slate-200 rounded-xl overflow-hidden">
                  {assetLoans.map((l) => {
                    const meta = KITCHEN_LOAN_STATUS_META[l.status] || KITCHEN_LOAN_STATUS_META.borrowed;
                    return (
                      <div key={l.id} className="p-3.5 bg-white text-xs flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <div className="font-medium text-slate-900">
                            <span className="font-mono text-[#0F2744] mr-1.5">{l.docNumber}</span>
                            {l.borrowerName}
                            {l.borrowerDepartment ? ` (${l.borrowerDepartment})` : ''}
                          </div>
                          <div className="text-slate-600 mt-0.5">
                            ยืม {formatThaiDate(l.borrowDate)} · กำหนดคืน {formatThaiDate(l.dueDate)}
                            {l.returnDate ? ` · คืนจริง ${formatThaiDate(l.returnDate)}` : ''}
                          </div>
                        </div>
                        <span className={`font-semibold ${meta.textClass}`}>
                          {l.status === 'returned'
                            ? `คืนแล้ว (${l.returnedCondition || 'ปกติ'})`
                            : meta.shortLabel}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {activeTab === 'repairs' && (
            <div className="space-y-3">
              {assetRepairs.length === 0 ? (
                <div className="border border-slate-200 rounded-xl p-8 text-center text-xs text-slate-500">
                  ยังไม่มีประวัติการแจ้งซ่อมสำหรับอุปกรณ์นี้
                </div>
              ) : (
                <div className="divide-y divide-slate-200 border border-slate-200 rounded-xl overflow-hidden">
                  {assetRepairs.map((m) => (
                    <div key={m.id} className="p-3.5 bg-white text-xs space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="font-mono font-semibold text-[#0F2744]">
                          {m.docNumber} · {formatThaiDate(m.reportDate)}
                        </span>
                        <span className="font-semibold text-amber-700">
                          {m.status} ({m.urgency})
                        </span>
                      </div>
                      <div className="text-slate-900 font-medium">{m.issueDescription}</div>
                      <div className="text-slate-500 tabular-nums">
                        ผู้แจ้ง: {m.reporterName} · ค่าซ่อม {Number(m.repairCost || 0).toLocaleString('th-TH')} บาท
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            {asset.availableStock > 0 && status === 'พร้อมใช้งาน' && (
              <button
                type="button"
                onClick={() => onBorrowAsset(asset)}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-white bg-[#0F2744] rounded-lg hover:bg-[#16365C] whitespace-nowrap"
              >
                <ArrowLeftRight className="w-3.5 h-3.5" />
                ขอยืมอุปกรณ์นี้
              </button>
            )}
            <button
              type="button"
              onClick={() => onReportRepair(asset)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-amber-800 bg-amber-50 border border-amber-200 rounded-lg hover:bg-amber-100 whitespace-nowrap"
            >
              <Wrench className="w-3.5 h-3.5" />
              แจ้งซ่อมอุปกรณ์
            </button>
            {canEdit && (
              <button
                type="button"
                onClick={() => onEdit(asset)}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-100 whitespace-nowrap"
              >
                <Edit3 className="w-3.5 h-3.5" />
                แก้ไขข้อมูล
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

interface KitchenQrScannerModalProps {
  open: boolean;
  items: InventoryItem[];
  onClose: () => void;
  onSelectAsset: (asset: InventoryItem) => void;
}

export const KitchenQrScannerModal: React.FC<KitchenQrScannerModalProps> = ({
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
      if (trimmed.includes('kitchenAssetId=')) {
        const u = new URL(trimmed.startsWith('http') ? trimmed : `https://local/${trimmed}`);
        const id = u.searchParams.get('kitchenAssetId');
        if (id) {
          const byId = items.find((i) => i.id === id);
          if (byId) return byId;
        }
      }
    } catch {
      // Fallback to text search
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
      setCameraError('เบราว์เซอร์นี้ไม่รองรับการเปิดกล้อง กรุณาพิมพ์รหัสอุปกรณ์หรือวาง URL QR ด้านล่าง');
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
        setCameraError('เปิดกล้องสำเร็จ แต่เบราว์เซอร์ไม่รองรับตัวอ่าน QR อัตโนมัติ กรุณาพิมพ์รหัสอุปกรณ์');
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
          // Ignore single frame error
        }
        if (streamRef.current) {
          window.setTimeout(() => void scanTick(), 350);
        }
      };
      window.setTimeout(() => void scanTick(), 500);
    } catch {
      setCameraError('ไม่สามารถเปิดกล้องได้ กรุณาพิมพ์รหัสอุปกรณ์เพื่อค้นหาข้อมูลทันที');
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
          (i.registryNumber || '').toLowerCase().includes(q) ||
          (i.serialNumber || '').toLowerCase().includes(q)
      )
    : items.slice(0, 6);

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/55 flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <QrCode className="w-5 h-5 text-[#0F2744]" />
            <h3 className="font-display text-base font-semibold text-slate-900">
              สแกน QR Code / ค้นหาอุปกรณ์ครัว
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
              สแกนป้าย QR บนอุปกรณ์ครัว หรือค้นหาด้วยรหัสอุปกรณ์ / เลขทะเบียน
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
                if (exact && val.includes('kitchenAssetId=')) {
                  onSelectAsset(exact);
                }
              }}
              placeholder="พิมพ์รหัส เช่น RK-KIT-001, เลขทะเบียน หรือวาง URL..."
              className="w-full h-10 pl-9 pr-3 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          <div className="max-h-60 overflow-y-auto divide-y divide-slate-100 border border-slate-200 rounded-lg">
            {matchedList.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">
                ไม่พบอุปกรณ์ครัวที่ตรงกับคำค้นหา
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
                      {item.registryNumber ? ` · ${item.registryNumber}` : ''}
                    </div>
                    <div className="text-xs font-medium text-slate-900 truncate">{item.name}</div>
                    <div className="text-[11px] text-slate-500 truncate">
                      {item.location || '-'} · ผู้รับผิดชอบ {item.custodianName || '-'}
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
