import React, { useEffect, useState } from 'react';
import { Upload, X } from 'lucide-react';
import { ORG_ID } from '../data/seedData';
import {
  addDaysIso,
  MEDICAL_ACQUISITION_METHODS,
  MEDICAL_CATEGORY_CATALOG,
  MEDICAL_OPERATIONAL_STATUSES,
  resizeImageToDataUrl,
} from '../data/medicalEquipmentData';
import {
  InventoryItem,
  MedicalAcquisitionMethod,
  MedicalOperationalStatus,
  StaffMember,
  Vehicle,
} from '../types/eoffice';

interface MedicalAssetFormModalProps {
  open: boolean;
  editingItem: InventoryItem | null;
  existingItems: InventoryItem[];
  vehicles: Vehicle[];
  staff: StaffMember[];
  currentStaffName: string;
  currentUserId: string;
  onClose: () => void;
  onSave: (item: InventoryItem, isNew: boolean) => Promise<void>;
}

export const MedicalAssetFormModal: React.FC<MedicalAssetFormModalProps> = ({
  open,
  editingItem,
  existingItems,
  vehicles,
  staff,
  currentStaffName,
  currentUserId,
  onClose,
  onSave,
}) => {
  const [section, setSection] = useState<'basic' | 'acquisition' | 'usage'>('basic');
  const [saving, setSaving] = useState(false);
  const [uploadErr, setUploadErr] = useState('');

  // Basic info
  const [code, setCode] = useState('');
  const [registryNumber, setRegistryNumber] = useState('');
  const [name, setName] = useState('');
  const [category, setCategory] = useState(MEDICAL_CATEGORY_CATALOG[0].category);
  const [subType, setSubType] = useState(MEDICAL_CATEGORY_CATALOG[0].subTypes[0]);
  const [brand, setBrand] = useState('');
  const [model, setModel] = useState('');
  const [serialNumber, setSerialNumber] = useState('');
  const [imageDataUrl, setImageDataUrl] = useState('');
  const [unit, setUnit] = useState('เครื่อง');
  const [totalStock, setTotalStock] = useState(1);

  // Acquisition info
  const [receivedDate, setReceivedDate] = useState('');
  const [acquisitionMethod, setAcquisitionMethod] =
    useState<MedicalAcquisitionMethod>('จัดซื้อ');
  const [refDocNumber, setRefDocNumber] = useState('');
  const [costPrice, setCostPrice] = useState(0);
  const [vendorOrDonor, setVendorOrDonor] = useState('');

  // Usage, status & schedule dates
  const [responsibleDept, setResponsibleDept] = useState('ฝ่ายปฏิบัติการกู้ชีพ EMS');
  const [installLocation, setInstallLocation] = useState('');
  const [assignedVehicleId, setAssignedVehicleId] = useState('');
  const [assignedVehicleCallsign, setAssignedVehicleCallsign] = useState('');
  const [custodianName, setCustodianName] = useState('');
  const [operationalStatus, setOperationalStatus] =
    useState<MedicalOperationalStatus>('ใช้งานปกติ');
  const [pmCycleDays, setPmCycleDays] = useState(180);
  const [nextPmDate, setNextPmDate] = useState('');
  const [nextCalibrationDate, setNextCalibrationDate] = useState('');
  const [warrantyExpiryDate, setWarrantyExpiryDate] = useState('');
  const [licenseExpiryDate, setLicenseExpiryDate] = useState('');
  const [batteryReplacedDate, setBatteryReplacedDate] = useState('');
  const [batteryLifespanMonths, setBatteryLifespanMonths] = useState(24);
  const [usefulLifeYears, setUsefulLifeYears] = useState(7);
  const [notes, setNotes] = useState('');

  useEffect(() => {
    if (!open) return;
    setSection('basic');
    setUploadErr('');
    if (editingItem) {
      setCode(editingItem.code);
      setRegistryNumber(editingItem.registryNumber || '');
      setName(editingItem.name);
      setCategory(editingItem.category || MEDICAL_CATEGORY_CATALOG[0].category);
      setSubType(editingItem.subType || '');
      setBrand(editingItem.brand || '');
      setModel(editingItem.model || '');
      setSerialNumber(editingItem.serialNumber || '');
      setImageDataUrl(editingItem.imageDataUrl || '');
      setUnit(editingItem.unit || 'เครื่อง');
      setTotalStock(editingItem.totalStock || 1);

      setReceivedDate(editingItem.receivedDate || '');
      setAcquisitionMethod(editingItem.acquisitionMethod || 'จัดซื้อ');
      setRefDocNumber(editingItem.refDocNumber || '');
      setCostPrice(editingItem.costPrice || 0);
      setVendorOrDonor(editingItem.vendorOrDonor || '');

      setResponsibleDept(editingItem.responsibleDept || 'ฝ่ายปฏิบัติการกู้ชีพ EMS');
      setInstallLocation(editingItem.installLocation || editingItem.location || '');
      setAssignedVehicleId(editingItem.assignedVehicleId || '');
      setAssignedVehicleCallsign(editingItem.assignedVehicleCallsign || '');
      setCustodianName(editingItem.custodianName || '');
      const rawOp = editingItem.operationalStatus;
      setOperationalStatus(
        rawOp === 'ใช้งานปกติ' ||
          rawOp === 'ส่งซ่อม' ||
          rawOp === 'ชำรุด' ||
          rawOp === 'พักใช้งาน' ||
          rawOp === 'จำหน่ายออก'
          ? rawOp
          : 'ใช้งานปกติ'
      );
      setPmCycleDays(editingItem.pmCycleDays ?? 180);
      setNextPmDate(editingItem.nextPmDate || '');
      setNextCalibrationDate(editingItem.nextCalibrationDate || '');
      setWarrantyExpiryDate(editingItem.warrantyExpiryDate || '');
      setLicenseExpiryDate(editingItem.licenseExpiryDate || '');
      setBatteryReplacedDate(editingItem.batteryReplacedDate || '');
      setBatteryLifespanMonths(editingItem.batteryLifespanMonths ?? 24);
      setUsefulLifeYears(editingItem.usefulLifeYears ?? 7);
      setNotes(editingItem.notes || '');
    } else {
      const nextIndex = existingItems.length + 1;
      const defaultCat = MEDICAL_CATEGORY_CATALOG[1]; // เครื่องกระตุกหัวใจ default
      const todayIso = new Date().toISOString().slice(0, 10);
      setCode(`RK-MED-${String(nextIndex).padStart(3, '0')}`);
      setRegistryNumber(`ครภ.พ.69-${String(nextIndex).padStart(3, '0')}`);
      setName('');
      setCategory(defaultCat.category);
      setSubType(defaultCat.subTypes[0]);
      setBrand('');
      setModel('');
      setSerialNumber('');
      setImageDataUrl('');
      setUnit(defaultCat.defaultUnit);
      setTotalStock(1);

      setReceivedDate(todayIso);
      setAcquisitionMethod('จัดซื้อ');
      setRefDocNumber('');
      setCostPrice(0);
      setVendorOrDonor('');

      setResponsibleDept('ฝ่ายปฏิบัติการกู้ชีพ EMS');
      setInstallLocation('คลังอุปกรณ์การแพทย์ ศูนย์ปฏิบัติการมูลนิธิฯ');
      setAssignedVehicleId('');
      setAssignedVehicleCallsign('');
      setCustodianName(currentStaffName);
      setOperationalStatus('ใช้งานปกติ');
      setPmCycleDays(defaultCat.defaultPmDays);
      setNextPmDate(addDaysIso(todayIso, defaultCat.defaultPmDays));
      setNextCalibrationDate(addDaysIso(todayIso, 365));
      setWarrantyExpiryDate(addDaysIso(todayIso, 365));
      setLicenseExpiryDate('');
      setBatteryReplacedDate(todayIso);
      setBatteryLifespanMonths(defaultCat.defaultBatteryMonths);
      setUsefulLifeYears(defaultCat.defaultUsefulLifeYears);
      setNotes('');
    }
  }, [open, editingItem, existingItems.length, currentStaffName]);

  if (!open) return null;

  const selectedCategoryDef =
    MEDICAL_CATEGORY_CATALOG.find((c) => c.category === category) ||
    MEDICAL_CATEGORY_CATALOG[0];

  const handleCategoryChange = (nextCategory: string) => {
    setCategory(nextCategory);
    const def = MEDICAL_CATEGORY_CATALOG.find((c) => c.category === nextCategory);
    if (def) {
      setSubType(def.subTypes[0] || '');
      if (!editingItem) {
        setUnit(def.defaultUnit);
        setPmCycleDays(def.defaultPmDays);
        setBatteryLifespanMonths(def.defaultBatteryMonths);
        setUsefulLifeYears(def.defaultUsefulLifeYears);
      }
    }
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setUploadErr('');
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const resized = await resizeImageToDataUrl(file, 720, 0.76);
      if (resized.length > 340000) {
        setUploadErr('ขนาดรูปภาพยังใหญ่เกินกำหนด กรุณาเลือกรูปขนาดเล็กลง');
        return;
      }
      setImageDataUrl(resized);
    } catch (err) {
      setUploadErr(err instanceof Error ? err.message : 'ไม่สามารถอัปโหลดรูปภาพได้');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!code.trim() || !name.trim()) return;
    setSaving(true);
    try {
      const diff = editingItem ? totalStock - editingItem.totalStock : totalStock;
      const nextAvail = editingItem
        ? Math.max(0, Math.min(totalStock, editingItem.availableStock + diff))
        : totalStock;

      const conditionMap: Record<MedicalOperationalStatus, string> = {
        ใช้งานปกติ: 'พร้อมใช้งาน',
        ส่งซ่อม: 'ส่งซ่อมบำรุง',
        ชำรุด: 'ชำรุด',
        พักใช้งาน: 'พักใช้งาน',
        จำหน่ายออก: 'จำหน่ายออก',
      };

      const payload: InventoryItem = {
        id: editingItem ? editingItem.id : `med_${Date.now()}`,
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
        unit: unit.trim() || 'เครื่อง',
        totalStock: Math.max(0, Number(totalStock) || 1),
        availableStock: nextAvail,
        condition: conditionMap[operationalStatus],
        operationalStatus,
        location:
          assignedVehicleCallsign.trim() ||
          installLocation.trim() ||
          'คลังอุปกรณ์การแพทย์',
        receivedDate: receivedDate || undefined,
        acquisitionMethod,
        refDocNumber: refDocNumber.trim() || undefined,
        costPrice: Number(costPrice) || 0,
        vendorOrDonor: vendorOrDonor.trim() || undefined,
        responsibleDept: responsibleDept.trim() || undefined,
        installLocation: installLocation.trim() || undefined,
        assignedVehicleId: assignedVehicleId || undefined,
        assignedVehicleCallsign: assignedVehicleCallsign.trim() || undefined,
        custodianName: custodianName.trim() || undefined,
        pmCycleDays: Number(pmCycleDays) || 180,
        nextPmDate: nextPmDate || undefined,
        nextCalibrationDate: nextCalibrationDate || undefined,
        warrantyExpiryDate: warrantyExpiryDate || undefined,
        licenseExpiryDate: licenseExpiryDate || undefined,
        batteryReplacedDate: batteryReplacedDate || undefined,
        batteryLifespanMonths: Number(batteryLifespanMonths) || 0,
        usefulLifeYears: Number(usefulLifeYears) || 0,
        lastCheckedAt: editingItem?.lastCheckedAt,
        lastCheckedBy: editingItem?.lastCheckedBy,
        notes: notes.trim() || undefined,
        createdBy: editingItem?.createdBy || currentUserId || 'local',
        createdAt: editingItem?.createdAt,
      };

      await onSave(payload, !editingItem);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/55 flex items-center justify-center p-3 sm:p-4">
      <form
        onSubmit={handleSubmit}
        className="bg-white border border-slate-200 rounded-xl w-full max-w-3xl max-h-[92vh] flex flex-col overflow-hidden"
      >
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
          <div>
            <h3 className="font-display text-base font-semibold text-slate-900">
              {editingItem
                ? `แก้ไขทะเบียนครุภัณฑ์ ${editingItem.code}`
                : 'ลงทะเบียนครุภัณฑ์ทางการแพทย์ใหม่'}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              บันทึกข้อมูลพื้นฐาน การจัดหา การติดตั้ง/รถพยาบาล และรอบบำรุงรักษา
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* 3 Section Tabs */}
        <div className="px-5 pt-2.5 border-b border-slate-200 flex items-center gap-2 overflow-x-auto bg-white">
          {[
            { key: 'basic', label: '1. ข้อมูลพื้นฐาน & รูปภาพ' },
            { key: 'acquisition', label: '2. ข้อมูลการจัดหา' },
            { key: 'usage', label: '3. การใช้งาน สถานะ & วันครบกำหนด' },
          ].map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setSection(tab.key as typeof section)}
              className={`px-3 py-2 text-xs font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                section === tab.key
                  ? 'border-[#0F2744] text-[#0F2744]'
                  : 'border-transparent text-slate-500 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {section === 'basic' && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    รหัสครุภัณฑ์ *
                  </label>
                  <input
                    type="text"
                    required
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    placeholder="เช่น RK-MED-001"
                    className="w-full h-10 px-3 text-sm font-mono border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    เลขทะเบียนครุภัณฑ์
                  </label>
                  <input
                    type="text"
                    value={registryNumber}
                    onChange={(e) => setRegistryNumber(e.target.value)}
                    placeholder="เช่น ครภ.พ.69-001"
                    className="w-full h-10 px-3 text-sm font-mono border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    หมายเลขเครื่อง (Serial Number)
                  </label>
                  <input
                    type="text"
                    value={serialNumber}
                    onChange={(e) => setSerialNumber(e.target.value)}
                    placeholder="S/N ประจำเครื่อง"
                    className="w-full h-10 px-3 text-sm font-mono border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  ชื่อครุภัณฑ์ทางการแพทย์ *
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="เช่น เครื่องกระตุกหัวใจไฟฟ้าอัตโนมัติ (AED)"
                  className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    ประเภทครุภัณฑ์ (7 หมวดมาตรฐาน)
                  </label>
                  <select
                    value={category}
                    onChange={(e) => handleCategoryChange(e.target.value)}
                    className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-lg"
                  >
                    {MEDICAL_CATEGORY_CATALOG.map((c) => (
                      <option key={c.category} value={c.category}>
                        {c.category}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    ชนิดครุภัณฑ์ย่อย
                  </label>
                  <select
                    value={subType}
                    onChange={(e) => setSubType(e.target.value)}
                    className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-lg"
                  >
                    {selectedCategoryDef.subTypes.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">ยี่ห้อ</label>
                  <input
                    type="text"
                    value={brand}
                    onChange={(e) => setBrand(e.target.value)}
                    placeholder="เช่น Zoll, Laerdal"
                    className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">รุ่น</label>
                  <input
                    type="text"
                    value={model}
                    onChange={(e) => setModel(e.target.value)}
                    placeholder="เช่น AED Plus"
                    className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">จำนวน</label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={totalStock}
                    onChange={(e) => setTotalStock(Number(e.target.value))}
                    className="w-full h-10 px-3 text-sm font-mono border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">หน่วยนับ</label>
                  <input
                    type="text"
                    required
                    value={unit}
                    onChange={(e) => setUnit(e.target.value)}
                    className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div className="border border-slate-200 rounded-xl p-3.5 bg-slate-50 flex flex-col sm:flex-row items-center gap-4">
                <div className="w-24 h-24 border border-slate-200 rounded-lg bg-white flex items-center justify-center overflow-hidden shrink-0">
                  {imageDataUrl ? (
                    <img
                      src={imageDataUrl}
                      alt="รูปภาพครุภัณฑ์"
                      className="w-full h-full object-contain"
                    />
                  ) : (
                    <span className="text-[11px] text-slate-400 text-center px-2">
                      ไม่มีรูปภาพ
                    </span>
                  )}
                </div>
                <div className="flex-1 space-y-2 text-xs">
                  <div className="font-medium text-slate-800">
                    รูปภาพครุภัณฑ์ (แสดงในหน้าโปรไฟล์เมื่อสแกน QR Code)
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#0F2744] bg-white border border-slate-300 rounded-lg hover:bg-slate-100 cursor-pointer">
                      <Upload className="w-3.5 h-3.5" />
                      อัปโหลดรูปภาพ
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handlePhotoUpload}
                        className="hidden"
                      />
                    </label>
                    {imageDataUrl && (
                      <button
                        type="button"
                        onClick={() => setImageDataUrl('')}
                        className="px-2.5 py-1.5 text-xs text-red-700 hover:bg-red-50 rounded-lg"
                      >
                        ลบรูปภาพ
                      </button>
                    )}
                  </div>
                  {uploadErr && <div className="text-red-700">{uploadErr}</div>}
                </div>
              </div>
            </>
          )}

          {section === 'acquisition' && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    วันที่ได้รับ
                  </label>
                  <input
                    type="date"
                    value={receivedDate}
                    onChange={(e) => setReceivedDate(e.target.value)}
                    className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    วิธีการได้มา
                  </label>
                  <select
                    value={acquisitionMethod}
                    onChange={(e) =>
                      setAcquisitionMethod(e.target.value as MedicalAcquisitionMethod)
                    }
                    className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-lg"
                  >
                    {MEDICAL_ACQUISITION_METHODS.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    เลขที่เอกสารอ้างอิง (PO / ใบรับบริจาค)
                  </label>
                  <input
                    type="text"
                    value={refDocNumber}
                    onChange={(e) => setRefDocNumber(e.target.value)}
                    placeholder="เช่น PO-69/012"
                    className="w-full h-10 px-3 text-sm font-mono border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    ราคาทุน / มูลค่าประเมิน (บาท)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={costPrice}
                    onChange={(e) => setCostPrice(Number(e.target.value))}
                    className="w-full h-10 px-3 text-sm font-mono border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    ผู้จำหน่าย หรือ ผู้บริจาค / หน่วยงานโอนย้าย
                  </label>
                  <input
                    type="text"
                    value={vendorOrDonor}
                    onChange={(e) => setVendorOrDonor(e.target.value)}
                    placeholder="ระบุชื่อบริษัท ห้างร้าน หรือผู้บริจาค"
                    className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
              </div>
            </>
          )}

          {section === 'usage' && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    หน่วยงานที่รับผิดชอบ
                  </label>
                  <input
                    type="text"
                    value={responsibleDept}
                    onChange={(e) => setResponsibleDept(e.target.value)}
                    placeholder="เช่น ฝ่ายปฏิบัติการกู้ชีพ EMS"
                    className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    สถานที่ติดตั้ง / ห้องปฏิบัติการ
                  </label>
                  <input
                    type="text"
                    value={installLocation}
                    onChange={(e) => setInstallLocation(e.target.value)}
                    placeholder="เช่น รถพยาบาล, ห้องปฐมพยาบาล, ศูนย์วิทยุ"
                    className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    รถพยาบาลที่ประจำ (เลือกจากระบบรถ)
                  </label>
                  <select
                    value={assignedVehicleId}
                    onChange={(e) => {
                      const vId = e.target.value;
                      setAssignedVehicleId(vId);
                      const v = vehicles.find((item) => item.id === vId);
                      if (v) {
                        setAssignedVehicleCallsign(`${v.callsign} (${v.plateNumber})`);
                      } else if (!vId) {
                        setAssignedVehicleCallsign('');
                      }
                    }}
                    className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-lg"
                  >
                    <option value="">-- ไม่ประจำรถ / อยู่ที่ศูนย์ --</option>
                    {vehicles.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.callsign} · {v.plateNumber}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    นามเรียกขานรถประจำ (ระบุเพิ่มได้)
                  </label>
                  <input
                    type="text"
                    value={assignedVehicleCallsign}
                    onChange={(e) => setAssignedVehicleCallsign(e.target.value)}
                    placeholder="เช่น ร่วมกุศล 401"
                    className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    สถานะการใช้งาน
                  </label>
                  <select
                    value={operationalStatus}
                    onChange={(e) =>
                      setOperationalStatus(e.target.value as MedicalOperationalStatus)
                    }
                    className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-lg"
                  >
                    {MEDICAL_OPERATIONAL_STATUSES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  ผู้รับผิดชอบหลัก
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <select
                    value=""
                    onChange={(e) => {
                      if (e.target.value) setCustodianName(e.target.value);
                    }}
                    className="h-10 px-3 text-sm bg-slate-50 border border-slate-300 rounded-lg"
                  >
                    <option value="">-- เลือกจากรายชื่อบุคลากร --</option>
                    {staff
                      .filter((s) => s.status === 'Active' && s.rbacStatus !== 'DELETED')
                      .map((s) => (
                        <option key={s.id} value={s.fullName}>
                          [{s.employeeCode}] {s.fullName}
                        </option>
                      ))}
                  </select>
                  <input
                    type="text"
                    value={custodianName}
                    onChange={(e) => setCustodianName(e.target.value)}
                    placeholder="หรือพิมพ์ชื่อผู้รับผิดชอบหลัก"
                    className="h-10 px-3 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div className="pt-2 border-t border-slate-200">
                <div className="text-xs font-semibold text-slate-900 mb-2.5">
                  กำหนดการแจ้งเตือนอัตโนมัติ (6 หมวดการแจ้งเตือน)
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] font-medium text-slate-700 mb-1">
                      ครบกำหนดสอบเทียบ (Calibration)
                    </label>
                    <input
                      type="date"
                      value={nextCalibrationDate}
                      onChange={(e) => setNextCalibrationDate(e.target.value)}
                      className="w-full h-9 px-2.5 text-xs border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-700 mb-1">
                      ครบกำหนดบำรุงรักษา (PM)
                    </label>
                    <input
                      type="date"
                      value={nextPmDate}
                      onChange={(e) => setNextPmDate(e.target.value)}
                      className="w-full h-9 px-2.5 text-xs border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-700 mb-1">
                      วันหมดอายุรับประกัน
                    </label>
                    <input
                      type="date"
                      value={warrantyExpiryDate}
                      onChange={(e) => setWarrantyExpiryDate(e.target.value)}
                      className="w-full h-9 px-2.5 text-xs border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-700 mb-1">
                      หมดอายุใบอนุญาตเครื่องมือแพทย์
                    </label>
                    <input
                      type="date"
                      value={licenseExpiryDate}
                      onChange={(e) => setLicenseExpiryDate(e.target.value)}
                      className="w-full h-9 px-2.5 text-xs border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-700 mb-1">
                      วันที่เปลี่ยนแบตเตอรี่ล่าสุด
                    </label>
                    <input
                      type="date"
                      value={batteryReplacedDate}
                      onChange={(e) => setBatteryReplacedDate(e.target.value)}
                      className="w-full h-9 px-2.5 text-xs border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[11px] font-medium text-slate-700 mb-1">
                        อายุแบตฯ (เดือน)
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={batteryLifespanMonths}
                        onChange={(e) => setBatteryLifespanMonths(Number(e.target.value))}
                        className="w-full h-9 px-2 text-xs font-mono border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-700 mb-1">
                        อายุเครื่อง (ปี)
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={usefulLifeYears}
                        onChange={(e) => setUsefulLifeYears(Number(e.target.value))}
                        className="w-full h-9 px-2 text-xs font-mono border border-slate-300 rounded-lg"
                      />
                    </div>
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">หมายเหตุเพิ่มเติม</label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="อุปกรณ์ประกอบ หมายเลข Pad/Probe หรือข้อควรระวัง"
                  className="w-full p-2.5 text-sm border border-slate-300 rounded-lg"
                />
              </div>
            </>
          )}
        </div>

        <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50 flex items-center justify-between gap-2">
          <div className="text-xs text-slate-500">
            {section !== 'usage'
              ? 'กรอกข้อมูลครบแล้วสามารถสลับแท็บหรือบันทึกได้ทันที'
              : 'ตรวจสอบข้อมูลและกดบันทึกทะเบียนครุภัณฑ์'}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-100"
            >
              ยกเลิก
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 text-xs font-medium text-white bg-[#0F2744] rounded-lg hover:bg-[#16365C] disabled:opacity-60"
            >
              {saving ? 'กำลังบันทึก...' : 'บันทึกทะเบียนครุภัณฑ์'}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
};
