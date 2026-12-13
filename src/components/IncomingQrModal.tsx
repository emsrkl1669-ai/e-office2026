import React, { useEffect, useRef, useState } from 'react';
import { Camera, QrCode, Search, X } from 'lucide-react';
import { RegistryDocument } from '../types/eoffice';
import { formatThaiDate } from '../utils/leaveCalculator';

interface IncomingQrScanModalProps {
  open: boolean;
  docs: RegistryDocument[];
  onClose: () => void;
  onSelectDoc: (doc: RegistryDocument) => void;
}

export const IncomingQrScanModal: React.FC<IncomingQrScanModalProps> = ({
  open,
  docs,
  onClose,
  onSelectDoc,
}) => {
  const [queryText, setQueryText] = useState('');
  const [cameraError, setCameraError] = useState('');
  const [cameraActive, setCameraActive] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);

  const stopCamera = () => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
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

  if (!open) return null;

  const resolveInput = (raw: string) => {
    const trimmed = raw.trim();
    if (!trimmed) return;
    let docId = '';
    try {
      const url = new URL(trimmed);
      docId = url.searchParams.get('incomingDocId') || '';
    } catch {
      const m = trimmed.match(/incomingDocId=([^&\s]+)/);
      if (m) docId = decodeURIComponent(m[1]);
    }
    const lower = trimmed.toLowerCase();
    const matched = docs.find(
      (d) =>
        (docId && d.id === docId) ||
        d.id.toLowerCase() === lower ||
        d.docNumber.toLowerCase() === lower ||
        (d.sourceDocNo || '').toLowerCase() === lower
    );
    if (matched) {
      stopCamera();
      onSelectDoc(matched);
      onClose();
    } else {
      setQueryText(trimmed);
    }
  };

  const startCameraScan = async () => {
    setCameraError('');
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

      const BarcodeDetectorCtor = (
        window as unknown as {
          BarcodeDetector?: new (opts?: { formats: string[] }) => {
            detect: (src: ImageBitmapSource) => Promise<Array<{ rawValue?: string }>>;
          };
        }
      ).BarcodeDetector;

      if (!BarcodeDetectorCtor) {
        setCameraError(
          'เบราว์เซอร์ไม่รองรับการถอดรหัส QR ผ่านกล้องอัตโนมัติ กรุณาพิมพ์เลขรับหรือสแกนด้วยเครื่องยิงบาร์โค้ดด้านล่าง'
        );
        return;
      }

      const detector = new BarcodeDetectorCtor({ formats: ['qr_code'] });
      const scanFrame = async () => {
        if (!videoRef.current || !streamRef.current) return;
        try {
          if (videoRef.current.readyState >= 2) {
            const results = await detector.detect(videoRef.current);
            if (results.length > 0 && results[0].rawValue) {
              resolveInput(results[0].rawValue);
              return;
            }
          }
        } catch {
          // continue scanning
        }
        rafRef.current = requestAnimationFrame(() => void scanFrame());
      };
      rafRef.current = requestAnimationFrame(() => void scanFrame());
    } catch {
      setCameraError('ไม่สามารถเปิดกล้องได้ กรุณาตรวจสอบสิทธิ์กล้องหรือค้นหาด้วยเลขรับด้านล่าง');
      stopCamera();
    }
  };

  const matches = docs
    .filter((d) => {
      const q = queryText.trim().toLowerCase();
      if (!q) return true;
      return (
        d.docNumber.toLowerCase().includes(q) ||
        (d.sourceDocNo || '').toLowerCase().includes(q) ||
        d.subject.toLowerCase().includes(q) ||
        d.fromOrg.toLowerCase().includes(q)
      );
    })
    .slice(0, 8);

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <QrCode className="w-5 h-5 text-[#0F2744]" />
            <h3 className="font-display text-base font-semibold text-slate-900">
              สแกน QR Code / ค้นหาติดตามหนังสือรับด่วน
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="flex gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={queryText}
                onChange={(e) => setQueryText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    resolveInput(queryText);
                  }
                }}
                placeholder="สแกนลิงก์ QR หรือพิมพ์เลขรับ / เลขหนังสือต้นทาง..."
                className="w-full h-10 pl-9 pr-3 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-900"
              />
            </div>
            <button
              type="button"
              onClick={() => (cameraActive ? stopCamera() : void startCameraScan())}
              className="inline-flex items-center gap-1.5 px-3.5 h-10 text-xs font-medium text-white bg-[#0F2744] rounded-lg hover:bg-[#16365C] whitespace-nowrap shrink-0"
            >
              <Camera className="w-4 h-4" />
              {cameraActive ? 'ปิดกล้อง' : 'สแกนกล้อง'}
            </button>
          </div>

          {cameraActive && (
            <div className="border border-slate-200 rounded-lg overflow-hidden bg-slate-950">
              <video ref={videoRef} className="w-full max-h-56 object-cover" muted playsInline />
            </div>
          )}
          {cameraError && <p className="text-xs text-amber-700">{cameraError}</p>}

          <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg max-h-64 overflow-y-auto">
            {matches.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">ไม่พบหนังสือรับที่ตรงกัน</div>
            ) : (
              matches.map((doc) => (
                <button
                  key={doc.id}
                  type="button"
                  onClick={() => {
                    stopCamera();
                    onSelectDoc(doc);
                    onClose();
                  }}
                  className="w-full text-left px-3.5 py-2.5 hover:bg-slate-50 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="font-mono text-xs font-semibold text-[#0F2744] tabular-nums">
                      {doc.docNumber}
                    </div>
                    <div className="text-xs font-medium text-slate-900 truncate">{doc.subject}</div>
                    <div className="text-[11px] text-slate-500 truncate">
                      {doc.fromOrg} · {formatThaiDate(doc.docDate)}
                    </div>
                  </div>
                  <span className="text-xs text-blue-800 font-medium shrink-0">เปิดดู</span>
                </button>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
