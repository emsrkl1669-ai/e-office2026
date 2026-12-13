import React, { useEffect, useState } from 'react';
import { Camera, Package, Trash2, X } from 'lucide-react';
import {
  compressKitchenImageFile,
  KITCHEN_CATEGORIES,
  KITCHEN_CATEGORY_CATALOG,
  KITCHEN_OPERATIONAL_STATUSES,
  normalizeKitchenStatus,
} from '../data/kitchenEquipmentData';
import { ORG_ID } from '../data/seedData';
import {
  InventoryItem,
  KitchenEquipmentCategory,
  KitchenOperationalStatus,
  MedicalAcquisitionMethod,
  StaffMember,
} from '../types/eoffice';

interface KitchenAssetModalProps {
  open: boolean;
  editingItem: InventoryItem | null;
  existingCount: number;
  staff: StaffMember[];
  currentUserId: string;
  onClose: () => void;
  onSave: (item: InventoryItem, isNew: boolean) => Promise<void>;
}

export const KitchenAssetModal: React.FC<KitchenAssetModalProps> = ({
  open,
  editingItem,
  existingCount,
  staff,
  currentUserId,
  onClose,
  onSave,
}) => {
  const [code, setCode] = useState('');
  const [registryNumber, setRegistryNumber] = useState('');
  const [name, setName] = useState('');
  const [category, setCategory] = useState<KitchenEquipmentCategory>('เครื่องครัวไฟฟ้า');
  const [subType, setSubType] = useState('เตาแก๊ส');
  const [brand, setBrand] = useState('');
  const [model, setModel] = useState('');
  const [serialNumber, setSerialNumber] = useState('');
  const [imageDataUrl, setImageDataUrl] = useState('');
  const [receivedDate, setReceivedDate] = useState('');
  const [acquisitionMethod, setAcquisitionMethod] = useState<MedicalAcquisitionMethod>('จัดซื้อ');
  const [vendorOrDonor, setVendorOrDonor] = useState('');
  const [costPrice, setCostPrice] = useState<number>(0);
  const [usefulLifeYears, setUsefulLifeYears] = useState<number>(5);
  const [unit, setUnit] = useState('ชุด');
  const [totalStock, setTotalStock] = useState<number>(1);
  const [availableStock, setAvailableStock] = useState<number>(1);
  const [operationalStatus, setOperationalStatus] =
    useState<KitchenOperationalStatus>('พร้อมใช้งาน');
  const [location, setLocation] = useState('โรงครัวกลาง มูลนิธิร่วมกุศลฯ');
  const [custodianName, setCustodianName] = useState('');
  const [notes, setNotes] = useState('');
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setError('');
    if (editingItem) {
      const cat = KITCHEN_CATEGORIES.includes(editingItem.category as KitchenEquipmentCategory)
        ? (editingItem.category as KitchenEquipmentCategory)
        : 'เครื่องครัวไฟฟ้า';
      setCode(editingItem.code);
      setRegistryNumber(editingItem.registryNumber || '');
      setName(editingItem.name);
      setCategory(cat);
      setSubType(editingItem.subType || KITCHEN_CATEGORY_CATALOG[cat][0]);
      setBrand(editingItem.brand || '');
      setModel(editingItem.model || '');
      setSerialNumber(editingItem.serialNumber || '');
      setImageDataUrl(editingItem.imageDataUrl || '');
      setReceivedDate(editingItem.receivedDate || new Date().toISOString().slice(0, 10));
      setAcquisitionMethod(editingItem.acquisitionMethod || 'จัดซื้อ');
      setVendorOrDonor(editingItem.vendorOrDonor || '');
      setCostPrice(Number(editingItem.costPrice || 0));
      setUsefulLifeYears(Number(editingItem.usefulLifeYears || 5));
      setUnit(editingItem.unit || 'ชุด');
      setTotalStock(Number(editingItem.totalStock || 1));
      setAvailableStock(Number(editingItem.availableStock ?? editingItem.totalStock ?? 1));
      setOperationalStatus(normalizeKitchenStatus(editingItem));
      setLocation(editingItem.location || 'โรงครัวกลาง มูลนิธิร่วมกุศลฯ');
      setCustodianName(editingItem.custodianName || '');
      setNotes(editingItem.notes || '');
    } else {
      const seq = String(existingCount + 1).padStart(3, '0');
      const beYear = String(new Date().getFullYear() + 543).slice(-2);
      setCode(`RK-KIT-${seq}`);
      setRegistryNumber(`คร.ครัว-${beYear}/${seq}`);
      setName('');
      setCategory('เครื่องครัวไฟฟ้า');
      setSubType(KITCHEN_CATEGORY_CATALOG['เครื่องครัวไฟฟ้า'][0]);
      setBrand('');
      setModel('');
      setSerialNumber('');
      setImageDataUrl('');
      setReceivedDate(new Date().toISOString().slice(0, 10));
      setAcquisitionMethod('จัดซื้อ');
      setVendorOrDonor('');
      setCostPrice(0);
      setUsefulLifeYears(5);
      setUnit('ชุด');
      setTotalStock(1);
      setAvailableStock(1);
      setOperationalStatus('พร้อมใช้งาน');
      setLocation('โรงครัวกลาง มูลนิธิร่วมกุศลฯ');
      setCustodianName('');
      setNotes('');
    }
  }, [open, editingItem, existingCount]);

  if (!open) return null;

  const subTypeOptions = KITCHEN_CATEGORY_CATALOG[category] || ['อื่นๆ'];

  const handleCategoryChange = (nextCat: KitchenEquipmentCategory) => {
    setCategory(nextCat);
    const list = KITCHEN_CATEGORY_CATALOG[nextCat] || ['อื่นๆ'];
    if (!list.includes(subType)) {
      setSubType(list[0]);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setError('');
    try {
      const compressed = await compressKitchenImageFile(file, 720, 0.68);
      if (compressed.length > 340000) {
        const smaller = await compressKitchenImageFile(file, 520, 0.55);
        setImageDataUrl(smaller);
      } else {
        setImageDataUrl(compressed);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ไม่สามารถอัปโหลดรูปภาพได้');
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!code.trim() || !name.trim()) {
      setError('กรุณาระบุรหัสอุปกรณ์และชื่ออุปกรณ์');
      return;
    }
    const safeTotal = Math.max(0, Number(totalStock) || 0);
    const safeAvail = Math.min(safeTotal, Math.max(0, Number(availableStock) || 0));

    setSaving(true);
    try {
      const record: InventoryItem = {
        id: editingItem?.id || `kit_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        orgId: ORG_ID,
        code: code.trim(),
        registryNumber: registryNumber.trim() || undefined,
        name: name.trim(),
        category,
        subType: subType.trim() || undefined,
        brand: brand.trim() || undefined,
        model: model.trim() || undefined,
        serialNumber: serialNumber.trim() || undefined,
        imageDataUrl: imageDataUrl || undefined,
        unit: unit.trim() || 'ชุด',
        totalStock: safeTotal,
        availableStock: editingItem ? safeAvail : safeTotal,
        condition: operationalStatus,
        operationalStatus,
        location: location.trim() || undefined,
        receivedDate: receivedDate || undefined,
        acquisitionMethod,
        vendorOrDonor: vendorOrDonor.trim() || undefined,
        costPrice: Math.max(0, Number(costPrice) || 0),
        usefulLifeYears: Math.max(0, Number(usefulLifeYears) || 0),
        custodianName: custodianName.trim() || undefined,
        notes: notes.trim() || undefined,
        createdBy: editingItem?.createdBy || currentUserId,
        createdAt: editingItem?.createdAt,
      };
      await onSave(record, !editingItem);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'เกิดข้อผิดพลาดในการบันทึกข้อมูล');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/55 flex items-center justify-center p-3 sm:p-4">
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-3xl max-h-[92vh] flex flex-col overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
          <div className="flex items-center gap-2">
            <Package className="w-5 h-5 text-[#0F2744]" />
            <h3 className="font-display text-base font-semibold text-slate-900">
              {editingItem ? 'แก้ไขทะเบียนอุปกรณ์ครัว' : 'ขึ้นทะเบียนอุปกรณ์ครัว / โรงทานใหม่'}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 space-y-5 text-sm">
          {error && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700">
              {error}
            </div>
          )}

          {/* Photo + Key Identifiers */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
            <div className="md:col-span-4 border border-slate-200 rounded-xl p-3 bg-slate-50 flex flex-col items-center justify-between gap-2">
              {imageDataUrl ? (
                <img
                  src={imageDataUrl}
                  alt="ภาพอุปกรณ์"
                  className="w-full h-36 object-contain rounded-lg bg-white border border-slate-200"
                />
              ) : (
                <div className="w-full h-36 rounded-lg bg-white border border-dashed border-slate-300 flex flex-col items-center justify-center text-xs text-slate-400 gap-1">
                  <Camera className="w-6 h-6" />
                  <span>รูปภาพอุปกรณ์ครัว</span>
                </div>
              )}
              <div className="flex items-center gap-2 w-full">
                <label className="flex-1 text-center px-2.5 py-1.5 text-xs font-medium text-[#0F2744] bg-white border border-slate-300 rounded-lg hover:bg-slate-100 cursor-pointer">
                  {uploading ? 'กำลังย่อภาพ...' : 'อัปโหลดรูปภาพ'}
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleFileUpload}
                    className="hidden"
                  />
                </label>
                {imageDataUrl && (
                  <button
                    type="button"
                    onClick={() => setImageDataUrl('')}
                    className="p-1.5 text-red-600 bg-white border border-slate-300 rounded-lg hover:bg-red-50"
                    title="ลบรูป"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            <div className="md:col-span-8 grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  รหัสอุปกรณ์ <span className="text-red-600">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  className="w-full h-9 px-3 border border-slate-300 rounded-lg font-mono text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">เลขทะเบียน</label>
                <input
                  type="text"
                  value={registryNumber}
                  onChange={(e) => setRegistryNumber(e.target.value)}
                  placeholder="เช่น คร.ครัว-69/001"
                  className="w-full h-9 px-3 border border-slate-300 rounded-lg font-mono text-xs"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  ชื่ออุปกรณ์ <span className="text-red-600">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="เช่น เตาแก๊สหัวคู่แรงดันสูง, หม้อหุงข้าวไฟฟ้า 10 ลิตร"
                  className="w-full h-9 px-3 border border-slate-300 rounded-lg text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">หมวดอุปกรณ์</label>
                <select
                  value={category}
                  onChange={(e) => handleCategoryChange(e.target.value as KitchenEquipmentCategory)}
                  className="w-full h-9 px-2.5 border border-slate-300 rounded-lg text-xs"
                >
                  {KITCHEN_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">ประเภทอุปกรณ์</label>
                <select
                  value={subType}
                  onChange={(e) => setSubType(e.target.value)}
                  className="w-full h-9 px-2.5 border border-slate-300 rounded-lg text-xs"
                >
                  {subTypeOptions.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* Technical & Procurement Details */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 border-t border-slate-200 pt-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">ยี่ห้อ</label>
              <input
                type="text"
                value={brand}
                onChange={(e) => setBrand(e.target.value)}
                className="w-full h-9 px-3 border border-slate-300 rounded-lg text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">รุ่น</label>
              <input
                type="text"
                value={model}
                onChange={(e) => setModel(e.target.value)}
                className="w-full h-9 px-3 border border-slate-300 rounded-lg text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                หมายเลขเครื่อง (S/N)
              </label>
              <input
                type="text"
                value={serialNumber}
                onChange={(e) => setSerialNumber(e.target.value)}
                className="w-full h-9 px-3 border border-slate-300 rounded-lg font-mono text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">วันที่ได้รับ</label>
              <input
                type="date"
                value={receivedDate}
                onChange={(e) => setReceivedDate(e.target.value)}
                className="w-full h-9 px-3 border border-slate-300 rounded-lg text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">วิธีการได้มา</label>
              <select
                value={acquisitionMethod}
                onChange={(e) => setAcquisitionMethod(e.target.value as MedicalAcquisitionMethod)}
                className="w-full h-9 px-2.5 border border-slate-300 rounded-lg text-xs"
              >
                <option value="จัดซื้อ">จัดซื้อ</option>
                <option value="รับบริจาค">รับบริจาค</option>
                <option value="โอนย้าย">โอนย้าย</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                แหล่งที่มา (ร้านค้า / ผู้บริจาค)
              </label>
              <input
                type="text"
                value={vendorOrDonor}
                onChange={(e) => setVendorOrDonor(e.target.value)}
                className="w-full h-9 px-3 border border-slate-300 rounded-lg text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                มูลค่าต่อหน่วย (บาท)
              </label>
              <input
                type="number"
                min={0}
                value={costPrice}
                onChange={(e) => setCostPrice(Number(e.target.value))}
                className="w-full h-9 px-3 border border-slate-300 rounded-lg font-mono text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                อายุการใช้งาน (ปี)
              </label>
              <input
                type="number"
                min={0}
                max={100}
                value={usefulLifeYears}
                onChange={(e) => setUsefulLifeYears(Number(e.target.value))}
                className="w-full h-9 px-3 border border-slate-300 rounded-lg font-mono text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">สถานะอุปกรณ์</label>
              <select
                value={operationalStatus}
                onChange={(e) => setOperationalStatus(e.target.value as KitchenOperationalStatus)}
                className="w-full h-9 px-2.5 border border-slate-300 rounded-lg text-xs font-medium"
              >
                {KITCHEN_OPERATIONAL_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Stock & Custodian */}
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 border-t border-slate-200 pt-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">จำนวนทั้งหมด</label>
              <input
                type="number"
                min={0}
                value={totalStock}
                onChange={(e) => {
                  const val = Math.max(0, Number(e.target.value) || 0);
                  setTotalStock(val);
                  if (!editingItem) setAvailableStock(val);
                }}
                className="w-full h-9 px-3 border border-slate-300 rounded-lg font-mono text-xs"
              />
            </div>
            {editingItem && (
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">คงเหลือพร้อมยืม</label>
                <input
                  type="number"
                  min={0}
                  max={totalStock}
                  value={availableStock}
                  onChange={(e) => setAvailableStock(Number(e.target.value))}
                  className="w-full h-9 px-3 border border-slate-300 rounded-lg font-mono text-xs"
                />
              </div>
            )}
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">หน่วยนับ</label>
              <input
                type="text"
                value={unit}
                onChange={(e) => setUnit(e.target.value)}
                placeholder="ชุด / เครื่อง / ใบ"
                className="w-full h-9 px-3 border border-slate-300 rounded-lg text-xs"
              />
            </div>
            <div className={editingItem ? 'sm:col-span-1' : 'sm:col-span-2'}>
              <label className="block text-xs font-medium text-slate-700 mb-1">สถานที่จัดเก็บ</label>
              <input
                type="text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                className="w-full h-9 px-3 border border-slate-300 rounded-lg text-xs"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">
                ผู้รับผิดชอบดูแล
              </label>
              <input
                type="text"
                list="kitchen-custodians"
                value={custodianName}
                onChange={(e) => setCustodianName(e.target.value)}
                placeholder="ระบุชื่อผู้ดูแลอุปกรณ์"
                className="w-full h-9 px-3 border border-slate-300 rounded-lg text-xs"
              />
              <datalist id="kitchen-custodians">
                {staff
                  .filter((s) => s.status === 'Active')
                  .map((s) => (
                    <option key={s.id} value={s.fullName} />
                  ))}
              </datalist>
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">หมายเหตุ</label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full h-9 px-3 border border-slate-300 rounded-lg text-xs"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
            >
              ยกเลิก
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 text-xs font-medium text-white bg-[#0F2744] rounded-lg hover:bg-[#16365C] disabled:opacity-50"
            >
              {saving ? 'กำลังบันทึก...' : 'บันทึกทะเบียนอุปกรณ์'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
