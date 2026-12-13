import React, { useMemo } from 'react';
import {
  AlertTriangle,
  Ambulance,
  FileSpreadsheet,
  Fuel,
  MapPin,
  Printer,
  Route,
  Wrench,
} from 'lucide-react';
import {
  FLEET_VEHICLE_CATEGORIES,
  FleetAlertItem,
  MISSION_TYPES,
  VEHICLE_STATUS_LABELS,
  formatVehicleTypeLabel,
} from '../data/fleetData';
import {
  FuelLogRecord,
  RepairRequest,
  Vehicle,
  VehicleInspection,
  VehicleMaintenanceRecord,
  VehicleMissionRecord,
  VehicleTireRecord,
} from '../types/eoffice';
import { escapeHtml, exportToExcel, renderOfficialHeaderHtml } from '../utils/exportUtils';
import { formatThaiDate } from '../utils/leaveCalculator';

interface FleetDashboardTabProps {
  vehicles: Vehicle[];
  inspections: VehicleInspection[];
  maintenance: VehicleMaintenanceRecord[];
  missions: VehicleMissionRecord[];
  fuelLogs: FuelLogRecord[];
  tires: VehicleTireRecord[];
  repairs: RepairRequest[];
  alerts: FleetAlertItem[];
  onNavigateTab: (tab: string) => void;
  openPrintPreview: (
    title: string,
    fileName: string,
    htmlContent: string,
    orientation?: 'portrait' | 'landscape'
  ) => void;
}

export const FleetDashboardTab: React.FC<FleetDashboardTabProps> = ({
  vehicles,
  inspections,
  maintenance,
  missions,
  fuelLogs,
  repairs,
  alerts,
  onNavigateTab,
  openPrintPreview,
}) => {
  const currentMonth = new Date().toISOString().slice(0, 7);

  const summary = useMemo(() => {
    const readyCount = vehicles.filter((v) => v.status === 'ready').length;
    const onMissionCount = vehicles.filter((v) => v.status === 'on_mission').length;
    const maintenanceVehiclesCount = vehicles.filter((v) => v.status === 'maintenance').length;
    const openVehicleRepairs = repairs.filter(
      (r) =>
        r.category === 'vehicle' &&
        (r.status === 'pending' || r.status === 'in_progress' || r.status === 'external_repair')
    ).length;

    const totalMaintenanceCost = maintenance.reduce((s, m) => s + Number(m.cost || 0), 0);
    const totalFuelCostAll = fuelLogs.reduce((s, f) => s + Number(f.amount || 0), 0);
    const monthlyFuelCost = fuelLogs
      .filter((f) => f.fuelDate.startsWith(currentMonth))
      .reduce((s, f) => s + Number(f.amount || 0), 0);
    const monthlyLiters = fuelLogs
      .filter((f) => f.fuelDate.startsWith(currentMonth))
      .reduce((s, f) => s + Number(f.liters || 0), 0);

    const totalDistance = missions.reduce((s, m) => s + Number(m.totalDistance || 0), 0);
    const activeMissions = missions.filter((m) => m.status === 'active').length;

    return {
      readyCount,
      onMissionCount,
      maintenanceVehiclesCount,
      openVehicleRepairs,
      totalMaintenanceCost,
      totalFuelCostAll,
      monthlyFuelCost,
      monthlyLiters,
      totalDistance,
      activeMissions,
    };
  }, [vehicles, repairs, maintenance, fuelLogs, missions, currentMonth]);

  const missionsByType = useMemo(() => {
    const counts: Record<string, number> = {};
    MISSION_TYPES.forEach((t) => {
      counts[t] = 0;
    });
    missions.forEach((m) => {
      counts[m.missionType] = (counts[m.missionType] || 0) + 1;
    });
    return MISSION_TYPES.map((t) => ({ type: t, count: counts[t] || 0 }));
  }, [missions]);

  const vehicleStatsRows = useMemo(() => {
    return vehicles.map((v) => {
      const vMissions = missions.filter((m) => m.vehicleId === v.id);
      const vFuel = fuelLogs.filter((f) => f.vehicleId === v.id);
      const vMaint = maintenance.filter((m) => m.vehicleId === v.id);
      const vInsp = inspections.find((i) => i.vehicleId === v.id);

      const km = vMissions.reduce((s, m) => s + Number(m.totalDistance || 0), 0);
      const fuelCost = vFuel.reduce((s, f) => s + Number(f.amount || 0), 0);
      const maintCost = vMaint.reduce((s, m) => s + Number(m.cost || 0), 0);
      return {
        vehicle: v,
        missionCount: vMissions.length,
        distanceKm: km,
        fuelCost,
        maintCost,
        lastInspection: vInsp,
      };
    });
  }, [vehicles, missions, fuelLogs, maintenance, inspections]);

  const handleExportExecutiveExcel = () => {
    const rows = vehicleStatsRows.map((row) => ({
      รหัสรถ: row.vehicle.vehicleNo || '-',
      นามเรียกขาน: row.vehicle.callsign,
      ทะเบียน: row.vehicle.plateNumber,
      ประเภทรถ: formatVehicleTypeLabel(row.vehicle.vehicleType),
      สถานะ: VEHICLE_STATUS_LABELS[row.vehicle.status],
      เลขไมล์ล่าสุด: row.vehicle.mileage || 0,
      จำนวนภารกิจ: row.missionCount,
      ระยะทางภารกิจรวม_กม: row.distanceKm,
      ค่าน้ำมันรวม_บาท: row.fuelCost,
      ค่าซ่อมบำรุงรวม_บาท: row.maintCost,
      วันหมดอายุภาษี: row.vehicle.documents?.taxExpiry || '-',
      วันหมดอายุพรบ: row.vehicle.documents?.prbExpiry || '-',
      วันหมดอายุประกันภัย: row.vehicle.documents?.insuranceExpiry || '-',
    }));
    exportToExcel(
      rows,
      'สรุปยานพาหนะผู้บริหาร',
      `fleet-executive-${new Date().toISOString().slice(0, 10)}`
    );
  };

  const handlePrintExecutivePdf = () => {
    const rowsHtml = vehicleStatsRows
      .map(
        (r, idx) => `
        <tr>
          <td style="padding:6px 8px;border:1px solid #cbd5e1;text-align:center;">${idx + 1}</td>
          <td style="padding:6px 8px;border:1px solid #cbd5e1;">${escapeHtml(r.vehicle.callsign)} (${escapeHtml(r.vehicle.plateNumber)})</td>
          <td style="padding:6px 8px;border:1px solid #cbd5e1;">${escapeHtml(formatVehicleTypeLabel(r.vehicle.vehicleType))}</td>
          <td style="padding:6px 8px;border:1px solid #cbd5e1;">${escapeHtml(VEHICLE_STATUS_LABELS[r.vehicle.status])}</td>
          <td style="padding:6px 8px;border:1px solid #cbd5e1;text-align:right;">${(r.vehicle.mileage || 0).toLocaleString('th-TH')}</td>
          <td style="padding:6px 8px;border:1px solid #cbd5e1;text-align:right;">${r.missionCount}</td>
          <td style="padding:6px 8px;border:1px solid #cbd5e1;text-align:right;">${r.fuelCost.toLocaleString('th-TH')}</td>
          <td style="padding:6px 8px;border:1px solid #cbd5e1;text-align:right;">${r.maintCost.toLocaleString('th-TH')}</td>
        </tr>
      `
      )
      .join('');

    const html = `
      ${renderOfficialHeaderHtml('รายงานสรุปยานพาหนะกู้ชีพ-กู้ภัย สำหรับผู้บริหาร')}
      <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin:12px 0 16px;font-size:13px;">
        <div style="padding:8px;border:1px solid #cbd5e1;border-radius:6px;">
          <div style="color:#64748b;">จำนวนรถทั้งหมด</div>
          <div style="font-size:18px;font-weight:700;">${vehicles.length} คัน</div>
        </div>
        <div style="padding:8px;border:1px solid #cbd5e1;border-radius:6px;">
          <div style="color:#64748b;">รถพร้อมปฏิบัติการ</div>
          <div style="font-size:18px;font-weight:700;color:#047857;">${summary.readyCount} คัน</div>
        </div>
        <div style="padding:8px;border:1px solid #cbd5e1;border-radius:6px;">
          <div style="color:#64748b;">ค่าซ่อมบำรุงรวม</div>
          <div style="font-size:18px;font-weight:700;">${summary.totalMaintenanceCost.toLocaleString('th-TH')} ฿</div>
        </div>
        <div style="padding:8px;border:1px solid #cbd5e1;border-radius:6px;">
          <div style="color:#64748b;">ค่าน้ำมันเดือนนี้</div>
          <div style="font-size:18px;font-weight:700;">${summary.monthlyFuelCost.toLocaleString('th-TH')} ฿</div>
        </div>
      </div>
      <table style="width:100%;border-collapse:collapse;font-size:12px;">
        <thead>
          <tr style="background:#f1f5f9;">
            <th style="padding:6px 8px;border:1px solid #cbd5e1;">ที่</th>
            <th style="padding:6px 8px;border:1px solid #cbd5e1;">รถ / ทะเบียน</th>
            <th style="padding:6px 8px;border:1px solid #cbd5e1;">ประเภท</th>
            <th style="padding:6px 8px;border:1px solid #cbd5e1;">สถานะ</th>
            <th style="padding:6px 8px;border:1px solid #cbd5e1;text-align:right;">เลขไมล์ (กม.)</th>
            <th style="padding:6px 8px;border:1px solid #cbd5e1;text-align:right;">ภารกิจ (ครั้ง)</th>
            <th style="padding:6px 8px;border:1px solid #cbd5e1;text-align:right;">ค่าน้ำมัน (฿)</th>
            <th style="padding:6px 8px;border:1px solid #cbd5e1;text-align:right;">ค่าซ่อมบำรุง (฿)</th>
          </tr>
        </thead>
        <tbody>${rowsHtml || '<tr><td colspan="8" style="padding:12px;text-align:center;">ไม่มีข้อมูลยานพาหนะ</td></tr>'}</tbody>
      </table>
    `;
    openPrintPreview('รายงานบริหารจัดการยานพาหนะ', 'fleet_executive_report', html, 'landscape');
  };

  return (
    <div className="space-y-5">
      {/* Executive Actions Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="font-display text-sm font-semibold text-slate-900">
            Dashboard ผู้บริหาร — ภาพรวมความพร้อมยานพาหนะและค่าใช้จ่าย
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            ข้อมูลแบบเรียลไทม์: สถานะรถ เอกสารประจำรถ ค่าบำรุงรักษา น้ำมันเชื้อเพลิง และสถิติภารกิจกู้ชีพ-กู้ภัย
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handlePrintExecutivePdf}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-white bg-[#0F2744] rounded-lg hover:bg-[#16365C] whitespace-nowrap"
          >
            <Printer className="w-3.5 h-3.5" />
            พิมพ์รายงานบริหาร (PDF)
          </button>
          <button
            type="button"
            onClick={handleExportExecutiveExcel}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100 whitespace-nowrap"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            ส่งออก Excel
          </button>
        </div>
      </div>

      {/* Primary KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3.5">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>รถทั้งหมดในระบบ</span>
            <Ambulance className="w-4 h-4 text-blue-900" />
          </div>
          <div className="font-display text-2xl font-bold text-slate-900 tabular-nums mt-2">
            {vehicles.length} คัน
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            ออกเหตุ {summary.onMissionCount} · งดใช้ {summary.maintenanceVehiclesCount}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>รถพร้อมปฏิบัติการ</span>
            <MapPin className="w-4 h-4 text-emerald-700" />
          </div>
          <div className="font-display text-2xl font-bold text-emerald-700 tabular-nums mt-2">
            {summary.readyCount} คัน
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            อัตราความพร้อม{' '}
            {vehicles.length > 0 ? Math.round((summary.readyCount / vehicles.length) * 100) : 0}%
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>กำลังซ่อม / แจ้งซ่อม</span>
            <Wrench className="w-4 h-4 text-amber-700" />
          </div>
          <div className="font-display text-2xl font-bold text-amber-700 tabular-nums mt-2">
            {summary.openVehicleRepairs} งาน
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            รถอยู่ระหว่างซ่อม {summary.maintenanceVehiclesCount} คัน
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>แจ้งเตือนเอกสาร/PM/ยาง</span>
            <AlertTriangle className="w-4 h-4 text-red-700" />
          </div>
          <div className="font-display text-2xl font-bold text-red-700 tabular-nums mt-2">
            {alerts.length} รายการ
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            เกินกำหนด {alerts.filter((a) => a.severity === 'overdue').length} รายการ
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>ค่าซ่อมบำรุงรวม</span>
            <Wrench className="w-4 h-4 text-slate-600" />
          </div>
          <div className="font-display text-2xl font-bold text-slate-900 tabular-nums mt-2">
            {summary.totalMaintenanceCost.toLocaleString('th-TH')} ฿
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            บันทึกบำรุงรักษา {maintenance.length} ครั้ง
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>ค่าน้ำมันเดือนนี้</span>
            <Fuel className="w-4 h-4 text-blue-800" />
          </div>
          <div className="font-display text-2xl font-bold text-slate-900 tabular-nums mt-2">
            {summary.monthlyFuelCost.toLocaleString('th-TH')} ฿
          </div>
          <div className="text-[11px] text-slate-500 mt-1 tabular-nums">
            {summary.monthlyLiters.toLocaleString('th-TH')} ลิตร · สะสม {summary.totalFuelCostAll.toLocaleString('th-TH')} ฿
          </div>
        </div>
      </div>

      {/* Priority Alerts & Mission Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
            <h4 className="font-display text-sm font-semibold text-slate-900">
              แจ้งเตือนสำคัญ (ภาษี พ.ร.บ. ประกัน PM ยาง และแจ้งซ่อม)
            </h4>
            <button
              type="button"
              onClick={() => onNavigateTab('vehicles')}
              className="text-xs font-medium text-blue-900 hover:underline whitespace-nowrap"
            >
              จัดการทะเบียนรถ →
            </button>
          </div>
          <div className="divide-y divide-slate-100 max-h-80 overflow-y-auto">
            {alerts.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                ไม่พบรายการแจ้งเตือนเร่งด่วน เอกสารและรอบบำรุงรักษาทุกรายการอยู่ในเกณฑ์ปกติ
              </div>
            ) : (
              alerts.slice(0, 12).map((alert) => (
                <div key={alert.id} className="px-5 py-3 flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-slate-900 truncate">
                      {alert.title}
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5">{alert.detail}</div>
                  </div>
                  <span
                    className={`text-[11px] font-semibold whitespace-nowrap shrink-0 ${
                      alert.severity === 'overdue'
                        ? 'text-red-700'
                        : alert.severity === 'urgent'
                          ? 'text-amber-700'
                          : 'text-blue-800'
                    }`}
                  >
                    {alert.severity === 'overdue'
                      ? 'เกินกำหนด'
                      : alert.severity === 'urgent'
                        ? 'เร่งด่วน'
                        : 'ใกล้ครบกำหนด'}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Route className="w-4 h-4 text-blue-900" />
              <h4 className="font-display text-sm font-semibold text-slate-900">
                สถิติภารกิจการใช้งานรถ ({missions.length} เที่ยว · {summary.totalDistance.toLocaleString('th-TH')} กม.)
              </h4>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab('missions_fuel')}
              className="text-xs font-medium text-blue-900 hover:underline whitespace-nowrap"
            >
              ดูบันทึกภารกิจ →
            </button>
          </div>
          <div className="p-5 space-y-3">
            {missionsByType.map((row) => {
              const pct = missions.length > 0 ? Math.round((row.count / missions.length) * 100) : 0;
              return (
                <div key={row.type} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-800">{row.type}</span>
                    <span className="font-mono text-slate-600 tabular-nums">
                      {row.count} ครั้ง ({pct}%)
                    </span>
                  </div>
                  <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[#0F2744] rounded-full transition-all"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}

            <div className="pt-3 border-t border-slate-100 grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
              {FLEET_VEHICLE_CATEGORIES.slice(0, 4).map((cat) => {
                const count = vehicles.filter(
                  (v) => v.vehicleType === cat.value || v.vehicleType === cat.shortCode
                ).length;
                return (
                  <div key={cat.value} className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg">
                    <div className="text-[11px] text-slate-500 truncate">{cat.value}</div>
                    <div className="font-display text-base font-bold text-slate-900 tabular-nums">
                      {count} คัน
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Per-Vehicle Cost & Readiness Comparison Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
          <h4 className="font-display text-sm font-semibold text-slate-900">
            สรุปความพร้อม ระยะทาง และค่าใช้จ่ายรายคัน
          </h4>
          <span className="text-xs text-slate-500 tabular-nums">ทั้งหมด {vehicles.length} คัน</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                <th className="py-3 px-4">ยานพาหนะ / ทะเบียน</th>
                <th className="py-3 px-4">ประเภท</th>
                <th className="py-3 px-4">สถานะ</th>
                <th className="py-3 px-4 text-right">เลขไมล์ล่าสุด</th>
                <th className="py-3 px-4 text-right">ภารกิจ (กม.)</th>
                <th className="py-3 px-4 text-right">ค่าน้ำมัน (฿)</th>
                <th className="py-3 px-4 text-right">ค่าซ่อมบำรุง (฿)</th>
                <th className="py-3 px-4">ตรวจสภาพล่าสุด</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs text-slate-800">
              {vehicleStatsRows.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-slate-500">
                    ยังไม่มีข้อมูลรถในระบบ กรุณาเพิ่มรถพยาบาลหรือกู้ภัยในแท็บทะเบียนยานพาหนะ
                  </td>
                </tr>
              ) : (
                vehicleStatsRows.map((row) => (
                  <tr key={row.vehicle.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-900">{row.vehicle.callsign}</div>
                      <div className="text-slate-500">
                        {row.vehicle.vehicleNo ? `${row.vehicle.vehicleNo} · ` : ''}
                        {row.vehicle.plateNumber}
                      </div>
                    </td>
                    <td className="py-3 px-4">{formatVehicleTypeLabel(row.vehicle.vehicleType)}</td>
                    <td className="py-3 px-4">
                      <span
                        className={`font-medium ${
                          row.vehicle.status === 'ready'
                            ? 'text-emerald-700'
                            : row.vehicle.status === 'on_mission'
                              ? 'text-amber-700'
                              : 'text-red-700'
                        }`}
                      >
                        {VEHICLE_STATUS_LABELS[row.vehicle.status]}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">
                      {(row.vehicle.mileage || 0).toLocaleString('th-TH')}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">
                      {row.missionCount} เที่ยว ({row.distanceKm.toLocaleString('th-TH')})
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">
                      {row.fuelCost.toLocaleString('th-TH')}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">
                      {row.maintCost.toLocaleString('th-TH')}
                    </td>
                    <td className="py-3 px-4">
                      {row.lastInspection ? (
                        <div>
                          <span
                            className={
                              row.lastInspection.overallStatus === 'pass'
                                ? 'text-emerald-700 font-medium'
                                : 'text-amber-700 font-medium'
                            }
                          >
                            {row.lastInspection.overallStatus === 'pass' ? 'ผ่าน' : 'พบจุดซ่อม'}
                          </span>
                          <span className="text-slate-400 ml-1.5">
                            {formatThaiDate(row.lastInspection.inspectionDate)}
                          </span>
                        </div>
                      ) : (
                        <span className="text-slate-400">ยังไม่เคยตรวจ</span>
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
  );
};
