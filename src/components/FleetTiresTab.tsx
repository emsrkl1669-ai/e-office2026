import React, { useMemo, useState } from 'react';
import { CircleDot, Edit3, Plus, Trash2, X } from 'lucide-react';
import { TIRE_POSITIONS, diffDaysFromToday } from '../data/fleetData';
import { ORG_ID } from '../data/seedData';
import { StaffMember, Vehicle, VehicleTireRecord } from '../types/eoffice';
import { formatThaiDate } from '../utils/leaveCalculator';

interface FleetTiresTabProps {
  vehicles: Vehicle[];
  tires: VehicleTireRecord[];
  currentStaff: StaffMember | null;
  canManageFleet: boolean;
  onSaveTire: (tire: VehicleTireRecord, isNew: boolean) => Promise<void>;
  onDeleteTire: (id: string) => Promise<void>;
}

export const FleetTiresTab: React.FC<FleetTiresTabProps> = ({
  vehicles,
  tires,
  currentStaff,
  canManageFleet,
  onSaveTire,
  onDeleteTire,
}) => {
  const [vehicleFilter, setVehicleFilter] = useState('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingTire, setEditingTire] = useState<VehicleTireRecord | null>(null);

  const [vehicleId, setVehicleId] = useState('');
  const [position, setPosition] = useState(TIRE_POSITIONS[0]);
  const [brand, setBrand] = useState('Michelin');
  const [model, setModel] = useState('Agilis 3');
  const [size, setSize] = useState('215/70 R15C');
  const [installedDate, setInstalledDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [installedMileage, setInstalledMileage] = useState('0');
  const [replaceIntervalKm, setReplaceIntervalKm] = useState('50000');
  const [maxAgeYears, setMaxAgeYears] = useState('4');
  const [treadDepthMm, setTreadDepthMm] = useState('8.5');
  const [minTreadDepthMm, setMinTreadDepthMm] = useState('3.0');
  const [cost, setCost] = useState('4200');
  const [status, setStatus] = useState<VehicleTireRecord['status']>('active');
  const [notes, setNotes] = useState('');

  const filteredTires = useMemo(
    () =>
      tires
        .filter((t) => vehicleFilter === 'all' || t.vehicleId === vehicleFilter)
        .sort((a, b) => (a.status === 'replaced' ? 1 : -1) - (b.status === 'replaced' ? 1 : -1)),
    [tires, vehicleFilter]
  );

  const openCreate = () => {
    const def =
      (vehicleFilter !== 'all' ? vehicles.find((v) => v.id === vehicleFilter) : vehicles[0]) ||
      vehicles[0];
    setEditingTire(null);
    setVehicleId(def?.id || '');
    setPosition(TIRE_POSITIONS[0]);
    setBrand('Michelin');
    setModel('Agilis 3');
    setSize('215/70 R15C');
    setInstalledDate(new Date().toISOString().slice(0, 10));
    setInstalledMileage(String(def?.mileage || 0));
    setReplaceIntervalKm('50000');
    setMaxAgeYears('4');
    setTreadDepthMm('8.5');
    setMinTreadDepthMm('3.0');
    setCost('4200');
    setStatus('active');
    setNotes('');
    setModalOpen(true);
  };

  const openEdit = (t: VehicleTireRecord) => {
    setEditingTire(t);
    setVehicleId(t.vehicleId);
    setPosition(t.position);
    setBrand(t.brand);
    setModel(t.model);
    setSize(t.size);
    setInstalledDate(t.installedDate);
    setInstalledMileage(String(t.installedMileage));
    setReplaceIntervalKm(String(t.replaceIntervalKm));
    setMaxAgeYears(String(t.maxAgeYears));
    setTreadDepthMm(String(t.treadDepthMm));
    setMinTreadDepthMm(String(t.minTreadDepthMm));
    setCost(String(t.cost));
    setStatus(t.status);
    setNotes(t.notes || '');
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const veh = vehicles.find((v) => v.id === vehicleId);
    if (!veh) return;

    const tread = Math.max(0, Number(treadDepthMm) || 0);
    const minTread = Math.max(0, Number(minTreadDepthMm) || 3);
    const computedStatus: VehicleTireRecord['status'] =
      status === 'replaced' ? 'replaced' : tread <= minTread ? 'warning' : status;

    const record: VehicleTireRecord = {
      id: editingTire ? editingTire.id : `tire_${Date.now()}`,
      orgId: ORG_ID,
      vehicleId: veh.id,
      callsign: veh.callsign,
      plateNumber: veh.plateNumber,
      position,
      brand: brand.trim(),
      model: model.trim(),
      size: size.trim(),
      installedDate,
      installedMileage: Math.max(0, Number(installedMileage) || 0),
      replaceIntervalKm: Math.max(1000, Number(replaceIntervalKm) || 50000),
      maxAgeYears: Math.max(1, Number(maxAgeYears) || 4),
      treadDepthMm: tread,
      minTreadDepthMm: minTread,
      cost: Math.max(0, Number(cost) || 0),
      status: computedStatus,
      notes: notes.trim() || undefined,
      createdBy: editingTire?.createdBy || currentStaff?.id || 'local',
      createdAt: editingTire?.createdAt,
    };

    await onSaveTire(record, !editingTire);
    setModalOpen(false);
  };

  const evaluateTireHealth = (t: VehicleTireRecord) => {
    if (t.status === 'replaced') {
      return { label: 'ปลดระวาง/เปลี่ยนแล้ว', color: 'text-slate-400', usedKm: 0, ageYears: '0' };
    }
    const veh = vehicles.find((v) => v.id === t.vehicleId);
    const usedKm = Math.max(0, (veh?.mileage || 0) - t.installedMileage);
    const instDays = diffDaysFromToday(t.installedDate);
    const ageDays = instDays !== null ? Math.abs(instDays) : 0;
    const ageYears = (ageDays / 365).toFixed(1);

    const lowTread = t.treadDepthMm <= t.minTreadDepthMm;
    const kmDue = usedKm >= t.replaceIntervalKm - 3000;
    const ageDue = ageDays >= Math.round(t.maxAgeYears * 365) - 45;

    if (lowTread || usedKm >= t.replaceIntervalKm || ageDays >= Math.round(t.maxAgeYears * 365)) {
      return { label: 'ควรเปลี่ยนยางทันที', color: 'text-red-700 font-semibold', usedKm, ageYears };
    }
    if (kmDue || ageDue) {
      return { label: 'ใกล้ครบกำหนดเปลี่ยน', color: 'text-amber-700 font-semibold', usedKm, ageYears };
    }
    return { label: 'สภาพปกติ', color: 'text-emerald-700 font-medium', usedKm, ageYears };
  };

  return (
    <div className="space-y-4">
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="font-display text-sm font-semibold text-slate-900">
            ระบบควบคุมยางรถยนต์รายตำแหน่ง (4 ล้อ + ยางอะไหล่)
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            แจ้งเตือนอัตโนมัติเมื่อครบระยะกิโลเมตร ความลึกดอกยางต่ำกว่าเกณฑ์ หรือครบอายุการใช้งานยาง
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={vehicleFilter}
            onChange={(e) => setVehicleFilter(e.target.value)}
            className="h-9 px-3 text-xs bg-white border border-slate-300 rounded-lg"
          >
            <option value="all">ทุกคันในกองรถ</option>
            {vehicles.map((v) => (
              <option key={v.id} value={v.id}>
                {v.callsign} ({v.plateNumber})
              </option>
            ))}
          </select>
          {canManageFleet && (
            <button
              type="button"
              onClick={openCreate}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#0F2744] rounded-lg hover:bg-[#16365C] whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              เพิ่มประวัติเปลี่ยนยาง
            </button>
          )}
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                <th className="py-3 px-4">รถ / ตำแหน่งล้อ</th>
                <th className="py-3 px-4">ยี่ห้อ / รุ่น / ขนาด</th>
                <th className="py-3 px-4">วันติดตั้ง / อายุยาง</th>
                <th className="py-3 px-4 text-right">ใช้ไปแล้ว / เกณฑ์ (กม.)</th>
                <th className="py-3 px-4 text-right">ดอกยาง (มม.)</th>
                <th className="py-3 px-4">สถานะสุขภาพยาง</th>
                <th className="py-3 px-4 text-right">จัดการ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs text-slate-800">
              {filteredTires.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-500">
                    ยังไม่มีทะเบียนยางรถยนต์ กรุณาเพิ่มข้อมูลล้อและยางของแต่ละคัน
                  </td>
                </tr>
              ) : (
                filteredTires.map((t) => {
                  const health = evaluateTireHealth(t);
                  return (
                    <tr key={t.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900">{t.callsign}</div>
                        <div className="text-blue-900 font-medium">{t.position}</div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-medium text-slate-900">
                          {t.brand} {t.model}
                        </div>
                        <div className="text-slate-500 font-mono">{t.size}</div>
                      </td>
                      <td className="py-3 px-4 tabular-nums">
                        <div>{formatThaiDate(t.installedDate)}</div>
                        <div className="text-slate-500">
                          ใช้มา {health.ageYears} / {t.maxAgeYears} ปี
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums">
                        <div>{health.usedKm.toLocaleString('th-TH')} กม.</div>
                        <div className="text-slate-400">
                          เกณฑ์ {t.replaceIntervalKm.toLocaleString('th-TH')} กม.
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums">
                        <span
                          className={
                            t.treadDepthMm <= t.minTreadDepthMm
                              ? 'text-red-700 font-bold'
                              : 'text-slate-900'
                          }
                        >
                          {t.treadDepthMm} มม.
                        </span>
                        <div className="text-slate-400">ขั้นต่ำ {t.minTreadDepthMm} มม.</div>
                      </td>
                      <td className="py-3 px-4">
                        <span className={health.color}>{health.label}</span>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEdit(t)}
                            className="p-1.5 text-slate-600 hover:text-blue-900 hover:bg-slate-100 rounded-md"
                            title="อัปเดตความลึกดอกยาง / เปลี่ยนสถานะ"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          {canManageFleet && (
                            <button
                              type="button"
                              onClick={() => void onDeleteTire(t.id)}
                              className="p-1.5 text-slate-500 hover:text-red-700 hover:bg-red-50 rounded-md"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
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

      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-lg max-h-[92vh] flex flex-col overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <CircleDot className="w-5 h-5 text-blue-900" />
                <h3 className="font-display text-base font-semibold text-slate-900">
                  {editingTire ? 'อัปเดตข้อมูลยางรถยนต์' : 'บันทึกติดตั้ง / เปลี่ยนยางรถยนต์'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSubmit} className="p-5 space-y-3.5 overflow-y-auto">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">ยานพาหนะ *</label>
                  <select
                    required
                    disabled={Boolean(editingTire)}
                    value={vehicleId}
                    onChange={(e) => {
                      setVehicleId(e.target.value);
                      const v = vehicles.find((item) => item.id === e.target.value);
                      if (v) setInstalledMileage(String(v.mileage || 0));
                    }}
                    className="w-full h-9 px-3 text-xs bg-white border border-slate-300 rounded-lg"
                  >
                    {vehicles.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.callsign} ({v.plateNumber})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">ตำแหน่งยาง *</label>
                  <select
                    value={position}
                    onChange={(e) => setPosition(e.target.value)}
                    disabled={Boolean(editingTire)}
                    className="w-full h-9 px-3 text-xs bg-white border border-slate-300 rounded-lg"
                  >
                    {TIRE_POSITIONS.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">ยี่ห้อยาง *</label>
                  <input
                    type="text"
                    required
                    value={brand}
                    onChange={(e) => setBrand(e.target.value)}
                    className="w-full h-9 px-2.5 text-xs border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">รุ่นยาง *</label>
                  <input
                    type="text"
                    required
                    value={model}
                    onChange={(e) => setModel(e.target.value)}
                    className="w-full h-9 px-2.5 text-xs border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">ขนาดยาง *</label>
                  <input
                    type="text"
                    required
                    value={size}
                    onChange={(e) => setSize(e.target.value)}
                    className="w-full h-9 px-2.5 text-xs font-mono border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">วันที่เปลี่ยนยาง *</label>
                  <input
                    type="date"
                    required
                    disabled={Boolean(editingTire)}
                    value={installedDate}
                    onChange={(e) => setInstalledDate(e.target.value)}
                    className="w-full h-9 px-2.5 text-xs border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">ไมล์ ณ วันติดตั้ง *</label>
                  <input
                    type="number"
                    min={0}
                    required
                    disabled={Boolean(editingTire)}
                    value={installedMileage}
                    onChange={(e) => setInstalledMileage(e.target.value)}
                    className="w-full h-9 px-2.5 text-xs font-mono border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">ราคายาง (บาท)</label>
                  <input
                    type="number"
                    min={0}
                    required
                    disabled={Boolean(editingTire)}
                    value={cost}
                    onChange={(e) => setCost(e.target.value)}
                    className="w-full h-9 px-2.5 text-xs font-mono border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">ดอกยางปัจจุบัน (มม.)</label>
                  <input
                    type="number"
                    step="0.1"
                    min={0}
                    required
                    value={treadDepthMm}
                    onChange={(e) => setTreadDepthMm(e.target.value)}
                    className="w-full h-9 px-2.5 text-xs font-mono border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">เกณฑ์ขั้นต่ำ (มม.)</label>
                  <input
                    type="number"
                    step="0.1"
                    min={0}
                    required
                    disabled={Boolean(editingTire)}
                    value={minTreadDepthMm}
                    onChange={(e) => setMinTreadDepthMm(e.target.value)}
                    className="w-full h-9 px-2.5 text-xs font-mono border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">เกณฑ์เปลี่ยน (กม.)</label>
                  <input
                    type="number"
                    min={1000}
                    required
                    disabled={Boolean(editingTire)}
                    value={replaceIntervalKm}
                    onChange={(e) => setReplaceIntervalKm(e.target.value)}
                    className="w-full h-9 px-2.5 text-xs font-mono border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">อายุสูงสุด (ปี)</label>
                  <input
                    type="number"
                    min={1}
                    max={15}
                    required
                    disabled={Boolean(editingTire)}
                    value={maxAgeYears}
                    onChange={(e) => setMaxAgeYears(e.target.value)}
                    className="w-full h-9 px-2.5 text-xs font-mono border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">สถานะยาง</label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as VehicleTireRecord['status'])}
                    className="w-full h-9 px-3 text-xs bg-white border border-slate-300 rounded-lg"
                  >
                    <option value="active">ใช้งานปกติ</option>
                    <option value="warning">เฝ้าระวัง / ใกล้หมดสภาพ</option>
                    <option value="replaced">ถอดเปลี่ยนแล้ว</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">หมายเหตุ</label>
                  <input
                    type="text"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    className="w-full h-9 px-3 text-xs border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 text-xs border border-slate-300 rounded-lg"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-medium text-white bg-[#0F2744] rounded-lg"
                >
                  บันทึกข้อมูลยาง
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
