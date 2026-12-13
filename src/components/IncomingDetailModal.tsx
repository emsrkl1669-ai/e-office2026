import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Copy,
  Download,
  Edit3,
  ExternalLink,
  FileOutput,
  FileText,
  History,
  Mail,
  MessageSquarePlus,
  PenTool,
  Printer,
  QrCode,
  Send,
  Share2,
  UserCheck,
  X,
} from 'lucide-react';
import {
  buildIncomingQrUrl,
  buildNotificationDispatchLinks,
  EXECUTIVE_INSTRUCTION_PRESETS,
  FOUNDATION_RESPONSIBLE_DEPTS,
  generateIncomingQrDataUrl,
  getDaysRemainingText,
  getIncomingDueState,
  getTurnaroundDurationLabel,
  INCOMING_TRACKING_STATUSES,
  INCOMING_WORKFLOW_STEPS,
  normalizeIncomingStatus,
  normalizeWorkflowStep,
  PRIORITY_STYLE_MAP,
  STATUS_STYLE_MAP,
} from '../data/incomingDocData';
import {
  FOUNDATION_NAME,
  MANAGER_NAME,
  MANAGER_POSITION,
  ORG_ID,
} from '../data/seedData';
import {
  DepartmentUnit,
  DocumentAssignment,
  DocumentComment,
  DocumentTrackingLog,
  ElectronicSignature,
  IncomingTrackingStatus,
  RegistryDocument,
  StaffMember,
} from '../types/eoffice';
import { escapeHtml, renderOfficialHeaderHtml, renderSignatureBlockHtml } from '../utils/exportUtils';
import { formatThaiDate, formatThaiDateTime } from '../utils/leaveCalculator';
import { SignaturePadModal } from './SignaturePadModal';

interface IncomingDetailModalProps {
  doc: RegistryDocument | null;
  assignments: DocumentAssignment[];
  comments: DocumentComment[];
  trackingLogs: DocumentTrackingLog[];
  departments: DepartmentUnit[];
  staff: StaffMember[];
  currentStaff: StaffMember | null;
  canManageRegistry: boolean;
  canApproveTier1: boolean;
  canApproveTier2: boolean;
  onClose: () => void;
  onEditDoc: (doc: RegistryDocument) => void;
  onUpdateDoc: (doc: RegistryDocument, trackingLog: DocumentTrackingLog) => Promise<void>;
  onSaveAssignment: (assignment: DocumentAssignment) => Promise<void>;
  onSaveComment: (comment: DocumentComment) => Promise<void>;
  onPushNotification: (title: string, message: string, category: 'incoming' | 'approval') => Promise<void>;
  onPrintPreview: (title: string, fileName: string, html: string) => void;
  onCreateOutgoingReply: (doc: RegistryDocument) => void;
}

export const IncomingDetailModal: React.FC<IncomingDetailModalProps> = ({
  doc,
  assignments,
  comments,
  trackingLogs,
  departments,
  staff,
  currentStaff,
  canManageRegistry,
  canApproveTier1,
  canApproveTier2,
  onClose,
  onEditDoc,
  onUpdateDoc,
  onSaveAssignment,
  onSaveComment,
  onPushNotification,
  onPrintPreview,
  onCreateOutgoingReply,
}) => {
  const [activeTab, setActiveTab] = useState<'overview' | 'command' | 'tracking' | 'audit'>('overview');
  const [qrDataUrl, setQrDataUrl] = useState('');

  // Executive command & assignment state
  const [instructionType, setInstructionType] = useState('เพื่อดำเนินการ');
  const [instructionText, setInstructionText] = useState('');
  const [assignedDept, setAssignedDept] = useState('');
  const [assignedToId, setAssignedToId] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [execSigModalOpen, setExecSigModalOpen] = useState(false);

  // Comment state
  const [commentText, setCommentText] = useState('');
  const [commentType, setCommentType] = useState<'comment' | 'instruction' | 'progress'>('comment');
  const [commentSigModalOpen, setCommentSigModalOpen] = useState(false);

  // Progress / closure state
  const [progressStatus, setProgressStatus] = useState<IncomingTrackingStatus>('อยู่ระหว่างดำเนินการ');
  const [progressNote, setProgressNote] = useState('');
  const [actionMsg, setActionMsg] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!doc) {
      setQrDataUrl('');
      return;
    }
    setActiveTab('overview');
    setInstructionType(doc.instructionType || 'เพื่อดำเนินการ');
    setInstructionText(doc.instructionText || '');
    setAssignedDept(doc.assignedDept || '');
    setAssignedToId(doc.assignedToId || '');
    setDueDate(doc.dueDate || '');
    setProgressStatus(normalizeIncomingStatus(doc));
    setProgressNote(doc.actionResultNote || '');
    setCommentText('');
    setActionMsg('');

    let cancelled = false;
    generateIncomingQrDataUrl(buildIncomingQrUrl(doc.id))
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setQrDataUrl('');
      });
    return () => {
      cancelled = true;
    };
  }, [doc]);

  const docAssignments = useMemo(
    () =>
      doc
        ? assignments
            .filter((a) => a.documentId === doc.id)
            .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
        : [],
    [assignments, doc]
  );

  const docComments = useMemo(
    () =>
      doc
        ? comments
            .filter((c) => c.documentId === doc.id)
            .sort((a, b) => (a.createdAt || '').localeCompare(b.createdAt || ''))
        : [],
    [comments, doc]
  );

  const docTracking = useMemo(
    () =>
      doc
        ? trackingLogs
            .filter((t) => t.documentId === doc.id)
            .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
        : [],
    [trackingLogs, doc]
  );

  if (!doc) return null;

  const actorName = currentStaff?.fullName || 'เจ้าหน้าที่';
  const actorId = currentStaff?.id || 'local';
  const actorRole = currentStaff?.role || 'Staff';
  const actorPosition = currentStaff?.position || 'เจ้าหน้าที่';

  const isExecutive = canApproveTier2;
  const isSupervisor = canApproveTier1;
  const isRegistrar = canManageRegistry;

  const currentStep = normalizeWorkflowStep(doc);
  const currentStatus = normalizeIncomingStatus(doc);
  const priority = doc.priority || 'ปกติ';
  const confidentiality = doc.confidentiality || 'ปกติ';
  const pStyle = PRIORITY_STYLE_MAP[priority];
  const sStyle = STATUS_STYLE_MAP[currentStatus];
  const dueState = getIncomingDueState(doc);
  const dueText = getDaysRemainingText(doc);
  const turnaroundLabel = getTurnaroundDurationLabel(doc);

  const deptChoices = Array.from(
    new Set([...FOUNDATION_RESPONSIBLE_DEPTS, ...departments.map((d) => d.name)])
  );
  const activeStaff = staff.filter((s) => s.status === 'Active' && s.rbacStatus !== 'DELETED');

  const createTrackingEntry = (
    step: number,
    trackingStatus: IncomingTrackingStatus,
    actionTitle: string,
    actionDetail?: string,
    targetDept?: string,
    targetPerson?: string
  ): DocumentTrackingLog => {
    const stepMeta = INCOMING_WORKFLOW_STEPS.find((s) => s.step === step);
    return {
      id: `trk_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      orgId: ORG_ID,
      documentId: doc.id,
      docNumber: doc.docNumber,
      workflowStep: step,
      stepLabel: stepMeta?.label || `ขั้นที่ ${step}`,
      trackingStatus,
      actionTitle,
      actionDetail,
      actorId,
      actorName,
      actorRole,
      targetDept,
      targetPerson,
      createdBy: actorId,
    };
  };

  const handleSubmitForExecutive = async () => {
    setBusy(true);
    try {
      const updated: RegistryDocument = {
        ...doc,
        workflowStep: Math.max(currentStep, 4),
        trackingStatus: currentStatus === 'ปิดงานแล้ว' ? 'ปิดงานแล้ว' : 'รับเรื่องแล้ว',
      };
      await onUpdateDoc(
        updated,
        createTrackingEntry(4, updated.trackingStatus!, 'นำเสนอผู้บริหารพิจารณาและสั่งการ', doc.subject)
      );
      await onPushNotification(
        `เสนอผู้บริหาร: ${doc.docNumber}`,
        `เรื่อง "${doc.subject}" รอผู้บริหารอ่านและสั่งการ`,
        'approval'
      );
      setActionMsg('ส่งเอกสารเข้าสู่ขั้นนำเสนอผู้บริหาร (ขั้นที่ 4) แล้ว');
    } finally {
      setBusy(false);
    }
  };

  const handleIssueExecutiveCommand = async (sig?: ElectronicSignature) => {
    setBusy(true);
    try {
      const targetStaff = activeStaff.find((s) => s.id === assignedToId);
      const nextStep = assignedDept || targetStaff ? 6 : 5;
      const nextStatus: IncomingTrackingStatus =
        currentStatus === 'ปิดงานแล้ว' ? 'ปิดงานแล้ว' : 'อยู่ระหว่างดำเนินการ';
      const combinedInstruction = instructionText.trim() || instructionType;

      const updated: RegistryDocument = {
        ...doc,
        workflowStep: nextStep,
        trackingStatus: nextStatus,
        instructionType,
        instructionText: combinedInstruction,
        assignedDept: assignedDept || doc.assignedDept,
        assignedToId: targetStaff?.id || doc.assignedToId,
        assignedToName: targetStaff?.fullName || doc.assignedToName,
        dueDate: dueDate || doc.dueDate,
        executiveSignature: sig || doc.executiveSignature,
      };

      await onUpdateDoc(
        updated,
        createTrackingEntry(
          nextStep,
          nextStatus,
          sig ? 'ผู้บริหารสั่งการและลงลายมือชื่ออิเล็กทรอนิกส์' : 'สั่งการและมอบหมายหน่วยงาน',
          `${instructionType}: ${combinedInstruction}`,
          updated.assignedDept,
          updated.assignedToName
        )
      );

      if (updated.assignedDept || updated.assignedToName) {
        const assignment: DocumentAssignment = {
          id: `asg_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          orgId: ORG_ID,
          documentId: doc.id,
          docNumber: doc.docNumber,
          assignedToId: updated.assignedToId || 'dept_queue',
          assignedToName: updated.assignedToName || `หัวหน้า${updated.assignedDept}`,
          assignedDept: updated.assignedDept || 'งานธุรการและสารบรรณ',
          assignedById: actorId,
          assignedByName: actorName,
          dueDate: updated.dueDate || new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10),
          instructionType,
          instructionText: combinedInstruction,
          status: nextStatus,
          createdBy: actorId,
        };
        await onSaveAssignment(assignment);
      }

      const commentEntry: DocumentComment = {
        id: `cmt_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        orgId: ORG_ID,
        documentId: doc.id,
        docNumber: doc.docNumber,
        authorId: actorId,
        authorName: sig?.signerName || actorName,
        authorRole: actorRole,
        authorPosition: sig?.signerPosition || actorPosition,
        commentType: 'instruction',
        commentText: `[${instructionType}] ${combinedInstruction}${updated.assignedDept ? ` -> มอบหมาย ${updated.assignedDept}` : ''}${updated.assignedToName ? ` (${updated.assignedToName})` : ''}`,
        ...(sig ? { signature: sig } : {}),
        createdBy: actorId,
      };
      await onSaveComment(commentEntry);

      await onPushNotification(
        `สั่งการหนังสือรับ ${doc.docNumber}`,
        `${instructionType}: ${combinedInstruction}${updated.assignedDept ? ` (${updated.assignedDept})` : ''}`,
        'incoming'
      );

      setActionMsg('บันทึกคำสั่งการและมอบหมายงานเรียบร้อยแล้ว');
    } finally {
      setBusy(false);
    }
  };

  const handleAddComment = async (sig?: ElectronicSignature) => {
    if (!commentText.trim()) return;
    setBusy(true);
    try {
      const commentEntry: DocumentComment = {
        id: `cmt_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        orgId: ORG_ID,
        documentId: doc.id,
        docNumber: doc.docNumber,
        authorId: actorId,
        authorName: actorName,
        authorRole: actorRole,
        authorPosition: actorPosition,
        commentType,
        commentText: commentText.trim(),
        ...(sig ? { signature: sig } : {}),
        createdBy: actorId,
      };
      await onSaveComment(commentEntry);
      setCommentText('');
      setActionMsg('บันทึกความเห็นเพิ่มเติมแล้ว');
    } finally {
      setBusy(false);
    }
  };

  const handleUpdateProgress = async (closeWork = false) => {
    setBusy(true);
    try {
      const nextStatus: IncomingTrackingStatus = closeWork ? 'ปิดงานแล้ว' : progressStatus;
      const nextStep =
        nextStatus === 'ปิดงานแล้ว'
          ? 8
          : nextStatus === 'รายงานผลแล้ว' || nextStatus === 'อยู่ระหว่างดำเนินการ'
            ? 7
            : Math.max(currentStep, 6);

      const nowIso = new Date().toISOString();
      const updated: RegistryDocument = {
        ...doc,
        workflowStep: nextStep,
        trackingStatus: nextStatus,
        actionResultNote: progressNote.trim() || doc.actionResultNote,
        ...(nextStatus === 'ปิดงานแล้ว'
          ? { closedAt: doc.closedAt || nowIso, closedBy: doc.closedBy || actorName }
          : {}),
      };

      await onUpdateDoc(
        updated,
        createTrackingEntry(
          nextStep,
          nextStatus,
          nextStatus === 'ปิดงานแล้ว' ? 'ปิดงานหนังสือรับเสร็จสมบูรณ์' : `อัปเดตสถานะ: ${nextStatus}`,
          progressNote.trim() || undefined,
          doc.assignedDept,
          doc.assignedToName
        )
      );

      for (const asg of docAssignments) {
        if (asg.status !== 'ปิดงานแล้ว') {
          await onSaveAssignment({
            ...asg,
            status: nextStatus,
            progressNote: progressNote.trim() || asg.progressNote,
            ...(nextStatus === 'ปิดงานแล้ว' ? { completedAt: nowIso } : {}),
          });
        }
      }

      if (progressNote.trim()) {
        await onSaveComment({
          id: `cmt_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          orgId: ORG_ID,
          documentId: doc.id,
          docNumber: doc.docNumber,
          authorId: actorId,
          authorName: actorName,
          authorRole: actorRole,
          authorPosition: actorPosition,
          commentType: nextStatus === 'ปิดงานแล้ว' ? 'closure' : 'progress',
          commentText: progressNote.trim(),
          createdBy: actorId,
        });
      }

      await onPushNotification(
        nextStatus === 'ปิดงานแล้ว'
          ? `ปิดงานหนังสือรับ ${doc.docNumber}`
          : `อัปเดตงาน ${doc.docNumber}: ${nextStatus}`,
        doc.subject,
        'incoming'
      );

      setActionMsg(
        nextStatus === 'ปิดงานแล้ว'
          ? 'บันทึกปิดงานหนังสือรับ (ขั้นที่ 8) เรียบร้อยแล้ว'
          : `อัปเดตสถานะเป็น "${nextStatus}" เรียบร้อยแล้ว`
      );
    } finally {
      setBusy(false);
    }
  };

  const handlePrintRoutingSheet = () => {
    const sigHtml = renderSignatureBlockHtml(
      'คำสั่งการ / ผู้อนุมัติ',
      doc.executiveSignature,
      MANAGER_NAME,
      MANAGER_POSITION
    );
    const handlerSigHtml = renderSignatureBlockHtml(
      'เจ้าหน้าที่สารบรรณ / ผู้รับหนังสือ',
      undefined,
      doc.handlerName,
      'เจ้าหน้าที่รับเรื่อง'
    );

    const html = `
      ${renderOfficialHeaderHtml('ใบปะหน้าและใบสั่งการหนังสือรับ (Routing Slip)', doc.docNumber)}
      <div style="display:flex;gap:16px;align-items:flex-start;margin-bottom:14px;">
        <table style="flex:1;border-collapse:collapse;font-size:13px;">
          <tr>
            <td style="width:165px;padding:7px 9px;border:1px solid #cbd5e1;background:#f8fafc;font-weight:600;">เลขรับหนังสือ</td>
            <td style="padding:7px 9px;border:1px solid #cbd5e1;font-family:monospace;font-weight:700;">${escapeHtml(doc.docNumber)}</td>
            <td style="width:130px;padding:7px 9px;border:1px solid #cbd5e1;background:#f8fafc;font-weight:600;">วัน-เวลารับ</td>
            <td style="padding:7px 9px;border:1px solid #cbd5e1;">${escapeHtml(formatThaiDate(doc.docDate))} ${escapeHtml(doc.receiveTime || '')}</td>
          </tr>
          <tr>
            <td style="padding:7px 9px;border:1px solid #cbd5e1;background:#f8fafc;font-weight:600;">เลขที่หนังสือต้นทาง</td>
            <td style="padding:7px 9px;border:1px solid #cbd5e1;">${escapeHtml(doc.sourceDocNo || '-')}</td>
            <td style="padding:7px 9px;border:1px solid #cbd5e1;background:#f8fafc;font-weight:600;">วันที่ต้นทาง</td>
            <td style="padding:7px 9px;border:1px solid #cbd5e1;">${escapeHtml(formatThaiDate(doc.sourceDocDate))}</td>
          </tr>
          <tr>
            <td style="padding:7px 9px;border:1px solid #cbd5e1;background:#f8fafc;font-weight:600;">ความสำคัญ / ความลับ</td>
            <td style="padding:7px 9px;border:1px solid #cbd5e1;">${escapeHtml(priority)} / ${escapeHtml(confidentiality)}</td>
            <td style="padding:7px 9px;border:1px solid #cbd5e1;background:#f8fafc;font-weight:600;">ช่องทาง / ประเภท</td>
            <td style="padding:7px 9px;border:1px solid #cbd5e1;">${escapeHtml(doc.receiveChannel || '-')} (${escapeHtml(doc.documentSubType || doc.documentCategory || '-')})</td>
          </tr>
          <tr>
            <td style="padding:7px 9px;border:1px solid #cbd5e1;background:#f8fafc;font-weight:600;">หน่วยงานต้นทาง / ผู้ส่ง</td>
            <td colspan="3" style="padding:7px 9px;border:1px solid #cbd5e1;">${escapeHtml(doc.fromOrg)}${doc.senderName ? ` · ${escapeHtml(doc.senderName)}` : ''}</td>
          </tr>
          <tr>
            <td style="padding:7px 9px;border:1px solid #cbd5e1;background:#f8fafc;font-weight:600;">เรื่อง</td>
            <td colspan="3" style="padding:7px 9px;border:1px solid #cbd5e1;font-weight:600;">${escapeHtml(doc.subject)}</td>
          </tr>
          <tr>
            <td style="padding:7px 9px;border:1px solid #cbd5e1;background:#f8fafc;font-weight:600;">รายละเอียด / หมายเหตุ</td>
            <td colspan="3" style="padding:7px 9px;border:1px solid #cbd5e1;">${escapeHtml(doc.detail || doc.notes || '-')}</td>
          </tr>
          <tr>
            <td style="padding:7px 9px;border:1px solid #cbd5e1;background:#f8fafc;font-weight:600;">มอบหมาย / กำหนดเสร็จ</td>
            <td colspan="3" style="padding:7px 9px;border:1px solid #cbd5e1;">
              ${escapeHtml(doc.assignedDept || '-')} ${doc.assignedToName ? `(${escapeHtml(doc.assignedToName)})` : ''} · กำหนดเสร็จ: ${escapeHtml(formatThaiDate(doc.dueDate))} · สถานะ: <strong>${escapeHtml(currentStatus)}</strong>
            </td>
          </tr>
          <tr>
            <td style="padding:7px 9px;border:1px solid #cbd5e1;background:#f8fafc;font-weight:600;">คำสั่งการผู้บริหาร</td>
            <td colspan="3" style="padding:7px 9px;border:1px solid #cbd5e1;">
              ${doc.instructionType ? `[${escapeHtml(doc.instructionType)}] ` : ''}${escapeHtml(doc.instructionText || 'รอผู้บริหารพิจารณา/สั่งการ')}
            </td>
          </tr>
        </table>
        ${
          qrDataUrl
            ? `<div style="width:128px;text-align:center;border:1px solid #cbd5e1;border-radius:8px;padding:8px;">
                <img src="${qrDataUrl}" alt="QR" style="width:108px;height:108px;margin:0 auto;" />
                <div style="font-size:10px;color:#475569;margin-top:4px;">สแกนติดตามงาน</div>
              </div>`
            : ''
        }
      </div>

      <div style="margin-top:18px;display:grid;grid-template-columns:1fr 1fr;gap:18px;">
        ${handlerSigHtml}
        ${sigHtml}
      </div>

      ${
        doc.actionResultNote
          ? `<div style="margin-top:14px;border:1px solid #cbd5e1;border-radius:8px;padding:10px 12px;font-size:12.5px;">
              <strong>สรุปผลการดำเนินการ:</strong> ${escapeHtml(doc.actionResultNote)}
              ${doc.closedAt ? `<div style="color:#475569;font-size:11px;margin-top:4px;">ปิดงานโดย ${escapeHtml(doc.closedBy || '-')} เมื่อ ${escapeHtml(formatThaiDateTime(doc.closedAt))}</div>` : ''}
            </div>`
          : ''
      }
      <div style="margin-top:10px;font-size:11px;color:#64748b;text-align:right;">
        ${escapeHtml(FOUNDATION_NAME)} · พิมพ์เมื่อ ${escapeHtml(formatThaiDateTime(new Date().toISOString()))}
      </div>
    `;
    onPrintPreview('ใบปะหน้าและสั่งการหนังสือรับ', doc.docNumber, html);
  };

  const dispatchLinks = buildNotificationDispatchLinks(doc, `ติดตามงานหนังสือรับ (${currentStatus})`);

  const isImageAttachment =
    Boolean(doc.attachmentData) &&
    (doc.attachmentData!.startsWith('data:image/') ||
      /\.(png|jpe?g|webp)$/i.test(doc.attachmentName || ''));

  const isPdfAttachment =
    Boolean(doc.attachmentData) &&
    (doc.attachmentData!.startsWith('data:application/pdf') ||
      /\.pdf$/i.test(doc.attachmentName || ''));

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-5xl max-h-[93vh] flex flex-col overflow-hidden">
        {/* Modal Header */}
        <div className="px-5 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span className="font-mono font-bold text-[#0F2744] tabular-nums">{doc.docNumber}</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">
                รับเมื่อ {formatThaiDate(doc.docDate)} {doc.receiveTime || ''}
              </span>
              <span aria-hidden="true">·</span>
              <span className={`font-semibold ${pStyle.text}`}>{priority}</span>
              <span aria-hidden="true">·</span>
              <span className="text-slate-700">ลับ: {confidentiality}</span>
            </div>
            <h3 className="font-display text-base sm:text-lg font-semibold text-slate-900 mt-0.5 line-clamp-2">
              {doc.subject}
            </h3>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <span
              className={`px-2.5 py-1 text-xs font-medium rounded-md border ${sStyle.bg} ${sStyle.text} ${sStyle.border} whitespace-nowrap`}
            >
              {currentStatus}
            </span>
            {isRegistrar && (
              <button
                type="button"
                onClick={() => onEditDoc(doc)}
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap"
              >
                <Edit3 className="w-3.5 h-3.5" />
                แก้ไขข้อมูล
              </button>
            )}
            <button
              type="button"
              onClick={handlePrintRoutingSheet}
              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-white bg-[#0F2744] rounded-lg hover:bg-[#16365C] whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" />
              พิมพ์ใบสั่งการ PDF
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"
              aria-label="ปิดหน้าต่าง"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* 8-Step Interactive Workflow Progress Bar */}
        <div className="px-5 py-3 bg-slate-50 border-b border-slate-200 overflow-x-auto">
          <div className="min-w-[680px] grid grid-cols-8 gap-1.5">
            {INCOMING_WORKFLOW_STEPS.map((st) => {
              const completed = st.step < currentStep || (st.step === 8 && currentStatus === 'ปิดงานแล้ว');
              const active = st.step === currentStep && currentStatus !== 'ปิดงานแล้ว';
              return (
                <div
                  key={st.step}
                  className={`px-2 py-1.5 rounded-lg border text-center transition-colors ${
                    completed
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                      : active
                        ? 'bg-[#0F2744] border-[#0F2744] text-white'
                        : 'bg-white border-slate-200 text-slate-500'
                  }`}
                >
                  <div className="text-[10px] font-mono font-bold tabular-nums">ขั้นที่ {st.step}</div>
                  <div className="text-[11px] font-medium truncate">{st.shortLabel}</div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Sub-Tabs */}
        <div className="px-5 border-b border-slate-200 flex items-center gap-1 overflow-x-auto bg-white">
          {[
            { id: 'overview', label: 'ข้อมูลเอกสาร & ไฟล์แนบ' },
            { id: 'command', label: `เสนอ / สั่งการ (${docComments.length})` },
            { id: 'tracking', label: `ติดตามงาน & ปิดงาน (${docAssignments.length})` },
            { id: 'audit', label: `ประวัติเส้นทาง & QR / แจ้งเตือน (${docTracking.length})` },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id as typeof activeTab)}
              className={`px-3.5 py-2.5 text-xs font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                activeTab === t.id
                  ? 'border-[#0F2744] text-[#0F2744] font-semibold'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Feedback Banner */}
        {actionMsg && (
          <div className="px-5 py-2 bg-emerald-50 border-b border-emerald-200 text-xs text-emerald-800 flex items-center justify-between">
            <span>{actionMsg}</span>
            <button type="button" onClick={() => setActionMsg('')} className="text-emerald-700 underline">
              ซ่อน
            </button>
          </div>
        )}

        {/* Modal Body */}
        <div className="p-5 overflow-y-auto flex-1 space-y-5">
          {activeTab === 'overview' && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Metadata Column */}
              <div className="lg:col-span-2 space-y-4">
                <div className="border border-slate-200 rounded-xl overflow-hidden">
                  <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-800">
                    รายละเอียดทะเบียนหนังสือรับ
                  </div>
                  <div className="p-4 grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3 text-xs">
                    <div>
                      <span className="text-slate-500">เลขที่หนังสือต้นทาง:</span>{' '}
                      <span className="font-medium text-slate-900 font-mono">
                        {doc.sourceDocNo || '-'}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500">วันที่หนังสือต้นทาง:</span>{' '}
                      <span className="font-medium text-slate-900 tabular-nums">
                        {formatThaiDate(doc.sourceDocDate)}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500">หน่วยงานต้นทาง:</span>{' '}
                      <span className="font-medium text-slate-900">{doc.fromOrg}</span>
                    </div>
                    <div>
                      <span className="text-slate-500">ผู้ส่ง / ลงนาม:</span>{' '}
                      <span className="font-medium text-slate-900">{doc.senderName || '-'}</span>
                    </div>
                    <div>
                      <span className="text-slate-500">ประเภท / ชนิดหนังสือ:</span>{' '}
                      <span className="font-medium text-slate-900">
                        {doc.documentCategory || 'ภายนอก'} · {doc.documentSubType || 'หนังสือราชการ'}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500">ช่องทางการรับ:</span>{' '}
                      <span className="font-medium text-slate-900">{doc.receiveChannel || '-'}</span>
                    </div>
                    <div>
                      <span className="text-slate-500">ผู้รับลงทะเบียน:</span>{' '}
                      <span className="font-medium text-slate-900">{doc.handlerName}</span>
                    </div>
                    <div>
                      <span className="text-slate-500">ระยะเวลาดำเนินการ:</span>{' '}
                      <span className="font-medium text-slate-900 tabular-nums">{turnaroundLabel}</span>
                    </div>
                    <div>
                      <span className="text-slate-500">หน่วยงานที่รับผิดชอบ:</span>{' '}
                      <span className="font-medium text-slate-900">
                        {doc.assignedDept || '-'}
                        {doc.assignedToName ? ` (${doc.assignedToName})` : ''}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500">กำหนดแล้วเสร็จ:</span>{' '}
                      <span
                        className={`font-medium tabular-nums ${
                          dueState === 'overdue'
                            ? 'text-red-700'
                            : dueState === 'due_soon'
                              ? 'text-amber-700'
                              : 'text-slate-900'
                        }`}
                      >
                        {doc.dueDate ? `${formatThaiDate(doc.dueDate)} (${dueText})` : '-'}
                      </span>
                    </div>
                  </div>
                  {(doc.detail || doc.notes) && (
                    <div className="px-4 py-3 border-t border-slate-100 text-xs text-slate-700 space-y-1 bg-slate-50/50">
                      {doc.detail && (
                        <p>
                          <strong className="text-slate-900">รายละเอียด:</strong> {doc.detail}
                        </p>
                      )}
                      {doc.notes && (
                        <p>
                          <strong className="text-slate-900">หมายเหตุ:</strong> {doc.notes}
                        </p>
                      )}
                    </div>
                  )}
                </div>

                {/* Inline Attachment Viewer */}
                <div className="border border-slate-200 rounded-xl overflow-hidden">
                  <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-800 flex items-center gap-1.5">
                      <FileText className="w-4 h-4 text-[#0F2744]" />
                      เอกสารแนบ: {doc.attachmentName || 'ไม่มีไฟล์แนบ'}
                      {doc.attachmentSizeKb ? ` (${doc.attachmentSizeKb} KB)` : ''}
                    </span>
                    {doc.attachmentData && (
                      <a
                        href={doc.attachmentData}
                        download={doc.attachmentName || `${doc.docNumber}.pdf`}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-blue-900 bg-white border border-slate-300 rounded-md hover:bg-slate-50 whitespace-nowrap"
                      >
                        <Download className="w-3.5 h-3.5" />
                        ดาวน์โหลดไฟล์
                      </a>
                    )}
                  </div>
                  <div className="p-4">
                    {isImageAttachment ? (
                      <img
                        src={doc.attachmentData}
                        alt={doc.attachmentName || doc.docNumber}
                        className="max-h-[380px] mx-auto rounded-lg border border-slate-200 object-contain"
                      />
                    ) : isPdfAttachment ? (
                      <iframe
                        src={doc.attachmentData}
                        title={doc.attachmentName || doc.docNumber}
                        className="w-full h-[380px] rounded-lg border border-slate-200"
                      />
                    ) : doc.attachmentData ? (
                      <div className="py-8 text-center text-xs text-slate-600 space-y-2">
                        <p>ไฟล์ประเภท Office / เอกสารแนบพร้อมให้ดาวน์โหลดตรวจสอบ</p>
                        <a
                          href={doc.attachmentData}
                          download={doc.attachmentName || doc.docNumber}
                          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#0F2744] rounded-lg"
                        >
                          <Download className="w-4 h-4" />
                          ดาวน์โหลด {doc.attachmentName}
                        </a>
                      </div>
                    ) : (
                      <div className="py-6 text-center text-xs text-slate-500">
                        {doc.attachmentName
                          ? `บันทึกชื่อไฟล์แนบ "${doc.attachmentName}" ไว้แล้ว`
                          : 'ยังไม่มีไฟล์สแกนแนบ (สามารถเพิ่มได้ที่ปุ่มแก้ไขข้อมูล)'}
                      </div>
                    )}

                    {doc.ocrText && (
                      <div className="mt-3 pt-3 border-t border-slate-100">
                        <div className="text-[11px] font-semibold text-slate-600 mb-1">
                          ข้อความค้นหาจากเอกสาร (OCR Text)
                        </div>
                        <p className="text-xs text-slate-700 bg-slate-50 p-2.5 rounded-lg whitespace-pre-wrap">
                          {doc.ocrText}
                        </p>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Quick Actions Column */}
              <div className="space-y-4">
                <div className="border border-slate-200 rounded-xl p-4 space-y-3">
                  <div className="text-xs font-semibold text-slate-900">การดำเนินการด่วน</div>

                  {currentStep < 4 && isRegistrar && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleSubmitForExecutive()}
                      className="w-full inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 text-xs font-medium text-white bg-[#0F2744] rounded-lg hover:bg-[#16365C] disabled:opacity-60"
                    >
                      <Send className="w-4 h-4" />
                      นำเสนอผู้บริหาร (ขั้นที่ 4)
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => setActiveTab('command')}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-medium text-blue-900 bg-blue-50 border border-blue-200 rounded-lg hover:bg-blue-100"
                  >
                    <PenTool className="w-4 h-4" />
                    เสนอความเห็น / สั่งการผู้บริหาร
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveTab('tracking')}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
                  >
                    <Clock className="w-4 h-4" />
                    อัปเดตผลการดำเนินงาน / ปิดงาน
                  </button>

                  <div className="pt-2 border-t border-slate-100 space-y-2">
                    <div className="text-[11px] font-semibold text-slate-600">
                      เชื่อมโยงทะเบียนหนังสือส่ง
                    </div>
                    {doc.linkedOutgoingDocNo ? (
                      <div className="p-2.5 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-900">
                        ออกหนังสือส่งตอบกลับแล้ว:{' '}
                        <strong className="font-mono">{doc.linkedOutgoingDocNo}</strong>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onCreateOutgoingReply(doc)}
                        className="w-full inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-medium text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100"
                      >
                        <FileOutput className="w-4 h-4" />
                        ส่งออกเป็นหนังสือส่งตอบกลับ
                      </button>
                    )}
                  </div>
                </div>

                {/* Executive Signature Preview */}
                {doc.executiveSignature && (
                  <div className="border border-slate-200 rounded-xl p-4 text-center space-y-1.5">
                    <div className="text-xs font-semibold text-slate-800">
                      ลงลายมือชื่อผู้บริหารแล้ว
                    </div>
                    <img
                      src={doc.executiveSignature.dataUrl}
                      alt="ลายเซ็นผู้บริหาร"
                      className="h-14 mx-auto object-contain"
                    />
                    <div className="text-xs font-medium text-slate-900">
                      ({doc.executiveSignature.signerName})
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {doc.executiveSignature.signerPosition}
                    </div>
                    <div className="text-[10px] font-mono text-slate-400 break-all">
                      SHA-256: {doc.executiveSignature.sha256.slice(0, 20)}...
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {activeTab === 'command' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Executive Ordering & Department Assignment Form */}
              <div className="border border-slate-200 rounded-xl p-4 space-y-4">
                <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                  <div>
                    <h4 className="font-display text-sm font-semibold text-slate-900">
                      ระบบเสนอและสั่งการผู้บริหาร (ขั้นที่ 5–6)
                    </h4>
                    <p className="text-xs text-slate-500">
                      ระบุคำสั่งการ มอบหมายฝ่าย/ผู้รับผิดชอบ และลงนามอิเล็กทรอนิกส์
                    </p>
                  </div>
                  <UserCheck className="w-4 h-4 text-[#0F2744]" />
                </div>

                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1.5">
                      คำสั่งการมาตรฐาน
                    </label>
                    <div className="flex flex-wrap gap-1.5">
                      {EXECUTIVE_INSTRUCTION_PRESETS.map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => setInstructionType(preset)}
                          className={`px-2.5 py-1 text-xs rounded-md border transition-colors ${
                            instructionType === preset
                              ? 'bg-[#0F2744] text-white border-[#0F2744] font-medium'
                              : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                          }`}
                        >
                          {preset}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      ข้อความสั่งการ / เกษียนหนังสือ
                    </label>
                    <textarea
                      rows={3}
                      value={instructionText}
                      onChange={(e) => setInstructionText(e.target.value)}
                      placeholder="เช่น มอบฝ่ายกู้ชีพตรวจสอบความพร้อมและรายงานผลภายในวันที่..."
                      className="w-full p-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-900"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        ส่งต่อหน่วยงาน / ฝ่ายรับผิดชอบ
                      </label>
                      <select
                        value={assignedDept}
                        onChange={(e) => setAssignedDept(e.target.value)}
                        className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-lg"
                      >
                        <option value="">-- เลือกฝ่าย --</option>
                        {deptChoices.map((dept) => (
                          <option key={dept} value={dept}>
                            {dept}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        ผู้ปฏิบัติงานหลัก
                      </label>
                      <select
                        value={assignedToId}
                        onChange={(e) => setAssignedToId(e.target.value)}
                        className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-lg"
                      >
                        <option value="">-- เลือกเจ้าหน้าที่ --</option>
                        {activeStaff.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.fullName} ({s.department})
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      กำหนดเวลาแล้วเสร็จ (Due Date)
                    </label>
                    <input
                      type="date"
                      value={dueDate}
                      onChange={(e) => setDueDate(e.target.value)}
                      className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>

                  {isExecutive || isSupervisor ? (
                    <div className="pt-2 flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleIssueExecutiveCommand()}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-800 bg-slate-100 border border-slate-300 rounded-lg hover:bg-slate-200 whitespace-nowrap"
                      >
                        <Send className="w-3.5 h-3.5" />
                        บันทึกสั่งการ / ส่งต่อฝ่าย
                      </button>
                      {isExecutive && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => setExecSigModalOpen(true)}
                          className="flex-1 inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#0F2744] rounded-lg hover:bg-[#16365C] whitespace-nowrap"
                        >
                          <PenTool className="w-3.5 h-3.5" />
                          ลงลายมือชื่อสั่งการ (SHA-256)
                        </button>
                      )}
                    </div>
                  ) : (
                    <p className="text-xs text-slate-500">
                      * เฉพาะหัวหน้าฝ่าย ผู้บริหาร หรือผู้ดูแลระบบเท่านั้นที่สั่งการและจ่ายงานได้
                    </p>
                  )}
                </div>
              </div>

              {/* Comments & Remarks Thread */}
              <div className="border border-slate-200 rounded-xl p-4 flex flex-col">
                <div className="pb-3 border-b border-slate-100">
                  <h4 className="font-display text-sm font-semibold text-slate-900">
                    บันทึกความเห็นและข้อสั่งการ ({docComments.length})
                  </h4>
                  <p className="text-xs text-slate-500">
                    สื่อสารระหว่างสารบรรณ หัวหน้าฝ่าย ผู้บริหาร และผู้ปฏิบัติงาน
                  </p>
                </div>

                <div className="flex-1 max-h-72 overflow-y-auto divide-y divide-slate-100 my-2">
                  {docComments.length === 0 ? (
                    <div className="py-10 text-center text-xs text-slate-500">
                      ยังไม่มีบันทึกความเห็นในเอกสารนี้
                    </div>
                  ) : (
                    docComments.map((c) => (
                      <div key={c.id} className="py-3 space-y-1.5">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-semibold text-slate-900">
                            {c.authorName}{' '}
                            <span className="font-normal text-slate-500">· {c.authorPosition}</span>
                          </span>
                          <span className="text-[11px] text-slate-400 tabular-nums">
                            {formatThaiDateTime(c.createdAt)}
                          </span>
                        </div>
                        <p className="text-xs text-slate-700 leading-relaxed">{c.commentText}</p>
                        {c.signature && (
                          <div className="flex items-center gap-2 pt-1">
                            <img
                              src={c.signature.dataUrl}
                              alt="ลายเซ็น"
                              className="h-8 object-contain border border-slate-200 rounded px-1"
                            />
                            <span className="text-[10px] font-mono text-slate-400">
                              SHA-256: {c.signature.sha256.slice(0, 16)}...
                            </span>
                          </div>
                        )}
                      </div>
                    ))
                  )}
                </div>

                <div className="pt-3 border-t border-slate-100 space-y-2">
                  <div className="flex items-center gap-2">
                    <select
                      value={commentType}
                      onChange={(e) => setCommentType(e.target.value as typeof commentType)}
                      className="h-8 px-2 text-xs bg-white border border-slate-300 rounded-md"
                    >
                      <option value="comment">ความเห็น</option>
                      <option value="instruction">คำสั่งการ</option>
                      <option value="progress">ความคืบหน้า</option>
                    </select>
                    <span className="text-[11px] text-slate-500">โดย {actorName}</span>
                  </div>
                  <textarea
                    rows={2}
                    value={commentText}
                    onChange={(e) => setCommentText(e.target.value)}
                    placeholder="พิมพ์ความเห็น / ข้อเสนอแนะ..."
                    className="w-full p-2.5 text-xs border border-slate-300 rounded-lg"
                  />
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      disabled={busy || !commentText.trim()}
                      onClick={() => setCommentSigModalOpen(true)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-blue-900 bg-blue-50 border border-blue-200 rounded-lg hover:bg-blue-100 disabled:opacity-50"
                    >
                      <PenTool className="w-3.5 h-3.5" />
                      แนบลายเซ็น + บันทึก
                    </button>
                    <button
                      type="button"
                      disabled={busy || !commentText.trim()}
                      onClick={() => void handleAddComment()}
                      className="inline-flex items-center gap-1 px-3.5 py-1.5 text-xs font-medium text-white bg-[#0F2744] rounded-lg hover:bg-[#16365C] disabled:opacity-50"
                    >
                      <MessageSquarePlus className="w-3.5 h-3.5" />
                      บันทึกความเห็น
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'tracking' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Worker / Supervisor Update Form */}
              <div className="border border-slate-200 rounded-xl p-4 space-y-4">
                <div className="pb-3 border-b border-slate-100">
                  <h4 className="font-display text-sm font-semibold text-slate-900">
                    อัปเดตการดำเนินงานและปิดงาน (ขั้นที่ 7–8)
                  </h4>
                  <p className="text-xs text-slate-500">
                    ระยะเวลาดำเนินการสะสม: <strong className="tabular-nums">{turnaroundLabel}</strong> ·{' '}
                    กำหนดเสร็จ: <strong className="tabular-nums">{dueText}</strong>
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    สถานะติดตามงาน (5 สถานะ)
                  </label>
                  <select
                    value={progressStatus}
                    onChange={(e) => setProgressStatus(e.target.value as IncomingTrackingStatus)}
                    className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-lg"
                  >
                    {INCOMING_TRACKING_STATUSES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    รายงานผลการดำเนินงาน / หมายเหตุปิดงาน
                  </label>
                  <textarea
                    rows={4}
                    value={progressNote}
                    onChange={(e) => setProgressNote(e.target.value)}
                    placeholder="สรุปสิ่งที่ได้ดำเนินการ หรือข้อมูลที่รอเพิ่มเติม..."
                    className="w-full p-2.5 text-sm border border-slate-300 rounded-lg"
                  />
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleUpdateProgress(false)}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#0F2744] rounded-lg hover:bg-[#16365C] disabled:opacity-60 whitespace-nowrap"
                  >
                    บันทึกสถานะงาน
                  </button>
                  {currentStatus !== 'ปิดงานแล้ว' && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleUpdateProgress(true)}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 disabled:opacity-60 whitespace-nowrap"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      รายงานผลและปิดงานทันที
                    </button>
                  )}
                </div>
              </div>

              {/* Assignment History */}
              <div className="border border-slate-200 rounded-xl p-4 space-y-3">
                <div className="pb-3 border-b border-slate-100">
                  <h4 className="font-display text-sm font-semibold text-slate-900">
                    ประวัติการมอบหมายงาน ({docAssignments.length})
                  </h4>
                  <p className="text-xs text-slate-500">
                    รายการจ่ายงานให้หน่วยงานและเจ้าหน้าที่รับผิดชอบ
                  </p>
                </div>

                <div className="divide-y divide-slate-100 max-h-80 overflow-y-auto">
                  {docAssignments.length === 0 ? (
                    <p className="py-8 text-center text-xs text-slate-500">
                      ยังไม่มีประวัติการมอบหมายในตาราง document_assignments
                    </p>
                  ) : (
                    docAssignments.map((a) => {
                      const stStyle = STATUS_STYLE_MAP[a.status];
                      return (
                        <div key={a.id} className="py-3 space-y-1 text-xs">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-slate-900">
                              {a.assignedDept} · {a.assignedToName}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded border ${stStyle.bg} ${stStyle.text} ${stStyle.border}`}
                            >
                              {a.status}
                            </span>
                          </div>
                          <p className="text-slate-600">
                            [{a.instructionType}] {a.instructionText}
                          </p>
                          <div className="text-[11px] text-slate-400 flex flex-wrap gap-2">
                            <span>มอบโดย: {a.assignedByName}</span>
                            <span>·</span>
                            <span className="tabular-nums">กำหนดเสร็จ: {formatThaiDate(a.dueDate)}</span>
                            {a.completedAt && (
                              <>
                                <span>·</span>
                                <span className="tabular-nums">
                                  ปิดงาน: {formatThaiDateTime(a.completedAt)}
                                </span>
                              </>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'audit' && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Audit Log Timeline */}
              <div className="lg:col-span-2 border border-slate-200 rounded-xl p-4 space-y-3">
                <div className="pb-3 border-b border-slate-100 flex items-center justify-between">
                  <div>
                    <h4 className="font-display text-sm font-semibold text-slate-900">
                      เส้นทางเอกสารและ Audit Log (document_tracking)
                    </h4>
                    <p className="text-xs text-slate-500">
                      บันทึกทุกเหตุการณ์ตั้งแต่รับหนังสือจนถึงปิดงาน ตรวจสอบย้อนหลังได้
                    </p>
                  </div>
                  <History className="w-4 h-4 text-slate-400" />
                </div>

                <div className="divide-y divide-slate-100 max-h-80 overflow-y-auto">
                  {docTracking.length === 0 ? (
                    <p className="py-8 text-center text-xs text-slate-500">
                      ยังไม่มีประวัติเหตุการณ์บันทึกไว้ (จะบันทึกอัตโนมัติเมื่อดำเนินการขั้นถัดไป)
                    </p>
                  ) : (
                    docTracking.map((log) => (
                      <div key={log.id} className="py-3 flex items-start justify-between gap-3 text-xs">
                        <div className="space-y-0.5 min-w-0">
                          <div className="font-semibold text-slate-900">
                            ขั้นที่ {log.workflowStep}: {log.stepLabel} — {log.actionTitle}
                          </div>
                          {log.actionDetail && (
                            <p className="text-slate-600 break-words">{log.actionDetail}</p>
                          )}
                          <div className="text-[11px] text-slate-500">
                            ผู้ดำเนินการ: {log.actorName} ({log.actorRole})
                            {log.targetDept ? ` → ${log.targetDept}` : ''}
                            {log.targetPerson ? ` (${log.targetPerson})` : ''}
                          </div>
                        </div>
                        <span className="text-[11px] text-slate-400 tabular-nums whitespace-nowrap shrink-0">
                          {formatThaiDateTime(log.createdAt)}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* QR Tracking & Notification Dispatch */}
              <div className="border border-slate-200 rounded-xl p-4 space-y-4">
                <div className="pb-3 border-b border-slate-100 flex items-center justify-between">
                  <h4 className="font-display text-sm font-semibold text-slate-900">
                    QR Tracking & แจ้งเตือน
                  </h4>
                  <QrCode className="w-4 h-4 text-[#0F2744]" />
                </div>

                <div className="flex flex-col items-center text-center space-y-2">
                  {qrDataUrl ? (
                    <img
                      src={qrDataUrl}
                      alt={`QR ${doc.docNumber}`}
                      className="w-36 h-36 border border-slate-200 rounded-lg p-1.5 bg-white"
                    />
                  ) : (
                    <div className="w-36 h-36 bg-slate-100 rounded-lg flex items-center justify-center text-xs text-slate-400">
                      กำลังสร้าง QR...
                    </div>
                  )}
                  <div className="font-mono text-xs font-semibold text-[#0F2744]">{doc.docNumber}</div>
                  <p className="text-[11px] text-slate-500">
                    สแกน QR เพื่อเปิดหน้าติดตามเอกสารรับฉบับนี้โดยตรง
                  </p>
                </div>

                <div className="pt-2 border-t border-slate-100 space-y-2">
                  <div className="text-xs font-semibold text-slate-800">
                    ส่งแจ้งเตือนภายนอก (Email / LINE)
                  </div>
                  <a
                    href={dispatchLinks.mailtoHref}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
                  >
                    <Mail className="w-3.5 h-3.5 text-blue-800" />
                    แจ้งเตือนทาง Email
                    <ExternalLink className="w-3 h-3 text-slate-400" />
                  </a>
                  <a
                    href={dispatchLinks.lineHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100"
                  >
                    <Share2 className="w-3.5 h-3.5" />
                    ส่งแจ้งเตือนทาง LINE
                    <ExternalLink className="w-3 h-3" />
                  </a>
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard?.writeText(dispatchLinks.summaryText);
                      setActionMsg('คัดลอกข้อความแจ้งเตือนสำหรับ LINE/Email เรียบร้อยแล้ว');
                    }}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded-lg hover:bg-slate-100"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    คัดลอกข้อความแจ้งเตือน
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Signature Modal for Executive Instruction */}
      <SignaturePadModal
        open={execSigModalOpen}
        title="ลงลายมือชื่อสั่งการหนังสือรับ (ผู้บริหาร)"
        signerName={currentStaff?.fullName || MANAGER_NAME}
        signerPosition={currentStaff?.position || MANAGER_POSITION}
        documentRef={doc.docNumber}
        savedSignatureDataUrl={currentStaff?.signatureDataUrl}
        onClose={() => setExecSigModalOpen(false)}
        onConfirm={(sig) => void handleIssueExecutiveCommand(sig)}
      />

      {/* Signature Modal for Comment */}
      <SignaturePadModal
        open={commentSigModalOpen}
        title="ลงลายมือชื่อประกอบความเห็น"
        signerName={actorName}
        signerPosition={actorPosition}
        documentRef={doc.docNumber}
        savedSignatureDataUrl={currentStaff?.signatureDataUrl}
        onClose={() => setCommentSigModalOpen(false)}
        onConfirm={(sig) => void handleAddComment(sig)}
      />
    </div>
  );
};
