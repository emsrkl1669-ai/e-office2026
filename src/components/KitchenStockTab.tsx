import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownCircle,
  ArrowUpCircle,
  Box,
  Edit3,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { KITCHEN_STOCK_SUBTYPES } from '../data/kitchenEquipmentData';
import { ORG_ID } from '../data/seedData';
import {
  KitchenStockGroup,
  KitchenStockItem,
  KitchenStockTransaction,
  StaffMember,
} from '../types/eoffice';
import { formatThaiDate } from '../utils/leaveCalculator';

interface KitchenStockTabProps {
  stockItems: KitchenStockItem[];
  stockTxns: KitchenStockTransaction[];
  currentStaff: StaffMember | null;
  canEdit: boolean;
  onSaveStockItem: (item: KitchenStockItem, isNew: boolean) => Promise<void>;
  onRecordStockTxn: (
    updatedItem: KitchenStockItem,
    txn: KitchenStockTransaction
  ) => Promise<void>;
  onDeleteStockItem: (id: string) => Promise<void>;
}

export const KitchenStockTab: React.FC<KitchenStockTabProps> = ({
  stockItems,
  stockTxns,
  currentStaff,
  canEdit,
  onSaveStockItem,
  onRecordStockTxn,
  onDeleteStockItem,
}) => {
  const [viewMode, setViewMode] = useState<'catalog' | 'ledger'>('catalog');
  const [groupFilter, setGroupFilter] = useState<'all' | KitchenStockGroup>('all');
  const [searchTerm, setSearchTerm] = useState('');

  // Create / Edit Stock Item Modal
  const [itemModalOpen, setItemModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<KitchenStockItem | null>(null);
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [stockGroup, setStockGroup] = useState<KitchenStockGroup>('ภาชนะ');
  const [subType, setSubType] = useState('จาน');
  const [unit, setUnit] = useState('ใบ');
  const [currentStock, setCurrentStock] = useState(0);
  const [minStock, setMinStock] = useState(10);
  const [unitCost, setUnitCost] = useState(0);
  const [storageLocation, setStorageLocation] = useState('ตู้เก็บภาชนะโรงทาน');
  const [itemError, setItemError] = useState('');
  const [savingItem, setSavingItem] = useState(false);

  // Receive In / Issue Out Modal
  const [txnModalTarget, setTxnModalTarget] = useState<{
    item: KitchenStockItem;
    txnType: 'in' | 'out';
  } | null>(null);
  const [txnQty, setTxnQty] = useState(1);
  const [txnDate, setTxnDate] = useState('');
  const [txnActor, setTxnActor] = useState('');
  const [txnDept, setTxnDept] = useState('');
  const [txnPurpose, setTxnPurpose] = useState('');
  const [txnRefDoc, setTxnRefDoc] = useState('');
  const [txnError, setTxnError] = useState('');
  const [savingTxn, setSavingTxn] = useState(false);

  const openCreateItem = () => {
    setEditingItem(null);
    setCode(`KS-${String(stockItems.length + 101).padStart(3, '0')}`);
    setName('');
    setStockGroup('ภาชนะ');
    setSubType(KITCHEN_STOCK_SUBTYPES['ภาชนะ'][0]);
    setUnit('ใบ');
    setCurrentStock(0);
    setMinStock(20);
    setUnitCost(0);
    setStorageLocation('ตู้เก็บภาชนะโรงทาน');
    setItemError('');
    setItemModalOpen(true);
  };

  const openEditItem = (stk: KitchenStockItem) => {
    setEditingItem(stk);
    setCode(stk.code);
    setName(stk.name);
    setStockGroup(stk.stockGroup);
    setSubType(stk.subType);
    setUnit(stk.unit);
    setCurrentStock(stk.currentStock);
    setMinStock(stk.minStock);
    setUnitCost(Number(stk.unitCost || 0));
    setStorageLocation(stk.storageLocation || '');
    setItemError('');
    setItemModalOpen(true);
  };

  const handleSaveItem = async (e: React.FormEvent) => {
    e.preventDefault();
    setItemError('');
    if (!code.trim() || !name.trim()) {
      setItemError('กรุณาระบุรหัสและชื่อภาชนะ/วัสดุ');
      return;
    }
    setSavingItem(true);
    try {
      const safeCurrent = Math.max(0, Number(currentStock) || 0);
      const record: KitchenStockItem = {
        id: editingItem?.id || `kstk_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        orgId: ORG_ID,
        code: code.trim(),
        name: name.trim(),
        stockGroup,
        subType,
        unit: unit.trim() || 'ชิ้น',
        currentStock: safeCurrent,
        minStock: Math.max(0, Number(minStock) || 0),
        totalReceived: editingItem ? editingItem.totalReceived : safeCurrent,
        totalIssued: editingItem ? editingItem.totalIssued : 0,
        unitCost: Math.max(0, Number(unitCost) || 0),
        storageLocation: storageLocation.trim() || undefined,
        lastTxnDate: editingItem?.lastTxnDate || new Date().toISOString().slice(0, 10),
        createdBy: editingItem?.createdBy || currentStaff?.id || 'local',
        createdAt: editingItem?.createdAt,
      };
      await onSaveStockItem(record, !editingItem);
      setItemModalOpen(false);
    } catch (err) {
      setItemError(err instanceof Error ? err.message : 'ไม่สามารถบันทึกรายการวัสดุได้');
    } finally {
      setSavingItem(false);
    }
  };

  const openTxnModal = (item: KitchenStockItem, txnType: 'in' | 'out') => {
    setTxnModalTarget({ item, txnType });
    setTxnQty(1);
    setTxnDate(new Date().toISOString().slice(0, 10));
    setTxnActor(currentStaff?.fullName || '');
    setTxnDept(currentStaff?.department || 'ฝ่ายโรงทานและสวัสดิการ');
    setTxnPurpose(txnType === 'in' ? 'รับเข้าสต็อกเพิ่มเติม' : 'เบิกจ่ายสำหรับกิจกรรมโรงทาน');
    setTxnRefDoc('');
    setTxnError('');
  };

  const handleConfirmTxn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!txnModalTarget) return;
    setTxnError('');
    const { item, txnType } = txnModalTarget;
    const qty = Number(txnQty) || 0;
    if (qty <= 0) {
      setTxnError('กรุณาระบุจำนวนมากกว่า 0');
      return;
    }
    if (txnType === 'out' && qty > item.currentStock) {
      setTxnError(`จำนวนเบิก (${qty}) มากกว่ายอดคงเหลือปัจจุบัน (${item.currentStock} ${item.unit})`);
      return;
    }
    if (!txnActor.trim() || !txnPurpose.trim()) {
      setTxnError('กรุณาระบุชื่อผู้รับเข้า/ผู้เบิก และวัตถุประสงค์');
      return;
    }

    setSavingTxn(true);
    try {
      const nextBalance = txnType === 'in' ? item.currentStock + qty : item.currentStock - qty;
      const updatedItem: KitchenStockItem = {
        ...item,
        currentStock: nextBalance,
        totalReceived: txnType === 'in' ? item.totalReceived + qty : item.totalReceived,
        totalIssued: txnType === 'out' ? item.totalIssued + qty : item.totalIssued,
        lastTxnDate: txnDate || new Date().toISOString().slice(0, 10),
      };
      const txn: KitchenStockTransaction = {
        id: `ktxn_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        orgId: ORG_ID,
        stockId: item.id,
        stockCode: item.code,
        stockName: item.name,
        stockGroup: item.stockGroup,
        unit: item.unit,
        txnType,
        quantity: qty,
        balanceAfter: nextBalance,
        txnDate: txnDate || new Date().toISOString().slice(0, 10),
        actorName: txnActor.trim(),
        department: txnDept.trim() || undefined,
        purposeOrSource: txnPurpose.trim(),
        refDocNo: txnRefDoc.trim() || undefined,
        createdBy: currentStaff?.id || 'local',
      };
      await onRecordStockTxn(updatedItem, txn);
      setTxnModalTarget(null);
    } catch (err) {
      setTxnError(err instanceof Error ? err.message : 'ไม่สามารถบันทึกการเคลื่อนไหวสต็อกได้');
    } finally {
      setSavingTxn(false);
    }
  };

  const filteredStock = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return stockItems.filter((s) => {
      if (groupFilter !== 'all' && s.stockGroup !== groupFilter) return false;
      if (!q) return true;
      return (
        s.code.toLowerCase().includes(q) ||
        s.name.toLowerCase().includes(q) ||
        s.subType.toLowerCase().includes(q)
      );
    });
  }, [stockItems, groupFilter, searchTerm]);

  const filteredTxns = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return [...stockTxns]
      .sort((a, b) => (b.txnDate || '').localeCompare(a.txnDate || ''))
      .filter((t) => {
        if (groupFilter !== 'all' && t.stockGroup !== groupFilter) return false;
        if (!q) return true;
        return (
          t.stockCode.toLowerCase().includes(q) ||
          t.stockName.toLowerCase().includes(q) ||
          t.actorName.toLowerCase().includes(q) ||
          t.purposeOrSource.toLowerCase().includes(q)
        );
      });
  }, [stockTxns, groupFilter, searchTerm]);

  const lowStockCount = stockItems.filter((s) => s.currentStock <= s.minStock).length;

  return (
    <div className="space-y-4">
      {/* Low Stock Banner */}
      {lowStockCount > 0 && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 flex items-center gap-2.5 text-xs text-amber-900">
          <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
          <span>
            มีรายการภาชนะ/วัสดุสิ้นเปลือง <strong className="tabular-nums">{lowStockCount}</strong> รายการ ที่ยอดคงเหลือต่ำกว่าหรือเท่ากับเกณฑ์ขั้นต่ำ กรุณาสั่งจัดซื้อหรือเติมสต็อก
          </span>
        </div>
      )}

      {/* Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5">
            <button
              type="button"
              onClick={() => setViewMode('catalog')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md ${
                viewMode === 'catalog'
                  ? 'bg-white text-[#0F2744] shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              ยอดคงเหลือสต็อก ({stockItems.length})
            </button>
            <button
              type="button"
              onClick={() => setViewMode('ledger')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md ${
                viewMode === 'ledger'
                  ? 'bg-white text-[#0F2744] shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              ประวัติรับเข้า-เบิกจ่าย ({stockTxns.length})
            </button>
          </div>

          <div className="relative min-w-[200px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="ค้นหารหัส, ชื่อภาชนะ, วัสดุ..."
              className="w-full h-9 pl-9 pr-3 border border-slate-300 rounded-lg text-xs"
            />
          </div>

          <select
            value={groupFilter}
            onChange={(e) => setGroupFilter(e.target.value as 'all' | KitchenStockGroup)}
            className="h-9 px-2.5 border border-slate-300 rounded-lg text-xs"
          >
            <option value="all">ทุกกลุ่ม (ภาชนะ + วัสดุสิ้นเปลือง)</option>
            <option value="ภาชนะ">ภาชนะ (จาน, ชาม, แก้ว, ถาด, ช้อน, ส้อม)</option>
            <option value="วัสดุสิ้นเปลือง">วัสดุสิ้นเปลือง (น้ำยาล้างจาน, ถุงขยะ, แก๊ส)</option>
          </select>
        </div>

        <button
          type="button"
          onClick={openCreateItem}
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#0F2744] rounded-lg hover:bg-[#16365C] whitespace-nowrap shrink-0"
        >
          <Plus className="w-3.5 h-3.5" />
          เพิ่มรายการภาชนะ / วัสดุใหม่
        </button>
      </div>

      {/* Stock Catalog Table */}
      {viewMode === 'catalog' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          {filteredStock.length === 0 ? (
            <div className="p-10 text-center space-y-2">
              <Box className="w-8 h-8 text-slate-300 mx-auto" />
              <div className="text-sm font-medium text-slate-700">ยังไม่มีรายการสต็อกภาชนะ-วัสดุครัว</div>
              <p className="text-xs text-slate-500">
                สามารถเพิ่มจาน ชาม แก้วน้ำ น้ำยาล้างจาน ถุงขยะ หรือแก๊สหุงต้ม เพื่อควบคุมการรับเข้า-เบิกจ่าย
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <tr>
                    <th className="py-2.5 px-3 font-semibold">รหัส</th>
                    <th className="py-2.5 px-3 font-semibold">รายการภาชนะ / วัสดุ</th>
                    <th className="py-2.5 px-3 font-semibold">กลุ่ม / ประเภท</th>
                    <th className="py-2.5 px-3 font-semibold text-right">รับเข้าสะสม</th>
                    <th className="py-2.5 px-3 font-semibold text-right">เบิกจ่ายสะสม</th>
                    <th className="py-2.5 px-3 font-semibold text-right">คงเหลือ</th>
                    <th className="py-2.5 px-3 font-semibold text-right">ขั้นต่ำ</th>
                    <th className="py-2.5 px-3 font-semibold text-right">จัดการรับเข้า / เบิกจ่าย</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredStock.map((s) => {
                    const isLow = s.currentStock <= s.minStock;
                    return (
                      <tr key={s.id} className="hover:bg-slate-50">
                        <td className="py-2.5 px-3 font-mono font-semibold text-[#0F2744] whitespace-nowrap">
                          {s.code}
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="font-medium text-slate-900">{s.name}</div>
                          <div className="text-[11px] text-slate-500">{s.storageLocation || '-'}</div>
                        </td>
                        <td className="py-2.5 px-3 text-slate-700 whitespace-nowrap">
                          {s.stockGroup} · {s.subType}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-emerald-700">
                          +{s.totalReceived.toLocaleString('th-TH')}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-600">
                          -{s.totalIssued.toLocaleString('th-TH')}
                        </td>
                        <td
                          className={`py-2.5 px-3 text-right font-mono font-bold tabular-nums whitespace-nowrap ${
                            isLow ? 'text-red-700' : 'text-slate-900'
                          }`}
                        >
                          {s.currentStock.toLocaleString('th-TH')} {s.unit}
                          {isLow && <span className="ml-1 text-[10px] font-semibold">(ใกล้หมด)</span>}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-500">
                          {s.minStock} {s.unit}
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => openTxnModal(s, 'in')}
                              className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-md hover:bg-emerald-100 whitespace-nowrap"
                            >
                              <ArrowDownCircle className="w-3 h-3" />
                              รับเข้า
                            </button>
                            <button
                              type="button"
                              onClick={() => openTxnModal(s, 'out')}
                              disabled={s.currentStock <= 0}
                              className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-blue-800 bg-blue-50 border border-blue-200 rounded-md hover:bg-blue-100 disabled:opacity-40 whitespace-nowrap"
                            >
                              <ArrowUpCircle className="w-3 h-3" />
                              เบิกจ่าย
                            </button>
                            {canEdit && (
                              <button
                                type="button"
                                onClick={() => openEditItem(s)}
                                className="p-1 text-slate-600 hover:bg-slate-100 rounded"
                                title="แก้ไขรายการ"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                            )}
                            {canEdit && (
                              <button
                                type="button"
                                onClick={() => onDeleteStockItem(s.id)}
                                className="p-1 text-red-600 hover:bg-red-50 rounded"
                                title="ลบรายการ"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Transaction Ledger Table */}
      {viewMode === 'ledger' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          {filteredTxns.length === 0 ? (
            <div className="p-10 text-center text-xs text-slate-500">
              ยังไม่มีประวัติการรับเข้าหรือเบิกจ่ายภาชนะและวัสดุสิ้นเปลือง
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <tr>
                    <th className="py-2.5 px-3 font-semibold">วันที่</th>
                    <th className="py-2.5 px-3 font-semibold">ประเภท</th>
                    <th className="py-2.5 px-3 font-semibold">รหัส / รายการ</th>
                    <th className="py-2.5 px-3 font-semibold text-right">จำนวน</th>
                    <th className="py-2.5 px-3 font-semibold text-right">คงเหลือหลังทำรายการ</th>
                    <th className="py-2.5 px-3 font-semibold">ผู้ดำเนินการ / หน่วยงาน</th>
                    <th className="py-2.5 px-3 font-semibold">วัตถุประสงค์ / แหล่งที่มา</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredTxns.map((t) => (
                    <tr key={t.id} className="hover:bg-slate-50">
                      <td className="py-2.5 px-3 font-mono tabular-nums whitespace-nowrap">
                        {formatThaiDate(t.txnDate)}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <span
                          className={`font-semibold ${
                            t.txnType === 'in' ? 'text-emerald-700' : 'text-blue-700'
                          }`}
                        >
                          {t.txnType === 'in' ? 'รับเข้า (+)' : 'เบิกจ่าย (-)'}
                        </span>
                      </td>
                      <td className="py-2.5 px-3">
                        <span className="font-mono text-[#0F2744] mr-1.5">{t.stockCode}</span>
                        <span className="font-medium text-slate-900">{t.stockName}</span>
                      </td>
                      <td
                        className={`py-2.5 px-3 text-right font-mono font-semibold tabular-nums whitespace-nowrap ${
                          t.txnType === 'in' ? 'text-emerald-700' : 'text-blue-700'
                        }`}
                      >
                        {t.txnType === 'in' ? '+' : '-'}
                        {t.quantity.toLocaleString('th-TH')} {t.unit}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-900">
                        {t.balanceAfter.toLocaleString('th-TH')} {t.unit}
                      </td>
                      <td className="py-2.5 px-3 text-slate-700">
                        {t.actorName}
                        {t.department ? ` (${t.department})` : ''}
                      </td>
                      <td className="py-2.5 px-3 text-slate-600">
                        {t.purposeOrSource}
                        {t.refDocNo ? ` · อ้างอิง ${t.refDocNo}` : ''}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Create/Edit Stock Item Modal */}
      {itemModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/55 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-lg overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <h3 className="font-display text-base font-semibold text-slate-900">
                {editingItem ? 'แก้ไขรายการภาชนะ / วัสดุ' : 'เพิ่มรายการภาชนะ / วัสดุสิ้นเปลือง'}
              </h3>
              <button
                type="button"
                onClick={() => setItemModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveItem} className="p-5 space-y-3.5 text-xs">
              {itemError && (
                <div className="p-2.5 bg-red-50 border border-red-200 rounded-lg text-red-700">
                  {itemError}
                </div>
              )}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">รหัส *</label>
                  <input
                    type="text"
                    required
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    className="w-full h-9 px-3 border border-slate-300 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">กลุ่มรายการ</label>
                  <select
                    value={stockGroup}
                    onChange={(e) => {
                      const next = e.target.value as KitchenStockGroup;
                      setStockGroup(next);
                      setSubType(KITCHEN_STOCK_SUBTYPES[next][0]);
                    }}
                    className="w-full h-9 px-2.5 border border-slate-300 rounded-lg"
                  >
                    <option value="ภาชนะ">ภาชนะ</option>
                    <option value="วัสดุสิ้นเปลือง">วัสดุสิ้นเปลือง</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">ประเภท</label>
                  <select
                    value={subType}
                    onChange={(e) => setSubType(e.target.value)}
                    className="w-full h-9 px-2.5 border border-slate-300 rounded-lg"
                  >
                    {KITCHEN_STOCK_SUBTYPES[stockGroup].map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">หน่วยนับ *</label>
                  <input
                    type="text"
                    required
                    value={unit}
                    onChange={(e) => setUnit(e.target.value)}
                    placeholder="ใบ / คู่ / แกลลอน / ถัง"
                    className="w-full h-9 px-3 border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">ชื่อรายการ *</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="เช่น จานเมลามีน 9 นิ้ว, น้ำยาล้างจาน 3.6 ลิตร"
                  className="w-full h-9 px-3 border border-slate-300 rounded-lg"
                />
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">ยอดคงเหลือ</label>
                  <input
                    type="number"
                    min={0}
                    value={currentStock}
                    onChange={(e) => setCurrentStock(Number(e.target.value))}
                    className="w-full h-9 px-3 border border-slate-300 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">แจ้งเตือนขั้นต่ำ</label>
                  <input
                    type="number"
                    min={0}
                    value={minStock}
                    onChange={(e) => setMinStock(Number(e.target.value))}
                    className="w-full h-9 px-3 border border-slate-300 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">ราคา/หน่วย (฿)</label>
                  <input
                    type="number"
                    min={0}
                    value={unitCost}
                    onChange={(e) => setUnitCost(Number(e.target.value))}
                    className="w-full h-9 px-3 border border-slate-300 rounded-lg font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">จุดจัดเก็บ</label>
                <input
                  type="text"
                  value={storageLocation}
                  onChange={(e) => setStorageLocation(e.target.value)}
                  className="w-full h-9 px-3 border border-slate-300 rounded-lg"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setItemModalOpen(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  disabled={savingItem}
                  className="px-5 py-2 text-xs font-medium text-white bg-[#0F2744] rounded-lg hover:bg-[#16365C] disabled:opacity-50"
                >
                  {savingItem ? 'กำลังบันทึก...' : 'บันทึกรายการ'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Receive In / Issue Out Transaction Modal */}
      {txnModalTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/55 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <h3 className="font-display text-base font-semibold text-slate-900">
                {txnModalTarget.txnType === 'in'
                  ? 'บันทึกรับเข้าสต็อก (+)'
                  : 'บันทึกเบิกจ่ายออกจากสต็อก (-)'}
              </h3>
              <button
                type="button"
                onClick={() => setTxnModalTarget(null)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleConfirmTxn} className="p-5 space-y-3.5 text-xs">
              {txnError && (
                <div className="p-2.5 bg-red-50 border border-red-200 rounded-lg text-red-700">
                  {txnError}
                </div>
              )}

              <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
                <div className="font-mono font-bold text-[#0F2744]">{txnModalTarget.item.code}</div>
                <div className="font-semibold text-slate-900">{txnModalTarget.item.name}</div>
                <div className="text-slate-600 mt-0.5 tabular-nums">
                  ยอดคงเหลือปัจจุบัน:{' '}
                  <strong className="text-slate-900">
                    {txnModalTarget.item.currentStock} {txnModalTarget.item.unit}
                  </strong>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    จำนวน ({txnModalTarget.item.unit}) *
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={
                      txnModalTarget.txnType === 'out'
                        ? txnModalTarget.item.currentStock
                        : 1000000
                    }
                    required
                    value={txnQty}
                    onChange={(e) => setTxnQty(Number(e.target.value))}
                    className="w-full h-9 px-3 border border-slate-300 rounded-lg font-mono font-semibold"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">วันที่ทำรายการ</label>
                  <input
                    type="date"
                    required
                    value={txnDate}
                    onChange={(e) => setTxnDate(e.target.value)}
                    className="w-full h-9 px-3 border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    {txnModalTarget.txnType === 'in' ? 'ผู้รับเข้า / ตรวจรับ *' : 'ผู้เบิก *'}
                  </label>
                  <input
                    type="text"
                    required
                    value={txnActor}
                    onChange={(e) => setTxnActor(e.target.value)}
                    className="w-full h-9 px-3 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">หน่วยงาน</label>
                  <input
                    type="text"
                    value={txnDept}
                    onChange={(e) => setTxnDept(e.target.value)}
                    className="w-full h-9 px-3 border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  {txnModalTarget.txnType === 'in' ? 'แหล่งที่มา / ใบส่งของ *' : 'วัตถุประสงค์การเบิก *'}
                </label>
                <input
                  type="text"
                  required
                  value={txnPurpose}
                  onChange={(e) => setTxnPurpose(e.target.value)}
                  className="w-full h-9 px-3 border border-slate-300 rounded-lg"
                />
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">เลขที่เอกสารอ้างอิง (ถ้ามี)</label>
                <input
                  type="text"
                  value={txnRefDoc}
                  onChange={(e) => setTxnRefDoc(e.target.value)}
                  className="w-full h-9 px-3 border border-slate-300 rounded-lg font-mono"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setTxnModalTarget(null)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  disabled={savingTxn}
                  className={`px-5 py-2 text-xs font-medium text-white rounded-lg disabled:opacity-50 ${
                    txnModalTarget.txnType === 'in'
                      ? 'bg-emerald-700 hover:bg-emerald-800'
                      : 'bg-[#0F2744] hover:bg-[#16365C]'
                  }`}
                >
                  {savingTxn
                    ? 'กำลังบันทึก...'
                    : txnModalTarget.txnType === 'in'
                      ? 'ยืนยันรับเข้าสต็อก'
                      : 'ยืนยันเบิกจ่ายสต็อก'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
