import React, { useMemo, useState } from 'react';
import {
  APIProvider,
  AdvancedMarker,
  InfoWindow,
  Map as GoogleMap,
  Pin,
  Polyline,
  useAdvancedMarkerRef,
} from '@vis.gl/react-google-maps';
import { Crosshair, MapPin, Navigation, RefreshCw } from 'lucide-react';
import {
  FOUNDATION_BASES,
  FoundationBaseSpot,
  VEHICLE_STATUS_LABELS,
  formatVehicleTypeLabel,
} from '../data/fleetData';
import { Vehicle, VehicleMissionRecord } from '../types/eoffice';

const GOOGLE_MAPS_API_KEY = import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '';
const SAMUT_PRAKAN_CENTER = { lat: 13.5993, lng: 100.5968 };

interface FleetGpsMapTabProps {
  vehicles: Vehicle[];
  missions: VehicleMissionRecord[];
  onUpdateVehicleGps: (
    vehicle: Vehicle,
    lat: number,
    lng: number,
    speedKmh: number
  ) => Promise<void>;
}

const BaseMarkerWithInfo: React.FC<{
  base: FoundationBaseSpot;
  selected: boolean;
  onSelect: () => void;
  onClose: () => void;
}> = ({ base, selected, onSelect, onClose }) => {
  const [markerRef, marker] = useAdvancedMarkerRef();
  return (
    <>
      <AdvancedMarker
        ref={markerRef}
        position={{ lat: base.lat, lng: base.lng }}
        title={base.name}
        onClick={onSelect}
      >
        <Pin background="#0F2744" borderColor="#0A1B30" glyphColor="#FFFFFF" scale={1.0} />
      </AdvancedMarker>
      {selected && marker && (
        <InfoWindow anchor={marker} maxWidth={240} onCloseClick={onClose}>
          <div className="p-1 text-xs space-y-1">
            <div className="font-semibold text-slate-900">{base.name}</div>
            <div className="text-slate-600">{base.address}</div>
            <div className="font-mono text-[11px] text-slate-500">
              {base.lat.toFixed(4)}, {base.lng.toFixed(4)}
            </div>
          </div>
        </InfoWindow>
      )}
    </>
  );
};

const VehicleMarkerWithInfo: React.FC<{
  vehicle: Vehicle;
  selected: boolean;
  onSelect: () => void;
  onClose: () => void;
}> = ({ vehicle, selected, onSelect, onClose }) => {
  const [markerRef, marker] = useAdvancedMarkerRef();
  if (typeof vehicle.gpsLat !== 'number' || typeof vehicle.gpsLng !== 'number') {
    return null;
  }

  const pinColor =
    vehicle.status === 'ready'
      ? { bg: '#059669', border: '#065f46' }
      : vehicle.status === 'on_mission'
        ? { bg: '#d97706', border: '#92400e' }
        : { bg: '#dc2626', border: '#991b1b' };

  return (
    <>
      <AdvancedMarker
        ref={markerRef}
        position={{ lat: vehicle.gpsLat, lng: vehicle.gpsLng }}
        title={`${vehicle.callsign} (${vehicle.plateNumber})`}
        onClick={onSelect}
      >
        <Pin
          background={pinColor.bg}
          borderColor={pinColor.border}
          glyphColor="#FFFFFF"
          scale={1.2}
        />
      </AdvancedMarker>
      {selected && marker && (
        <InfoWindow anchor={marker} maxWidth={260} onCloseClick={onClose}>
          <div className="p-1 text-xs space-y-1">
            <div className="font-bold text-slate-900">
              {vehicle.callsign} · {vehicle.plateNumber}
            </div>
            <div className="text-slate-600">{formatVehicleTypeLabel(vehicle.vehicleType)}</div>
            <div>
              สถานะ:{' '}
              <span className="font-semibold">{VEHICLE_STATUS_LABELS[vehicle.status]}</span>
            </div>
            <div className="font-mono tabular-nums text-slate-700">
              ความเร็ว: {vehicle.gpsSpeedKmh ?? 0} กม./ชม. · ไมล์:{' '}
              {(vehicle.mileage || 0).toLocaleString('th-TH')} กม.
            </div>
            <div className="text-slate-500">จุดจอด: {vehicle.station}</div>
          </div>
        </InfoWindow>
      )}
    </>
  );
};

export const FleetGpsMapTab: React.FC<FleetGpsMapTabProps> = ({
  vehicles,
  missions,
  onUpdateVehicleGps,
}) => {
  const [selectedMarkerKey, setSelectedMarkerKey] = useState<string | null>(null);
  const [selectedVehicleId, setSelectedVehicleId] = useState<string>(() => vehicles[0]?.id || '');
  const [latInput, setLatInput] = useState(String(SAMUT_PRAKAN_CENTER.lat));
  const [lngInput, setLngInput] = useState(String(SAMUT_PRAKAN_CENTER.lng));
  const [speedInput, setSpeedInput] = useState('0');
  const [geoNotice, setGeoNotice] = useState('');
  const [savingGps, setSavingGps] = useState(false);

  const activeVehicle =
    vehicles.find((v) => v.id === selectedVehicleId) || vehicles[0] || null;

  const handleSelectVehicleForEdit = (vId: string) => {
    setSelectedVehicleId(vId);
    setSelectedMarkerKey(`veh_${vId}`);
    const v = vehicles.find((item) => item.id === vId);
    if (v) {
      setLatInput(String(v.gpsLat ?? SAMUT_PRAKAN_CENTER.lat));
      setLngInput(String(v.gpsLng ?? SAMUT_PRAKAN_CENTER.lng));
      setSpeedInput(String(v.gpsSpeedKmh ?? 0));
    }
  };

  const selectedRoutePath = useMemo(() => {
    if (!activeVehicle) return [];
    const vehMissions = missions
      .filter((m) => m.vehicleId === activeVehicle.id)
      .sort((a, b) => `${b.missionDate} ${b.startTime}`.localeCompare(`${a.missionDate} ${a.startTime}`));
    const latest = vehMissions[0];
    const pts: { lat: number; lng: number }[] = [];
    if (latest && typeof latest.startLat === 'number' && typeof latest.startLng === 'number') {
      pts.push({ lat: latest.startLat, lng: latest.startLng });
    }
    if (typeof activeVehicle.gpsLat === 'number' && typeof activeVehicle.gpsLng === 'number') {
      pts.push({ lat: activeVehicle.gpsLat, lng: activeVehicle.gpsLng });
    }
    if (latest && typeof latest.endLat === 'number' && typeof latest.endLng === 'number') {
      pts.push({ lat: latest.endLat, lng: latest.endLng });
    }
    return pts.length >= 2 ? pts : [];
  }, [activeVehicle, missions]);

  const handleUseDeviceGps = () => {
    setGeoNotice('');
    if (!navigator.geolocation) {
      setGeoNotice('เบราว์เซอร์นี้ไม่รองรับการดึงพิกัด GPS');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLatInput(pos.coords.latitude.toFixed(6));
        setLngInput(pos.coords.longitude.toFixed(6));
        const kmh = pos.coords.speed ? Math.round(pos.coords.speed * 3.6) : 0;
        setSpeedInput(String(kmh));
        setGeoNotice('ดึงพิกัด GPS ปัจจุบันจากอุปกรณ์เรียบร้อยแล้ว กรุณากดบันทึกพิกัด');
      },
      () => {
        setGeoNotice('ไม่สามารถเข้าถึงตำแหน่งอุปกรณ์ได้ กรุณาตรวจสอบสิทธิ์ Location');
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  const handleSavePosition = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeVehicle) return;
    const lat = Number(latInput);
    const lng = Number(lngInput);
    const speed = Math.max(0, Number(speedInput) || 0);
    if (Number.isNaN(lat) || Number.isNaN(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      setGeoNotice('ค่าพิกัดละติจูด/ลองจิจูดไม่ถูกต้อง');
      return;
    }
    setSavingGps(true);
    try {
      await onUpdateVehicleGps(activeVehicle, lat, lng, speed);
      setGeoNotice(`อัปเดตพิกัดล่าสุดของ ${activeVehicle.callsign} เรียบร้อยแล้ว`);
    } finally {
      setSavingGps(false);
    }
  };

  const mappedVehicles = vehicles.filter(
    (v) => typeof v.gpsLat === 'number' && typeof v.gpsLng === 'number'
  );

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Google Maps Live View */}
        <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-sm font-semibold text-slate-900">
                แผนที่ติดตามตำแหน่งรถพยาบาลและกู้ภัย (สมุทรปราการ)
              </h3>
              <p className="text-[11px] text-slate-500">
                หมุดสีน้ำเงิน: จุดจอดมูลนิธิฯ · สีเขียว: พร้อมใช้ · สีส้ม: ออกปฏิบัติเหตุ · สีแดง: ซ่อมบำรุง
              </p>
            </div>
            <span className="text-xs font-mono text-slate-600 tabular-nums">
              รถที่มีพิกัด GPS {mappedVehicles.length}/{vehicles.length} คัน
            </span>
          </div>

          {GOOGLE_MAPS_API_KEY ? (
            <div className="w-full h-[460px]">
              <APIProvider
                apiKey={GOOGLE_MAPS_API_KEY}
                libraries={['marker']}
                language="th"
                region="TH"
              >
                <GoogleMap
                  mapId="DEMO_MAP_ID"
                  defaultCenter={SAMUT_PRAKAN_CENTER}
                  defaultZoom={12}
                  gestureHandling="greedy"
                  internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
                  className="w-full h-[460px]"
                >
                  {FOUNDATION_BASES.map((base) => (
                    <BaseMarkerWithInfo
                      key={base.id}
                      base={base}
                      selected={selectedMarkerKey === base.id}
                      onSelect={() => setSelectedMarkerKey(base.id)}
                      onClose={() => setSelectedMarkerKey(null)}
                    />
                  ))}

                  {mappedVehicles.map((v) => (
                    <VehicleMarkerWithInfo
                      key={v.id}
                      vehicle={v}
                      selected={selectedMarkerKey === `veh_${v.id}`}
                      onSelect={() => {
                        setSelectedMarkerKey(`veh_${v.id}`);
                        handleSelectVehicleForEdit(v.id);
                      }}
                      onClose={() => setSelectedMarkerKey(null)}
                    />
                  ))}

                  {selectedRoutePath.length >= 2 && (
                    <Polyline
                      path={selectedRoutePath}
                      strokeColor="#0F2744"
                      strokeOpacity={0.85}
                      strokeWeight={4}
                    />
                  )}
                </GoogleMap>
              </APIProvider>
            </div>
          ) : (
            <div className="h-[360px] flex flex-col items-center justify-center p-6 text-center bg-slate-50">
              <MapPin className="w-8 h-8 text-slate-400 mb-2" />
              <p className="text-sm font-medium text-slate-800">
                ยังไม่ได้ตั้งค่า Google Maps API Key (VITE_GOOGLE_MAPS_API_KEY)
              </p>
              <p className="text-xs text-slate-500 mt-1">
                ยังคงสามารถบันทึกและติดตามพิกัด Latitude / Longitude ของรถทุกคันได้จากตารางด้านขวา
              </p>
            </div>
          )}
        </div>

        {/* GPS Check-in & Parking Spots Sidebar */}
        <div className="space-y-4">
          <form
            onSubmit={handleSavePosition}
            className="bg-white border border-slate-200 rounded-xl p-4 space-y-3"
          >
            <div className="flex items-center gap-2">
              <Navigation className="w-4 h-4 text-blue-900" />
              <h4 className="font-display text-sm font-semibold text-slate-900">
                เช็คอิน / อัปเดตพิกัด GPS รถ
              </h4>
            </div>

            {vehicles.length === 0 ? (
              <p className="text-xs text-slate-500">กรุณาเพิ่มข้อมูลรถก่อนใช้งานระบบติดตามพิกัด</p>
            ) : (
              <>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">เลือกรถ</label>
                  <select
                    value={activeVehicle?.id || ''}
                    onChange={(e) => handleSelectVehicleForEdit(e.target.value)}
                    className="w-full h-9 px-3 text-xs bg-white border border-slate-300 rounded-lg"
                  >
                    {vehicles.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.callsign} · {v.plateNumber}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">ละติจูด</label>
                    <input
                      type="number"
                      step="any"
                      required
                      value={latInput}
                      onChange={(e) => setLatInput(e.target.value)}
                      className="w-full h-9 px-2.5 text-xs font-mono border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">ลองจิจูด</label>
                    <input
                      type="number"
                      step="any"
                      required
                      value={lngInput}
                      onChange={(e) => setLngInput(e.target.value)}
                      className="w-full h-9 px-2.5 text-xs font-mono border border-slate-300 rounded-lg"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 items-end">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">ความเร็ว (กม./ชม.)</label>
                    <input
                      type="number"
                      min={0}
                      max={250}
                      value={speedInput}
                      onChange={(e) => setSpeedInput(e.target.value)}
                      className="w-full h-9 px-2.5 text-xs font-mono border border-slate-300 rounded-lg"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={handleUseDeviceGps}
                    className="h-9 inline-flex items-center justify-center gap-1 px-2.5 text-xs font-medium text-blue-900 bg-blue-50 border border-blue-200 rounded-lg hover:bg-blue-100"
                  >
                    <Crosshair className="w-3.5 h-3.5" />
                    ดึง GPS เครื่องนี้
                  </button>
                </div>

                {geoNotice && (
                  <p className="text-[11px] text-blue-900 bg-blue-50 border border-blue-200 rounded p-2">
                    {geoNotice}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={savingGps}
                  className="w-full py-2 text-xs font-medium text-white bg-[#0F2744] rounded-lg hover:bg-[#16365C] inline-flex items-center justify-center gap-1.5"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  {savingGps ? 'กำลังอัปเดตพิกัด...' : 'อัปเดตตำแหน่งรถบนแผนที่'}
                </button>
              </>
            )}
          </form>

          {/* Parking Stations List */}
          <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2.5">
            <h4 className="font-display text-xs font-semibold text-slate-900 uppercase tracking-wide">
              จุดจอดรถมาตรฐานมูลนิธิฯ ({FOUNDATION_BASES.length} แห่ง)
            </h4>
            <div className="divide-y divide-slate-100">
              {FOUNDATION_BASES.map((base) => (
                <button
                  key={base.id}
                  type="button"
                  onClick={() => {
                    setLatInput(String(base.lat));
                    setLngInput(String(base.lng));
                    setSpeedInput('0');
                    setSelectedMarkerKey(base.id);
                  }}
                  className="w-full text-left py-2 hover:bg-slate-50 rounded transition-colors"
                >
                  <div className="text-xs font-semibold text-slate-900">{base.name}</div>
                  <div className="text-[11px] text-slate-500">{base.address}</div>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Live Fleet Coordinates Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 text-xs font-semibold text-slate-900">
          สถานะการติดตามยานพาหนะและความเร็วปัจจุบัน
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                <th className="py-2.5 px-4">รถ / ทะเบียน</th>
                <th className="py-2.5 px-4">สถานะ</th>
                <th className="py-2.5 px-4">สถานี / จุดจอด</th>
                <th className="py-2.5 px-4 text-right">ความเร็ว</th>
                <th className="py-2.5 px-4 text-right">ระยะทางสะสม (กม.)</th>
                <th className="py-2.5 px-4 text-right">พิกัดล่าสุด (Lat, Lng)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {vehicles.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-500">
                    ยังไม่มีข้อมูลรถในระบบ
                  </td>
                </tr>
              ) : (
                vehicles.map((v) => (
                  <tr
                    key={v.id}
                    onClick={() => handleSelectVehicleForEdit(v.id)}
                    className="hover:bg-slate-50 cursor-pointer"
                  >
                    <td className="py-2.5 px-4 font-semibold text-slate-900">
                      {v.callsign} <span className="font-normal text-slate-500">({v.plateNumber})</span>
                    </td>
                    <td className="py-2.5 px-4">
                      <span
                        className={`font-medium ${
                          v.status === 'ready'
                            ? 'text-emerald-700'
                            : v.status === 'on_mission'
                              ? 'text-amber-700'
                              : 'text-red-700'
                        }`}
                      >
                        {VEHICLE_STATUS_LABELS[v.status]}
                      </span>
                    </td>
                    <td className="py-2.5 px-4 text-slate-700">
                      {v.station}
                      {v.parkingSpot ? ` (${v.parkingSpot})` : ''}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                      {v.gpsSpeedKmh ?? 0} กม./ชม.
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                      {(v.mileage || 0).toLocaleString('th-TH')}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono text-slate-600 tabular-nums">
                      {typeof v.gpsLat === 'number' && typeof v.gpsLng === 'number'
                        ? `${v.gpsLat.toFixed(5)}, ${v.gpsLng.toFixed(5)}`
                        : '-'}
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
