import React, { useEffect, useState } from 'react';
import {
  Ambulance,
  BarChart3,
  Bell,
  CalendarClock,
  Cloud,
  Edit3,
  FileInput,
  FileOutput,
  Flame,
  FlameKindling,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  Plus,
  Trash2,
  Users,
  UtensilsCrossed,
  Wrench,
  X,
} from 'lucide-react';
import {
  EmployeeFormValues,
  EmployeeModalForm,
  TempCredentialsModal,
} from './components/EmployeeModalForm';
import { ErrorBoundary } from './components/ErrorBoundary';
import { EOfficeProvider, useEOffice } from './context/EOfficeContext';
import { FOUNDATION_LOGO_PATH, FOUNDATION_NAME, ORG_ID } from './data/seedData';
import { mapRbacToStaffStatus, mapRbacToUserRole, mapUserRoleToRbac } from './lib/rbac';
import { DEFAULT_PIN_SEED_HASH } from './utils/crypto';
import { StaffMember } from './types/eoffice';
import { AdminUsersModule } from './modules/AdminUsersModule';
import { DashboardOverview } from './modules/DashboardOverview';
import { DocumentRegistryModule, type OutgoingReplyPrefill } from './modules/DocumentRegistryModule';
import { FireReliefModule } from './modules/FireReliefModule';
import { FleetModule } from './modules/FleetModule';
import { IncomingDocumentsModule } from './modules/IncomingDocumentsModule';
import { KitchenEquipmentModule } from './modules/KitchenEquipmentModule';
import { LeaveRequestModule } from './modules/LeaveRequestModule';
import { LoginScreen } from './modules/LoginScreen';
import { MedicalEquipmentModule } from './modules/MedicalEquipmentModule';
import { NotificationDrawer } from './modules/NotificationDrawer';
import { PavilionModule } from './modules/PavilionModule';
import { RepairModule } from './modules/RepairModule';
import { ReportsModule } from './modules/ReportsModule';
import { computeMedicalAlerts } from './data/medicalEquipmentData';
import { computeFleetAlerts } from './data/fleetData';
import { normalizeIncomingStatus } from './data/incomingDocData';
import { ModuleKey } from './types/eoffice';

const NAV_ITEMS: { key: ModuleKey; label: string; icon: React.ComponentType<{ className?: string }>; adminOnly?: boolean }[] = [
  { key: 'dashboard', label: 'ภาพรวมระบบ', icon: LayoutDashboard },
  { key: 'incoming', label: 'ทะเบียนหนังสือรับ', icon: FileInput },
  { key: 'outgoing', label: 'ทะเบียนหนังสือส่ง', icon: FileOutput },
  { key: 'leave', label: 'ใบลาและคำร้องออนไลน์', icon: CalendarClock },
  { key: 'medical', label: 'ทะเบียนครุภัณฑ์การแพทย์', icon: Package },
  { key: 'kitchen', label: 'อุปกรณ์ครัวและจัดเลี้ยง', icon: UtensilsCrossed },
  { key: 'fleet', label: 'ยานพาหนะและตรวจสภาพ', icon: Ambulance },
  { key: 'repair', label: 'ระบบแจ้งซ่อม', icon: Wrench },
  { key: 'pavilion', label: 'ขอใช้ศาลาสวดอภิธรรม', icon: Flame },
  { key: 'fire_relief', label: 'สงเคราะห์ผู้ประสบเหตุเพลิงไหม้', icon: FlameKindling },
  { key: 'reports', label: 'รายงานและส่งออกข้อมูล', icon: BarChart3 },
  { key: 'admin', label: 'จัดการผู้ใช้งานและสิทธิ์', icon: Users, adminOnly: true },
];

const AppShell: React.FC = () => {
  const {
    currentStaff,
    staff,
    departments,
    incomingDocs,
    medicalItems,
    kitchenLoans,
    kitchenMaintenance,
    kitchenStockItems,
    vehicles,
    vehicleTires,
    repairs,
    vehicleMaintenance,
    notifications,
    isCloudSynced,
    isOnline,
    apiToken,
    canManageUsers,
    ensureApiToken,
    apiRequest,
    loginWithGoogle,
    loginWithPassword,
    saveStaffMember,
    switchDutyStaff,
    changeOwnPin,
    logout,
  } = useEOffice();

  const [initialIncomingDocId, setInitialIncomingDocId] = useState<string | null>(() => {
    try {
      return new URLSearchParams(window.location.search).get('incomingDocId');
    } catch {
      return null;
    }
  });
  const [outgoingReplyPrefill, setOutgoingReplyPrefill] = useState<OutgoingReplyPrefill | null>(null);
  const [initialMedAssetId, setInitialMedAssetId] = useState<string | null>(() => {
    try {
      return new URLSearchParams(window.location.search).get('medAssetId');
    } catch {
      return null;
    }
  });
  const [initialKitchenAssetId, setInitialKitchenAssetId] = useState<string | null>(() => {
    try {
      return new URLSearchParams(window.location.search).get('kitchenAssetId');
    } catch {
      return null;
    }
  });
  const [activeModule, setActiveModule] = useState<ModuleKey>(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      if (params.get('incomingDocId')) return 'incoming';
      if (params.get('medAssetId')) return 'medical';
      if (params.get('kitchenAssetId')) return 'kitchen';
      return 'dashboard';
    } catch {
      return 'dashboard';
    }
  });
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [pinModalOpen, setPinModalOpen] = useState(false);
  const [dutyModalOpen, setDutyModalOpen] = useState(false);

  const [oldPin, setOldPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [pinMsg, setPinMsg] = useState('');

  const [targetDutyId, setTargetDutyId] = useState('');
  const [dutyPin, setDutyPin] = useState('');
  const [dutyMsg, setDutyMsg] = useState('');
  const [dutyNotice, setDutyNotice] = useState('');
  const [dutyUnlockPass, setDutyUnlockPass] = useState('');
  const [dutyEmpModalOpen, setDutyEmpModalOpen] = useState(false);
  const [dutyEditingEmp, setDutyEditingEmp] = useState<StaffMember | null>(null);
  const [dutyDeleteConfirm, setDutyDeleteConfirm] = useState(false);
  const [dutyDeleting, setDutyDeleting] = useState(false);
  const [dutyTempCreds, setDutyTempCreds] = useState<{
    username: string;
    temporaryPassword: string;
    email: string;
    fullName: string;
  } | null>(null);
  const [gmpQuotaExceeded, setGmpQuotaExceeded] = useState(false);

  useEffect(() => {
    const onQuotaExceeded = () => setGmpQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuotaExceeded);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuotaExceeded);
  }, []);

  if (!currentStaff) {
    return <LoginScreen />;
  }

  const currentActorRole = mapUserRoleToRbac(currentStaff.role, currentStaff.rbacRole);
  const isStrictAdmin = currentActorRole === 'SUPER_ADMIN' || currentActorRole === 'ADMIN';

  const unreadCount = notifications.filter(
    (n) => !n.readBy?.includes(currentStaff.id)
  ).length;
  const incomingPendingCount = incomingDocs.filter(
    (d) => normalizeIncomingStatus(d) !== 'ปิดงานแล้ว'
  ).length;
  const medicalAlertCount = computeMedicalAlerts(medicalItems, 45).length;
  const todayIsoStr = new Date().toISOString().slice(0, 10);
  const kitchenAlertCount =
    kitchenLoans.filter((l) => l.status === 'borrowed' && l.dueDate && l.dueDate < todayIsoStr)
      .length +
    kitchenMaintenance.filter((m) => m.status !== 'ปิดงาน').length +
    kitchenStockItems.filter((s) => s.currentStock <= s.minStock).length;
  const fleetAlertCount = computeFleetAlerts(
    vehicles,
    vehicleTires,
    repairs,
    vehicleMaintenance,
    45
  ).length;

  const visibleNav = NAV_ITEMS.filter((item) => !item.adminOnly || canManageUsers);
  const activeNavLabel = visibleNav.find((i) => i.key === activeModule)?.label || 'ภาพรวมระบบ';

  const handleSelectModule = (key: ModuleKey) => {
    setActiveModule(key);
    setMobileMenuOpen(false);
  };

  const handlePinChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setPinMsg('');
    const res = await changeOwnPin(oldPin, newPin);
    if (res.ok) {
      setOldPin('');
      setNewPin('');
      setPinModalOpen(false);
    } else if (res.error) {
      setPinMsg(res.error);
    }
  };

  const handleSwitchDuty = async (e: React.FormEvent) => {
    e.preventDefault();
    setDutyMsg('');
    if (!targetDutyId) return;
    const res = await switchDutyStaff(
      targetDutyId,
      isStrictAdmin ? undefined : dutyPin
    );
    if (res.ok) {
      setDutyPin('');
      setDutyModalOpen(false);
    } else if (res.error) {
      setDutyMsg(res.error);
    }
  };

  const handleDutySaveEmployee = async (
    values: EmployeeFormValues
  ): Promise<{ ok: boolean; error?: string }> => {
    const token = await ensureApiToken();
    if (!token) {
      return { ok: false, error: 'กรุณายืนยันรหัสผ่าน/PIN ผู้ดูแลระบบก่อนบันทึกข้อมูล' };
    }
    const endpoint = dutyEditingEmp
      ? `/api/employees/${encodeURIComponent(dutyEditingEmp.id)}`
      : '/api/employees';
    const method = dutyEditingEmp ? 'PUT' : 'POST';

    const res = await apiRequest<{
      success?: boolean;
      employee?: StaffMember;
      temporaryCredentials?: {
        username: string;
        temporaryPassword: string;
        email: string;
        fullName: string;
      };
      message?: string;
    }>(endpoint, {
      method,
      body: JSON.stringify(values),
    });

    if (!res.ok || !res.data?.employee) {
      return { ok: false, error: res.message || 'ไม่สามารถบันทึกข้อมูลพนักงานได้' };
    }

    const savedEmp: StaffMember = {
      ...res.data.employee,
      orgId: ORG_ID,
      role: mapRbacToUserRole(values.role),
      status: mapRbacToStaffStatus(values.status),
      pinHash: dutyEditingEmp?.pinHash || DEFAULT_PIN_SEED_HASH,
      authUid: dutyEditingEmp?.authUid,
      signatureDataUrl: dutyEditingEmp?.signatureDataUrl,
    };
    await saveStaffMember(savedEmp, !dutyEditingEmp);
    setTargetDutyId(savedEmp.id);
    setDutyNotice(
      dutyEditingEmp
        ? `แก้ไขข้อมูลพนักงาน ${savedEmp.fullName} เรียบร้อยแล้ว`
        : `เพิ่มพนักงานใหม่ ${savedEmp.fullName} เรียบร้อยแล้ว`
    );
    if (!dutyEditingEmp && res.data.temporaryCredentials && values.sendWelcomeEmail !== false) {
      setDutyTempCreds(res.data.temporaryCredentials);
    }
    return { ok: true };
  };

  const handleDutySoftDelete = async () => {
    const targetEmp = staff.find((s) => s.id === targetDutyId);
    if (!targetEmp) return;
    let token = await ensureApiToken();
    if (!token && dutyUnlockPass.trim()) {
      const uname = currentStaff.username || currentStaff.employeeCode;
      const unlockRes = await loginWithPassword(uname, dutyUnlockPass);
      if (!unlockRes.ok) {
        setDutyMsg(unlockRes.error || 'รหัสผ่านหรือ PIN ไม่ถูกต้อง');
        return;
      }
      setDutyUnlockPass('');
      token = await ensureApiToken();
    }
    if (!token) {
      setDutyMsg('กรุณากรอกรหัสผ่าน/PIN ผู้ดูแลระบบก่อนยืนยันลบข้อมูล');
      return;
    }
    setDutyDeleting(true);
    const res = await apiRequest(`/api/employees/${encodeURIComponent(targetEmp.id)}`, {
      method: 'DELETE',
    });
    setDutyDeleting(false);
    if (!res.ok) {
      setDutyMsg(res.message || 'ไม่สามารถลบพนักงานได้');
      return;
    }
    await saveStaffMember(
      {
        ...targetEmp,
        status: 'Inactive',
        rbacStatus: 'DELETED',
        deletedAt: new Date().toISOString(),
      },
      false
    );
    setDutyDeleteConfirm(false);
    setTargetDutyId(currentStaff.id);
    setDutyNotice(`ลบพนักงาน (Soft Delete) ${targetEmp.fullName} เรียบร้อยแล้ว`);
  };

  const renderModule = () => {
    switch (activeModule) {
      case 'dashboard':
        return <DashboardOverview onNavigate={setActiveModule} />;
      case 'incoming':
        return (
          <IncomingDocumentsModule
            initialDocId={initialIncomingDocId}
            onConsumeInitialDocId={() => setInitialIncomingDocId(null)}
            onCreateOutgoingReply={(doc) => {
              setOutgoingReplyPrefill({
                incomingDocId: doc.id,
                incomingDocNo: doc.docNumber,
                toOrg: doc.fromOrg,
                subject: `ตอบกลับเรื่อง: ${doc.subject} (อ้างถึง ${doc.docNumber})`,
                notes: `ตอบกลับหนังสือรับเลขที่ ${doc.docNumber}${doc.sourceDocNo ? ` / เลขที่ต้นทาง ${doc.sourceDocNo}` : ''}`,
              });
              setActiveModule('outgoing');
            }}
          />
        );
      case 'outgoing':
        return (
          <DocumentRegistryModule
            mode="outgoing"
            prefillOutgoing={outgoingReplyPrefill}
            onConsumePrefillOutgoing={() => setOutgoingReplyPrefill(null)}
          />
        );
      case 'leave':
        return <LeaveRequestModule />;
      case 'medical':
        return (
          <MedicalEquipmentModule
            initialAssetId={initialMedAssetId}
            onConsumeInitialAssetId={() => setInitialMedAssetId(null)}
          />
        );
      case 'kitchen':
        return (
          <KitchenEquipmentModule
            initialAssetId={initialKitchenAssetId}
            onConsumeInitialAssetId={() => setInitialKitchenAssetId(null)}
          />
        );
      case 'fleet':
        return <FleetModule />;
      case 'repair':
        return <RepairModule />;
      case 'pavilion':
        return <PavilionModule />;
      case 'fire_relief':
        return <FireReliefModule />;
      case 'reports':
        return <ReportsModule />;
      case 'admin':
        return canManageUsers ? <AdminUsersModule /> : <DashboardOverview onNavigate={setActiveModule} />;
    }
  };

  return (
    <div className="app-shell-root min-h-screen bg-slate-50 flex">
      {/* Desktop Sidebar */}
      <aside className="no-print hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 bg-[#0F2744] text-slate-200 border-r border-slate-800">
        <div className="px-5 py-4 border-b border-white/10 flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-white p-0.5 shrink-0 flex items-center justify-center">
            <img
              src={FOUNDATION_LOGO_PATH}
              alt={FOUNDATION_NAME}
              className="w-full h-full object-contain"
            />
          </div>
          <div className="min-w-0">
            <div className="font-display text-sm font-bold text-white truncate">e-Office</div>
            <div className="text-[11px] text-blue-200 truncate">{FOUNDATION_NAME}</div>
          </div>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
          {visibleNav.map((item) => {
            const Icon = item.icon;
            const active = activeModule === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => handleSelectModule(item.key)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 text-xs font-medium rounded-lg transition-colors text-left ${
                  active
                    ? 'bg-white text-[#0F2744] font-semibold'
                    : 'text-slate-300 hover:bg-white/10 hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate flex-1">{item.label}</span>
                {item.key === 'incoming' && incomingPendingCount > 0 && (
                  <span
                    className={`px-1.5 py-0.5 text-[10px] font-mono font-bold rounded tabular-nums ${
                      active
                        ? 'bg-amber-100 text-amber-900'
                        : 'bg-amber-500/20 text-amber-200'
                    }`}
                  >
                    {incomingPendingCount}
                  </span>
                )}
                {item.key === 'medical' && medicalAlertCount > 0 && (
                  <span
                    className={`px-1.5 py-0.5 text-[10px] font-mono font-bold rounded tabular-nums ${
                      active
                        ? 'bg-amber-100 text-amber-900'
                        : 'bg-amber-500/20 text-amber-200'
                    }`}
                  >
                    {medicalAlertCount}
                  </span>
                )}
                {item.key === 'kitchen' && kitchenAlertCount > 0 && (
                  <span
                    className={`px-1.5 py-0.5 text-[10px] font-mono font-bold rounded tabular-nums ${
                      active
                        ? 'bg-amber-100 text-amber-900'
                        : 'bg-amber-500/20 text-amber-200'
                    }`}
                  >
                    {kitchenAlertCount}
                  </span>
                )}
                {item.key === 'fleet' && fleetAlertCount > 0 && (
                  <span
                    className={`px-1.5 py-0.5 text-[10px] font-mono font-bold rounded tabular-nums ${
                      active
                        ? 'bg-amber-100 text-amber-900'
                        : 'bg-amber-500/20 text-amber-200'
                    }`}
                  >
                    {fleetAlertCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-white/10 space-y-2">
          <div className="px-2 py-1.5 text-xs">
            <div className="font-medium text-white truncate">{currentStaff.fullName}</div>
            <div className="text-[11px] text-slate-300 truncate">
              {currentStaff.role} · รหัส {currentStaff.employeeCode}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => {
                setOldPin('');
                setNewPin('');
                setPinMsg('');
                setPinModalOpen(true);
              }}
              className="flex items-center justify-center gap-1 py-2 px-2 text-[11px] font-medium text-slate-200 bg-white/10 rounded-lg hover:bg-white/15"
            >
              <KeyRound className="w-3.5 h-3.5" />
              เปลี่ยน PIN
            </button>
            <button
              type="button"
              onClick={logout}
              className="flex items-center justify-center gap-1 py-2 px-2 text-[11px] font-medium text-red-200 bg-red-950/60 rounded-lg hover:bg-red-900/70"
            >
              <LogOut className="w-3.5 h-3.5" />
              ออกจากระบบ
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="no-print fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/50"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative w-72 max-w-[85vw] bg-[#0F2744] text-white flex flex-col h-full z-10">
            <div className="px-4 py-3.5 border-b border-white/10 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <img
                  src={FOUNDATION_LOGO_PATH}
                  alt={FOUNDATION_NAME}
                  className="w-8 h-8 rounded-full bg-white p-0.5 object-contain"
                />
                <span className="font-display text-sm font-bold">e-Office ร่วมกุศลฯ</span>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="p-1.5 rounded-lg text-slate-300 hover:bg-white/10"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-1">
              {visibleNav.map((item) => {
                const Icon = item.icon;
                const active = activeModule === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => handleSelectModule(item.key)}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-lg text-left ${
                      active ? 'bg-white text-[#0F2744]' : 'text-slate-200 hover:bg-white/10'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </nav>
            <div className="p-3 border-t border-white/10 flex gap-2">
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  setPinModalOpen(true);
                }}
                className="flex-1 py-2 text-xs font-medium bg-white/10 rounded-lg"
              >
                เปลี่ยน PIN
              </button>
              <button
                type="button"
                onClick={logout}
                className="flex-1 py-2 text-xs font-medium bg-red-900/70 rounded-lg"
              >
                ออกจากระบบ
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        {gmpQuotaExceeded && (
          <div className="no-print bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
            <span>
              Google Maps Platform quota reached. If you are the app owner, visit{' '}
              <a
                href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
                target="_blank"
                rel="noopener noreferrer"
                className="underline font-semibold text-amber-950 hover:text-amber-800"
              >
                maps developer site
              </a>{' '}
              for instructions to update your account.
            </span>
          </div>
        )}
        {/* Top Bar (3-zone contract) */}
        <header className="no-print sticky top-0 z-30 bg-white border-b border-slate-200 px-4 lg:px-6 h-14 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 -ml-2 rounded-lg text-slate-600 hover:bg-slate-100"
              aria-label="เปิดเมนู"
            >
              <Menu className="w-5 h-5" />
            </button>
            <h1 className="font-display text-sm sm:text-base font-semibold text-slate-900 truncate">
              {activeNavLabel}
            </h1>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {!isCloudSynced ? (
              <button
                type="button"
                onClick={loginWithGoogle}
                className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-blue-900 bg-blue-50 border border-blue-200 rounded-lg hover:bg-blue-100 whitespace-nowrap"
              >
                <Cloud className="w-3.5 h-3.5" />
                เชื่อมต่อ Cloud Sync
              </button>
            ) : (
              <span className="hidden md:inline-flex items-center gap-1 text-xs text-emerald-700 whitespace-nowrap">
                <Cloud className="w-3.5 h-3.5" />
                {isOnline ? 'Cloud Sync' : 'Offline Cache'}
              </span>
            )}

            <button
              type="button"
              onClick={() => {
                setTargetDutyId(currentStaff.id);
                setDutyPin('');
                setDutyMsg('');
                setDutyNotice('');
                setDutyDeleteConfirm(false);
                setDutyUnlockPass('');
                setDutyModalOpen(true);
                if (!apiToken && isCloudSynced) {
                  void ensureApiToken();
                }
              }}
              className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg whitespace-nowrap"
            >
              สลับบุคลากรเวร
            </button>

            <button
              type="button"
              onClick={() => setNotifOpen(true)}
              className="relative p-2 rounded-lg text-slate-700 hover:bg-slate-100"
              aria-label="การแจ้งเตือน"
            >
              <Bell className="w-5 h-5" />
              {unreadCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 bg-red-700 text-white text-[10px] font-bold rounded-full flex items-center justify-center tabular-nums">
                  {unreadCount}
                </span>
              )}
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 md:p-6 max-w-[1400px] w-full mx-auto">
          {renderModule()}
        </main>
      </div>

      <NotificationDrawer open={notifOpen} onClose={() => setNotifOpen(false)} />

      {/* Change PIN Modal */}
      {pinModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form
            onSubmit={handlePinChange}
            className="bg-white border border-slate-200 rounded-xl w-full max-w-sm p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-semibold text-slate-900">
                เปลี่ยนรหัส PIN ส่วนตัว
              </h3>
              <button
                type="button"
                onClick={() => setPinModalOpen(false)}
                className="p-1 text-slate-500 hover:bg-slate-100 rounded"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">รหัส PIN เดิม</label>
              <input
                type="password"
                required
                value={oldPin}
                onChange={(e) => setOldPin(e.target.value)}
                className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">รหัส PIN ใหม่</label>
              <input
                type="password"
                required
                minLength={4}
                value={newPin}
                onChange={(e) => setNewPin(e.target.value)}
                className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            {pinMsg && <p className="text-xs text-red-700">{pinMsg}</p>}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPinModalOpen(false)}
                className="px-3.5 py-2 text-xs border border-slate-300 rounded-lg"
              >
                ยกเลิก
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-medium text-white bg-[#0F2744] rounded-lg"
              >
                บันทึกรหัส PIN
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Duty Staff Switch & Quick Employee CRUD Modal */}
      {dutyModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleSwitchDuty}
            className="bg-white border border-slate-200 rounded-xl w-full max-w-lg p-5 space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-semibold text-slate-900">
                เลือกบุคลากรประจำเวรปฏิบัติงาน
              </h3>
              <button
                type="button"
                onClick={() => setDutyModalOpen(false)}
                className="p-1 text-slate-500 hover:bg-slate-100 rounded"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                บุคลากรที่ต้องการสลับเวร
              </label>
              <select
                value={targetDutyId}
                onChange={(e) => {
                  setTargetDutyId(e.target.value);
                  setDutyDeleteConfirm(false);
                  setDutyMsg('');
                }}
                className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-lg"
              >
                {staff
                  .filter((s) => s.status === 'Active' && s.rbacStatus !== 'DELETED')
                  .map((s) => (
                    <option key={s.id} value={s.id}>
                      [{s.employeeCode}] {s.fullName} ({s.rbacRole || s.role})
                    </option>
                  ))}
              </select>
            </div>

            {/* Direct Employee Add / Edit / Soft Delete Controls inside this Form */}
            {canManageUsers && (
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-800">
                    จัดการข้อมูลพนักงาน (เพิ่ม / แก้ไข / ลบ)
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setDutyModalOpen(false);
                      setActiveModule('admin');
                    }}
                    className="text-[11px] font-medium text-blue-900 hover:underline"
                  >
                    เปิดหน้าจัดการทั้งหมด →
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {isStrictAdmin && (
                    <button
                      type="button"
                      onClick={() => {
                        setDutyMsg('');
                        setDutyEditingEmp(null);
                        setDutyEmpModalOpen(true);
                      }}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-white bg-[#0F2744] rounded-lg hover:bg-[#16365C]"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      เพิ่มพนักงานใหม่
                    </button>
                  )}

                  {targetDutyId && (
                    <button
                      type="button"
                      onClick={() => {
                        setDutyMsg('');
                        const found = staff.find((s) => s.id === targetDutyId) || null;
                        setDutyEditingEmp(found);
                        setDutyEmpModalOpen(true);
                      }}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-blue-900 bg-white border border-blue-200 rounded-lg hover:bg-blue-50"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      แก้ไขพนักงานที่เลือก
                    </button>
                  )}

                  {isStrictAdmin && targetDutyId && targetDutyId !== currentStaff.id && (
                    <button
                      type="button"
                      onClick={() => {
                        setDutyMsg('');
                        setDutyDeleteConfirm((prev) => !prev);
                      }}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-red-700 bg-white border border-red-200 rounded-lg hover:bg-red-50"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      ลบพนักงาน
                    </button>
                  )}
                </div>

                {dutyDeleteConfirm && targetDutyId && targetDutyId !== currentStaff.id && (
                  <div className="p-2.5 bg-red-50 border border-red-200 rounded-lg space-y-2 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-red-800">
                        ยืนยัน Soft Delete{' '}
                        <strong>{staff.find((s) => s.id === targetDutyId)?.fullName}</strong>?
                      </span>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => setDutyDeleteConfirm(false)}
                          className="px-2.5 py-1 text-[11px] text-slate-700 bg-white border border-slate-300 rounded"
                        >
                          ยกเลิก
                        </button>
                        <button
                          type="button"
                          disabled={dutyDeleting}
                          onClick={() => void handleDutySoftDelete()}
                          className="px-2.5 py-1 text-[11px] font-medium text-white bg-red-700 rounded hover:bg-red-800 disabled:opacity-60"
                        >
                          {dutyDeleting ? 'กำลังลบ...' : 'ยืนยันลบ'}
                        </button>
                      </div>
                    </div>
                    {!apiToken && !isCloudSynced && (
                      <input
                        type="password"
                        value={dutyUnlockPass}
                        onChange={(e) => setDutyUnlockPass(e.target.value)}
                        placeholder="ยืนยันรหัสผ่าน หรือ PIN ผู้ดูแลระบบ (เช่น 123456)"
                        className="w-full h-8 px-2.5 text-xs bg-white border border-red-300 rounded"
                      />
                    )}
                  </div>
                )}
              </div>
            )}

            {!isStrictAdmin && (
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  ยืนยันรหัส PIN ของบุคลากรที่เลือก
                </label>
                <input
                  type="password"
                  required
                  value={dutyPin}
                  onChange={(e) => setDutyPin(e.target.value)}
                  placeholder="กรอกรหัส PIN"
                  className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg"
                />
              </div>
            )}
            {dutyNotice && (
              <p className="p-2 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-800">
                {dutyNotice}
              </p>
            )}
            {dutyMsg && <p className="text-xs text-red-700">{dutyMsg}</p>}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDutyModalOpen(false)}
                className="px-3.5 py-2 text-xs border border-slate-300 rounded-lg"
              >
                ยกเลิก
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-medium text-white bg-[#0F2744] rounded-lg"
              >
                เปลี่ยนผู้ปฏิบัติงาน
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Quick Employee Add/Edit Modal from Duty Staff Switch Dialog */}
      <EmployeeModalForm
        open={dutyEmpModalOpen}
        editingEmployee={dutyEditingEmp}
        allEmployees={staff}
        departments={departments}
        currentActorRole={currentActorRole}
        needsUnlock={!apiToken && !isCloudSynced}
        currentUserLabel={currentStaff.fullName}
        onUnlockWithPassword={(pw) =>
          loginWithPassword(currentStaff.username || currentStaff.employeeCode, pw)
        }
        onClose={() => {
          setDutyEmpModalOpen(false);
          setDutyEditingEmp(null);
        }}
        onSubmit={handleDutySaveEmployee}
      />

      <TempCredentialsModal
        credentials={dutyTempCreds}
        onClose={() => setDutyTempCreds(null)}
      />
    </div>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <EOfficeProvider>
        <AppShell />
      </EOfficeProvider>
    </ErrorBoundary>
  );
}
