import React, { useEffect, useState } from 'react';
import { FileText, ScanText, Upload, X } from 'lucide-react';
import {
  ACCEPTED_ATTACHMENT_TYPES,
  compressImageFileIfNeeded,
  CONFIGURABLE_MAX_SIZE_OPTIONS_KB,
  extractClientOcrText,
  FOUNDATION_RESPONSIBLE_DEPTS,
  generateNextIncomingDocNumber,
  INCOMING_CATEGORIES,
  INCOMING_CHANNELS,
  INCOMING_CONFIDENTIALITIES,
  INCOMING_PRIORITIES,
} from '../data/incomingDocData';
import { FOUNDATION_NAME, ORG_ID } from '../data/seedData';
import {
  DepartmentUnit,
  IncomingConfidentiality,
  IncomingDocumentCategory,
  IncomingPriority,
  RegistryDocument,
  StaffMember,
} from '../types/eoffice';

interface IncomingFormModalProps {
  open: boolean;
  editingDoc: RegistryDocument | null;
  existingDocs: RegistryDocument[];
  departments: DepartmentUnit[];
  staff: StaffMember[];
  currentStaff: StaffMember | null;
  onClose: () => void;
  onSave: (doc: RegistryDocument, isNew: boolean) => Promise<void>;
}

export const IncomingFormModal: React.FC<IncomingFormModalProps> = ({
  open,
  editingDoc,
  existingDocs,
  departments,
  staff,
  currentStaff,
  onClose,
  onSave,
}) => {
  const [docNumber, setDocNumber] = useState('');
  const [docDate, setDocDate] = useState('');
  const [receiveTime, setReceiveTime] = useState('');
  const [sourceDocNo, setSourceDocNo] = useState('');
  const [sourceDocDate, setSourceDocDate] = useState('');
  const [documentCategory, setDocumentCategory] = useState<IncomingDocumentCategory>('ภายนอก');
  const [documentSubType, setDocumentSubType] = useState('หนังสือราชการ');
  const [receiveChannel, setReceiveChannel] = useState('หนังสือราชการ');
  const [priority, setPriority] = useState<IncomingPriority>('ปกติ');
  const [confidentiality, setConfidentiality] = useState<IncomingConfidentiality>('ปกติ');
  const [fromOrg, setFromOrg] = useState('');
  const [senderName, setSenderName] = useState('');
  const [toOrg, setToOrg] = useState(FOUNDATION_NAME);
  const [subject, setSubject] = useState('');
  const [detail, setDetail] = useState('');
  const [handlerName, setHandlerName] = useState('');
  const [assignedDept, setAssignedDept] = useState('');
  const [assignedToId, setAssignedToId] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [notes, setNotes] = useState('');

  const [maxAttachmentKb, setMaxAttachmentKb] = useState(500);
  const [attachmentName, setAttachmentName] = useState('');
  const [attachmentData, setAttachmentData] = useState('');
  const [attachmentMime, setAttachmentMime] = useState('');
  const [attachmentSizeKb, setAttachmentSizeKb] = useState<number | undefined>(undefined);
  const [ocrText, setOcrText] = useState('');
  const [fileWarning, setFileWarning] = useState('');
  const [isScanningOcr, setIsScanningOcr] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    setFileWarning('');
    if (editingDoc) {
      setDocNumber(editingDoc.docNumber);
      setDocDate(editingDoc.docDate);
      setReceiveTime(editingDoc.receiveTime || '09:00');
      setSourceDocNo(editingDoc.sourceDocNo || '');
      setSourceDocDate(editingDoc.sourceDocDate || '');
      const cat = editingDoc.documentCategory || 'ภายนอก';
      setDocumentCategory(cat);
      setDocumentSubType(editingDoc.documentSubType || INCOMING_CATEGORIES[cat][0]);
      setReceiveChannel(editingDoc.receiveChannel || 'หนังสือราชการ');
      setPriority(editingDoc.priority || 'ปกติ');
      setConfidentiality(editingDoc.confidentiality || 'ปกติ');
      setFromOrg(editingDoc.fromOrg);
      setSenderName(editingDoc.senderName || '');
      setToOrg(editingDoc.toOrg || FOUNDATION_NAME);
      setSubject(editingDoc.subject);
      setDetail(editingDoc.detail || '');
      setHandlerName(editingDoc.handlerName);
      setAssignedDept(editingDoc.assignedDept || '');
      setAssignedToId(editingDoc.assignedToId || '');
      setDueDate(editingDoc.dueDate || '');
      setNotes(editingDoc.notes || '');
      setMaxAttachmentKb(editingDoc.maxAttachmentKb || 500);
      setAttachmentName(editingDoc.attachmentName || '');
      setAttachmentData(editingDoc.attachmentData || '');
      setAttachmentMime(editingDoc.attachmentMime || '');
      setAttachmentSizeKb(editingDoc.attachmentSizeKb);
      setOcrText(editingDoc.ocrText || '');
    } else {
      const now = new Date();
      setDocNumber(generateNextIncomingDocNumber(existingDocs, now));
      setDocDate(now.toISOString().slice(0, 10));
      setReceiveTime(now.toTimeString().slice(0, 5));
      setSourceDocNo('');
      setSourceDocDate('');
      setDocumentCategory('ภายนอก');
      setDocumentSubType(INCOMING_CATEGORIES['ภายนอก'][0]);
      setReceiveChannel('หนังสือราชการ');
      setPriority('ปกติ');
      setConfidentiality('ปกติ');
      setFromOrg('');
      setSenderName('');
      setToOrg(FOUNDATION_NAME);
      setSubject('');
      setDetail('');
      setHandlerName(currentStaff?.fullName || '');
      setAssignedDept('');
      setAssignedToId('');
      setDueDate('');
      setNotes('');
      setMaxAttachmentKb(500);
      setAttachmentName('');
      setAttachmentData('');
      setAttachmentMime('');
      setAttachmentSizeKb(undefined);
      setOcrText('');
    }
  }, [open, editingDoc, existingDocs, currentStaff]);

  if (!open) return null;

  const deptChoices = Array.from(
    new Set([
      ...FOUNDATION_RESPONSIBLE_DEPTS,
      ...departments.map((d) => d.name),
    ])
  );

  const activeStaff = staff.filter((s) => s.status === 'Active' && s.rbacStatus !== 'DELETED');

  const handleCategoryChange = (cat: IncomingDocumentCategory) => {
    setDocumentCategory(cat);
    const list = INCOMING_CATEGORIES[cat];
    if (!list.includes(documentSubType)) {
      setDocumentSubType(list[0]);
    }
  };

  const handleAttachmentChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileWarning('');
    setIsScanningOcr(true);

    try {
      const maxBytes = maxAttachmentKb * 1024;
      const isImage = file.type.startsWith('image/') || /\.(png|jpe?g)$/i.test(file.name);

      const extracted = await extractClientOcrText(file);
      setOcrText((prev) => (prev.trim() ? prev : extracted));

      if (isImage) {
        const compressed = await compressImageFileIfNeeded(file, maxBytes);
        if (compressed.dataUrl.length > 780000) {
          setAttachmentName(file.name);
          setAttachmentMime(file.type || 'image/jpeg');
          setAttachmentSizeKb(compressed.sizeKb);
          setAttachmentData('');
          setFileWarning(
            `ไฟล์ภาพหลังบีบอัด (${compressed.sizeKb} KB) เกินขีดจำกัด Cloud Sync — บันทึกเฉพาะชื่อไฟล์และข้อมูล OCR แล้ว`
          );
        } else {
          setAttachmentName(file.name);
          setAttachmentMime(file.type || 'image/jpeg');
          setAttachmentSizeKb(compressed.sizeKb);
          setAttachmentData(compressed.dataUrl);
        }
        return;
      }

      if (file.size > maxBytes) {
        const sizeKb = Math.round(file.size / 1024);
        setAttachmentName(file.name);
        setAttachmentMime(file.type || 'application/octet-stream');
        setAttachmentSizeKb(sizeKb);
        setAttachmentData('');
        setFileWarning(
          `ไฟล์ขนาด ${sizeKb} KB เกินขนาดที่กำหนดไว้ (${maxAttachmentKb} KB) ระบบจะบันทึกชื่อไฟล์และข้อความ OCR (หากต้องการเก็บไฟล์ต้นฉบับให้ลดขนาด PDF หรือปรับขีดจำกัดสูงสุดเป็น 700 KB)`
        );
        return;
      }

      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          if (reader.result.length > 780000) {
            setAttachmentName(file.name);
            setAttachmentMime(file.type || 'application/octet-stream');
            setAttachmentSizeKb(Math.round(file.size / 1024));
            setAttachmentData('');
            setFileWarning('ไฟล์หลังเข้ารหัสเกินขีดจำกัด Firestore 1MB บันทึกเฉพาะชื่อไฟล์และข้อมูล OCR');
          } else {
            setAttachmentName(file.name);
            setAttachmentMime(file.type || 'application/octet-stream');
            setAttachmentSizeKb(Math.max(1, Math.round(file.size / 1024)));
            setAttachmentData(reader.result);
          }
        }
      };
      reader.readAsDataURL(file);
    } finally {
      setIsScanningOcr(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!docNumber.trim() || !fromOrg.trim() || !subject.trim()) return;
    setSubmitting(true);
    try {
      const assignedStaff = activeStaff.find((s) => s.id === assignedToId);
      const nextStep = editingDoc?.workflowStep
        ? editingDoc.workflowStep
        : assignedDept || assignedStaff
          ? 6
          : attachmentName
            ? 3
            : 2;

      const payload: RegistryDocument = {
        ...(editingDoc || {}),
        id: editingDoc?.id || `inc_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        orgId: ORG_ID,
        docNumber: docNumber.trim(),
        docDate,
        receiveTime: receiveTime || undefined,
        sourceDocNo: sourceDocNo.trim() || undefined,
        sourceDocDate: sourceDocDate || undefined,
        documentCategory,
        documentSubType,
        receiveChannel,
        priority,
        confidentiality,
        fromOrg: fromOrg.trim(),
        senderName: senderName.trim() || undefined,
        toOrg: toOrg.trim() || FOUNDATION_NAME,
        subject: subject.trim(),
        detail: detail.trim() || undefined,
        handlerName: handlerName.trim() || currentStaff?.fullName || '-',
        assignedDept: assignedDept || undefined,
        assignedToId: assignedStaff?.id || editingDoc?.assignedToId || undefined,
        assignedToName: assignedStaff?.fullName || editingDoc?.assignedToName || undefined,
        dueDate: dueDate || undefined,
        maxAttachmentKb,
        attachmentName: attachmentName || undefined,
        attachmentData: attachmentData || undefined,
        attachmentMime: attachmentMime || undefined,
        attachmentSizeKb,
        ocrText: ocrText.trim() || undefined,
        notes: notes.trim() || undefined,
        workflowStep: nextStep,
        trackingStatus:
          editingDoc?.trackingStatus ||
          (assignedDept || assignedStaff ? 'อยู่ระหว่างดำเนินการ' : 'รับเรื่องแล้ว'),
        createdBy: editingDoc?.createdBy || currentStaff?.id || 'local',
      };

      await onSave(payload, !editingDoc);
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-3xl max-h-[92vh] flex flex-col overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h3 className="font-display text-base font-semibold text-slate-900">
              {editingDoc ? `แก้ไขทะเบียนหนังสือรับ ${editingDoc.docNumber}` : 'ลงทะเบียนหนังสือรับใหม่'}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              ออกเลขรับอัตโนมัติรูปแบบ รก.สป/รับ/พ.ศ./0001 พร้อมแนบไฟล์และสกัดข้อความ OCR
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 overflow-y-auto space-y-4">
          {/* Row 1: เลขรับ, วันที่รับ, เวลารับ */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                เลขรับหนังสือ (อัตโนมัติ) *
              </label>
              <input
                type="text"
                required
                value={docNumber}
                onChange={(e) => setDocNumber(e.target.value)}
                className="w-full h-10 px-3 text-sm font-mono font-semibold text-[#0F2744] bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-900"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">วันที่รับ *</label>
              <input
                type="date"
                required
                value={docDate}
                onChange={(e) => setDocDate(e.target.value)}
                className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-900"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">เวลารับ</label>
              <input
                type="time"
                value={receiveTime}
                onChange={(e) => setReceiveTime(e.target.value)}
                className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-900"
              />
            </div>
          </div>

          {/* Row 2: เลขที่หนังสือต้นทาง, วันที่ต้นทาง, ช่องทางการรับ */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                เลขที่หนังสือต้นทาง
              </label>
              <input
                type="text"
                value={sourceDocNo}
                onChange={(e) => setSourceDocNo(e.target.value)}
                placeholder="เช่น สป 0018.2/ว 4120"
                className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-900"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                วันที่หนังสือต้นทาง
              </label>
              <input
                type="date"
                value={sourceDocDate}
                onChange={(e) => setSourceDocDate(e.target.value)}
                className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-900"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">ช่องทางการรับ</label>
              <select
                value={receiveChannel}
                onChange={(e) => setReceiveChannel(e.target.value)}
                className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-900"
              >
                {INCOMING_CHANNELS.map((grp) => (
                  <optgroup key={grp.group} label={grp.group}>
                    {grp.items.map((item) => (
                      <option key={item} value={item}>
                        {item}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </div>
          </div>

          {/* Row 3: ประเภทหนังสือ, ประเภทย่อย, ความสำคัญ, ความลับ */}
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">กลุ่มประเภท</label>
              <select
                value={documentCategory}
                onChange={(e) => handleCategoryChange(e.target.value as IncomingDocumentCategory)}
                className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-lg"
              >
                <option value="ภายนอก">หนังสือภายนอก</option>
                <option value="ภายใน">หนังสือภายใน</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">ชนิดหนังสือ</label>
              <select
                value={documentSubType}
                onChange={(e) => setDocumentSubType(e.target.value)}
                className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-lg"
              >
                {INCOMING_CATEGORIES[documentCategory].map((sub) => (
                  <option key={sub} value={sub}>
                    {sub}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                ระดับความสำคัญ
              </label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as IncomingPriority)}
                className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-lg"
              >
                {INCOMING_PRIORITIES.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">ระดับความลับ</label>
              <select
                value={confidentiality}
                onChange={(e) => setConfidentiality(e.target.value as IncomingConfidentiality)}
                className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-lg"
              >
                {INCOMING_CONFIDENTIALITIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Row 4: หน่วยงานต้นทาง, ผู้ส่ง, ถึงหน่วยงาน */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                หน่วยงานต้นทาง *
              </label>
              <input
                type="text"
                required
                value={fromOrg}
                onChange={(e) => setFromOrg(e.target.value)}
                placeholder="ระบุหน่วยงานต้นทาง"
                className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-900"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">ผู้ส่ง / ลงนาม</label>
              <input
                type="text"
                value={senderName}
                onChange={(e) => setSenderName(e.target.value)}
                placeholder="ชื่อผู้ส่งหรือตำแหน่ง"
                className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-900"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">ถึงหน่วยงาน</label>
              <input
                type="text"
                required
                value={toOrg}
                onChange={(e) => setToOrg(e.target.value)}
                className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-900"
              />
            </div>
          </div>

          {/* Row 5: เรื่อง & รายละเอียด */}
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">เรื่อง *</label>
            <input
              type="text"
              required
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="ระบุหัวข้อเรื่องหนังสือรับ"
              className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-900"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">รายละเอียด</label>
            <textarea
              rows={2}
              value={detail}
              onChange={(e) => setDetail(e.target.value)}
              placeholder="สรุปสาระสำคัญของหนังสือหรือสิ่งที่ส่งมาด้วย"
              className="w-full p-3 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-900"
            />
          </div>

          {/* Row 6: ผู้รับลงทะเบียน + ฝ่ายรับผิดชอบเบื้องต้น + กำหนดแล้วเสร็จ */}
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                เจ้าหน้าที่รับเรื่อง *
              </label>
              <input
                type="text"
                required
                value={handlerName}
                onChange={(e) => setHandlerName(e.target.value)}
                className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                ส่งต่อฝ่ายรับผิดชอบ
              </label>
              <select
                value={assignedDept}
                onChange={(e) => setAssignedDept(e.target.value)}
                className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-lg"
              >
                <option value="">-- รอเสนอผู้บริหาร --</option>
                {deptChoices.map((dept) => (
                  <option key={dept} value={dept}>
                    {dept}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                ผู้ปฏิบัติงาน (ถ้ามี)
              </label>
              <select
                value={assignedToId}
                onChange={(e) => setAssignedToId(e.target.value)}
                className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-lg"
              >
                <option value="">-- ยังไม่ระบุ --</option>
                {activeStaff.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.fullName} ({s.department})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                กำหนดแล้วเสร็จ
              </label>
              <input
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          {/* Row 7: แนบเอกสาร (PDF/Office/Image) + Max Size + OCR */}
          <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="text-xs font-semibold text-slate-800 flex items-center gap-1.5">
                <FileText className="w-4 h-4 text-[#0F2744]" />
                เอกสารแนบ (PDF, Word, Excel, PowerPoint, JPG, PNG)
              </div>
              <div className="flex items-center gap-2">
                <span className="text-[11px] text-slate-600 whitespace-nowrap">ขนาดสูงสุด:</span>
                <select
                  value={maxAttachmentKb}
                  onChange={(e) => setMaxAttachmentKb(Number(e.target.value))}
                  className="h-8 px-2 text-xs bg-white border border-slate-300 rounded-md"
                >
                  {CONFIGURABLE_MAX_SIZE_OPTIONS_KB.map((opt) => (
                    <option key={opt.kb} value={opt.kb}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
              <label className="flex-1 flex items-center gap-2 h-10 px-3 text-xs text-slate-700 bg-white border border-dashed border-slate-300 rounded-lg cursor-pointer hover:bg-slate-50">
                <Upload className="w-4 h-4 text-slate-500 shrink-0" />
                <span className="truncate">
                  {attachmentName
                    ? `${attachmentName}${attachmentSizeKb ? ` (${attachmentSizeKb} KB)` : ''}`
                    : 'เลือกไฟล์สแกน / เอกสารแนบ...'}
                </span>
                <input
                  type="file"
                  accept={ACCEPTED_ATTACHMENT_TYPES}
                  onChange={(e) => void handleAttachmentChange(e)}
                  className="hidden"
                />
              </label>
              {attachmentName && (
                <button
                  type="button"
                  onClick={() => {
                    setAttachmentName('');
                    setAttachmentData('');
                    setAttachmentMime('');
                    setAttachmentSizeKb(undefined);
                    setFileWarning('');
                  }}
                  className="px-3 h-10 text-xs font-medium text-red-700 bg-white border border-red-200 rounded-lg hover:bg-red-50 whitespace-nowrap"
                >
                  ลบไฟล์แนบ
                </button>
              )}
            </div>

            {fileWarning && (
              <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-md px-3 py-2">
                {fileWarning}
              </p>
            )}

            <div>
              <label className="flex items-center justify-between text-xs font-medium text-slate-700 mb-1">
                <span className="inline-flex items-center gap-1">
                  <ScanText className="w-3.5 h-3.5 text-blue-800" />
                  ข้อความค้นหาจากเอกสาร / OCR Text
                </span>
                {isScanningOcr && (
                  <span className="text-[11px] text-blue-800">กำลังสกัดข้อความ...</span>
                )}
              </label>
              <textarea
                rows={2}
                value={ocrText}
                onChange={(e) => setOcrText(e.target.value)}
                placeholder="ระบบสกัดคำสำคัญจากไฟล์แนบให้อัตโนมัติ หรือพิมพ์ข้อความจากเอกสารสแกนเพื่อใช้ค้นหา"
                className="w-full p-2.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-900"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">หมายเหตุสารบรรณ</label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="บันทึกเพิ่มเติมสำหรับเจ้าหน้าที่สารบรรณ"
              className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          <div className="pt-2 border-t border-slate-200 flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50"
            >
              ยกเลิก
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2 text-sm font-medium text-white bg-[#0F2744] rounded-lg hover:bg-[#16365C] disabled:opacity-60"
            >
              {submitting ? 'กำลังบันทึก...' : editingDoc ? 'บันทึกการแก้ไข' : 'ลงทะเบียนหนังสือรับ'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
