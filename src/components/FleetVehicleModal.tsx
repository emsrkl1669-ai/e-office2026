import React, { useEffect, useState } from 'react';
import { Ambulance, Upload, X } from 'lucide-react';
import {
  FLEET_VEHICLE_CATEGORIES,
  FOUNDATION_BASES,
  cleanDocumentsMap,
  compressVehicleImageFile,
} from '../data/fleetData';
import { ORG_ID } from '../data/seedData';
import { StaffMember, Vehicle } from '../types/eoffice';

interface FleetVehicleModalProps {
  open: boolean;
  editingVehicle: Vehicle | null;
  allVehicleTypes: string[];
  staff: StaffMember[];
  currentUserId: string;
  onClose: () => void;
  onAddCustomType: (newType: string) => Promise<void>;
  onSave: (vehicle: Vehicle, isNew: boolean) => Promise<void>;
}

export const FleetVehicleModal: React.FC<FleetVehicleModalProps> = ({
  open,
  editingVehicle,
  allVehicleTypes,
  staff,
  currentUserId,
  onClose,
  onAddCustomType,
  onSave,
}) => {
  const [vehicleNo, setVehicleNo] = useState('');
  const [callsign, setCallsign] = useState('');
  const [plateNumber, setPlateNumber] = useState('');
  const [vehicleType, setVehicleType] = useState('รถพยาบาล ALS');
  const [customTypeInput, setCustomTypeInput] = useState('');
  const [brand, setBrand] = useState('');
  const [model, setModel] = useState('');
  const [year, setYear] = useState('');
  const [vin, setVin] = useState('');
  const [engineNumber, setEngineNumber] = useState('');
  const [color, setColor] = useState('');
  const [mileage, setMileage] = useState('0');
  const [imageUrl, setImageUrl] = useState('');
  const [station, setStation] = useState(FOUNDATION_BASES[0].name);
  const [parkingSpot, setParkingSpot] = useState('');
  const [driverName, setDriverName] = useState('');
  const [crewNames, setCrewNames] = useState('');
  const [status, setStatus] = useState<Vehicle['status']>('ready');

  const [gpsLat, setGpsLat] = useState(String(FOUNDATION_BASES[0].lat));
  const [gpsLng, setGpsLng] = useState(String(FOUNDATION_BASES[0].lng));
  const [pmIntervalKm, setPmIntervalKm] = useState('10000');
  const [nextPmMileage, setNextPmMileage] = useState('');
  const [nextPmDate, setNextPmDate] = useState('');

  // Documents
  const [registrationDoc, setRegistrationDoc] = useState('');
  const [insurancePolicyNo, setInsurancePolicyNo] = useState('');
  const [insuranceProvider, setInsuranceProvider] = useState('');
  const [insuranceExpiry, setInsuranceExpiry] = useState('');
  const [prbNo, setPrbNo] = useState('');
  const [prbExpiry, setPrbExpiry] = useState('');
  const [taxExpiry, setTaxExpiry] = useState('');
  const [annualInspectionExpiry, setAnnualInspectionExpiry] = useState('');

  const [uploadError, setUploadError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setUploadError('');
    if (editingVehicle) {
      setVehicleNo(editingVehicle.vehicleNo || '');
      setCallsign(editingVehicle.callsign);
      setPlateNumber(editingVehicle.plateNumber);
      setVehicleType(editingVehicle.vehicleType);
      setCustomTypeInput('');
      setBrand(editingVehicle.brand || '');
      setModel(editingVehicle.model || '');
      setYear(editingVehicle.year ? String(editingVehicle.year) : '');
      setVin(editingVehicle.vin || '');
      setEngineNumber(editingVehicle.engineNumber || '');
      setColor(editingVehicle.color || '');
      setMileage(editingVehicle.mileage !== undefined ? String(editingVehicle.mileage) : '0');
      setImageUrl(editingVehicle.imageUrl || '');
      setStation(editingVehicle.station || FOUNDATION_BASES[0].name);
      setParkingSpot(editingVehicle.parkingSpot || '');
      setDriverName(editingVehicle.driverName);
      setCrewNames(editingVehicle.crewNames || '');
      setStatus(editingVehicle.status);
      setGpsLat(
        editingVehicle.gpsLat !== undefined
          ? String(editingVehicle.gpsLat)
          : String(FOUNDATION_BASES[0].lat)
      );
      setGpsLng(
        editingVehicle.gpsLng !== undefined
          ? String(editingVehicle.gpsLng)
          : String(FOUNDATION_BASES[0].lng)
      );
      setPmIntervalKm(editingVehicle.pmIntervalKm ? String(editingVehicle.pmIntervalKm) : '10000');
      setNextPmMileage(editingVehicle.nextPmMileage ? String(editingVehicle.nextPmMileage) : '');
      setNextPmDate(editingVehicle.nextPmDate || '');
      const docs = editingVehicle.documents || {};
      setRegistrationDoc(docs.registrationDoc || '');
      setInsurancePolicyNo(docs.insurancePolicyNo || '');
      setInsuranceProvider(docs.insuranceProvider || '');
      setInsuranceExpiry(docs.insuranceExpiry || '');
      setPrbNo(docs.prbNo || '');
      setPrbExpiry(docs.prbExpiry || '');
      setTaxExpiry(docs.taxExpiry || '');
      setAnnualInspectionExpiry(docs.annualInspectionExpiry || '');
    } else {
      setVehicleNo('');
      setCallsign('');
      setPlateNumber('');
      setVehicleType('รถพยาบาล ALS');
      setCustomTypeInput('');
      setBrand('Toyota');
      setModel('Commuter');
      setYear(String(new Date().getFullYear()));
      setVin('');
      setEngineNumber('');
      setColor('ขาว');
      setMileage('0');
      setImageUrl('');
      setStation(FOUNDATION_BASES[0].name);
      setParkingSpot('');
      setDriverName('');
      setCrewNames('');
      setStatus('ready');
      setGpsLat(String(FOUNDATION_BASES[0].lat));
      setGpsLng(String(FOUNDATION_BASES[0].lng));
      setPmIntervalKm('10000');
      setNextPmMileage('10000');
      setNextPmDate('');
      setRegistrationDoc('');
      setInsurancePolicyNo('');
      setInsuranceProvider('');
      setInsuranceExpiry('');
      setPrbNo('');
      setPrbExpiry('');
      setTaxExpiry('');
      setAnnualInspectionExpiry('');
    }
  }, [open, editingVehicle]);

  if (!open) return null;

  const activeStaff = staff.filter((s) => s.status === 'Active' && s.rbacStatus !== 'DELETED');

  const combinedTypes = Array.from(
    new Set([
      ...FLEET_VEHICLE_CATEGORIES.map((c) => c.value),
      ...allVehicleTypes,
    ])
  );

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadError('');
    try {
      const compressed = await compressVehicleImageFile(file, 800, 0.7);
      if (compressed.length > 330000) {
        const smaller = await compressVehicleImageFile(file, 560, 0.55);
        setImageUrl(smaller);
      } else {
        setImageUrl(compressed);
      }
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'ไม่สามารถอัปโหลดรูปถ่ายรถได้');
    }
  };

  const handleStationPreset = (baseName: string) => {
    setStation(baseName);
    const match = FOUNDATION_BASES.find((b) => b.name === baseName);
    if (match) {
      setGpsLat(String(match.lat));
      setGpsLng(String(match.lng));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      let finalType = vehicleType;
      if (vehicleType === '__CUSTOM__' && customTypeInput.trim()) {
        finalType = customTypeInput.trim();
        await onAddCustomType(finalType);
      }

      const parsedYear = year ? Number(year) : undefined;
      const parsedMileage = mileage !== '' ? Number(mileage) : undefined;
      const parsedLat = gpsLat !== '' ? Number(gpsLat) : undefined;
      const parsedLng = gpsLng !== '' ? Number(gpsLng) : undefined;
      const parsedPmInt = pmIntervalKm !== '' ? Number(pmIntervalKm) : undefined;
      const parsedNextPmKm = nextPmMileage !== '' ? Number(nextPmMileage) : undefined;

      const cleanedDocs = cleanDocumentsMap({
        registrationDoc,
        insurancePolicyNo,
        insuranceProvider,
        insuranceExpiry,
        prbNo,
        prbExpiry,
        taxExpiry,
        annualInspectionExpiry,
      });

      const payload: Vehicle = {
        id: editingVehicle ? editingVehicle.id : `veh_${Date.now()}`,
        orgId: ORG_ID,
        vehicleNo: vehicleNo.trim() || undefined,
        callsign: callsign.trim(),
        plateNumber: plateNumber.trim(),
        vehicleType: finalType,
        brand: brand.trim() || undefined,
        model: model.trim() || undefined,
        year: parsedYear && !Number.isNaN(parsedYear) ? parsedYear : undefined,
        vin: vin.trim() || undefined,
        engineNumber: engineNumber.trim() || undefined,
        color: color.trim() || undefined,
        mileage: parsedMileage !== undefined && !Number.isNaN(parsedMileage) ? parsedMileage : 0,
        imageUrl: imageUrl || undefined,
        station: station.trim(),
        parkingSpot: parkingSpot.trim() || undefined,
        driverName: driverName.trim(),
        crewNames: crewNames.trim() || undefined,
        status,
        gpsLat: parsedLat !== undefined && !Number.isNaN(parsedLat) ? parsedLat : undefined,
        gpsLng: parsedLng !== undefined && !Number.isNaN(parsedLng) ? parsedLng : undefined,
        gpsSpeedKmh: editingVehicle?.gpsSpeedKmh ?? 0,
        gpsUpdatedAt: new Date().toISOString(),
        pmIntervalKm: parsedPmInt && !Number.isNaN(parsedPmInt) ? parsedPmInt : undefined,
        nextPmMileage: parsedNextPmKm && !Number.isNaN(parsedNextPmKm) ? parsedNextPmKm : undefined,
        nextPmDate: nextPmDate || undefined,
        documents: cleanedDocs,
        createdBy: editingVehicle?.createdBy || currentUserId,
        createdAt: editingVehicle?.createdAt,
      };

      await onSave(payload, !editingVehicle);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-3xl max-h-[92vh] flex flex-col overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2">
            <Ambulance className="w-5 h-5 text-blue-900" />
            <h3 className="font-display text-base font-semibold text-slate-900">
              {editingVehicle ? `แก้ไขทะเบียนยานพาหนะ: ${editingVehicle.callsign}` : 'ขึ้นทะเบียนยานพาหนะกู้ชีพ-กู้ภัยใหม่'}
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

        <form onSubmit={handleSubmit} className="p-5 space-y-5 overflow-y-auto">
          {/* Section 1: ข้อมูลทั่วไปของรถ */}
          <div className="space-y-3">
            <h4 className="text-xs font-semibold text-slate-700 uppercase tracking-wide border-b border-slate-200 pb-1.5">
              1. ข้อมูลทั่วไปและตัวถังยานพาหนะ
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">รหัสรถ (Vehicle No.)</label>
                <input
                  type="text"
                  value={vehicleNo}
                  onChange={(e) => setVehicleNo(e.target.value)}
                  placeholder="เช่น RK-ALS-01"
                  className="w-full h-9 px-3 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">นามเรียกขาน *</label>
                <input
                  type="text"
                  required
                  value={callsign}
                  onChange={(e) => setCallsign(e.target.value)}
                  placeholder="เช่น กู้ชีพ 401"
                  className="w-full h-9 px-3 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">หมายเลขทะเบียน *</label>
                <input
                  type="text"
                  required
                  value={plateNumber}
                  onChange={(e) => setPlateNumber(e.target.value)}
                  placeholder="เช่น กข 1669 สมุทรปราการ"
                  className="w-full h-9 px-3 text-sm border border-slate-300 rounded-lg"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">ประเภทยานพาหนะ *</label>
                <select
                  value={vehicleType}
                  onChange={(e) => setVehicleType(e.target.value)}
                  className="w-full h-9 px-3 text-sm bg-white border border-slate-300 rounded-lg"
                >
                  {combinedTypes.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                  <option value="__CUSTOM__">+ กำหนดประเภทรถเอง...</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">สถานะปฏิบัติการ *</label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as Vehicle['status'])}
                  className="w-full h-9 px-3 text-sm bg-white border border-slate-300 rounded-lg"
                >
                  <option value="ready">พร้อมปฏิบัติการ</option>
                  <option value="on_mission">ออกปฏิบัติภารกิจ</option>
                  <option value="maintenance">ซ่อมบำรุง / งดใช้</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">เลขไมล์สะสมปัจจุบัน (กม.)</label>
                <input
                  type="number"
                  min={0}
                  value={mileage}
                  onChange={(e) => setMileage(e.target.value)}
                  className="w-full h-9 px-3 text-sm font-mono border border-slate-300 rounded-lg tabular-nums"
                />
              </div>
            </div>

            {vehicleType === '__CUSTOM__' && (
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">ระบุชื่อประเภทรถใหม่ *</label>
                <input
                  type="text"
                  required
                  value={customTypeInput}
                  onChange={(e) => setCustomTypeInput(e.target.value)}
                  placeholder="เช่น รถพยาบาลความดันลบ / Mobile ICU"
                  className="w-full h-9 px-3 text-sm border border-slate-300 rounded-lg"
                />
              </div>
            )}

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">ยี่ห้อ</label>
                <input
                  type="text"
                  value={brand}
                  onChange={(e) => setBrand(e.target.value)}
                  placeholder="Toyota / Isuzu"
                  className="w-full h-9 px-3 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">รุ่น</label>
                <input
                  type="text"
                  value={model}
                  onChange={(e) => setModel(e.target.value)}
                  placeholder="Commuter"
                  className="w-full h-9 px-3 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">ปีที่ผลิต (ค.ศ.)</label>
                <input
                  type="number"
                  min={1980}
                  max={2650}
                  value={year}
                  onChange={(e) => setYear(e.target.value)}
                  className="w-full h-9 px-3 text-sm font-mono border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">สีรถ</label>
                <input
                  type="text"
                  value={color}
                  onChange={(e) => setColor(e.target.value)}
                  placeholder="ขาว-แดง-น้ำเงิน"
                  className="w-full h-9 px-3 text-sm border border-slate-300 rounded-lg"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">เลขตัวถัง (VIN)</label>
                <input
                  type="text"
                  value={vin}
                  onChange={(e) => setVin(e.target.value)}
                  className="w-full h-9 px-3 text-sm font-mono border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">เลขเครื่องยนต์</label>
                <input
                  type="text"
                  value={engineNumber}
                  onChange={(e) => setEngineNumber(e.target.value)}
                  className="w-full h-9 px-3 text-sm font-mono border border-slate-300 rounded-lg"
                />
              </div>
            </div>

            {/* Photo Upload */}
            <div className="flex flex-col sm:flex-row sm:items-center gap-3 p-3 bg-slate-50 border border-slate-200 rounded-lg">
              {imageUrl ? (
                <img
                  src={imageUrl}
                  alt="รูปรถ"
                  className="w-24 h-16 object-cover rounded-md border border-slate-300 shrink-0"
                />
              ) : (
                <div className="w-24 h-16 bg-slate-100 border border-dashed border-slate-300 rounded-md flex items-center justify-center text-[11px] text-slate-400 shrink-0">
                  ไม่มีรูปภาพ
                </div>
              )}
              <div className="flex-1 space-y-1">
                <div className="text-xs font-medium text-slate-800">รูปถ่ายยานพาหนะ</div>
                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-blue-900 bg-white border border-blue-200 rounded-lg cursor-pointer hover:bg-blue-50">
                    <Upload className="w-3.5 h-3.5" />
                    อัปโหลดรูปภาพรถ
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handlePhotoUpload}
                      className="hidden"
                    />
                  </label>
                  {imageUrl && (
                    <button
                      type="button"
                      onClick={() => setImageUrl('')}
                      className="text-xs text-red-700 hover:underline"
                    >
                      ลบรูป
                    </button>
                  )}
                </div>
                {uploadError && <p className="text-xs text-red-700">{uploadError}</p>}
              </div>
            </div>
          </div>

          {/* Section 2: ประจำจุดจอด พนักงานขับรถ GPS และรอบ PM */}
          <div className="space-y-3">
            <h4 className="text-xs font-semibold text-slate-700 uppercase tracking-wide border-b border-slate-200 pb-1.5">
              2. สถานีประจำ จุดจอด พนักงานขับรถ และพิกัด GPS
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  สถานีประจำ / ศูนย์ปฏิบัติการ *
                </label>
                <input
                  type="text"
                  required
                  list="foundation-bases-list"
                  value={station}
                  onChange={(e) => handleStationPreset(e.target.value)}
                  className="w-full h-9 px-3 text-sm border border-slate-300 rounded-lg"
                />
                <datalist id="foundation-bases-list">
                  {FOUNDATION_BASES.map((b) => (
                    <option key={b.id} value={b.name} />
                  ))}
                </datalist>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">จุดจอดประจำ (Parking Spot)</label>
                <input
                  type="text"
                  value={parkingSpot}
                  onChange={(e) => setParkingSpot(e.target.value)}
                  placeholder="เช่น ช่องจอดฉุกเฉิน 1"
                  className="w-full h-9 px-3 text-sm border border-slate-300 rounded-lg"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">พนักงานขับรถหลัก *</label>
                <input
                  type="text"
                  required
                  list="fleet-staff-names"
                  value={driverName}
                  onChange={(e) => setDriverName(e.target.value)}
                  placeholder="เลือกจากรายชื่อหรือระบุชื่อ"
                  className="w-full h-9 px-3 text-sm border border-slate-300 rounded-lg"
                />
                <datalist id="fleet-staff-names">
                  {activeStaff.map((s) => (
                    <option key={s.id} value={s.fullName} />
                  ))}
                </datalist>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">เจ้าหน้าที่ / ทีมประจำรถ</label>
                <input
                  type="text"
                  value={crewNames}
                  onChange={(e) => setCrewNames(e.target.value)}
                  placeholder="เช่น พยาบาลวิชาชีพ / EMT"
                  className="w-full h-9 px-3 text-sm border border-slate-300 rounded-lg"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">ละติจูด (GPS Lat)</label>
                <input
                  type="number"
                  step="any"
                  value={gpsLat}
                  onChange={(e) => setGpsLat(e.target.value)}
                  className="w-full h-9 px-2.5 text-xs font-mono border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">ลองจิจูด (GPS Lng)</label>
                <input
                  type="number"
                  step="any"
                  value={gpsLng}
                  onChange={(e) => setGpsLng(e.target.value)}
                  className="w-full h-9 px-2.5 text-xs font-mono border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">รอบ PM (กม.)</label>
                <input
                  type="number"
                  min={0}
                  value={pmIntervalKm}
                  onChange={(e) => setPmIntervalKm(e.target.value)}
                  className="w-full h-9 px-2.5 text-xs font-mono border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">PM ครั้งถัดไป (กม.)</label>
                <input
                  type="number"
                  min={0}
                  value={nextPmMileage}
                  onChange={(e) => setNextPmMileage(e.target.value)}
                  className="w-full h-9 px-2.5 text-xs font-mono border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">PM ครั้งถัดไป (วันที่)</label>
                <input
                  type="date"
                  value={nextPmDate}
                  onChange={(e) => setNextPmDate(e.target.value)}
                  className="w-full h-9 px-2.5 text-xs border border-slate-300 rounded-lg"
                />
              </div>
            </div>
          </div>

          {/* Section 3: เอกสารประจำรถ & แจ้งเตือนหมดอายุ */}
          <div className="space-y-3">
            <h4 className="text-xs font-semibold text-slate-700 uppercase tracking-wide border-b border-slate-200 pb-1.5">
              3. เอกสารรถ - เรือ และวันหมดอายุ (แจ้งเตือนอัตโนมัติล่วงหน้า 45 วัน)
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  เลขที่สำเนาทะเบียนรถ / ทะเบียนเรือ
                </label>
                <input
                  type="text"
                  value={registrationDoc}
                  onChange={(e) => setRegistrationDoc(e.target.value)}
                  placeholder="เลขที่เล่มทะเบียน / รย.12"
                  className="w-full h-9 px-3 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  วันหมดอายุภาษีรถประจำปี
                </label>
                <input
                  type="date"
                  value={taxExpiry}
                  onChange={(e) => setTaxExpiry(e.target.value)}
                  className="w-full h-9 px-3 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  เลขที่ พ.ร.บ. คุ้มครองผู้ประสบภัย
                </label>
                <input
                  type="text"
                  value={prbNo}
                  onChange={(e) => setPrbNo(e.target.value)}
                  className="w-full h-9 px-3 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  วันหมดอายุ พ.ร.บ.
                </label>
                <input
                  type="date"
                  value={prbExpiry}
                  onChange={(e) => setPrbExpiry(e.target.value)}
                  className="w-full h-9 px-3 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  เลขกรมธรรม์ประกันภัย / บริษัทประกัน
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={insurancePolicyNo}
                    onChange={(e) => setInsurancePolicyNo(e.target.value)}
                    placeholder="เลขกรมธรรม์"
                    className="w-full h-9 px-2.5 text-xs border border-slate-300 rounded-lg"
                  />
                  <input
                    type="text"
                    value={insuranceProvider}
                    onChange={(e) => setInsuranceProvider(e.target.value)}
                    placeholder="บริษัทประกัน"
                    className="w-full h-9 px-2.5 text-xs border border-slate-300 rounded-lg"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  วันหมดอายุกรมธรรม์ประกันภัย
                </label>
                <input
                  type="date"
                  value={insuranceExpiry}
                  onChange={(e) => setInsuranceExpiry(e.target.value)}
                  className="w-full h-9 px-3 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  วันหมดอายุใบตรวจสภาพรถ (ตรอ.)
                </label>
                <input
                  type="date"
                  value={annualInspectionExpiry}
                  onChange={(e) => setAnnualInspectionExpiry(e.target.value)}
                  className="w-full h-9 px-3 text-sm border border-slate-300 rounded-lg"
                />
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm border border-slate-300 rounded-lg hover:bg-slate-50"
            >
              ยกเลิก
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 text-sm font-medium text-white bg-[#0F2744] rounded-lg hover:bg-[#16365C] disabled:opacity-60"
            >
              {saving ? 'กำลังบันทึก...' : 'บันทึกทะเบียนยานพาหนะ'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
