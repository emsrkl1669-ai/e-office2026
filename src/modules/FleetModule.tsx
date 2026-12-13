import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Ambulance,
  BarChart3,
  CheckCircle2,
  CircleDot,
  ClipboardCheck,
  Edit3,
  FileWarning,
  Fuel,
  MapPin,
  PenTool,
  Plus,
  Printer,
  Search,
  Sparkles,
  Stethoscope,
  Trash2,
  Wrench,
} from 'lucide-react';
import { useEOffice } from '../context/EOfficeContext';
import {
  FLEET_VEHICLE_CATEGORIES,
  INSPECTION_GROUP_LABELS,
  VEHICLE_STATUS_LABELS,
  buildFoundationStarterVehicles,
  computeFleetAlerts,
  diffDaysFromToday,
  formatVehicleTypeLabel,
} from '../data/fleetData';
import {
  MANAGER_NAME,
  MANAGER_POSITION,
  STANDARD_VEHICLE_TYPES,
} from '../data/seedData';
import {
  ElectronicSignature,
  FuelLogRecord,
  RepairRequest,
  Vehicle,
  VehicleInspection,
  VehicleMaintenanceRecord,
  VehicleMissionRecord,
  VehicleTireRecord,
} from '../types/eoffice';
import {
  escapeHtml,
  renderOfficialHeaderHtml,
  renderSignatureBlockHtml,
} from '../utils/exportUtils';
import { formatThaiDate } from '../utils/leaveCalculator';
import { SignaturePadModal } from '../components/SignaturePadModal';
import { FleetDashboardTab } from '../components/FleetDashboardTab';
import { FleetVehicleModal } from '../components/FleetVehicleModal';
import {
  FleetInspectionModal,
  FleetQuickRepairModal,
} from '../components/FleetInspectionModal';
import { FleetMaintenanceAndRepairTab } from '../components/FleetMaintenanceAndRepairTab';
import { FleetMissionsFuelTab } from '../components/FleetMissionsFuelTab';
import { FleetTiresTab } from '../components/FleetTiresTab';
import { FleetGpsMapTab } from '../components/FleetGpsMapTab';

type FleetTabKey =
  | 'dashboard'
  | 'vehicles'
  | 'inspections'
  | 'maintenance_repair'
  | 'missions_fuel'
  | 'tires'
  | 'gps';

export const FleetModule: React.FC = () => {
  const {
    vehicles,
    vehicleInspections,
    vehicleMaintenance,
    vehicleMissions,
    fuelLogs,
    vehicleTires,
    medicalItems,
    repairs,
    staff,
    settings,
    currentStaff,
    canApproveTier2,
    updateAppSettings,
    saveRecord,
    removeRecord,
    pushNotification,
    openPrintPreview,
  } = useEOffice();

  const [tab, setTab] = useState<FleetTabKey>('dashboard');
  const [searchTerm, setSearchTerm] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');

  // Modals
  const [vehicleModalOpen, setVehicleModalOpen] = useState(false);
  const [editingVehicle, setEditingVehicle] = useState<Vehicle | null>(null);
  const [inspectModalOpen, setInspectModalOpen] = useState(false);
  const [inspectInitialVehicle, setInspectInitialVehicle] = useState<Vehicle | null>(null);
  const [quickRepairModalOpen, setQuickRepairModalOpen] = useState(false);
  const [quickRepairVehicle, setQuickRepairVehicle] = useState<Vehicle | null>(null);
  const [approveInspTarget, setApproveInspTarget] = useState<VehicleInspection | null>(null);

  const canManageFleet =
    currentStaff?.role === 'Admin' ||
    currentStaff?.role === 'Manager' ||
    currentStaff?.role === 'Supervisor' ||
    currentStaff?.role === 'Registrar';

  const alerts = useMemo(
    () =>
      computeFleetAlerts(
        vehicles,
        vehicleTires,
        repairs,
        vehicleMaintenance,
        45
      ),
    [vehicles, vehicleTires, repairs, vehicleMaintenance]
  );

  const allVehicleTypes = useMemo(
    () =>
      Array.from(
        new Set([
          ...FLEET_VEHICLE_CATEGORIES.map((c) => c.value),
          ...STANDARD_VEHICLE_TYPES,
          ...(settings.customVehicleTypes || []),
        ])
      ),
    [settings.customVehicleTypes]
  );

  const filteredVehicles = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return vehicles.filter((v) => {
      if (
        typeFilter !== 'all' &&
        v.vehicleType !== typeFilter &&
        formatVehicleTypeLabel(v.vehicleType) !== typeFilter
      ) {
        return false;
      }
      if (!q) return true;
      return (
        v.callsign.toLowerCase().includes(q) ||
        v.plateNumber.toLowerCase().includes(q) ||
        (v.vehicleNo || '').toLowerCase().includes(q) ||
        v.station.toLowerCase().includes(q) ||
        v.driverName.toLowerCase().includes(q)
      );
    });
  }, [vehicles, searchTerm, typeFilter]);

  const sortedInspections = useMemo(
    () =>
      [...vehicleInspections].sort((a, b) =>
        b.inspectionDate.localeCompare(a.inspectionDate)
      ),
    [vehicleInspections]
  );

  const handleLoadStarterVehicles = async () => {
    if (vehicles.length > 0) return;
    const samples = buildFoundationStarterVehicles(currentStaff?.id || 'local');
    for (const v of samples) {
      await saveRecord('vehicles', v, true);
    }
    await pushNotification(
      'นำเข้าชุดรถตัวอย่างมูลนิธิฯ สำเร็จ',
      `เพิ่มรถปฏิบัติการตัวอย่าง ${samples.length} คัน พร้อมพิกัด GPS จุดจอดสมุทรปราการ`,
      'fleet_alert'
    );
  };

  const handleSaveVehicle = async (vehicle: Vehicle, isNew: boolean) => {
    await saveRecord('vehicles', vehicle, isNew);
  };

  const handleAddCustomType = async (newType: string) => {
    if (!allVehicleTypes.includes(newType)) {
      await updateAppSettings({
        ...settings,
        customVehicleTypes: [...(settings.customVehicleTypes || []), newType],
      });
    }
  };

  const handleSaveInspection = async (
    inspection: VehicleInspection,
    updatedMileage?: number,
    autoRepair?: RepairRequest
  ) => {
    await saveRecord('vehicle_inspections', inspection, true);

    const targetVeh = vehicles.find((v) => v.id === inspection.vehicleId);
    if (targetVeh && updatedMileage !== undefined && updatedMileage > (targetVeh.mileage || 0)) {
      await saveRecord('vehicles', { ...targetVeh, mileage: updatedMileage }, false);
    }

    if (autoRepair) {
      await saveRecord('repairs', autoRepair, true);
      await pushNotification(
        `ตรวจพบจุดชำรุด: ${inspection.callsign}`,
        `ระบบเปิดใบแจ้งซ่อม ${autoRepair.docNumber} อัตโนมัติ`,
        'repair'
      );
    }
    setTab('inspections');
  };

  const handleApproveInspection = async (
    insp: VehicleInspection,
    sig: ElectronicSignature
  ) => {
    await saveRecord('vehicle_inspections', { ...insp, approverSignature: sig }, false);
    await pushNotification(
      `อนุมัติผลตรวจสภาพรถ ${insp.callsign}`,
      `ลงนามรับรองโดย ${sig.signerName}`,
      'approval'
    );
  };

  const handleCreateQuickRepair = async (
    repair: RepairRequest,
    markVehicleMaintenance: boolean
  ) => {
    await saveRecord('repairs', repair, true);
    if (markVehicleMaintenance) {
      const targetVeh = vehicles.find(
        (v) => v.plateNumber === repair.locationOrPlate || repair.assetName.includes(v.callsign)
      );
      if (targetVeh) {
        await saveRecord('vehicles', { ...targetVeh, status: 'maintenance' }, false);
      }
    }
    await pushNotification(
      `แจ้งซ่อมรถออนไลน์ ${repair.docNumber}`,
      `${repair.assetName} · ${repair.issueDescription}`,
      'repair'
    );
    setTab('maintenance_repair');
  };

  const handleSaveMaintenance = async (
    rec: VehicleMaintenanceRecord,
    isNew: boolean,
    vehicleUpdate?: Partial<Vehicle>
  ) => {
    await saveRecord('maintenance', rec, isNew);
    if (vehicleUpdate) {
      const targetVeh = vehicles.find((v) => v.id === rec.vehicleId);
      if (targetVeh) {
        await saveRecord('vehicles', { ...targetVeh, ...vehicleUpdate }, false);
      }
    }
  };

  const handleSaveMission = async (
    mission: VehicleMissionRecord,
    isNew: boolean,
    vehicleUpdate?: Partial<Vehicle>
  ) => {
    await saveRecord('vehicle_missions', mission, isNew);
    if (vehicleUpdate) {
      const targetVeh = vehicles.find((v) => v.id === mission.vehicleId);
      if (targetVeh) {
        await saveRecord('vehicles', { ...targetVeh, ...vehicleUpdate }, false);
      }
    }
  };

  const handleSaveFuelLog = async (
    log: FuelLogRecord,
    isNew: boolean,
    vehicleUpdate?: Partial<Vehicle>
  ) => {
    await saveRecord('fuel_logs', log, isNew);
    if (vehicleUpdate) {
      const targetVeh = vehicles.find((v) => v.id === log.vehicleId);
      if (targetVeh) {
        await saveRecord('vehicles', { ...targetVeh, ...vehicleUpdate }, false);
      }
    }
  };

  const handleUpdateVehicleGps = async (
    vehicle: Vehicle,
    lat: number,
    lng: number,
    speedKmh: number
  ) => {
    await saveRecord(
      'vehicles',
      {
        ...vehicle,
        gpsLat: lat,
        gpsLng: lng,
        gpsSpeedKmh: speedKmh,
        gpsUpdatedAt: new Date().toISOString(),
      },
      false
    );
  };

  const printInspectionReport = (insp: VehicleInspection) => {
    const hasGroups = insp.checklist.some((c) => Boolean(c.group));
    const rowsHtml = insp.checklist
      .map((c) => {
        const groupTitle = c.group ? INSPECTION_GROUP_LABELS[c.group]?.title || '' : '';
        return `
      <tr>
        <td style="padding:5px 8px;border:1px solid #cbd5e1;text-align:center;">${c.no}</td>
        <td style="padding:5px 8px;border:1px solid #cbd5e1;">
          ${hasGroups && groupTitle ? `<div style="font-size:10px;color:#64748b;">${escapeHtml(groupTitle)}</div>` : ''}
          ${escapeHtml(c.label)}
        </td>
        <td style="padding:5px 8px;border:1px solid #cbd5e1;text-align:center;">${c.status === 'normal' ? '✓' : ''}</td>
        <td style="padding:5px 8px;border:1px solid #cbd5e1;text-align:center;">${c.status === 'warning' ? '✓' : ''}</td>
        <td style="padding:5px 8px;border:1px solid #cbd5e1;text-align:center;">${c.status === 'fail' ? '✓' : ''}</td>
        <td style="padding:5px 8px;border:1px solid #cbd5e1;">${escapeHtml(c.remark || '-')}</td>
      </tr>
    `;
      })
      .join('');

    const html = `
      ${renderOfficialHeaderHtml(`ใบตรวจสภาพรถประจำวัน (${insp.checklist.length} รายการ)`, insp.callsign)}
      <div style="font-size:13.5px;line-height:1.65;margin-bottom:10px;">
        <div><strong>นามเรียกขาน:</strong> ${escapeHtml(insp.callsign)} &nbsp;|&nbsp; <strong>ทะเบียน:</strong> ${escapeHtml(insp.plateNumber)}${insp.mileageAtInspection !== undefined ? ` &nbsp;|&nbsp; <strong>เลขไมล์:</strong> ${insp.mileageAtInspection.toLocaleString('th-TH')} กม.` : ''}</div>
        <div><strong>วันที่ตรวจ:</strong> ${escapeHtml(formatThaiDate(insp.inspectionDate))}${insp.shiftLabel ? ` &nbsp;|&nbsp; <strong>ผลัดเวร:</strong> ${escapeHtml(insp.shiftLabel)}` : ''} &nbsp;|&nbsp; <strong>ผู้ตรวจ:</strong> ${escapeHtml(insp.inspectorName)}</div>
        <div><strong>สรุปผลตรวจ:</strong> ${insp.overallStatus === 'pass' ? 'ปกติพร้อมปฏิบัติงาน' : 'พบจุดควรตรวจซ่อมบำรุง'}</div>
      </div>
      <table style="width:100%;border-collapse:collapse;font-size:12.5px;">
        <thead>
          <tr style="background:#f1f5f9;">
            <th style="padding:6px 8px;border:1px solid #cbd5e1;width:45px;">ข้อ</th>
            <th style="padding:6px 8px;border:1px solid #cbd5e1;">รายการตรวจเช็ค</th>
            <th style="padding:6px 8px;border:1px solid #cbd5e1;width:55px;">ปกติ</th>
            <th style="padding:6px 8px;border:1px solid #cbd5e1;width:65px;">ควรระวัง</th>
            <th style="padding:6px 8px;border:1px solid #cbd5e1;width:55px;">ชำรุด</th>
            <th style="padding:6px 8px;border:1px solid #cbd5e1;">หมายเหตุ</th>
          </tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
      </table>
      ${insp.notes ? `<div style="margin-top:8px;font-size:12.5px;"><strong>บันทึกเพิ่มเติม:</strong> ${escapeHtml(insp.notes)}</div>` : ''}
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:20px;margin-top:20px;">
        ${renderSignatureBlockHtml('ลายเซ็นผู้ตรวจสภาพรถ', insp.inspectorSignature, insp.inspectorName)}
        ${renderSignatureBlockHtml('ผู้อนุมัติ / รับทราบผลตรวจ', insp.approverSignature, MANAGER_NAME, MANAGER_POSITION)}
      </div>
    `;
    openPrintPreview(`ใบตรวจสภาพรถ ${insp.callsign}`, `inspection_${insp.callsign}`, html);
  };

  const TABS: {
    key: FleetTabKey;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
  }[] = [
    { key: 'dashboard', label: 'แดชบอร์ดบริหาร', icon: BarChart3, badge: alerts.length || undefined },
    { key: 'vehicles', label: `ทะเบียนรถ & เอกสาร (${vehicles.length})`, icon: Ambulance },
    { key: 'inspections', label: `ตรวจสภาพ 3 หมวด (${vehicleInspections.length})`, icon: ClipboardCheck },
    { key: 'maintenance_repair', label: 'ซ่อมบำรุง & แจ้งซ่อม', icon: Wrench },
    { key: 'missions_fuel', label: 'ภารกิจ & น้ำมัน', icon: Fuel },
    { key: 'tires', label: 'ควบคุมยางรถยนต์', icon: CircleDot },
    { key: 'gps', label: 'ติดตาม GPS', icon: MapPin },
  ];

  const getDocAlertTag = (dateStr?: string) => {
    const days = diffDaysFromToday(dateStr);
    if (days === null) return null;
    if (days < 0) return { label: `เกินกำหนด ${Math.abs(days)} วัน`, cls: 'text-red-700 font-semibold' };
    if (days <= 45) return { label: `เหลือ ${days} วัน`, cls: 'text-amber-700 font-semibold' };
    return { label: formatThaiDate(dateStr), cls: 'text-slate-600' };
  };

  return (
    <div className="space-y-5">
      {/* Header + Quick Action Buttons */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-semibold text-slate-900">
            ระบบบริหารจัดการยานพาหนะกู้ชีพ-กู้ภัย
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            ทะเบียนรถและเอกสาร · ตรวจสภาพ 3 หมวด · ซ่อมบำรุง PM · บันทึกภารกิจและน้ำมัน · ควบคุมยาง · ติดตาม GPS ออนไลน์
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setInspectInitialVehicle(vehicles[0] || null);
              setInspectModalOpen(true);
            }}
            disabled={vehicles.length === 0}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#0F2744] rounded-lg hover:bg-[#16365C] disabled:opacity-50 whitespace-nowrap"
          >
            <ClipboardCheck className="w-4 h-4" />
            ตรวจสภาพประจำวัน 3 หมวด
          </button>

          <button
            type="button"
            onClick={() => {
              setQuickRepairVehicle(vehicles[0] || null);
              setQuickRepairModalOpen(true);
            }}
            disabled={vehicles.length === 0}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-red-800 bg-red-50 border border-red-200 rounded-lg hover:bg-red-100 disabled:opacity-50 whitespace-nowrap"
          >
            <Wrench className="w-4 h-4" />
            แจ้งซ่อมออนไลน์
          </button>

          {canManageFleet && (
            <button
              type="button"
              onClick={() => {
                setEditingVehicle(null);
                setVehicleModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              ขึ้นทะเบียนรถใหม่
            </button>
          )}
        </div>
      </div>

      {/* Sub-module Navigation Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-1.5 flex items-center gap-1 overflow-x-auto">
        {TABS.map((t) => {
          const Icon = t.icon;
          const active = tab === t.key;
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => setTab(t.key)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg whitespace-nowrap transition-colors ${
                active
                  ? 'bg-[#0F2744] text-white'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span>{t.label}</span>
              {t.badge ? (
                <span
                  className={`px-1.5 py-0.5 text-[10px] font-mono font-bold rounded tabular-nums ${
                    active ? 'bg-amber-400 text-slate-950' : 'bg-amber-100 text-amber-900'
                  }`}
                >
                  {t.badge}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>

      {/* Active Tab Content */}
      {tab === 'dashboard' && (
        <FleetDashboardTab
          vehicles={vehicles}
          inspections={sortedInspections}
          maintenance={vehicleMaintenance}
          missions={vehicleMissions}
          fuelLogs={fuelLogs}
          tires={vehicleTires}
          repairs={repairs}
          alerts={alerts}
          onNavigateTab={(key) => setTab(key as FleetTabKey)}
          openPrintPreview={openPrintPreview}
        />
      )}

      {tab === 'vehicles' && (
        <div className="space-y-4">
          {/* Search + Type Filters */}
          <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value)}
                className="h-9 px-3 text-xs bg-white border border-slate-300 rounded-lg"
              >
                <option value="all">ทุกประเภทยานพาหนะ</option>
                {allVehicleTypes.map((t) => (
                  <option key={t} value={t}>
                    {formatVehicleTypeLabel(t)}
                  </option>
                ))}
              </select>

              {vehicles.length === 0 && canManageFleet && (
                <button
                  type="button"
                  onClick={() => void handleLoadStarterVehicles()}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-blue-900 bg-blue-50 border border-blue-200 rounded-lg hover:bg-blue-100 whitespace-nowrap"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  โหลดชุดรถตัวอย่างมูลนิธิฯ (3 คัน)
                </button>
              )}
            </div>

            <div className="relative w-full sm:w-72">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="ค้นหารหัสรถ, นามเรียกขาน, ทะเบียน..."
                className="w-full h-9 pl-9 pr-3 text-xs border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          {filteredVehicles.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-3">
              <Ambulance className="w-10 h-10 text-slate-300 mx-auto" />
              <div className="text-sm font-medium text-slate-700">
                ยังไม่มีรายการยานพาหนะในทะเบียน
              </div>
              <p className="text-xs text-slate-500">
                คลิก "ขึ้นทะเบียนรถใหม่" หรือ "โหลดชุดรถตัวอย่างมูลนิธิฯ" เพื่อเริ่มต้นใช้งาน
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {filteredVehicles.map((v) => {
                const onboardMed = medicalItems.filter((m) => m.assignedVehicleId === v.id);
                const taxTag = getDocAlertTag(v.documents?.taxExpiry);
                const prbTag = getDocAlertTag(v.documents?.prbExpiry);
                const insTag = getDocAlertTag(v.documents?.insuranceExpiry);
                const inspTag = getDocAlertTag(v.documents?.annualInspectionExpiry);
                const hasAlert = alerts.some((a) => a.vehicleId === v.id);

                return (
                  <div
                    key={v.id}
                    className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col"
                  >
                    {v.imageUrl && (
                      <img
                        src={v.imageUrl}
                        alt={v.callsign}
                        className="w-full h-36 object-cover border-b border-slate-200"
                      />
                    )}
                    <div className="p-4 space-y-3 flex-1 flex flex-col">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-[11px] font-mono font-semibold text-blue-900 truncate">
                            {v.vehicleNo ? `${v.vehicleNo} · ` : ''}
                            {formatVehicleTypeLabel(v.vehicleType)}
                          </div>
                          <h3 className="font-display text-base font-semibold text-slate-900 mt-0.5">
                            {v.callsign}
                          </h3>
                          <div className="text-xs text-slate-600">{v.plateNumber}</div>
                        </div>
                        <span
                          className={`text-xs font-semibold whitespace-nowrap ${
                            v.status === 'ready'
                              ? 'text-emerald-700'
                              : v.status === 'on_mission'
                                ? 'text-amber-700'
                                : 'text-red-700'
                          }`}
                        >
                          {VEHICLE_STATUS_LABELS[v.status]}
                        </span>
                      </div>

                      <div className="text-xs text-slate-600 space-y-1 pt-2 border-t border-slate-100">
                        {(v.brand || v.model) && (
                          <div>
                            รุ่นรถ: {v.brand || ''} {v.model || ''} {v.year ? `(${v.year})` : ''}
                            {v.color ? ` · สี${v.color}` : ''}
                          </div>
                        )}
                        <div>
                          เลขไมล์สะสม:{' '}
                          <span className="font-mono font-semibold text-slate-900 tabular-nums">
                            {(v.mileage || 0).toLocaleString('th-TH')} กม.
                          </span>
                          {v.nextPmMileage ? (
                            <span className="text-slate-400">
                              {' '}
                              (PM ถัดไป {v.nextPmMileage.toLocaleString('th-TH')})
                            </span>
                          ) : null}
                        </div>
                        <div>สถานี: {v.station}</div>
                        <div>พนักงานขับรถ: {v.driverName}</div>
                        {v.crewNames && <div>ทีมประจำรถ: {v.crewNames}</div>}
                        {onboardMed.length > 0 && (
                          <div className="flex items-center gap-1 text-blue-900 font-medium pt-0.5">
                            <Stethoscope className="w-3.5 h-3.5 shrink-0" />
                            <span>อุปกรณ์การแพทย์ประจำรถ {onboardMed.length} รายการ</span>
                          </div>
                        )}
                      </div>

                      {/* Documents Expiry Summary */}
                      {(taxTag || prbTag || insTag || inspTag) && (
                        <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg text-[11px] space-y-1">
                          <div className="flex items-center justify-between font-semibold text-slate-700">
                            <span className="inline-flex items-center gap-1">
                              <FileWarning className="w-3 h-3" />
                              เอกสารประจำรถ
                            </span>
                            {hasAlert && (
                              <span className="inline-flex items-center gap-0.5 text-amber-700">
                                <AlertTriangle className="w-3 h-3" />
                                มีแจ้งเตือน
                              </span>
                            )}
                          </div>
                          {taxTag && (
                            <div className="flex justify-between">
                              <span className="text-slate-500">ภาษีรถประจำปี:</span>
                              <span className={taxTag.cls}>{taxTag.label}</span>
                            </div>
                          )}
                          {prbTag && (
                            <div className="flex justify-between">
                              <span className="text-slate-500">พ.ร.บ.:</span>
                              <span className={prbTag.cls}>{prbTag.label}</span>
                            </div>
                          )}
                          {insTag && (
                            <div className="flex justify-between">
                              <span className="text-slate-500">ประกันภัย:</span>
                              <span className={insTag.cls}>{insTag.label}</span>
                            </div>
                          )}
                          {inspTag && (
                            <div className="flex justify-between">
                              <span className="text-slate-500">ตรวจสภาพ (ตรอ.):</span>
                              <span className={inspTag.cls}>{inspTag.label}</span>
                            </div>
                          )}
                        </div>
                      )}

                      {/* Card Footer Actions */}
                      <div className="pt-2 mt-auto flex flex-wrap items-center justify-between gap-1.5 border-t border-slate-100">
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setInspectInitialVehicle(v);
                              setInspectModalOpen(true);
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium text-blue-900 bg-blue-50 border border-blue-200 rounded-lg hover:bg-blue-100 whitespace-nowrap"
                          >
                            <ClipboardCheck className="w-3.5 h-3.5" />
                            ตรวจสภาพ
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setQuickRepairVehicle(v);
                              setQuickRepairModalOpen(true);
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium text-red-800 bg-red-50 border border-red-200 rounded-lg hover:bg-red-100 whitespace-nowrap"
                          >
                            <Wrench className="w-3.5 h-3.5" />
                            แจ้งซ่อม
                          </button>
                        </div>

                        <div className="flex items-center gap-1">
                          {canManageFleet && (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingVehicle(v);
                                setVehicleModalOpen(true);
                              }}
                              className="p-1.5 text-slate-600 hover:text-blue-900 hover:bg-slate-100 rounded-lg"
                              title="แก้ไขทะเบียนรถและเอกสาร"
                            >
                              <Edit3 className="w-4 h-4" />
                            </button>
                          )}
                          {currentStaff?.role === 'Admin' && (
                            <button
                              type="button"
                              onClick={() => void removeRecord('vehicles', v.id)}
                              className="p-1.5 text-slate-500 hover:text-red-700 hover:bg-red-50 rounded-lg"
                              title="ลบข้อมูลรถ"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {tab === 'inspections' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-4 py-3.5 border-b border-slate-200 flex items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-sm font-semibold text-slate-900">
                ประวัติตรวจสภาพรถประจำวัน (3 หมวด / รายการมาตรฐาน)
              </h3>
              <p className="text-xs text-slate-500">
                รองรับทั้งแบบตรวจ 3 หมวด 16 รายการ และประวัติตรวจสภาพ 12 รายการเดิม
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setInspectInitialVehicle(vehicles[0] || null);
                setInspectModalOpen(true);
              }}
              disabled={vehicles.length === 0}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-[#0F2744] rounded-lg hover:bg-[#16365C] disabled:opacity-50 whitespace-nowrap"
            >
              <ClipboardCheck className="w-3.5 h-3.5" />
              บันทึกตรวจสภาพใหม่
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4">วันที่ / ผลัดเวร</th>
                  <th className="py-3 px-4">นามเรียกขาน / ทะเบียน</th>
                  <th className="py-3 px-4">ผู้ตรวจสภาพ</th>
                  <th className="py-3 px-4">ผลการตรวจ</th>
                  <th className="py-3 px-4 text-right">พิมพ์ / อนุมัติ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs text-slate-800">
                {sortedInspections.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-10 text-center text-slate-500">
                      ยังไม่มีประวัติการตรวจสภาพรถ กด "ตรวจสภาพประจำวัน 3 หมวด" เพื่อบันทึก
                    </td>
                  </tr>
                ) : (
                  sortedInspections.map((insp) => (
                    <tr key={insp.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4 tabular-nums">
                        <div className="font-medium text-slate-900">
                          {formatThaiDate(insp.inspectionDate)}
                        </div>
                        {insp.shiftLabel && (
                          <div className="text-slate-500">{insp.shiftLabel}</div>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900">{insp.callsign}</div>
                        <div className="text-slate-500">
                          {insp.plateNumber}
                          {insp.mileageAtInspection !== undefined
                            ? ` · ${insp.mileageAtInspection.toLocaleString('th-TH')} กม.`
                            : ''}
                        </div>
                      </td>
                      <td className="py-3 px-4">{insp.inspectorName}</td>
                      <td className="py-3 px-4">
                        {insp.overallStatus === 'pass' ? (
                          <span className="font-medium text-emerald-700">
                            ผ่านทั้ง {insp.checklist.length} รายการ (พร้อมใช้)
                          </span>
                        ) : (
                          <span className="font-medium text-amber-700">
                            พบจุดควรระวัง/ชำรุด ({insp.checklist.filter((c) => c.status !== 'normal').length} จุด)
                          </span>
                        )}
                        {insp.approverSignature && (
                          <div className="inline-flex items-center gap-1 text-[11px] text-blue-800 ml-2">
                            <CheckCircle2 className="w-3 h-3" />
                            ผจก.อนุมัติแล้ว
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          {canApproveTier2 && !insp.approverSignature && (
                            <button
                              type="button"
                              onClick={() => setApproveInspTarget(insp)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-blue-900 bg-blue-50 border border-blue-200 rounded-lg hover:bg-blue-100"
                            >
                              <PenTool className="w-3.5 h-3.5" />
                              เซ็นอนุมัติ
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => printInspectionReport(insp)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-100"
                          >
                            <Printer className="w-3.5 h-3.5" />
                            ใบตรวจสภาพ PDF
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'maintenance_repair' && (
        <FleetMaintenanceAndRepairTab
          vehicles={vehicles}
          maintenance={vehicleMaintenance}
          repairs={repairs}
          currentStaff={currentStaff}
          canManageFleet={canManageFleet}
          canApproveTier2={canApproveTier2}
          onOpenQuickRepair={(v) => {
            setQuickRepairVehicle(v || vehicles[0] || null);
            setQuickRepairModalOpen(true);
          }}
          onSaveMaintenance={handleSaveMaintenance}
          onDeleteMaintenance={(id) => removeRecord('maintenance', id)}
          onUpdateRepair={(rep) => saveRecord('repairs', rep, false)}
          onDeleteRepair={(id) => removeRecord('repairs', id)}
          openPrintPreview={openPrintPreview}
        />
      )}

      {tab === 'missions_fuel' && (
        <FleetMissionsFuelTab
          vehicles={vehicles}
          missions={vehicleMissions}
          fuelLogs={fuelLogs}
          staff={staff}
          currentStaff={currentStaff}
          canManageFleet={canManageFleet}
          onSaveMission={handleSaveMission}
          onDeleteMission={(id) => removeRecord('vehicle_missions', id)}
          onSaveFuelLog={handleSaveFuelLog}
          onDeleteFuelLog={(id) => removeRecord('fuel_logs', id)}
        />
      )}

      {tab === 'tires' && (
        <FleetTiresTab
          vehicles={vehicles}
          tires={vehicleTires}
          currentStaff={currentStaff}
          canManageFleet={canManageFleet}
          onSaveTire={(tire, isNew) => saveRecord('vehicle_tires', tire, isNew)}
          onDeleteTire={(id) => removeRecord('vehicle_tires', id)}
        />
      )}

      {tab === 'gps' && (
        <FleetGpsMapTab
          vehicles={vehicles}
          missions={vehicleMissions}
          onUpdateVehicleGps={handleUpdateVehicleGps}
        />
      )}

      {/* Modals */}
      <FleetVehicleModal
        open={vehicleModalOpen}
        editingVehicle={editingVehicle}
        allVehicleTypes={allVehicleTypes}
        staff={staff}
        currentUserId={currentStaff?.id || 'local'}
        onClose={() => {
          setVehicleModalOpen(false);
          setEditingVehicle(null);
        }}
        onAddCustomType={handleAddCustomType}
        onSave={handleSaveVehicle}
      />

      <FleetInspectionModal
        open={inspectModalOpen}
        initialVehicle={inspectInitialVehicle}
        vehicles={vehicles}
        medicalItems={medicalItems}
        currentStaff={currentStaff}
        repairs={repairs}
        onClose={() => setInspectModalOpen(false)}
        onSaveInspection={handleSaveInspection}
      />

      <FleetQuickRepairModal
        open={quickRepairModalOpen}
        initialVehicle={quickRepairVehicle}
        vehicles={vehicles}
        repairs={repairs}
        currentStaff={currentStaff}
        onClose={() => setQuickRepairModalOpen(false)}
        onCreateRepair={handleCreateQuickRepair}
      />

      <SignaturePadModal
        open={Boolean(approveInspTarget)}
        title="ลงนามอนุมัติผลตรวจสภาพรถ (ผู้จัดการมูลนิธิฯ)"
        signerName={currentStaff?.role === 'Manager' ? currentStaff.fullName : MANAGER_NAME}
        signerPosition={
          currentStaff?.role === 'Manager' ? currentStaff.position : MANAGER_POSITION
        }
        documentRef={`INSPECT-${approveInspTarget?.callsign || ''}`}
        savedSignatureDataUrl={currentStaff?.signatureDataUrl}
        onClose={() => setApproveInspTarget(null)}
        onConfirm={(sig) => {
          if (approveInspTarget) void handleApproveInspection(approveInspTarget, sig);
        }}
      />
    </div>
  );
};
