import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  FileSpreadsheet,
  Fuel,
  Plus,
  Route,
  Trash2,
  X,
} from 'lucide-react';
import {
  FUEL_TYPES,
  MISSION_TYPES,
  computeFuelMetricsForLogs,
} from '../data/fleetData';
import { ORG_ID } from '../data/seedData';
import {
  FuelLogRecord,
  FuelType,
  StaffMember,
  Vehicle,
  VehicleMissionRecord,
  VehicleMissionType,
} from '../types/eoffice';
import { exportToExcel } from '../utils/exportUtils';
import { formatThaiDate } from '../utils/leaveCalculator';

interface FleetMissionsFuelTabProps {
  vehicles: Vehicle[];
  missions: VehicleMissionRecord[];
  fuelLogs: FuelLogRecord[];
  staff: StaffMember[];
  currentStaff: StaffMember | null;
  canManageFleet: boolean;
  onSaveMission: (
    mission: VehicleMissionRecord,
    isNew: boolean,
    vehicleUpdate?: Partial<Vehicle>
  ) => Promise<void>;
  onDeleteMission: (id: string) => Promise<void>;
  onSaveFuelLog: (
    log: FuelLogRecord,
    isNew: boolean,
    vehicleUpdate?: Partial<Vehicle>
  ) => Promise<void>;
  onDeleteFuelLog: (id: string) => Promise<void>;
}

export const FleetMissionsFuelTab: React.FC<FleetMissionsFuelTabProps> = ({
  vehicles,
  missions,
  fuelLogs,
  staff,
  currentStaff,
  canManageFleet,
  onSaveMission,
  onDeleteMission,
  onSaveFuelLog,
  onDeleteFuelLog,
}) => {
  const [subTab, setSubTab] = useState<'missions' | 'fuel'>('missions');
  const [vehicleFilter, setVehicleFilter] = useState('all');

  // Mission Modals
  const [missionModalOpen, setMissionModalOpen] = useState(false);
  const [completeTarget, setCompleteTarget] = useState<VehicleMissionRecord | null>(null);
  const [mVehicleId, setMVehicleId] = useState('');
  const [mDate, setMDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [mStartTime, setMStartTime] = useState(() => new Date().toTimeString().slice(0, 5));
  const [mStartMileage, setMStartMileage] = useState('0');
  const [mEndMileage, setMEndMileage] = useState('');
  const [mEndTime, setMEndTime] = useState('');
  const [mDriverName, setMDriverName] = useState('');
  const [mCrewNames, setMCrewNames] = useState('');
  const [mType, setMType] = useState<VehicleMissionType>('รับผู้ป่วยฉุกเฉิน');
  const [mDetail, setMDetail] = useState('');
  const [mOrigin, setMOrigin] = useState('สำนักงานใหญ่มูลนิธิร่วมกุศลสมุทรปราการ');
  const [mDestination, setMDestination] = useState('');
  const [mStatus, setMStatus] = useState<'active' | 'completed'>('active');

  // Complete Mission Modal fields
  const [completeEndTime, setCompleteEndTime] = useState(() => new Date().toTimeString().slice(0, 5));
  const [completeEndMileage, setCompleteEndMileage] = useState('');
  const [completeNotes, setCompleteNotes] = useState('');

  // Fuel Log Modal State
  const [fuelModalOpen, setFuelModalOpen] = useState(false);
  const [fVehicleId, setFVehicleId] = useState('');
  const [fDate, setFDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [fStationName, setFStationName] = useState('');
  const [fType, setFType] = useState<FuelType>('ดีเซล');
  const [fLiters, setFLiters] = useState('');
  const [fPricePerLiter, setFPricePerLiter] = useState('32.94');
  const [fAmount, setFAmount] = useState('');
  const [fMileage, setFMileage] = useState('');
  const [fDriverName, setFDriverName] = useState('');
  const [fReceiptRef, setFReceiptRef] = useState('');

  const activeStaff = staff.filter((s) => s.status === 'Active' && s.rbacStatus !== 'DELETED');

  const enrichedFuelLogs = useMemo(() => computeFuelMetricsForLogs(fuelLogs), [fuelLogs]);

  const filteredMissions = useMemo(
    () =>
      missions
        .filter((m) => vehicleFilter === 'all' || m.vehicleId === vehicleFilter)
        .sort((a, b) =>
          `${b.missionDate} ${b.startTime}`.localeCompare(`${a.missionDate} ${a.startTime}`)
        ),
    [missions, vehicleFilter]
  );

  const filteredFuel = useMemo(
    () =>
      enrichedFuelLogs
        .filter((f) => vehicleFilter === 'all' || f.vehicleId === vehicleFilter)
        .sort((a, b) => b.fuelDate.localeCompare(a.fuelDate) || b.mileage - a.mileage),
    [enrichedFuelLogs, vehicleFilter]
  );

  const currentMonth = new Date().toISOString().slice(0, 7);
  const currentYear = new Date().toISOString().slice(0, 4);

  const fuelComparison = useMemo(() => {
    const monthlyTotal = enrichedFuelLogs
      .filter((f) => f.fuelDate.startsWith(currentMonth))
      .reduce((s, f) => s + Number(f.amount || 0), 0);
    const yearlyTotal = enrichedFuelLogs
      .filter((f) => f.fuelDate.startsWith(currentYear))
      .reduce((s, f) => s + Number(f.amount || 0), 0);

    const perVehicle = vehicles.map((v) => {
      const list = enrichedFuelLogs.filter((f) => f.vehicleId === v.id);
      const totalAmount = list.reduce((s, f) => s + Number(f.amount || 0), 0);
      const totalLiters = list.reduce((s, f) => s + Number(f.liters || 0), 0);
      const distLogs = list.filter((f) => f.kmPerLiter && f.kmPerLiter > 0);
      const avgKmPerLiter =
        distLogs.length > 0
          ? Number(
              (
                distLogs.reduce((s, f) => s + Number(f.kmPerLiter || 0), 0) / distLogs.length
              ).toFixed(2)
            )
          : 0;
      const totalDist = list.reduce((s, f) => s + Number(f.distanceKm || 0), 0);
      const bahtPerKm = totalDist > 0 ? Number((totalAmount / totalDist).toFixed(2)) : 0;
      return {
        vehicle: v,
        refuelCount: list.length,
        totalLiters,
        totalAmount,
        avgKmPerLiter,
        bahtPerKm,
      };
    });

    return { monthlyTotal, yearlyTotal, perVehicle };
  }, [enrichedFuelLogs, vehicles, currentMonth, currentYear]);

  const openStartMission = () => {
    const def =
      (vehicleFilter !== 'all' ? vehicles.find((v) => v.id === vehicleFilter) : vehicles[0]) ||
      vehicles[0];
    setMVehicleId(def?.id || '');
    setMDate(new Date().toISOString().slice(0, 10));
    setMStartTime(new Date().toTimeString().slice(0, 5));
    setMStartMileage(String(def?.mileage || 0));
    setMEndMileage('');
    setMEndTime('');
    setMDriverName(def?.driverName || currentStaff?.fullName || '');
    setMCrewNames(def?.crewNames || '');
    setMType('รับผู้ป่วยฉุกเฉิน');
    setMDetail('');
    setMOrigin(def?.station || 'สำนักงานใหญ่มูลนิธิร่วมกุศลสมุทรปราการ');
    setMDestination('');
    setMStatus('active');
    setMissionModalOpen(true);
  };

  const handleSaveNewMission = async (e: React.FormEvent) => {
    e.preventDefault();
    const veh = vehicles.find((v) => v.id === mVehicleId);
    if (!veh) return;
    const startKm = Math.max(0, Number(mStartMileage) || 0);
    const endKm = mStatus === 'completed' && mEndMileage ? Number(mEndMileage) : undefined;
    const dist = endKm !== undefined && endKm >= startKm ? endKm - startKm : undefined;

    const record: VehicleMissionRecord = {
      id: `mis_${Date.now()}`,
      orgId: ORG_ID,
      vehicleId: veh.id,
      callsign: veh.callsign,
      plateNumber: veh.plateNumber,
      missionDate: mDate,
      startTime: mStartTime,
      endTime: mStatus === 'completed' && mEndTime ? mEndTime : undefined,
      startMileage: startKm,
      endMileage: endKm,
      totalDistance: dist,
      driverName: mDriverName.trim(),
      crewNames: mCrewNames.trim() || undefined,
      missionType: mType,
      missionDetail: mDetail.trim(),
      originLocation: mOrigin.trim() || undefined,
      destinationLocation: mDestination.trim() || undefined,
      startLat: veh.gpsLat,
      startLng: veh.gpsLng,
      status: mStatus,
      createdBy: currentStaff?.id || 'local',
    };

    const vehUpdate: Partial<Vehicle> =
      mStatus === 'active'
        ? { status: 'on_mission', mileage: Math.max(veh.mileage || 0, startKm) }
        : {
            status: 'ready',
            mileage: Math.max(veh.mileage || 0, endKm || startKm),
          };

    await onSaveMission(record, true, vehUpdate);
    setMissionModalOpen(false);
  };

  const handleCompleteMissionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!completeTarget) return;
    const endKm = Math.max(completeTarget.startMileage, Number(completeEndMileage) || 0);
    const dist = Math.max(0, endKm - completeTarget.startMileage);
    const updated: VehicleMissionRecord = {
      ...completeTarget,
      endTime: completeEndTime,
      endMileage: endKm,
      totalDistance: dist,
      status: 'completed',
      notes: completeNotes.trim() || completeTarget.notes,
    };

    await onSaveMission(updated, false, {
      status: 'ready',
      mileage: endKm,
    });
    setCompleteTarget(null);
  };

  const openAddFuel = () => {
    const def =
      (vehicleFilter !== 'all' ? vehicles.find((v) => v.id === vehicleFilter) : vehicles[0]) ||
      vehicles[0];
    setFVehicleId(def?.id || '');
    setFDate(new Date().toISOString().slice(0, 10));
    setFStationName('');
    setFType('ดีเซล');
    setFLiters('30');
    setFPricePerLiter('32.94');
    setFAmount('988.2');
    setFMileage(String(def?.mileage || 0));
    setFDriverName(def?.driverName || currentStaff?.fullName || '');
    setFReceiptRef('');
    setFuelModalOpen(true);
  };

  const recalcFuelAmount = (litStr: string, priceStr: string) => {
    const l = Number(litStr) || 0;
    const p = Number(priceStr) || 0;
    setFAmount(String(Number((l * p).toFixed(2))));
  };

  const handleSaveFuelSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const veh = vehicles.find((v) => v.id === fVehicleId);
    if (!veh) return;
    const litersNum = Math.max(0.1, Number(fLiters) || 0);
    const priceNum = Math.max(0, Number(fPricePerLiter) || 0);
    const amountNum = Math.max(0, Number(fAmount) || Number((litersNum * priceNum).toFixed(2)));
    const mileageNum = Math.max(0, Number(fMileage) || 0);

    const prevVehicleLogs = fuelLogs
      .filter((l) => l.vehicleId === veh.id && l.mileage < mileageNum)
      .sort((a, b) => b.mileage - a.mileage);
    const prevMileage = prevVehicleLogs[0]?.mileage;
    const dist = prevMileage !== undefined ? mileageNum - prevMileage : undefined;
    const kpl = dist && litersNum > 0 ? Number((dist / litersNum).toFixed(2)) : undefined;

    const record: FuelLogRecord = {
      id: `fuel_${Date.now()}`,
      orgId: ORG_ID,
      vehicleId: veh.id,
      callsign: veh.callsign,
      plateNumber: veh.plateNumber,
      fuelDate: fDate,
      stationName: fStationName.trim(),
      fuelType: fType,
      liters: litersNum,
      pricePerLiter: priceNum,
      amount: amountNum,
      mileage: mileageNum,
      previousMileage: prevMileage,
      distanceKm: dist,
      kmPerLiter: kpl,
      driverName: fDriverName.trim(),
      receiptRef: fReceiptRef.trim() || undefined,
      createdBy: currentStaff?.id || 'local',
    };

    const vehUpdate: Partial<Vehicle> | undefined =
      mileageNum > (veh.mileage || 0) ? { mileage: mileageNum } : undefined;

    await onSaveFuelLog(record, true, vehUpdate);
    setFuelModalOpen(false);
  };

  return (
    <div className="space-y-4">
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg w-fit">
          <button
            type="button"
            onClick={() => setSubTab('missions')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
              subTab === 'missions' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            บันทึกการใช้รถ / ภารกิจ ({filteredMissions.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('fuel')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
              subTab === 'fuel' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            ควบคุมน้ำมันเชื้อเพลิง ({filteredFuel.length})
          </button>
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
                {v.callsign} · {v.plateNumber}
              </option>
            ))}
          </select>

          {subTab === 'missions' ? (
            <>
              <button
                type="button"
                onClick={() =>
                  exportToExcel(
                    filteredMissions.map((m) => ({
                      วันที่: formatThaiDate(m.missionDate),
                      เวลาออก: m.startTime,
                      เวลากลับ: m.endTime || '-',
                      รถ: m.callsign,
                      ประเภทภารกิจ: m.missionType,
                      รายละเอียด: m.missionDetail,
                      ไมล์ออก: m.startMileage,
                      ไมล์กลับ: m.endMileage || '-',
                      ระยะทางกม: m.totalDistance || 0,
                      พนักงานขับรถ: m.driverName,
                      สถานะ: m.status,
                    })),
                    'ประวัติการใช้รถภารกิจ',
                    `fleet-missions-${new Date().toISOString().slice(0, 10)}`
                  )
                }
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                Excel
              </button>
              <button
                type="button"
                onClick={openStartMission}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#0F2744] rounded-lg hover:bg-[#16365C] whitespace-nowrap"
              >
                <Route className="w-3.5 h-3.5" />
                บันทึกออกปฏิบัติภารกิจ
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() =>
                  exportToExcel(
                    filteredFuel.map((f) => ({
                      วันที่เติม: formatThaiDate(f.fuelDate),
                      รถ: f.callsign,
                      สถานีบริการ: f.stationName,
                      ชนิดน้ำมัน: f.fuelType,
                      จำนวนลิตร: f.liters,
                      บาทต่อลิตร: f.pricePerLiter,
                      ยอดเงินบาท: f.amount,
                      เลขไมล์: f.mileage,
                      อัตราสิ้นเปลือง_กมต่อลิตร: f.kmPerLiter || '-',
                      ผู้เติม: f.driverName,
                    })),
                    'รายงานการเติมน้ำมัน',
                    `fleet-fuel-${new Date().toISOString().slice(0, 10)}`
                  )
                }
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                Excel
              </button>
              <button
                type="button"
                onClick={openAddFuel}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#0F2744] rounded-lg hover:bg-[#16365C] whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                บันทึกการเติมน้ำมัน
              </button>
            </>
          )}
        </div>
      </div>

      {subTab === 'missions' ? (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4">วัน / เวลาออก-กลับ</th>
                  <th className="py-3 px-4">รถ / พนักงานขับรถ</th>
                  <th className="py-3 px-4">ประเภท / รายละเอียดภารกิจ</th>
                  <th className="py-3 px-4 text-right">ไมล์ออก - กลับ (ระยะทาง)</th>
                  <th className="py-3 px-4">สถานะ</th>
                  <th className="py-3 px-4 text-right">จัดการ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs text-slate-800">
                {filteredMissions.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-slate-500">
                      ยังไม่มีบันทึกการใช้รถ / ออกปฏิบัติภารกิจ
                    </td>
                  </tr>
                ) : (
                  filteredMissions.map((m) => (
                    <tr key={m.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4 whitespace-nowrap tabular-nums">
                        <div className="font-medium text-slate-900">
                          {formatThaiDate(m.missionDate)}
                        </div>
                        <div className="text-slate-500">
                          {m.startTime} - {m.endTime || 'กำลังปฏิบัติเหตุ'}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900">{m.callsign}</div>
                        <div className="text-slate-500">
                          พขร.: {m.driverName}
                          {m.crewNames ? ` · ${m.crewNames}` : ''}
                        </div>
                      </td>
                      <td className="py-3 px-4 max-w-xs">
                        <div className="font-semibold text-blue-900">{m.missionType}</div>
                        <div className="text-slate-700">{m.missionDetail}</div>
                        {(m.originLocation || m.destinationLocation) && (
                          <div className="text-slate-400 truncate">
                            {m.originLocation || '-'} → {m.destinationLocation || '-'}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                        <div>
                          {m.startMileage.toLocaleString('th-TH')} →{' '}
                          {m.endMileage !== undefined ? m.endMileage.toLocaleString('th-TH') : '...'}
                        </div>
                        {m.totalDistance !== undefined && (
                          <div className="text-emerald-700 font-semibold">
                            +{m.totalDistance.toLocaleString('th-TH')} กม.
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span
                          className={`font-semibold ${
                            m.status === 'completed'
                              ? 'text-emerald-700'
                              : m.status === 'active'
                                ? 'text-amber-700'
                                : 'text-slate-400'
                          }`}
                        >
                          {m.status === 'completed'
                            ? 'เสร็จสิ้นภารกิจ'
                            : m.status === 'active'
                              ? 'กำลังออกเหตุ'
                              : 'ยกเลิก'}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          {m.status === 'active' && (
                            <button
                              type="button"
                              onClick={() => {
                                setCompleteTarget(m);
                                setCompleteEndTime(new Date().toTimeString().slice(0, 5));
                                setCompleteEndMileage(String(m.startMileage + 10));
                                setCompleteNotes('');
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-md hover:bg-emerald-100"
                            >
                              <CheckCircle2 className="w-3 h-3" />
                              ปิดภารกิจ/ลงไมล์กลับ
                            </button>
                          )}
                          {canManageFleet && (
                            <button
                              type="button"
                              onClick={() => void onDeleteMission(m.id)}
                              className="p-1.5 text-slate-500 hover:text-red-700 hover:bg-red-50 rounded-md"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {/* Fuel Summary Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-xs text-slate-500">ค่าน้ำมันประจำเดือนนี้</div>
              <div className="font-display text-xl font-bold text-slate-900 tabular-nums mt-1">
                {fuelComparison.monthlyTotal.toLocaleString('th-TH')} ฿
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-xs text-slate-500">ค่าน้ำมันสะสมทั้งปี {Number(currentYear) + 543}</div>
              <div className="font-display text-xl font-bold text-slate-900 tabular-nums mt-1">
                {fuelComparison.yearlyTotal.toLocaleString('th-TH')} ฿
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-xs text-slate-500">จำนวนครั้งที่บันทึกเติมน้ำมัน</div>
              <div className="font-display text-xl font-bold text-blue-900 tabular-nums mt-1">
                {filteredFuel.length} ครั้ง
              </div>
            </div>
          </div>

          {/* Per-Vehicle Fuel Efficiency Comparison */}
          {fuelComparison.perVehicle.some((r) => r.refuelCount > 0) && (
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 flex items-center gap-2">
                <Fuel className="w-4 h-4 text-blue-900" />
                <span className="text-xs font-semibold text-slate-900">
                  เปรียบเทียบอัตราสิ้นเปลืองและค่าใช้จ่ายรายคัน
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                      <th className="py-2.5 px-4">รถ</th>
                      <th className="py-2.5 px-4 text-right">ครั้งที่เติม</th>
                      <th className="py-2.5 px-4 text-right">ปริมาณรวม (ลิตร)</th>
                      <th className="py-2.5 px-4 text-right">ยอดเงินรวม (฿)</th>
                      <th className="py-2.5 px-4 text-right">เฉลี่ย (กม./ลิตร)</th>
                      <th className="py-2.5 px-4 text-right">ต้นทุน (บาท/กม.)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs">
                    {fuelComparison.perVehicle
                      .filter((r) => r.refuelCount > 0)
                      .map((r) => (
                        <tr key={r.vehicle.id}>
                          <td className="py-2.5 px-4 font-medium text-slate-900">
                            {r.vehicle.callsign} ({r.vehicle.plateNumber})
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                            {r.refuelCount}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                            {r.totalLiters.toLocaleString('th-TH')}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono font-semibold tabular-nums">
                            {r.totalAmount.toLocaleString('th-TH')}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono text-emerald-700 tabular-nums">
                            {r.avgKmPerLiter > 0 ? `${r.avgKmPerLiter} กม./ล.` : '-'}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                            {r.bahtPerKm > 0 ? `${r.bahtPerKm} ฿/กม.` : '-'}
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Fuel Log Table */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                    <th className="py-3 px-4">วันที่</th>
                    <th className="py-3 px-4">รถ / ปั๊มน้ำมัน</th>
                    <th className="py-3 px-4">ชนิดน้ำมัน</th>
                    <th className="py-3 px-4 text-right">ลิตร (ราคา/ล.)</th>
                    <th className="py-3 px-4 text-right">ยอดเงิน</th>
                    <th className="py-3 px-4 text-right">เลขไมล์ / อัตราสิ้นเปลือง</th>
                    <th className="py-3 px-4 text-right">จัดการ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs text-slate-800">
                  {filteredFuel.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-10 text-center text-slate-500">
                        ยังไม่มีบันทึกการเติมน้ำมันเชื้อเพลิง
                      </td>
                    </tr>
                  ) : (
                    filteredFuel.map((f) => (
                      <tr key={f.id} className="hover:bg-slate-50/70">
                        <td className="py-3 px-4 whitespace-nowrap tabular-nums">
                          {formatThaiDate(f.fuelDate)}
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-semibold text-slate-900">{f.callsign}</div>
                          <div className="text-slate-500">
                            {f.stationName} · พขร.: {f.driverName}
                          </div>
                        </td>
                        <td className="py-3 px-4">{f.fuelType}</td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums">
                          {f.liters.toLocaleString('th-TH')} ล. ({f.pricePerLiter} ฿)
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-semibold tabular-nums">
                          {f.amount.toLocaleString('th-TH')} ฿
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums">
                          <div>{f.mileage.toLocaleString('th-TH')} กม.</div>
                          {f.kmPerLiter ? (
                            <div className="text-emerald-700 font-semibold">
                              {f.kmPerLiter} กม./ลิตร ({f.distanceKm} กม.)
                            </div>
                          ) : null}
                        </td>
                        <td className="py-3 px-4 text-right">
                          {canManageFleet && (
                            <button
                              type="button"
                              onClick={() => void onDeleteFuelLog(f.id)}
                              className="p-1.5 text-slate-500 hover:text-red-700 hover:bg-red-50 rounded-md"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Start Mission Modal */}
      {missionModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-xl max-h-[92vh] flex flex-col overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="font-display text-base font-semibold text-slate-900">
                บันทึกการใช้รถ / ออกปฏิบัติภารกิจ
              </h3>
              <button
                type="button"
                onClick={() => setMissionModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveNewMission} className="p-5 space-y-3.5 overflow-y-auto">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">ยานพาหนะ *</label>
                  <select
                    required
                    value={mVehicleId}
                    onChange={(e) => {
                      setMVehicleId(e.target.value);
                      const v = vehicles.find((item) => item.id === e.target.value);
                      if (v) {
                        setMStartMileage(String(v.mileage || 0));
                        setMDriverName(v.driverName);
                        setMCrewNames(v.crewNames || '');
                      }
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
                  <label className="block text-xs font-medium text-slate-700 mb-1">ประเภทภารกิจ *</label>
                  <select
                    value={mType}
                    onChange={(e) => setMType(e.target.value as VehicleMissionType)}
                    className="w-full h-9 px-3 text-xs bg-white border border-slate-300 rounded-lg"
                  >
                    {MISSION_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">วันที่ *</label>
                  <input
                    type="date"
                    required
                    value={mDate}
                    onChange={(e) => setMDate(e.target.value)}
                    className="w-full h-9 px-2.5 text-xs border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">เวลาออก *</label>
                  <input
                    type="time"
                    required
                    value={mStartTime}
                    onChange={(e) => setMStartTime(e.target.value)}
                    className="w-full h-9 px-2.5 text-xs border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">เลขไมล์ก่อนออก *</label>
                  <input
                    type="number"
                    min={0}
                    required
                    value={mStartMileage}
                    onChange={(e) => setMStartMileage(e.target.value)}
                    className="w-full h-9 px-2.5 text-xs font-mono border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">สถานะบันทึก</label>
                  <select
                    value={mStatus}
                    onChange={(e) => setMStatus(e.target.value as 'active' | 'completed')}
                    className="w-full h-9 px-2.5 text-xs bg-white border border-slate-300 rounded-lg"
                  >
                    <option value="active">กำลังออกเหตุ</option>
                    <option value="completed">เสร็จสิ้นภารกิจแล้ว</option>
                  </select>
                </div>
              </div>

              {mStatus === 'completed' && (
                <div className="grid grid-cols-2 gap-3 p-3 bg-slate-50 border border-slate-200 rounded-lg">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">เวลากลับถึงฐาน</label>
                    <input
                      type="time"
                      value={mEndTime}
                      onChange={(e) => setMEndTime(e.target.value)}
                      className="w-full h-9 px-2.5 text-xs bg-white border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">เลขไมล์หลังกลับ</label>
                    <input
                      type="number"
                      min={Number(mStartMileage) || 0}
                      required
                      value={mEndMileage}
                      onChange={(e) => setMEndMileage(e.target.value)}
                      className="w-full h-9 px-2.5 text-xs font-mono bg-white border border-slate-300 rounded-lg"
                    />
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">พนักงานขับรถ *</label>
                  <input
                    type="text"
                    required
                    list="mission-staff-list"
                    value={mDriverName}
                    onChange={(e) => setMDriverName(e.target.value)}
                    className="w-full h-9 px-3 text-xs border border-slate-300 rounded-lg"
                  />
                  <datalist id="mission-staff-list">
                    {activeStaff.map((s) => (
                      <option key={s.id} value={s.fullName} />
                    ))}
                  </datalist>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">เจ้าหน้าที่ร่วมทีม</label>
                  <input
                    type="text"
                    value={mCrewNames}
                    onChange={(e) => setMCrewNames(e.target.value)}
                    className="w-full h-9 px-3 text-xs border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">จุดเริ่มต้น</label>
                  <input
                    type="text"
                    value={mOrigin}
                    onChange={(e) => setMOrigin(e.target.value)}
                    className="w-full h-9 px-3 text-xs border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">ปลายทาง / พื้นที่เหตุ</label>
                  <input
                    type="text"
                    value={mDestination}
                    onChange={(e) => setMDestination(e.target.value)}
                    placeholder="เช่น รพ.สมุทรปราการ / ถ.สุขุมวิท กม.32"
                    className="w-full h-9 px-3 text-xs border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  รายละเอียดภารกิจ * (ไม่ระบุข้อมูลส่วนบุคคลผู้ป่วย)
                </label>
                <textarea
                  rows={2}
                  required
                  value={mDetail}
                  onChange={(e) => setMDetail(e.target.value)}
                  placeholder="เช่น ออกเหตุรับแจ้ง 1669 บริเวณแยกเทพารักษ์"
                  className="w-full p-2.5 text-xs border border-slate-300 rounded-lg"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setMissionModalOpen(false)}
                  className="px-4 py-2 text-xs border border-slate-300 rounded-lg"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-medium text-white bg-[#0F2744] rounded-lg"
                >
                  บันทึกภารกิจการใช้รถ
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Complete Active Mission Modal */}
      {completeTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleCompleteMissionSubmit}
            className="bg-white border border-slate-200 rounded-xl w-full max-w-md p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-semibold text-slate-900">
                ปิดภารกิจ · {completeTarget.callsign}
              </h3>
              <button
                type="button"
                onClick={() => setCompleteTarget(null)}
                className="p-1 text-slate-500 hover:bg-slate-100 rounded"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="text-xs text-slate-600">
              ไมล์ก่อนออก: <strong className="font-mono">{completeTarget.startMileage.toLocaleString('th-TH')} กม.</strong>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">เวลากลับถึงฐาน</label>
                <input
                  type="time"
                  required
                  value={completeEndTime}
                  onChange={(e) => setCompleteEndTime(e.target.value)}
                  className="w-full h-9 px-3 text-xs border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">เลขไมล์หลังกลับ *</label>
                <input
                  type="number"
                  required
                  min={completeTarget.startMileage}
                  value={completeEndMileage}
                  onChange={(e) => setCompleteEndMileage(e.target.value)}
                  className="w-full h-9 px-3 text-xs font-mono border border-slate-300 rounded-lg"
                />
              </div>
            </div>
            <div className="text-xs text-emerald-800 font-medium">
              ระยะทางรวมภารกิจนี้:{' '}
              {Math.max(0, (Number(completeEndMileage) || 0) - completeTarget.startMileage).toLocaleString('th-TH')} กม.
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">หมายเหตุเพิ่มเติม</label>
              <input
                type="text"
                value={completeNotes}
                onChange={(e) => setCompleteNotes(e.target.value)}
                className="w-full h-9 px-3 text-xs border border-slate-300 rounded-lg"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setCompleteTarget(null)}
                className="px-4 py-2 text-xs border border-slate-300 rounded-lg"
              >
                ยกเลิก
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-medium text-white bg-emerald-700 rounded-lg hover:bg-emerald-800"
              >
                ยืนยันปิดภารกิจ & อัปเดตไมล์รถ
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Add Fuel Log Modal */}
      {fuelModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-lg max-h-[90vh] flex flex-col overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="font-display text-base font-semibold text-slate-900">
                บันทึกการเติมน้ำมันเชื้อเพลิง
              </h3>
              <button
                type="button"
                onClick={() => setFuelModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveFuelSubmit} className="p-5 space-y-3.5 overflow-y-auto">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">ยานพาหนะ *</label>
                  <select
                    required
                    value={fVehicleId}
                    onChange={(e) => {
                      setFVehicleId(e.target.value);
                      const v = vehicles.find((item) => item.id === e.target.value);
                      if (v) {
                        setFMileage(String(v.mileage || 0));
                        setFDriverName(v.driverName);
                      }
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
                  <label className="block text-xs font-medium text-slate-700 mb-1">วันที่เติม *</label>
                  <input
                    type="date"
                    required
                    value={fDate}
                    onChange={(e) => setFDate(e.target.value)}
                    className="w-full h-9 px-3 text-xs border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">สถานีบริการ / ปั๊ม *</label>
                  <input
                    type="text"
                    required
                    value={fStationName}
                    onChange={(e) => setFStationName(e.target.value)}
                    placeholder="เช่น ปตท. บางปู"
                    className="w-full h-9 px-3 text-xs border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">ประเภทน้ำมัน *</label>
                  <select
                    value={fType}
                    onChange={(e) => setFType(e.target.value as FuelType)}
                    className="w-full h-9 px-3 text-xs bg-white border border-slate-300 rounded-lg"
                  >
                    {FUEL_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">จำนวน (ลิตร) *</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.1"
                    required
                    value={fLiters}
                    onChange={(e) => {
                      setFLiters(e.target.value);
                      recalcFuelAmount(e.target.value, fPricePerLiter);
                    }}
                    className="w-full h-9 px-2.5 text-xs font-mono border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">ราคา/ลิตร (฿)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={fPricePerLiter}
                    onChange={(e) => {
                      setFPricePerLiter(e.target.value);
                      recalcFuelAmount(fLiters, e.target.value);
                    }}
                    className="w-full h-9 px-2.5 text-xs font-mono border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">ยอดเงินรวม (฿) *</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={fAmount}
                    onChange={(e) => setFAmount(e.target.value)}
                    className="w-full h-9 px-2.5 text-xs font-mono font-semibold border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">เลขไมล์ขณะเติม *</label>
                  <input
                    type="number"
                    min={0}
                    required
                    value={fMileage}
                    onChange={(e) => setFMileage(e.target.value)}
                    className="w-full h-9 px-2.5 text-xs font-mono border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">ผู้เติม / พขร. *</label>
                  <input
                    type="text"
                    required
                    value={fDriverName}
                    onChange={(e) => setFDriverName(e.target.value)}
                    className="w-full h-9 px-2.5 text-xs border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">เลขที่บิลน้ำมัน</label>
                  <input
                    type="text"
                    value={fReceiptRef}
                    onChange={(e) => setFReceiptRef(e.target.value)}
                    className="w-full h-9 px-2.5 text-xs border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setFuelModalOpen(false)}
                  className="px-4 py-2 text-xs border border-slate-300 rounded-lg"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-medium text-white bg-[#0F2744] rounded-lg"
                >
                  บันทึกการเติมน้ำมัน
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
