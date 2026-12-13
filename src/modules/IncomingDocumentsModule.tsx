import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  DatabaseZap,
  Download,
  Eye,
  FileInput,
  FileText,
  Filter,
  Plus,
  QrCode,
  Search,
  Trash2,
} from 'lucide-react';
import { IncomingDashboardTab } from '../components/IncomingDashboardTab';
import { IncomingDetailModal } from '../components/IncomingDetailModal';
import { IncomingFormModal } from '../components/IncomingFormModal';
import { IncomingQrScanModal } from '../components/IncomingQrModal';
import { IncomingReportsTab } from '../components/IncomingReportsTab';
import { useEOffice } from '../context/EOfficeContext';
import {
  ALL_INCOMING_CHANNELS,
  buildStarterSampleIncomingDocs,
  FOUNDATION_RESPONSIBLE_DEPTS,
  getDaysRemainingText,
  getIncomingDueState,
  getTurnaroundDurationLabel,
  INCOMING_CONFIDENTIALITIES,
  INCOMING_PRIORITIES,
  INCOMING_TRACKING_STATUSES,
  INCOMING_WORKFLOW_STEPS,
  normalizeIncomingStatus,
  normalizeWorkflowStep,
  PRIORITY_STYLE_MAP,
  STATUS_STYLE_MAP,
} from '../data/incomingDocData';
import { ORG_ID } from '../data/seedData';
import {
  DocumentAssignment,
  DocumentComment,
  DocumentTrackingLog,
  RegistryDocument,
} from '../types/eoffice';
import { formatThaiDate } from '../utils/leaveCalculator';

interface IncomingDocumentsModuleProps {
  initialDocId?: string | null;
  onConsumeInitialDocId?: () => void;
  onCreateOutgoingReply: (incomingDoc: RegistryDocument) => void;
}

type ModuleTab = 'dashboard' | 'registry' | 'reports';

export const IncomingDocumentsModule: React.FC<IncomingDocumentsModuleProps> = ({
  initialDocId,
  onConsumeInitialDocId,
  onCreateOutgoingReply,
}) => {
  const {
    incomingDocs,
    documentAssignments,
    documentComments,
    documentTracking,
    departments,
    staff,
    currentStaff,
    canManageRegistry,
    canDeleteRegistry,
    canApproveTier1,
    canApproveTier2,
    saveRecord,
    removeRecord,
    pushNotification,
    openPrintPreview,
  } = useEOffice();

  const [activeTab, setActiveTab] = useState<ModuleTab>('dashboard');
  const [formOpen, setFormOpen] = useState(false);
  const [editingDoc, setEditingDoc] = useState<RegistryDocument | null>(null);
  const [selectedDocId, setSelectedDocId] = useState<string | null>(null);
  const [qrScanOpen, setQrScanOpen] = useState(false);

  // Search & filter state
  const [searchTerm, setSearchTerm] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [filterCategory, setFilterCategory] = useState<'all' | 'ภายนอก' | 'ภายใน'>('all');
  const [filterChannel, setFilterChannel] = useState('all');
  const [filterPriority, setFilterPriority] = useState('all');
  const [filterConfidentiality, setFilterConfidentiality] = useState('all');
  const [filterStatus, setFilterStatus] = useState('all');
  const [filterDept, setFilterDept] = useState('all');
  const [filterDuePreset, setFilterDuePreset] = useState<'all' | 'pending' | 'due_soon' | 'overdue' | 'closed'>('all');
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(false);
  const [importingSamples, setImportingSamples] = useState(false);

  useEffect(() => {
    if (!initialDocId) return;
    const found = incomingDocs.find((d) => d.id === initialDocId);
    if (found) {
      setSelectedDocId(found.id);
      setActiveTab('registry');
      onConsumeInitialDocId?.();
    }
  }, [initialDocId, incomingDocs, onConsumeInitialDocId]);

  const selectedDoc = useMemo(
    () => incomingDocs.find((d) => d.id === selectedDocId) || null,
    [incomingDocs, selectedDocId]
  );

  const todayIso = new Date().toISOString().slice(0, 10);

  const overdueCount = useMemo(
    () => incomingDocs.filter((d) => getIncomingDueState(d, todayIso) === 'overdue').length,
    [incomingDocs, todayIso]
  );
  const dueSoonCount = useMemo(
    () => incomingDocs.filter((d) => getIncomingDueState(d, todayIso) === 'due_soon').length,
    [incomingDocs, todayIso]
  );

  const deptChoices = useMemo(
    () =>
      Array.from(
        new Set([
          ...FOUNDATION_RESPONSIBLE_DEPTS,
          ...departments.map((d) => d.name),
          ...incomingDocs.map((d) => d.assignedDept || '').filter(Boolean),
        ])
      ),
    [departments, incomingDocs]
  );

  const filteredDocs = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return [...incomingDocs]
      .filter((d) => {
        if (dateFrom && d.docDate < dateFrom) return false;
        if (dateTo && d.docDate > dateTo) return false;
        if (filterCategory !== 'all' && (d.documentCategory || 'ภายนอก') !== filterCategory) {
          return false;
        }
        if (filterChannel !== 'all' && (d.receiveChannel || 'หนังสือราชการ') !== filterChannel) {
          return false;
        }
        if (filterPriority !== 'all' && (d.priority || 'ปกติ') !== filterPriority) {
          return false;
        }
        if (
          filterConfidentiality !== 'all' &&
          (d.confidentiality || 'ปกติ') !== filterConfidentiality
        ) {
          return false;
        }
        const status = normalizeIncomingStatus(d);
        if (filterStatus !== 'all' && status !== filterStatus) return false;
        if (filterDept !== 'all' && (d.assignedDept || '') !== filterDept) return false;

        if (filterDuePreset !== 'all') {
          const dueState = getIncomingDueState(d, todayIso);
          if (filterDuePreset === 'pending' && status === 'ปิดงานแล้ว') return false;
          if (filterDuePreset === 'due_soon' && dueState !== 'due_soon') return false;
          if (filterDuePreset === 'overdue' && dueState !== 'overdue') return false;
          if (filterDuePreset === 'closed' && status !== 'ปิดงานแล้ว') return false;
        }

        if (!q) return true;
        return (
          d.docNumber.toLowerCase().includes(q) ||
          (d.sourceDocNo || '').toLowerCase().includes(q) ||
          d.subject.toLowerCase().includes(q) ||
          d.fromOrg.toLowerCase().includes(q) ||
          (d.senderName || '').toLowerCase().includes(q) ||
          d.handlerName.toLowerCase().includes(q) ||
          (d.assignedDept || '').toLowerCase().includes(q) ||
          (d.assignedToName || '').toLowerCase().includes(q) ||
          (d.detail || '').toLowerCase().includes(q) ||
          (d.ocrText || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const dateDiff = (b.docDate || '').localeCompare(a.docDate || '');
        if (dateDiff !== 0) return dateDiff;
        return (b.docNumber || '').localeCompare(a.docNumber || '');
      });
  }, [
    incomingDocs,
    searchTerm,
    dateFrom,
    dateTo,
    filterCategory,
    filterChannel,
    filterPriority,
    filterConfidentiality,
    filterStatus,
    filterDept,
    filterDuePreset,
    todayIso,
  ]);

  const handleSaveIncomingDoc = async (doc: RegistryDocument, isNew: boolean) => {
    await saveRecord('incoming_docs', doc, isNew);

    const step = normalizeWorkflowStep(doc);
    const stepMeta = INCOMING_WORKFLOW_STEPS.find((s) => s.step === step);
    const logEntry: DocumentTrackingLog = {
      id: `trk_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      orgId: ORG_ID,
      documentId: doc.id,
      docNumber: doc.docNumber,
      workflowStep: step,
      stepLabel: stepMeta?.label || 'ลงทะเบียนรับ',
      trackingStatus: normalizeIncomingStatus(doc),
      actionTitle: isNew ? 'ลงทะเบียนหนังสือรับใหม่' : 'แก้ไขข้อมูลทะเบียนหนังสือรับ',
      actionDetail: `${doc.subject} (จาก ${doc.fromOrg})`,
      actorId: currentStaff?.id || 'local',
      actorName: currentStaff?.fullName || doc.handlerName,
      actorRole: currentStaff?.role || 'Staff',
      targetDept: doc.assignedDept,
      targetPerson: doc.assignedToName,
      createdBy: currentStaff?.id || 'local',
    };
    await saveRecord('document_tracking', logEntry, true);

    if (isNew) {
      await pushNotification(
        `ลงทะเบียนหนังสือรับ ${doc.docNumber}`,
        `${doc.subject} (จาก ${doc.fromOrg} · ความสำคัญ: ${doc.priority || 'ปกติ'})`,
        'incoming'
      );
    }
  };

  const handleUpdateFromDetail = async (
    updatedDoc: RegistryDocument,
    trackingLog: DocumentTrackingLog
  ) => {
    await saveRecord('incoming_docs', updatedDoc, false);
    await saveRecord('document_tracking', trackingLog, true);
  };

  const handleSaveAssignment = async (assignment: DocumentAssignment) => {
    const exists = documentAssignments.some((a) => a.id === assignment.id);
    await saveRecord('document_assignments', assignment, !exists);
  };

  const handleSaveComment = async (comment: DocumentComment) => {
    await saveRecord('document_comments', comment, true);
  };

  const handleImportStarterSamples = async () => {
    setImportingSamples(true);
    try {
      const samples = buildStarterSampleIncomingDocs(currentStaff?.id || 'local');
      for (const sample of samples) {
        await saveRecord('incoming_docs', sample, true);
        await saveRecord(
          'document_tracking',
          {
            id: `trk_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            orgId: ORG_ID,
            documentId: sample.id,
            docNumber: sample.docNumber,
            workflowStep: sample.workflowStep || 2,
            stepLabel:
              INCOMING_WORKFLOW_STEPS.find((s) => s.step === (sample.workflowStep || 2))?.label ||
              'ลงทะเบียนรับ',
            trackingStatus: sample.trackingStatus || 'รับเรื่องแล้ว',
            actionTitle: 'นำเข้าข้อมูลตั้งต้นระบบสารบรรณหนังสือรับ',
            actionDetail: sample.subject,
            actorId: currentStaff?.id || 'local',
            actorName: currentStaff?.fullName || 'เจ้าหน้าที่สารบรรณ',
            actorRole: currentStaff?.role || 'Registrar',
            targetDept: sample.assignedDept,
            createdBy: currentStaff?.id || 'local',
          },
          true
        );
      }
      await pushNotification(
        'นำเข้าตัวอย่างทะเบียนหนังสือรับ 3 รายการ',
        'พร้อมทดสอบระบบเสนอ สั่งการ ติดตามงาน และออกรายงาน 7 รูปแบบ',
        'incoming'
      );
    } finally {
      setImportingSamples(false);
    }
  };

  const handleQuickFilterFromDashboard = (
    preset: 'all' | 'pending' | 'due_soon' | 'overdue' | 'closed'
  ) => {
    setFilterDuePreset(preset);
    setFilterStatus('all');
    setActiveTab('registry');
  };

  const clearAllFilters = () => {
    setSearchTerm('');
    setDateFrom('');
    setDateTo('');
    setFilterCategory('all');
    setFilterChannel('all');
    setFilterPriority('all');
    setFilterConfidentiality('all');
    setFilterStatus('all');
    setFilterDept('all');
    setFilterDuePreset('all');
  };

  return (
    <div className="space-y-5">
      {/* Header & Top Action Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-semibold text-slate-900">
            ระบบสารบรรณอิเล็กทรอนิกส์ (หนังสือรับ)
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            ลงทะเบียนรับเลข รก.สป/รับ · เสนอผู้บริหารสั่งการ · ส่งต่อหน่วยงาน · ติดตามงาน 8 ขั้น และค้นหา OCR
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setQrScanOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap"
          >
            <QrCode className="w-4 h-4 text-[#0F2744]" />
            สแกน QR / ค้นหาด่วน
          </button>
          {canManageRegistry && (
            <button
              type="button"
              onClick={() => {
                setEditingDoc(null);
                setFormOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#0F2744] rounded-lg hover:bg-[#16365C] whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              ลงทะเบียนหนังสือรับใหม่
            </button>
          )}
        </div>
      </div>

      {/* Due Soon / Overdue Alert Banner */}
      {(overdueCount > 0 || dueSoonCount > 0) && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs text-amber-900">
            <AlertTriangle className="w-4 h-4 text-red-700 shrink-0" />
            <span>
              แจ้งเตือนกำหนดเวลา: มีหนังสือรับ{' '}
              {overdueCount > 0 && (
                <strong className="text-red-700 tabular-nums">เกินกำหนด {overdueCount} เรื่อง</strong>
              )}
              {overdueCount > 0 && dueSoonCount > 0 && ' · '}
              {dueSoonCount > 0 && (
                <strong className="text-amber-800 tabular-nums">
                  ใกล้ครบกำหนด {dueSoonCount} เรื่อง
                </strong>
              )}
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {overdueCount > 0 && (
              <button
                type="button"
                onClick={() => handleQuickFilterFromDashboard('overdue')}
                className="px-3 py-1 text-xs font-medium text-red-800 bg-white border border-red-200 rounded-md hover:bg-red-50 whitespace-nowrap"
              >
                ดูหนังสือเกินกำหนด
              </button>
            )}
            <button
              type="button"
              onClick={() =>
                void pushNotification(
                  'สรุปแจ้งเตือนงานหนังสือรับค้างกำหนด',
                  `เกินกำหนด ${overdueCount} เรื่อง · ใกล้ครบกำหนด ${dueSoonCount} เรื่อง`,
                  'incoming'
                )
              }
              className="px-3 py-1 text-xs font-medium text-amber-900 bg-white border border-amber-300 rounded-md hover:bg-amber-100 whitespace-nowrap"
            >
              ส่งแจ้งเตือนเข้ากระดิ่งระบบ
            </button>
          </div>
        </div>
      )}

      {/* Segmented Workspace Navigation */}
      <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl w-fit max-w-full overflow-x-auto">
        {[
          { id: 'dashboard', label: 'ภาพรวมหนังสือรับ' },
          { id: 'registry', label: `ทะเบียนและค้นหา (${incomingDocs.length})` },
          { id: 'reports', label: 'รายงาน 7 รูปแบบ' },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id as ModuleTab)}
            className={`px-4 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
              activeTab === tab.id
                ? 'bg-white text-[#0F2744] font-semibold shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Tab Content */}
      {activeTab === 'dashboard' && (
        <>
          {incomingDocs.length === 0 && (
            <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <FileInput className="w-6 h-6 text-[#0F2744] shrink-0 mt-0.5" />
                <div>
                  <h3 className="font-display text-sm font-semibold text-slate-900">
                    ยังไม่มีรายการหนังสือรับในทะเบียน
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    กดปุ่ม "ลงทะเบียนหนังสือรับใหม่" หรือนำเข้าข้อมูลตัวอย่าง 3 เรื่องเพื่อทดลองระบบเสนอ-สั่งการและรายงาน
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={importingSamples}
                onClick={() => void handleImportStarterSamples()}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-blue-900 bg-blue-50 border border-blue-200 rounded-lg hover:bg-blue-100 whitespace-nowrap shrink-0"
              >
                <DatabaseZap className="w-4 h-4" />
                {importingSamples ? 'กำลังนำเข้า...' : 'นำเข้าข้อมูลตัวอย่าง (3 เรื่อง)'}
              </button>
            </div>
          )}
          <IncomingDashboardTab
            docs={incomingDocs}
            onQuickFilter={handleQuickFilterFromDashboard}
            onOpenDoc={(doc) => setSelectedDocId(doc.id)}
          />
        </>
      )}

      {activeTab === 'registry' && (
        <div className="space-y-4">
          {/* Search & Multi-Criteria Filter Panel */}
          <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
            <div className="flex flex-col lg:flex-row gap-3">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="ค้นหาเลขรับ, เลขที่ต้นทาง, เรื่อง, ผู้ส่ง, หน่วยงาน, ผู้รับผิดชอบ หรือคำสำคัญ OCR..."
                  className="w-full h-10 pl-9 pr-3 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-900"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={filterStatus}
                  onChange={(e) => setFilterStatus(e.target.value)}
                  className="h-10 px-3 text-xs bg-white border border-slate-300 rounded-lg"
                >
                  <option value="all">สถานะทั้งหมด</option>
                  {INCOMING_TRACKING_STATUSES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>

                <select
                  value={filterPriority}
                  onChange={(e) => setFilterPriority(e.target.value)}
                  className="h-10 px-3 text-xs bg-white border border-slate-300 rounded-lg"
                >
                  <option value="all">ความสำคัญทั้งหมด</option>
                  {INCOMING_PRIORITIES.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>

                <button
                  type="button"
                  onClick={() => setShowAdvancedFilters((v) => !v)}
                  className={`inline-flex items-center gap-1.5 h-10 px-3 text-xs font-medium border rounded-lg whitespace-nowrap ${
                    showAdvancedFilters
                      ? 'bg-blue-50 border-blue-300 text-blue-900'
                      : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <Filter className="w-3.5 h-3.5" />
                  ตัวกรองละเอียด
                </button>
              </div>
            </div>

            {showAdvancedFilters && (
              <div className="pt-3 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 text-xs">
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">ตั้งแต่วันที่รับ</label>
                  <input
                    type="date"
                    value={dateFrom}
                    onChange={(e) => setDateFrom(e.target.value)}
                    className="w-full h-9 px-2.5 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">ถึงวันที่รับ</label>
                  <input
                    type="date"
                    value={dateTo}
                    onChange={(e) => setDateTo(e.target.value)}
                    className="w-full h-9 px-2.5 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">ประเภทหนังสือ</label>
                  <select
                    value={filterCategory}
                    onChange={(e) =>
                      setFilterCategory(e.target.value as 'all' | 'ภายนอก' | 'ภายใน')
                    }
                    className="w-full h-9 px-2.5 bg-white border border-slate-300 rounded-lg"
                  >
                    <option value="all">ทั้งหมด</option>
                    <option value="ภายนอก">หนังสือภายนอก</option>
                    <option value="ภายใน">หนังสือภายใน</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">ช่องทางรับ</label>
                  <select
                    value={filterChannel}
                    onChange={(e) => setFilterChannel(e.target.value)}
                    className="w-full h-9 px-2.5 bg-white border border-slate-300 rounded-lg"
                  >
                    <option value="all">ทุกช่องทาง</option>
                    {ALL_INCOMING_CHANNELS.map((ch) => (
                      <option key={ch} value={ch}>
                        {ch}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">ฝ่ายรับผิดชอบ</label>
                  <select
                    value={filterDept}
                    onChange={(e) => setFilterDept(e.target.value)}
                    className="w-full h-9 px-2.5 bg-white border border-slate-300 rounded-lg"
                  >
                    <option value="all">ทุกฝ่าย</option>
                    {deptChoices.map((dept) => (
                      <option key={dept} value={dept}>
                        {dept}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">ระดับความลับ</label>
                  <select
                    value={filterConfidentiality}
                    onChange={(e) => setFilterConfidentiality(e.target.value)}
                    className="w-full h-9 px-2.5 bg-white border border-slate-300 rounded-lg"
                  >
                    <option value="all">ทุกระดับ</option>
                    {INCOMING_CONFIDENTIALITIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}

            {(searchTerm ||
              dateFrom ||
              dateTo ||
              filterCategory !== 'all' ||
              filterChannel !== 'all' ||
              filterPriority !== 'all' ||
              filterConfidentiality !== 'all' ||
              filterStatus !== 'all' ||
              filterDept !== 'all' ||
              filterDuePreset !== 'all') && (
              <div className="flex items-center justify-between pt-1 text-xs text-slate-500">
                <span className="tabular-nums">พบ {filteredDocs.length} รายการตามเงื่อนไข</span>
                <button
                  type="button"
                  onClick={clearAllFilters}
                  className="text-blue-900 font-medium hover:underline"
                >
                  ล้างตัวกรองทั้งหมด
                </button>
              </div>
            )}
          </div>

          {/* Registry Table */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                    <th className="py-3 px-4 whitespace-nowrap">เลขรับ / วันที่รับ</th>
                    <th className="py-3 px-4">เรื่อง / หน่วยงานต้นทาง</th>
                    <th className="py-3 px-4 whitespace-nowrap">ประเภท / ช่องทาง</th>
                    <th className="py-3 px-4 whitespace-nowrap">ความสำคัญ / กำหนด</th>
                    <th className="py-3 px-4 whitespace-nowrap">ผู้รับผิดชอบ / ขั้นตอน</th>
                    <th className="py-3 px-4 whitespace-nowrap">สถานะ</th>
                    <th className="py-3 px-4 text-right whitespace-nowrap">จัดการ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {filteredDocs.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-12 text-center text-sm text-slate-500">
                        {incomingDocs.length === 0
                          ? 'ยังไม่มีหนังสือรับในระบบ กด "ลงทะเบียนหนังสือรับใหม่" เพื่อเริ่มต้น'
                          : 'ไม่พบรายการหนังสือรับตามเงื่อนไขที่ค้นหา'}
                      </td>
                    </tr>
                  ) : (
                    filteredDocs.map((item) => {
                      const priority = item.priority || 'ปกติ';
                      const pStyle = PRIORITY_STYLE_MAP[priority];
                      const status = normalizeIncomingStatus(item);
                      const sStyle = STATUS_STYLE_MAP[status];
                      const step = normalizeWorkflowStep(item);
                      const dueState = getIncomingDueState(item, todayIso);
                      const dueLabel = getDaysRemainingText(item, todayIso);
                      const turnaround = getTurnaroundDurationLabel(item);

                      return (
                        <tr key={item.id} className="hover:bg-slate-50/70 transition-colors">
                          <td className="py-3 px-4 whitespace-nowrap align-top">
                            <div className="font-mono font-semibold text-[#0F2744] tabular-nums">
                              {item.docNumber}
                            </div>
                            <div className="text-[11px] text-slate-500 tabular-nums mt-0.5">
                              {formatThaiDate(item.docDate)} {item.receiveTime || ''}
                            </div>
                            {item.sourceDocNo && (
                              <div className="text-[11px] text-slate-400 font-mono truncate max-w-[150px]">
                                ต้นทาง: {item.sourceDocNo}
                              </div>
                            )}
                          </td>

                          <td className="py-3 px-4 max-w-sm align-top">
                            <button
                              type="button"
                              onClick={() => setSelectedDocId(item.id)}
                              className="text-left font-medium text-sm text-slate-900 hover:text-blue-900 line-clamp-2"
                            >
                              {item.subject}
                            </button>
                            <div className="text-[11px] text-slate-600 mt-0.5 truncate">
                              จาก: {item.fromOrg}
                              {item.senderName ? ` (${item.senderName})` : ''}
                            </div>
                            {item.attachmentName && (
                              <div className="inline-flex items-center gap-1 text-[11px] text-blue-800 mt-0.5">
                                <FileText className="w-3 h-3" />
                                <span className="truncate max-w-[200px]">{item.attachmentName}</span>
                              </div>
                            )}
                          </td>

                          <td className="py-3 px-4 whitespace-nowrap align-top text-slate-700">
                            <div className="font-medium">
                              {item.documentCategory || 'ภายนอก'} ·{' '}
                              {item.documentSubType || 'หนังสือราชการ'}
                            </div>
                            <div className="text-[11px] text-slate-500 mt-0.5">
                              {item.receiveChannel || 'หนังสือราชการ'}
                            </div>
                          </td>

                          <td className="py-3 px-4 whitespace-nowrap align-top">
                            <div className={`font-semibold ${pStyle.text}`}>{priority}</div>
                            <div
                              className={`text-[11px] tabular-nums mt-0.5 ${
                                dueState === 'overdue'
                                  ? 'text-red-700 font-semibold'
                                  : dueState === 'due_soon'
                                    ? 'text-amber-700 font-medium'
                                    : 'text-slate-500'
                              }`}
                            >
                              {item.dueDate ? `${formatThaiDate(item.dueDate)} (${dueLabel})` : '-'}
                            </div>
                          </td>

                          <td className="py-3 px-4 whitespace-nowrap align-top">
                            <div className="text-slate-800 font-medium">
                              {item.assignedDept || 'รอสั่งการ'}
                            </div>
                            <div className="text-[11px] text-slate-500 mt-0.5">
                              ขั้นที่ {step}/8 · ใช้เวลา {turnaround}
                            </div>
                          </td>

                          <td className="py-3 px-4 whitespace-nowrap align-top">
                            <span
                              className={`inline-block px-2 py-1 text-[11px] font-medium rounded border ${sStyle.bg} ${sStyle.text} ${sStyle.border}`}
                            >
                              {status}
                            </span>
                          </td>

                          <td className="py-3 px-4 text-right whitespace-nowrap align-top">
                            <div className="inline-flex items-center gap-1">
                              {item.attachmentData && (
                                <a
                                  href={item.attachmentData}
                                  download={item.attachmentName || `${item.docNumber}.pdf`}
                                  className="p-1.5 text-slate-600 hover:text-blue-900 hover:bg-slate-100 rounded-lg"
                                  title="ดาวน์โหลดไฟล์แนบ"
                                >
                                  <Download className="w-4 h-4" />
                                </a>
                              )}
                              <button
                                type="button"
                                onClick={() => setSelectedDocId(item.id)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-white bg-[#0F2744] rounded-lg hover:bg-[#16365C] whitespace-nowrap"
                              >
                                <Eye className="w-3.5 h-3.5" />
                                เปิด / สั่งการ
                              </button>
                              {canDeleteRegistry && (
                                <button
                                  type="button"
                                  onClick={() => void removeRecord('incoming_docs', item.id)}
                                  className="p-1.5 text-slate-500 hover:text-red-700 hover:bg-red-50 rounded-lg"
                                  title="ลบรายการ"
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

      {activeTab === 'reports' && (
        <IncomingReportsTab docs={incomingDocs} onPrintPreview={openPrintPreview} />
      )}

      {/* Modals */}
      <IncomingFormModal
        open={formOpen}
        editingDoc={editingDoc}
        existingDocs={incomingDocs}
        departments={departments}
        staff={staff}
        currentStaff={currentStaff}
        onClose={() => {
          setFormOpen(false);
          setEditingDoc(null);
        }}
        onSave={handleSaveIncomingDoc}
      />

      <IncomingDetailModal
        doc={selectedDoc}
        assignments={documentAssignments}
        comments={documentComments}
        trackingLogs={documentTracking}
        departments={departments}
        staff={staff}
        currentStaff={currentStaff}
        canManageRegistry={canManageRegistry}
        canApproveTier1={canApproveTier1}
        canApproveTier2={canApproveTier2}
        onClose={() => setSelectedDocId(null)}
        onEditDoc={(d) => {
          setEditingDoc(d);
          setFormOpen(true);
        }}
        onUpdateDoc={handleUpdateFromDetail}
        onSaveAssignment={handleSaveAssignment}
        onSaveComment={handleSaveComment}
        onPushNotification={pushNotification}
        onPrintPreview={openPrintPreview}
        onCreateOutgoingReply={(d) => {
          setSelectedDocId(null);
          onCreateOutgoingReply(d);
        }}
      />

      <IncomingQrScanModal
        open={qrScanOpen}
        docs={incomingDocs}
        onClose={() => setQrScanOpen(false)}
        onSelectDoc={(doc) => {
          setSelectedDocId(doc.id);
          setActiveTab('registry');
        }}
      />
    </div>
  );
};
