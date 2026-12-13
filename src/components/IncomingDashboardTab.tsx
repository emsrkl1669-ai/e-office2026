import React, { useMemo } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  FileInput,
  Hourglass,
  ArrowRight,
  BarChart3,
} from 'lucide-react';
import {
  getDaysRemainingText,
  getIncomingDueState,
  normalizeIncomingStatus,
  PRIORITY_STYLE_MAP,
  STATUS_STYLE_MAP,
} from '../data/incomingDocData';
import { RegistryDocument } from '../types/eoffice';
import { formatThaiDate } from '../utils/leaveCalculator';

interface IncomingDashboardTabProps {
  docs: RegistryDocument[];
  onQuickFilter: (preset: 'all' | 'pending' | 'due_soon' | 'overdue' | 'closed') => void;
  onOpenDoc: (doc: RegistryDocument) => void;
}

const THAI_MONTH_SHORT = [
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

export const IncomingDashboardTab: React.FC<IncomingDashboardTabProps> = ({
  docs,
  onQuickFilter,
  onOpenDoc,
}) => {
  const todayIso = new Date().toISOString().slice(0, 10);

  const stats = useMemo(() => {
    let pending = 0;
    let dueSoon = 0;
    let overdue = 0;
    let closed = 0;

    for (const d of docs) {
      const status = normalizeIncomingStatus(d);
      const dueState = getIncomingDueState(d, todayIso);
      if (status === 'ปิดงานแล้ว') {
        closed += 1;
      } else {
        pending += 1;
        if (dueState === 'overdue') overdue += 1;
        else if (dueState === 'due_soon') dueSoon += 1;
      }
    }

    return { total: docs.length, pending, dueSoon, overdue, closed };
  }, [docs, todayIso]);

  const monthlySeries = useMemo(() => {
    const now = new Date();
    const buckets: { key: string; label: string; total: number; closed: number }[] = [];
    for (let i = 5; i >= 0; i--) {
      const dt = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const key = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
      const label = `${THAI_MONTH_SHORT[dt.getMonth()]} ${String((dt.getFullYear() + 543) % 100)}`;
      buckets.push({ key, label, total: 0, closed: 0 });
    }
    const map = new Map(buckets.map((b) => [b.key, b]));
    for (const d of docs) {
      const ym = (d.docDate || '').slice(0, 7);
      const b = map.get(ym);
      if (b) {
        b.total += 1;
        if (normalizeIncomingStatus(d) === 'ปิดงานแล้ว') {
          b.closed += 1;
        }
      }
    }
    return buckets;
  }, [docs]);

  const maxMonthly = Math.max(1, ...monthlySeries.map((m) => m.total));

  const channelBreakdown = useMemo(() => {
    const counts = new Map<string, number>();
    for (const d of docs) {
      const ch = d.receiveChannel || 'หนังสือราชการ';
      counts.set(ch, (counts.get(ch) || 0) + 1);
    }
    return Array.from(counts.entries()).sort((a, b) => b[1] - a[1]);
  }, [docs]);

  const urgentAndOverdue = useMemo(() => {
    return [...docs]
      .filter((d) => normalizeIncomingStatus(d) !== 'ปิดงานแล้ว')
      .sort((a, b) => {
        const stateWeight = (doc: RegistryDocument) => {
          const st = getIncomingDueState(doc, todayIso);
          if (st === 'overdue') return 0;
          if (st === 'due_soon') return 1;
          if (doc.priority === 'ด่วนที่สุด') return 2;
          if (doc.priority === 'ด่วนมาก') return 3;
          if (doc.priority === 'ด่วน') return 4;
          return 5;
        };
        const diff = stateWeight(a) - stateWeight(b);
        if (diff !== 0) return diff;
        return (b.docDate || '').localeCompare(a.docDate || '');
      })
      .slice(0, 6);
  }, [docs, todayIso]);

  return (
    <div className="space-y-6">
      {/* KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <button
          type="button"
          onClick={() => onQuickFilter('all')}
          className="text-left bg-white border border-slate-200 rounded-xl p-4 hover:border-slate-300 transition-colors"
        >
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>หนังสือรับทั้งหมด</span>
            <FileInput className="w-4 h-4 text-[#0F2744]" />
          </div>
          <div className="font-display text-2xl font-bold text-slate-900 tabular-nums mt-2">
            {stats.total}
          </div>
          <p className="text-xs text-slate-500 mt-1">คลิกเพื่อดูทะเบียนทั้งหมด</p>
        </button>

        <button
          type="button"
          onClick={() => onQuickFilter('pending')}
          className="text-left bg-white border border-slate-200 rounded-xl p-4 hover:border-slate-300 transition-colors"
        >
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>หนังสือรอดำเนินการ</span>
            <Hourglass className="w-4 h-4 text-blue-700" />
          </div>
          <div className="font-display text-2xl font-bold text-blue-900 tabular-nums mt-2">
            {stats.pending}
          </div>
          <p className="text-xs text-slate-500 mt-1">ยังไม่ปิดงาน / รอสั่งการ</p>
        </button>

        <button
          type="button"
          onClick={() => onQuickFilter('due_soon')}
          className="text-left bg-white border border-slate-200 rounded-xl p-4 hover:border-slate-300 transition-colors"
        >
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>ใกล้ครบกำหนด</span>
            <Clock className="w-4 h-4 text-amber-600" />
          </div>
          <div className="font-display text-2xl font-bold text-amber-700 tabular-nums mt-2">
            {stats.dueSoon}
          </div>
          <p className="text-xs text-slate-500 mt-1">ครบกำหนดภายใน 3 วัน</p>
        </button>

        <button
          type="button"
          onClick={() => onQuickFilter('overdue')}
          className="text-left bg-white border border-slate-200 rounded-xl p-4 hover:border-slate-300 transition-colors"
        >
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>หนังสือเกินกำหนด</span>
            <AlertTriangle className="w-4 h-4 text-red-700" />
          </div>
          <div className="font-display text-2xl font-bold text-red-700 tabular-nums mt-2">
            {stats.overdue}
          </div>
          <p className="text-xs text-slate-500 mt-1">เลยกำหนดเวลาแล้วเสร็จ</p>
        </button>

        <button
          type="button"
          onClick={() => onQuickFilter('closed')}
          className="text-left bg-white border border-slate-200 rounded-xl p-4 hover:border-slate-300 transition-colors"
        >
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>ดำเนินการเสร็จแล้ว</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-700" />
          </div>
          <div className="font-display text-2xl font-bold text-emerald-700 tabular-nums mt-2">
            {stats.closed}
          </div>
          <p className="text-xs text-slate-500 mt-1">ปิดงานเรียบร้อยแล้ว</p>
        </button>
      </div>

      {/* Charts & Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Monthly Statistics */}
        <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between gap-2 pb-4 border-b border-slate-100">
            <div>
              <h3 className="font-display text-sm font-semibold text-slate-900">
                สถิติหนังสือรับรายเดือน (6 เดือนล่าสุด)
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                เปรียบเทียบยอดหนังสือรับเข้ากับรายการที่ปิดงานแล้ว
              </p>
            </div>
            <BarChart3 className="w-4 h-4 text-slate-400" />
          </div>

          <div className="mt-5 grid grid-cols-6 gap-3 items-end h-44">
            {monthlySeries.map((m) => {
              const totalHeightPct = Math.round((m.total / maxMonthly) * 100);
              const closedHeightPct =
                m.total > 0 ? Math.round((m.closed / maxMonthly) * 100) : 0;
              return (
                <div key={m.key} className="flex flex-col items-center gap-1.5 h-full justify-end">
                  <div className="text-[11px] font-mono font-semibold text-slate-700 tabular-nums">
                    {m.total}
                  </div>
                  <div className="w-full max-w-[44px] h-28 bg-slate-100 rounded-t-md flex items-end justify-center gap-0.5 p-1">
                    <div
                      className="w-1/2 bg-[#0F2744] rounded-t-xs transition-all"
                      style={{ height: `${Math.max(m.total > 0 ? 10 : 0, totalHeightPct)}%` }}
                      title={`รับเข้า ${m.total} เรื่อง`}
                    />
                    <div
                      className="w-1/2 bg-emerald-600 rounded-t-xs transition-all"
                      style={{ height: `${Math.max(m.closed > 0 ? 10 : 0, closedHeightPct)}%` }}
                      title={`ปิดงาน ${m.closed} เรื่อง`}
                    />
                  </div>
                  <div className="text-[11px] text-slate-600 tabular-nums whitespace-nowrap">
                    {m.label}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="mt-4 pt-3 border-t border-slate-100 flex items-center gap-5 text-xs text-slate-600">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 bg-[#0F2744] rounded-xs inline-block" />
              หนังสือรับเข้า
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 bg-emerald-600 rounded-xs inline-block" />
              ปิดงานแล้ว
            </span>
          </div>
        </div>

        {/* Channel Breakdown */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col">
          <div className="pb-4 border-b border-slate-100">
            <h3 className="font-display text-sm font-semibold text-slate-900">
              สัดส่วนตามช่องทางรับหนังสือ
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              แยกตามช่องทางกระดาษและอิเล็กทรอนิกส์
            </p>
          </div>
          <div className="mt-4 space-y-3 flex-1">
            {channelBreakdown.length === 0 ? (
              <p className="text-xs text-slate-500 py-8 text-center">ยังไม่มีข้อมูลหนังสือรับ</p>
            ) : (
              channelBreakdown.map(([ch, count]) => {
                const pct = docs.length > 0 ? Math.round((count / docs.length) * 100) : 0;
                return (
                  <div key={ch} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-700 font-medium truncate">{ch}</span>
                      <span className="font-mono text-slate-600 tabular-nums shrink-0">
                        {count} ({pct}%)
                      </span>
                    </div>
                    <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-[#0F2744] rounded-full"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>

      {/* Urgent & Pending Work Queue */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-sm font-semibold text-slate-900">
              คิวหนังสือด่วนและงานรอดำเนินการ / ใกล้ครบกำหนด
            </h3>
            <p className="text-xs text-slate-500">
              เรียงลำดับตามความเร่งด่วนและกำหนดเวลาแล้วเสร็จอัตโนมัติ
            </p>
          </div>
          <button
            type="button"
            onClick={() => onQuickFilter('pending')}
            className="inline-flex items-center gap-1 text-xs font-medium text-blue-900 hover:underline whitespace-nowrap shrink-0"
          >
            ดูงานค้างทั้งหมด
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="divide-y divide-slate-100">
          {urgentAndOverdue.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              ไม่มีหนังสือรับค้างดำเนินการในขณะนี้
            </div>
          ) : (
            urgentAndOverdue.map((doc) => {
              const priority = doc.priority || 'ปกติ';
              const pStyle = PRIORITY_STYLE_MAP[priority];
              const status = normalizeIncomingStatus(doc);
              const sStyle = STATUS_STYLE_MAP[status];
              const dueState = getIncomingDueState(doc, todayIso);
              const dueLabel = getDaysRemainingText(doc, todayIso);

              return (
                <button
                  key={doc.id}
                  type="button"
                  onClick={() => onOpenDoc(doc)}
                  className="w-full text-left px-5 py-3.5 hover:bg-slate-50 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                      <span className="font-mono font-semibold text-[#0F2744] tabular-nums">
                        {doc.docNumber}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">{formatThaiDate(doc.docDate)}</span>
                      <span aria-hidden="true">·</span>
                      <span className={`font-medium ${pStyle.text}`}>{priority}</span>
                      {doc.assignedDept && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-slate-700">{doc.assignedDept}</span>
                        </>
                      )}
                    </div>
                    <p className="text-sm font-medium text-slate-900 truncate">{doc.subject}</p>
                    <p className="text-xs text-slate-500 truncate">
                      จาก: {doc.fromOrg}
                      {doc.assignedToName ? ` · ผู้รับผิดชอบ: ${doc.assignedToName}` : ''}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <span
                      className={`text-xs font-medium tabular-nums ${
                        dueState === 'overdue'
                          ? 'text-red-700'
                          : dueState === 'due_soon'
                            ? 'text-amber-700'
                            : 'text-slate-500'
                      }`}
                    >
                      {dueLabel}
                    </span>
                    <span
                      className={`px-2 py-1 text-xs font-medium rounded border ${sStyle.bg} ${sStyle.text} ${sStyle.border} whitespace-nowrap`}
                    >
                      {status}
                    </span>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
