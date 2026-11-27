import React, { useCallback, useEffect, useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  Activity,
  AlertTriangle,
  Building2,
  CalendarDays,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  HardDrive,
  History,
  Lock,
  PlaneTakeoff,
  Plus,
  Printer,
  RefreshCw,
  Search,
  Settings,
  Shield,
  ShieldAlert,
  Trash2,
  Upload,
  UserCheck,
  UserMinus,
  Users,
  X,
} from 'lucide-react';
import { EmployeeDataTable } from '../components/EmployeeDataTable';
import {
  ChangeRoleModal,
  EmployeeDetailModal,
  EmployeeFormValues,
  EmployeeModalForm,
  ResetPasswordModal,
  TempCredentialsModal,
  TransferEmployeeModal,
} from '../components/EmployeeModalForm';
import { useEOffice } from '../context/EOfficeContext';
import { ORG_ID } from '../data/seedData';
import {
  mapRbacToStaffStatus,
  mapRbacToUserRole,
  mapStatusToRbac,
  mapUserRoleToRbac,
  RBAC_PERMISSIONS,
} from '../lib/rbac';
import {
  AnnualHoliday,
  AuditLogEntry,
  DepartmentUnit,
  EmployeeStatus,
  LeaveTypePolicy,
  PermissionCode,
  RbacRoleCode,
  RoleDefinition,
  StaffMember,
} from '../types/eoffice';
import { DEFAULT_PIN_SEED_HASH } from '../utils/crypto';
import { escapeHtml, exportToExcel, renderOfficialHeaderHtml } from '../utils/exportUtils';
import { formatThaiDate, formatThaiDateTime } from '../utils/leaveCalculator';

type AdminSubTab = 'employees' | 'roles' | 'departments' | 'leave_holidays' | 'audit' | 'settings';

const MODULE_LABELS: Record<string, string> = {
  employee: 'จัดการบุคลากร (Employee)',
  document: 'สารบรรณเอกสาร (Document)',
  approval: 'การอนุมัติคำร้อง (Approval)',
  leave: 'สิทธิ์การลาและวันหยุด (Leave & Holiday)',
  report: 'รายงานและส่งออก (Report)',
  system: 'ตั้งค่าระบบและความปลอดภัย (System)',
};

export const AdminUsersModule: React.FC = () => {
  const {
    staff,
    leaveRequests,
    settings,
    currentStaff,
    apiToken,
    rbacRoles,
    rbacPermissions,
    departments,
    leaveTypes,
    annualHolidays,
    auditLogs,
    isCloudSynced,
    ensureApiToken,
    apiRequest,
    loginWithPassword,
    hasRbacPermission,
    setRbacRolesState,
    setRbacPermissionsState,
    setDepartmentsState,
    setLeaveTypesState,
    setAnnualHolidaysState,
    setAuditLogsState,
    saveStaffMember,
    updateAppSettings,
    exportBackupJson,
    importBackupJson,
    openPrintPreview,
  } = useEOffice();

  const currentActorRole = mapUserRoleToRbac(currentStaff?.role, currentStaff?.rbacRole);
  const isStrictAdmin = currentActorRole === 'SUPER_ADMIN' || currentActorRole === 'ADMIN';

  const [activeTab, setActiveTab] = useState<AdminSubTab>('employees');
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Server data states
  const [serverEmployees, setServerEmployees] = useState<StaffMember[] | null>(null);
  const [dashboardSummary, setDashboardSummary] = useState<{
    totalEmployees: number;
    activeEmployees: number;
    suspendedCount: number;
    adminCount: number;
    onlineUsers: number;
    onLeaveCount: number;
    retiredCount: number;
  } | null>(null);
  const [loadingApi, setLoadingApi] = useState(false);

  // Quick re-auth bar
  const [reauthUser, setReauthUser] = useState('');
  const [reauthPass, setReauthPass] = useState('');
  const [reauthLoading, setReauthLoading] = useState(false);

  // Employees filters & modals
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | EmployeeStatus>('ALL');
  const [roleFilter, setRoleFilter] = useState<'ALL' | RbacRoleCode>('ALL');
  const [deptFilter, setDeptFilter] = useState<string>('ALL');
  const [includeDeleted, setIncludeDeleted] = useState(false);

  const [formModalOpen, setFormModalOpen] = useState(false);
  const [editingEmployee, setEditingEmployee] = useState<StaffMember | null>(null);
  const [detailEmployee, setDetailEmployee] = useState<StaffMember | null>(null);
  const [transferTarget, setTransferTarget] = useState<StaffMember | null>(null);
  const [changeRoleTarget, setChangeRoleTarget] = useState<StaffMember | null>(null);
  const [resetTarget, setResetTarget] = useState<StaffMember | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<StaffMember | null>(null);
  const [restoreTarget, setRestoreTarget] = useState<StaffMember | null>(null);
  const [confirmUnlockPass, setConfirmUnlockPass] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [tempCreds, setTempCreds] = useState<{
    username: string;
    temporaryPassword: string;
    email: string;
    fullName: string;
  } | null>(null);

  // Excel import modal state
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [importResult, setImportResult] = useState<{
    importedCount: number;
    skipped: Array<{ rowNumber: number; employeeCode: string; reason: string }>;
    credentials: Array<{ employeeCode: string; fullName: string; username: string; temporaryPassword: string }>;
  } | null>(null);
  const [importingExcel, setImportingExcel] = useState(false);

  // Roles matrix state
  const [selectedRoleCode, setSelectedRoleCode] = useState<RbacRoleCode>('ADMIN');
  const [editingRolePerms, setEditingRolePerms] = useState<PermissionCode[]>([]);
  const [savingRole, setSavingRole] = useState(false);

  // Department modal state
  const [deptModalOpen, setDeptModalOpen] = useState(false);
  const [deptId, setDeptId] = useState<string | undefined>(undefined);
  const [deptCode, setDeptCode] = useState('');
  const [deptName, setDeptName] = useState('');
  const [deptHead, setDeptHead] = useState('');
  const [deptDesc, setDeptDesc] = useState('');
  const [savingDept, setSavingDept] = useState(false);

  // Leave Type & Holiday states
  const [ltId, setLtId] = useState<string | undefined>(undefined);
  const [ltCode, setLtCode] = useState('');
  const [ltName, setLtName] = useState('');
  const [ltDays, setLtDays] = useState(10);
  const [ltTenure, setLtTenure] = useState(0);
  const [ltMedCert, setLtMedCert] = useState(false);
  const [savingLt, setSavingLt] = useState(false);

  const [holDate, setHolDate] = useState('');
  const [holName, setHolName] = useState('');
  const [holCat, setHolCat] = useState<'public' | 'foundation' | 'special'>('public');
  const [savingHol, setSavingHol] = useState(false);

  // Audit logs filters
  const [auditSearch, setAuditSearch] = useState('');
  const [auditModule, setAuditModule] = useState('all');

  const showNotice = useCallback((text: string, type: 'success' | 'error' = 'success') => {
    setNotice({ type, text });
    setTimeout(() => setNotice(null), 5000);
  }, []);

  // Strict RBAC permission checks (Special Rule: non-Admins cannot add, delete, restore, change role, view salary, or view audit log)
  const canCreateEmp = isStrictAdmin && hasRbacPermission('employee.create');
  const canUpdateEmp = hasRbacPermission('employee.update');
  const canTransferEmp = hasRbacPermission('employee.transfer');
  const canChangeRole = isStrictAdmin && hasRbacPermission('system.setting');
  const canDeleteEmp = isStrictAdmin && hasRbacPermission('employee.delete');
  const canRestoreEmp = isStrictAdmin && hasRbacPermission('employee.restore');
  const canResetPwd = isStrictAdmin && hasRbacPermission('employee.resetpassword');
  const canManageSys = isStrictAdmin && hasRbacPermission('system.setting');
  const canManageLeavePolicy = hasRbacPermission('leave.manage') || isStrictAdmin;
  const canManageHolidays = hasRbacPermission('holiday.manage') || isStrictAdmin;

  const fetchAdminData = useCallback(async () => {
    if (!apiToken) return;
    setLoadingApi(true);
    try {
      const requests: Promise<void>[] = [
        apiRequest<{ summary?: typeof dashboardSummary }>('/api/rbac/dashboard').then((res) => {
          if (res.ok && res.data?.summary) setDashboardSummary(res.data.summary);
        }),
        apiRequest<{ employees?: StaffMember[] }>('/api/employees?includeDeleted=true').then((res) => {
          if (res.ok && Array.isArray(res.data?.employees)) setServerEmployees(res.data.employees);
        }),
        apiRequest<{ roles?: RoleDefinition[] }>('/api/roles').then((res) => {
          if (res.ok && Array.isArray(res.data?.roles)) setRbacRolesState(res.data.roles);
        }),
        apiRequest<{ permissions?: typeof rbacPermissions }>('/api/permissions').then((res) => {
          if (res.ok && Array.isArray(res.data?.permissions)) setRbacPermissionsState(res.data.permissions);
        }),
        apiRequest<{ departments?: DepartmentUnit[] }>('/api/departments').then((res) => {
          if (res.ok && Array.isArray(res.data?.departments)) setDepartmentsState(res.data.departments);
        }),
        apiRequest<{ leaveTypes?: LeaveTypePolicy[] }>('/api/leave-types').then((res) => {
          if (res.ok && Array.isArray(res.data?.leaveTypes)) setLeaveTypesState(res.data.leaveTypes);
        }),
        apiRequest<{ annualHolidays?: AnnualHoliday[] }>('/api/annual-holidays').then((res) => {
          if (res.ok && Array.isArray(res.data?.annualHolidays)) setAnnualHolidaysState(res.data.annualHolidays);
        }),
      ];

      if (isStrictAdmin) {
        requests.push(
          apiRequest<{ logs?: AuditLogEntry[] }>('/api/audit-logs').then((res) => {
            if (res.ok && Array.isArray(res.data?.logs)) setAuditLogsState(res.data.logs);
          })
        );
      } else {
        setAuditLogsState([]);
      }

      await Promise.all(requests);
    } finally {
      setLoadingApi(false);
    }
  }, [
    apiToken,
    isStrictAdmin,
    apiRequest,
    setAnnualHolidaysState,
    setAuditLogsState,
    setDepartmentsState,
    setLeaveTypesState,
    setRbacPermissionsState,
    setRbacRolesState,
  ]);

  useEffect(() => {
    if (apiToken) {
      void fetchAdminData();
    }
  }, [apiToken, fetchAdminData]);

  useEffect(() => {
    const roleDef = rbacRoles.find((r) => r.code === selectedRoleCode);
    setEditingRolePerms(roleDef ? [...roleDef.permissions] : []);
  }, [selectedRoleCode, rbacRoles]);

  useEffect(() => {
    if (!isStrictAdmin && activeTab === 'audit') {
      setActiveTab('employees');
    }
  }, [isStrictAdmin, activeTab]);

  const effectiveEmployees = useMemo(() => {
    const base = serverEmployees || staff;
    return base.map((s) => ({
      ...s,
      rbacRole: mapUserRoleToRbac(s.role, s.rbacRole),
      rbacStatus: mapStatusToRbac(s.status, s.rbacStatus),
    }));
  }, [serverEmployees, staff]);

  const computedSummary = useMemo(() => {
    if (dashboardSummary) return dashboardSummary;
    const nonDeleted = effectiveEmployees.filter((e) => e.rbacStatus !== 'DELETED');
    const todayIso = new Date().toISOString().slice(0, 10);
    const onLeaveIds = new Set(
      leaveRequests
        .filter((l) => l.status === 'approved' && l.startDate <= todayIso && l.endDate >= todayIso)
        .map((l) => l.applicantStaffId)
    );
    return {
      totalEmployees: nonDeleted.length,
      activeEmployees: nonDeleted.filter((e) => e.rbacStatus === 'ACTIVE').length,
      suspendedCount: nonDeleted.filter(
        (e) => e.rbacStatus === 'SUSPENDED' || e.rbacStatus === 'INACTIVE'
      ).length,
      adminCount: nonDeleted.filter(
        (e) => e.rbacRole === 'SUPER_ADMIN' || e.rbacRole === 'ADMIN'
      ).length,
      onlineUsers: Math.max(
        nonDeleted.filter((e) => e.isOnline).length,
        currentStaff ? 1 : 0
      ),
      onLeaveCount: onLeaveIds.size,
      retiredCount: nonDeleted.filter((e) => e.rbacStatus === 'RETIRED').length,
    };
  }, [dashboardSummary, effectiveEmployees, leaveRequests, currentStaff]);

  const filteredEmployees = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return effectiveEmployees.filter((emp) => {
      const st = emp.rbacStatus || 'ACTIVE';
      const rl = emp.rbacRole || 'EMPLOYEE';
      if (!includeDeleted && statusFilter !== 'DELETED' && st === 'DELETED') return false;
      if (statusFilter !== 'ALL' && st !== statusFilter) return false;
      if (roleFilter !== 'ALL' && rl !== roleFilter) return false;
      if (deptFilter !== 'ALL' && emp.department !== deptFilter) return false;
      if (!q) return true;
      return (
        emp.employeeCode.toLowerCase().includes(q) ||
        (emp.citizenId || '').toLowerCase().includes(q) ||
        emp.fullName.toLowerCase().includes(q) ||
        (emp.username || '').toLowerCase().includes(q) ||
        emp.email.toLowerCase().includes(q) ||
        emp.position.toLowerCase().includes(q) ||
        emp.department.toLowerCase().includes(q)
      );
    });
  }, [effectiveEmployees, searchTerm, statusFilter, roleFilter, deptFilter, includeDeleted]);

  const filteredAuditLogs = useMemo(() => {
    const q = auditSearch.trim().toLowerCase();
    return auditLogs.filter((log) => {
      if (auditModule !== 'all' && log.module.toLowerCase() !== auditModule) return false;
      if (!q) return true;
      return (
        log.actorName.toLowerCase().includes(q) ||
        log.userId.toLowerCase().includes(q) ||
        log.action.toLowerCase().includes(q) ||
        log.description.toLowerCase().includes(q) ||
        log.ipAddress.toLowerCase().includes(q) ||
        (log.device || '').toLowerCase().includes(q)
      );
    });
  }, [auditLogs, auditSearch, auditModule]);

  const handleSaveEmployee = async (
    values: EmployeeFormValues
  ): Promise<{ ok: boolean; error?: string }> => {
    const token = await ensureApiToken();
    if (!token) {
      return { ok: false, error: 'กรุณายืนยันตัวตนเซิร์ฟเวอร์ผู้ดูแลระบบก่อนดำเนินการ' };
    }

    const endpoint = editingEmployee
      ? `/api/employees/${encodeURIComponent(editingEmployee.id)}`
      : '/api/employees';
    const method = editingEmployee ? 'PUT' : 'POST';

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
      return { ok: false, error: res.message || 'ไม่สามารถบันทึกข้อมูลบุคลากรได้' };
    }

    const savedEmp: StaffMember = {
      ...res.data.employee,
      orgId: ORG_ID,
      role: mapRbacToUserRole(values.role),
      status: mapRbacToStaffStatus(values.status),
      pinHash: editingEmployee?.pinHash || DEFAULT_PIN_SEED_HASH,
      authUid: editingEmployee?.authUid,
      signatureDataUrl: editingEmployee?.signatureDataUrl,
    };
    await saveStaffMember(savedEmp, !editingEmployee);
    await fetchAdminData();

    if (!editingEmployee && res.data.temporaryCredentials && values.sendWelcomeEmail !== false) {
      setTempCreds(res.data.temporaryCredentials);
    }

    showNotice(
      editingEmployee
        ? `อัปเดตข้อมูล ${savedEmp.fullName} และบันทึก Audit Log แล้ว`
        : `เพิ่มพนักงาน ${savedEmp.fullName} และสร้างบัญชีสำเร็จ`
    );
    return { ok: true };
  };

  const handleTransferEmployee = async (
    employeeId: string,
    payload: { department: string; position: string; supervisorId: string; approverId: string; reason: string }
  ): Promise<{ ok: boolean; error?: string }> => {
    const token = await ensureApiToken();
    if (!token) return { ok: false, error: 'กรุณาปลดล็อกเซิร์ฟเวอร์ RBAC ก่อนดำเนินการ' };
    const res = await apiRequest<{ employee?: StaffMember }>(
      `/api/employees/${encodeURIComponent(employeeId)}/transfer`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    );
    if (!res.ok || !res.data?.employee) {
      return { ok: false, error: res.message || 'ไม่สามารถโอนย้ายหน่วยงานได้' };
    }
    await fetchAdminData();
    showNotice(`โอนย้ายหน่วยงาน ${res.data.employee.fullName} เรียบร้อยแล้ว`);
    return { ok: true };
  };

  const handleChangeRoleConfirm = async (
    employeeId: string,
    role: RbacRoleCode,
    reason: string
  ): Promise<{ ok: boolean; error?: string }> => {
    const token = await ensureApiToken();
    if (!token) return { ok: false, error: 'กรุณาปลดล็อกเซิร์ฟเวอร์ RBAC ก่อนดำเนินการ' };
    const res = await apiRequest<{ employee?: StaffMember }>(
      `/api/employees/${encodeURIComponent(employeeId)}/change-role`,
      {
        method: 'POST',
        body: JSON.stringify({ role, reason }),
      }
    );
    if (!res.ok || !res.data?.employee) {
      return { ok: false, error: res.message || 'ไม่สามารถเปลี่ยนสิทธิ์ได้' };
    }
    await fetchAdminData();
    showNotice(`เปลี่ยนสิทธิ์ ${res.data.employee.fullName} เป็น ${role} เรียบร้อยแล้ว`);
    return { ok: true };
  };

  const handleConfirmResetPassword = async (
    employeeId: string,
    newPassword: string
  ): Promise<{ ok: boolean; error?: string }> => {
    const token = await ensureApiToken();
    if (!token) {
      return { ok: false, error: 'กรุณายืนยันตัวตนเซิร์ฟเวอร์ผู้ดูแลระบบก่อนดำเนินการ' };
    }
    const res = await apiRequest(`/api/employees/${encodeURIComponent(employeeId)}/reset-password`, {
      method: 'POST',
      body: JSON.stringify({ newPassword }),
    });
    if (!res.ok) {
      return { ok: false, error: res.message || 'ไม่สามารถรีเซ็ตรหัสผ่านได้' };
    }
    await fetchAdminData();
    showNotice('รีเซ็ตรหัสผ่าน (bcrypt 12 rounds) และบันทึก Audit Log เรียบร้อยแล้ว');
    return { ok: true };
  };

  const handleConfirmSoftDelete = async () => {
    if (!deleteTarget) return;
    let token = await ensureApiToken();
    if (!token && confirmUnlockPass.trim()) {
      const uname = currentStaff?.username || currentStaff?.employeeCode || '';
      const unlockRes = await loginWithPassword(uname, confirmUnlockPass);
      if (!unlockRes.ok) {
        showNotice(unlockRes.error || 'รหัสผ่านหรือ PIN ไม่ถูกต้อง', 'error');
        return;
      }
      token = await ensureApiToken();
    }
    if (!token) {
      showNotice('กรุณายืนยันรหัสผ่าน/PIN ผู้ดูแลระบบก่อนลบข้อมูล', 'error');
      return;
    }
    setDeleting(true);
    const res = await apiRequest(`/api/employees/${encodeURIComponent(deleteTarget.id)}`, {
      method: 'DELETE',
    });
    setDeleting(false);

    if (!res.ok) {
      showNotice(res.message || 'ไม่สามารถลบบุคลากรได้', 'error');
      return;
    }

    await saveStaffMember(
      {
        ...deleteTarget,
        status: 'Inactive',
        rbacStatus: 'DELETED',
        deletedAt: new Date().toISOString(),
      },
      false
    );
    setDeleteTarget(null);
    setConfirmUnlockPass('');
    await fetchAdminData();
    showNotice(`ลบพนักงาน (Soft Delete) ${deleteTarget.fullName} เรียบร้อยแล้ว`);
  };

  const handleConfirmRestore = async () => {
    if (!restoreTarget) return;
    let token = await ensureApiToken();
    if (!token && confirmUnlockPass.trim()) {
      const uname = currentStaff?.username || currentStaff?.employeeCode || '';
      const unlockRes = await loginWithPassword(uname, confirmUnlockPass);
      if (!unlockRes.ok) {
        showNotice(unlockRes.error || 'รหัสผ่านหรือ PIN ไม่ถูกต้อง', 'error');
        return;
      }
      token = await ensureApiToken();
    }
    if (!token) {
      showNotice('กรุณายืนยันรหัสผ่าน/PIN เซิร์ฟเวอร์ก่อนกู้คืนข้อมูล', 'error');
      return;
    }
    const res = await apiRequest<{ employee?: StaffMember }>(
      `/api/employees/${encodeURIComponent(restoreTarget.id)}/restore`,
      { method: 'POST' }
    );
    if (!res.ok) {
      showNotice(res.message || 'ไม่สามารถกู้คืนข้อมูลพนักงานได้', 'error');
      return;
    }
    await saveStaffMember(
      {
        ...restoreTarget,
        status: 'Active',
        rbacStatus: 'ACTIVE',
        deletedAt: undefined,
      },
      false
    );
    setRestoreTarget(null);
    setConfirmUnlockPass('');
    await fetchAdminData();
    showNotice(`กู้คืนข้อมูล ${restoreTarget.fullName} กลับสู่สถานะ ACTIVE เรียบร้อยแล้ว`);
  };

  const handleExportEmployeesExcel = () => {
    const rows = filteredEmployees.map((e, idx) => {
      const base: Record<string, string | number> = {
        ลำดับ: idx + 1,
        รหัสพนักงาน: e.employeeCode,
        เลขบัตรประชาชน: e.citizenId || '-',
        'ชื่อ - สกุล': e.fullName,
        เพศ: e.gender || '-',
        วันเกิด: e.birthDate || '-',
        วันที่เริ่มงาน: e.hireDate || e.startDate,
        ตำแหน่ง: e.position,
        หน่วยงาน: e.department,
        หัวหน้างาน: e.supervisorName || '-',
        เบอร์โทร: e.phone,
        อีเมล: e.email,
        Username: e.username || '-',
        สิทธิ์: mapUserRoleToRbac(e.role, e.rbacRole),
        สถานะ: mapStatusToRbac(e.status, e.rbacStatus),
      };
      if (isStrictAdmin) {
        base['เงินเดือน (บาท)'] = e.salary ?? '';
      }
      return base;
    });
    exportToExcel(rows, 'Employees', `eoffice-employees-${new Date().toISOString().slice(0, 10)}`);
    showNotice(`ส่งออกข้อมูลพนักงาน ${rows.length} รายการเป็นไฟล์ Excel แล้ว`);
  };

  const handlePrintEmployeesPdf = () => {
    const tableRows = filteredEmployees
      .map(
        (e, i) => `
      <tr>
        <td style="text-align:center;">${i + 1}</td>
        <td style="font-family:monospace;">${escapeHtml(e.employeeCode)}</td>
        <td>${escapeHtml(e.fullName)}</td>
        <td>${escapeHtml(e.position)}</td>
        <td>${escapeHtml(e.department)}</td>
        <td>${escapeHtml(e.phone)}</td>
        <td>${escapeHtml(mapUserRoleToRbac(e.role, e.rbacRole))}</td>
        <td>${escapeHtml(mapStatusToRbac(e.status, e.rbacStatus))}</td>
        ${
          isStrictAdmin
            ? `<td style="text-align:right;">${
                e.salary !== undefined ? e.salary.toLocaleString('th-TH') : '-'
              }</td>`
            : ''
        }
      </tr>`
      )
      .join('');

    const html = `
      ${renderOfficialHeaderHtml('ทะเบียนรายชื่อบุคลากรและสิทธิ์การใช้งาน (e-Office)')}
      <p style="font-size:12px;color:#475569;margin-bottom:10px;">
        จำนวนทั้งหมด ${filteredEmployees.length} รายการ · พิมพ์เมื่อ ${formatThaiDateTime(new Date().toISOString())}
      </p>
      <table>
        <thead>
          <tr>
            <th style="width:5%;text-align:center;">ที่</th>
            <th style="width:10%;">รหัส</th>
            <th style="width:22%;">ชื่อ - สกุล</th>
            <th style="width:18%;">ตำแหน่ง</th>
            <th style="width:16%;">หน่วยงาน</th>
            <th style="width:11%;">โทรศัพท์</th>
            <th style="width:9%;">สิทธิ์</th>
            <th style="width:9%;">สถานะ</th>
            ${isStrictAdmin ? '<th style="width:10%;text-align:right;">เงินเดือน</th>' : ''}
          </tr>
        </thead>
        <tbody>${tableRows}</tbody>
      </table>
    `;
    openPrintPreview(
      'รายงานทะเบียนข้อมูลพนักงาน (PDF)',
      `eoffice-employees-${new Date().toISOString().slice(0, 10)}`,
      html,
      'landscape'
    );
  };

  const handleDownloadImportTemplate = () => {
    const sampleRows = [
      {
        employeeCode: 'EMP0101',
        citizenId: '1100000000101',
        prefix: 'นาย',
        firstName: 'สมชาย',
        lastName: 'ใจดี',
        gender: 'ชาย',
        birthDate: '1992-05-20',
        hireDate: '2026-01-15',
        position: 'เจ้าหน้าที่กู้ชีพ',
        department: 'ฝ่ายกู้ชีพ-กู้ภัย',
        phone: '0812345678',
        email: 'somchai.j@ruamkuson-sp.org',
        address: 'สมุทรปราการ',
        emergencyContact: '0899999999',
        role: 'EMPLOYEE',
        status: 'ACTIVE',
      },
    ];
    exportToExcel(sampleRows, 'Template', 'eoffice-employee-import-template');
  };

  const handleExcelFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!apiToken) {
      showNotice('กรุณาปลดล็อกเซิร์ฟเวอร์ RBAC ก่อนนำเข้าไฟล์ Excel', 'error');
      return;
    }

    setImportingExcel(true);
    setImportResult(null);
    try {
      const buffer = await file.arrayBuffer();
      const workbook = XLSX.read(buffer, { type: 'array' });
      const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
      const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(firstSheet, { defval: '' });

      const res = await apiRequest<{
        importedCount?: number;
        skipped?: Array<{ rowNumber: number; employeeCode: string; reason: string }>;
        credentials?: Array<{ employeeCode: string; fullName: string; username: string; temporaryPassword: string }>;
        message?: string;
      }>('/api/employees/import', {
        method: 'POST',
        body: JSON.stringify({ rows }),
      });

      if (!res.ok) {
        showNotice(res.message || 'นำเข้าข้อมูลไม่สำเร็จ', 'error');
        return;
      }

      setImportResult({
        importedCount: res.data?.importedCount || 0,
        skipped: res.data?.skipped || [],
        credentials: res.data?.credentials || [],
      });
      await fetchAdminData();
      showNotice(`นำเข้าข้อมูลสำเร็จ ${res.data?.importedCount || 0} รายการ`);
    } catch {
      showNotice('ไม่สามารถอ่านไฟล์ Excel ได้ กรุณาตรวจสอบรูปแบบไฟล์ .xlsx', 'error');
    } finally {
      setImportingExcel(false);
    }
  };

  const handleTogglePermission = (code: PermissionCode) => {
    if (selectedRoleCode === 'SUPER_ADMIN') return;
    setEditingRolePerms((prev) =>
      prev.includes(code) ? prev.filter((p) => p !== code) : [...prev, code]
    );
  };

  const handleSaveRolePermissions = async () => {
    if (!apiToken) {
      showNotice('กรุณายืนยันตัวตนเซิร์ฟเวอร์ผู้ดูแลระบบก่อนบันทึกสิทธิ์', 'error');
      return;
    }
    const roleDef = rbacRoles.find((r) => r.code === selectedRoleCode);
    if (!roleDef) return;
    setSavingRole(true);
    const res = await apiRequest<{ roles?: RoleDefinition[] }>('/api/roles', {
      method: 'POST',
      body: JSON.stringify({
        code: roleDef.code,
        name: roleDef.name,
        description: roleDef.description,
        permissions: editingRolePerms,
      }),
    });
    setSavingRole(false);
    if (!res.ok) {
      showNotice(res.message || 'ไม่สามารถบันทึกสิทธิ์บทบาทได้', 'error');
      return;
    }
    if (res.data?.roles) {
      setRbacRolesState(res.data.roles);
    }
    await fetchAdminData();
    showNotice(`อัปเดตสิทธิ์บทบาท ${roleDef.code} และบันทึก Audit Log เรียบร้อยแล้ว`);
  };

  const handleSaveDepartment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!apiToken) {
      showNotice('กรุณายืนยันตัวตนเซิร์ฟเวอร์ผู้ดูแลระบบก่อนบันทึกหน่วยงาน', 'error');
      return;
    }
    setSavingDept(true);
    const res = await apiRequest<{ departments?: DepartmentUnit[] }>('/api/departments', {
      method: 'POST',
      body: JSON.stringify({
        id: deptId,
        code: deptCode.trim().toUpperCase(),
        name: deptName.trim(),
        headName: deptHead.trim(),
        description: deptDesc.trim(),
      }),
    });
    setSavingDept(false);
    if (!res.ok) {
      showNotice(res.message || 'ไม่สามารถบันทึกข้อมูลหน่วยงานได้', 'error');
      return;
    }
    if (res.data?.departments) {
      setDepartmentsState(res.data.departments);
    }
    setDeptModalOpen(false);
    await fetchAdminData();
    showNotice(`บันทึกข้อมูลหน่วยงาน ${deptName} เรียบร้อยแล้ว`);
  };

  const handleSaveLeaveType = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!apiToken) {
      showNotice('กรุณาปลดล็อกเซิร์ฟเวอร์ RBAC ก่อนบันทึกสิทธิ์การลา', 'error');
      return;
    }
    setSavingLt(true);
    const res = await apiRequest<{ leaveTypes?: LeaveTypePolicy[] }>('/api/leave-types', {
      method: 'POST',
      body: JSON.stringify({
        id: ltId,
        code: ltCode.trim().toUpperCase(),
        name: ltName.trim(),
        defaultDaysPerYear: Number(ltDays),
        minTenureMonths: Number(ltTenure),
        requiresMedicalCert: ltMedCert,
      }),
    });
    setSavingLt(false);
    if (!res.ok) {
      showNotice(res.message || 'ไม่สามารถบันทึกสิทธิ์การลาได้', 'error');
      return;
    }
    if (res.data?.leaveTypes) setLeaveTypesState(res.data.leaveTypes);
    setLtId(undefined);
    setLtCode('');
    setLtName('');
    setLtDays(10);
    setLtTenure(0);
    setLtMedCert(false);
    showNotice('บันทึกสิทธิ์การลาประจำปีเรียบร้อยแล้ว');
  };

  const handleAddHoliday = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!apiToken) {
      showNotice('กรุณาปลดล็อกเซิร์ฟเวอร์ RBAC ก่อนบันทึกวันหยุด', 'error');
      return;
    }
    setSavingHol(true);
    const res = await apiRequest<{ annualHolidays?: AnnualHoliday[] }>('/api/annual-holidays', {
      method: 'POST',
      body: JSON.stringify({
        date: holDate,
        name: holName.trim(),
        category: holCat,
      }),
    });
    setSavingHol(false);
    if (!res.ok) {
      showNotice(res.message || 'ไม่สามารถเพิ่มวันหยุดได้', 'error');
      return;
    }
    if (res.data?.annualHolidays) setAnnualHolidaysState(res.data.annualHolidays);
    setHolDate('');
    setHolName('');
    showNotice('บันทึกปฏิทินวันหยุดประจำปีเรียบร้อยแล้ว');
  };

  const handleDeleteHoliday = async (id: string) => {
    if (!apiToken) return;
    const res = await apiRequest<{ annualHolidays?: AnnualHoliday[] }>(
      `/api/annual-holidays/${encodeURIComponent(id)}`,
      { method: 'DELETE' }
    );
    if (res.ok && res.data?.annualHolidays) {
      setAnnualHolidaysState(res.data.annualHolidays);
      showNotice('ลบวันหยุดประจำปีเรียบร้อยแล้ว');
    }
  };

  const handleReauthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setReauthLoading(true);
    const uname = reauthUser.trim() || currentStaff?.username || currentStaff?.employeeCode || '';
    const res = await loginWithPassword(uname, reauthPass);
    setReauthLoading(false);
    if (res.ok) {
      setReauthPass('');
      showNotice('ยืนยันตัวตนเซิร์ฟเวอร์ผู้ดูแลระบบสำเร็จ');
    } else {
      showNotice(res.error || 'ยืนยันตัวตนไม่สำเร็จ', 'error');
    }
  };

  const handleRouteToggle = async (mode: 'two_step' | 'manager_only') => {
    await updateAppSettings({
      ...settings,
      leaveApprovalSteps: mode === 'two_step' ? ['supervisor', 'manager'] : ['manager'],
    });
    showNotice('บันทึกเส้นทางอนุมัติใบลาเรียบร้อยแล้ว');
  };

  const isTwoStep = (settings.leaveApprovalSteps || []).length >= 2;

  const groupedPermissions = useMemo(() => {
    const perms = rbacPermissions.length > 0 ? rbacPermissions : RBAC_PERMISSIONS;
    const groups: Record<string, typeof perms> = {};
    for (const p of perms) {
      if (!groups[p.module]) groups[p.module] = [];
      groups[p.module].push(p);
    }
    return groups;
  }, [rbacPermissions]);

  const deptHeadcounts = useMemo(() => {
    const map: Record<string, number> = {};
    for (const e of effectiveEmployees) {
      if (e.rbacStatus !== 'DELETED') {
        map[e.department] = (map[e.department] || 0) + 1;
      }
    }
    return map;
  }, [effectiveEmployees]);

  const subTabs = [
    { key: 'employees' as const, label: 'จัดการพนักงาน', icon: Users, visible: true },
    { key: 'roles' as const, label: 'สิทธิ์ผู้ใช้งาน (RBAC)', icon: Shield, visible: true },
    { key: 'departments' as const, label: 'หน่วยงาน', icon: Building2, visible: true },
    { key: 'leave_holidays' as const, label: 'สิทธิ์การลา & วันหยุด', icon: CalendarDays, visible: true },
    { key: 'audit' as const, label: 'Audit Logs', icon: History, visible: isStrictAdmin },
    { key: 'settings' as const, label: 'ตั้งค่าระบบ & สำรองข้อมูล', icon: Settings, visible: isStrictAdmin },
  ].filter((t) => t.visible);

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-semibold text-slate-900">
            ระบบจัดการข้อมูลพนักงานและสิทธิ์ผู้ใช้งาน (e-Office 2026)
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            ผู้ดูแลระบบหลัก: นายกริชพิพัฒน์ สลับทอง (ADM0001 · SUPER_ADMIN) · บริหารทะเบียนประวัติ สิทธิ์การลา วันหยุด และ Audit Logs
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {apiToken && (
            <button
              type="button"
              onClick={() => void fetchAdminData()}
              disabled={loadingApi}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingApi ? 'animate-spin' : ''}`} />
              รีเฟรช
            </button>
          )}
          {activeTab === 'employees' && (
            <>
              <button
                type="button"
                onClick={handleExportEmployeesExcel}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                ส่งออก Excel
              </button>
              <button
                type="button"
                onClick={handlePrintEmployeesPdf}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
              >
                <Printer className="w-3.5 h-3.5" />
                ส่งออก PDF
              </button>
              {canCreateEmp && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setImportResult(null);
                      setImportModalOpen(true);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-blue-900 bg-blue-50 border border-blue-200 rounded-lg hover:bg-blue-100"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    นำเข้า Excel
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingEmployee(null);
                      setFormModalOpen(true);
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#0F2744] rounded-lg hover:bg-[#16365C] whitespace-nowrap"
                  >
                    <Plus className="w-4 h-4" />
                    เพิ่มพนักงานใหม่
                  </button>
                </>
              )}
            </>
          )}
        </div>
      </div>

      {/* 7 Dashboard Summary Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-7 gap-3">
        <div className="bg-white border border-slate-200 rounded-xl p-3.5 flex items-center justify-between">
          <div>
            <p className="text-[11px] text-slate-500">พนักงานทั้งหมด</p>
            <p className="font-display text-xl font-bold text-slate-900 tabular-nums mt-0.5">
              {computedSummary.totalEmployees}
            </p>
          </div>
          <div className="w-9 h-9 rounded-lg bg-blue-50 text-blue-900 flex items-center justify-center shrink-0">
            <Users className="w-4 h-4" />
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-3.5 flex items-center justify-between">
          <div>
            <p className="text-[11px] text-slate-500">ปฏิบัติงาน (Active)</p>
            <p className="font-display text-xl font-bold text-emerald-700 tabular-nums mt-0.5">
              {computedSummary.activeEmployees}
            </p>
          </div>
          <div className="w-9 h-9 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
            <UserCheck className="w-4 h-4" />
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-3.5 flex items-center justify-between">
          <div>
            <p className="text-[11px] text-slate-500">ถูกระงับใช้งาน</p>
            <p className="font-display text-xl font-bold text-amber-700 tabular-nums mt-0.5">
              {computedSummary.suspendedCount}
            </p>
          </div>
          <div className="w-9 h-9 rounded-lg bg-amber-50 text-amber-700 flex items-center justify-center shrink-0">
            <ShieldAlert className="w-4 h-4" />
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-3.5 flex items-center justify-between">
          <div>
            <p className="text-[11px] text-slate-500">ผู้ดูแลระบบ</p>
            <p className="font-display text-xl font-bold text-indigo-900 tabular-nums mt-0.5">
              {computedSummary.adminCount}
            </p>
          </div>
          <div className="w-9 h-9 rounded-lg bg-indigo-50 text-indigo-900 flex items-center justify-center shrink-0">
            <Shield className="w-4 h-4" />
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-3.5 flex items-center justify-between">
          <div>
            <p className="text-[11px] text-slate-500">ออนไลน์ตอนนี้</p>
            <p className="font-display text-xl font-bold text-teal-700 tabular-nums mt-0.5">
              {computedSummary.onlineUsers}
            </p>
          </div>
          <div className="w-9 h-9 rounded-lg bg-teal-50 text-teal-700 flex items-center justify-center shrink-0">
            <Activity className="w-4 h-4" />
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-3.5 flex items-center justify-between">
          <div>
            <p className="text-[11px] text-slate-500">ลางานวันนี้</p>
            <p className="font-display text-xl font-bold text-orange-700 tabular-nums mt-0.5">
              {computedSummary.onLeaveCount}
            </p>
          </div>
          <div className="w-9 h-9 rounded-lg bg-orange-50 text-orange-700 flex items-center justify-center shrink-0">
            <PlaneTakeoff className="w-4 h-4" />
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-3.5 flex items-center justify-between">
          <div>
            <p className="text-[11px] text-slate-500">เกษียณอายุ</p>
            <p className="font-display text-xl font-bold text-sky-800 tabular-nums mt-0.5">
              {computedSummary.retiredCount}
            </p>
          </div>
          <div className="w-9 h-9 rounded-lg bg-sky-50 text-sky-800 flex items-center justify-center shrink-0">
            <UserMinus className="w-4 h-4" />
          </div>
        </div>
      </div>

      {/* Inline Server Session Unlock Banner if JWT not in memory yet */}
      {!apiToken && (
        <form
          onSubmit={handleReauthSubmit}
          className="bg-amber-50 border border-amber-200 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
        >
          <div className="flex items-start gap-2.5">
            <Lock className="w-4 h-4 text-amber-800 mt-0.5 shrink-0" />
            <div className="text-xs text-amber-950">
              <div className="font-semibold">ยืนยันรหัสผ่านเพื่อเปิดเซสชัน RBAC ฝั่งเซิร์ฟเวอร์ (JWT)</div>
              <p className="text-amber-800 mt-0.5">
                กรุณายืนยัน Username ({currentStaff?.username || 'krisphipat.admin'}) และรหัสผ่าน/PIN เพื่อเข้าถึง API บันทึกข้อมูลพนักงาน สิทธิ์ และ Audit Logs
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={reauthUser}
              onChange={(e) => setReauthUser(e.target.value)}
              placeholder={currentStaff?.username || 'krisphipat.admin'}
              className="h-9 px-3 text-xs bg-white border border-amber-300 rounded-lg w-40"
            />
            <input
              type="password"
              required
              value={reauthPass}
              onChange={(e) => setReauthPass(e.target.value)}
              placeholder="รหัสผ่าน / PIN"
              className="h-9 px-3 text-xs bg-white border border-amber-300 rounded-lg w-36"
            />
            <button
              type="submit"
              disabled={reauthLoading}
              className="h-9 px-3.5 text-xs font-medium text-white bg-amber-800 rounded-lg hover:bg-amber-900 disabled:opacity-60"
            >
              {reauthLoading ? 'กำลังยืนยัน...' : 'ปลดล็อกเซสชัน'}
            </button>
          </div>
        </form>
      )}

      {/* Sub-menu Tabs */}
      <div className="bg-white border border-slate-200 rounded-xl p-1.5 flex flex-wrap gap-1">
        {subTabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveTab(tab.key)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                active
                  ? 'bg-[#0F2744] text-white'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {notice && (
        <div
          className={`p-3 rounded-lg border text-xs flex items-center gap-2 ${
            notice.type === 'error'
              ? 'bg-red-50 border-red-200 text-red-800'
              : 'bg-emerald-50 border-emerald-200 text-emerald-800'
          }`}
        >
          {notice.type === 'error' ? (
            <AlertTriangle className="w-4 h-4 shrink-0" />
          ) : (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          )}
          <span>{notice.text}</span>
        </div>
      )}

      {/* TAB 1: จัดการพนักงาน */}
      {activeTab === 'employees' && (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4 grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
            <div className="md:col-span-4 relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="ค้นหารหัส, เลขบัตร ปชช., ชื่อ, Username, ตำแหน่ง..."
                className="w-full h-10 pl-9 pr-3 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div className="md:col-span-2">
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as 'ALL' | EmployeeStatus)}
                className="w-full h-10 px-3 text-xs bg-white border border-slate-300 rounded-lg"
              >
                <option value="ALL">สถานะทั้งหมด</option>
                <option value="ACTIVE">ACTIVE (ปฏิบัติงาน)</option>
                <option value="INACTIVE">INACTIVE (ปิดใช้งาน)</option>
                <option value="SUSPENDED">SUSPENDED (ระงับ)</option>
                <option value="RESIGNED">RESIGNED (ลาออก)</option>
                <option value="RETIRED">RETIRED (เกษียณ)</option>
                <option value="DELETED">DELETED (ถูกลบ)</option>
              </select>
            </div>
            <div className="md:col-span-2">
              <select
                value={roleFilter}
                onChange={(e) => setRoleFilter(e.target.value as 'ALL' | RbacRoleCode)}
                className="w-full h-10 px-3 text-xs bg-white border border-slate-300 rounded-lg"
              >
                <option value="ALL">ทุกสิทธิ์บทบาท (8 Roles)</option>
                <option value="SUPER_ADMIN">SUPER_ADMIN</option>
                <option value="ADMIN">ADMIN</option>
                <option value="HR">HR</option>
                <option value="MANAGER">MANAGER</option>
                <option value="SUPERVISOR">SUPERVISOR</option>
                <option value="OFFICER">OFFICER</option>
                <option value="EMPLOYEE">EMPLOYEE</option>
                <option value="GUEST">GUEST</option>
              </select>
            </div>
            <div className="md:col-span-4 flex items-center justify-between gap-2">
              <select
                value={deptFilter}
                onChange={(e) => setDeptFilter(e.target.value)}
                className="w-full h-10 px-3 text-xs bg-white border border-slate-300 rounded-lg"
              >
                <option value="ALL">ทุกหน่วยงาน</option>
                {departments.map((d) => (
                  <option key={d.id} value={d.name}>
                    {d.name}
                  </option>
                ))}
              </select>
              {canRestoreEmp && (
                <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-600 whitespace-nowrap cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeDeleted}
                    onChange={(e) => setIncludeDeleted(e.target.checked)}
                    className="rounded border-slate-300"
                  />
                  แสดงที่ถูกลบ
                </label>
              )}
            </div>
          </div>

          <EmployeeDataTable
            employees={filteredEmployees}
            currentUserId={currentStaff?.id}
            canUpdate={canUpdateEmp}
            canTransfer={canTransferEmp}
            canChangeRole={canChangeRole}
            canResetPassword={canResetPwd}
            canDelete={canDeleteEmp}
            canRestore={canRestoreEmp}
            onView={(emp) => setDetailEmployee(emp)}
            onEdit={(emp) => {
              setEditingEmployee(emp);
              setFormModalOpen(true);
            }}
            onTransfer={(emp) => setTransferTarget(emp)}
            onChangeRole={(emp) => setChangeRoleTarget(emp)}
            onResetPassword={(emp) => setResetTarget(emp)}
            onSoftDelete={(emp) => {
              setConfirmUnlockPass('');
              setDeleteTarget(emp);
            }}
            onRestore={(emp) => {
              setConfirmUnlockPass('');
              setRestoreTarget(emp);
            }}
          />
        </div>
      )}

      {/* TAB 2: สิทธิ์ผู้ใช้งาน (RBAC Matrix) */}
      {activeTab === 'roles' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-4 space-y-2">
            <div className="bg-white border border-slate-200 rounded-xl p-3 space-y-1.5">
              <div className="px-2 py-1 text-xs font-semibold text-slate-500">
                บทบาทผู้ใช้งาน ({rbacRoles.length} Roles)
              </div>
              {rbacRoles.map((roleDef) => {
                const active = roleDef.code === selectedRoleCode;
                return (
                  <button
                    key={roleDef.code}
                    type="button"
                    onClick={() => setSelectedRoleCode(roleDef.code)}
                    className={`w-full text-left p-3 rounded-lg border transition-colors ${
                      active
                        ? 'bg-[#0F2744] text-white border-[#0F2744]'
                        : 'bg-white text-slate-800 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-xs font-bold">{roleDef.code}</span>
                      <span
                        className={`text-[11px] px-1.5 py-0.5 rounded ${
                          active ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {roleDef.permissions.length} สิทธิ์
                      </span>
                    </div>
                    <div className={`text-xs font-medium mt-1 ${active ? 'text-blue-100' : 'text-slate-700'}`}>
                      {roleDef.name}
                    </div>
                    <div className={`text-[11px] mt-0.5 ${active ? 'text-slate-300' : 'text-slate-500'}`}>
                      {roleDef.description}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 pb-4">
              <div>
                <h3 className="font-display text-base font-semibold text-slate-900">
                  กำหนดสิทธิ์บทบาท: {selectedRoleCode}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {selectedRoleCode === 'SUPER_ADMIN'
                    ? 'SUPER_ADMIN มีสิทธิ์ควบคุมทุกโมดูลของระบบโดยสมบูรณ์ 100%'
                    : isStrictAdmin
                    ? 'เลือก Permissions ที่ต้องการเปิดใช้งานสำหรับบทบาทนี้ แล้วกดบันทึก'
                    : 'ดูรายการสิทธิ์แต่ละบทบาท (การแก้ไขสิทธิ์สงวนให้เฉพาะ Admin / Super Admin)'}
                </p>
              </div>
              {canManageSys && selectedRoleCode !== 'SUPER_ADMIN' && (
                <button
                  type="button"
                  disabled={savingRole}
                  onClick={handleSaveRolePermissions}
                  className="px-4 py-2 text-xs font-medium text-white bg-[#0F2744] rounded-lg hover:bg-[#16365C] disabled:opacity-60 whitespace-nowrap"
                >
                  {savingRole ? 'กำลังบันทึก...' : 'บันทึกการเปลี่ยนแปลงสิทธิ์'}
                </button>
              )}
            </div>

            <div className="space-y-5">
              {Object.entries(groupedPermissions).map(([moduleKey, perms]) => (
                <div key={moduleKey} className="space-y-2">
                  <div className="text-xs font-semibold text-slate-700 uppercase tracking-wide">
                    {MODULE_LABELS[moduleKey] || moduleKey}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {perms.map((perm) => {
                      const checked =
                        selectedRoleCode === 'SUPER_ADMIN' || editingRolePerms.includes(perm.code);
                      return (
                        <label
                          key={perm.code}
                          className={`flex items-start gap-2.5 p-3 rounded-lg border cursor-pointer transition-colors ${
                            checked
                              ? 'bg-blue-50/60 border-blue-200'
                              : 'bg-white border-slate-200 hover:bg-slate-50'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            disabled={!canManageSys || selectedRoleCode === 'SUPER_ADMIN'}
                            onChange={() => handleTogglePermission(perm.code)}
                            className="mt-0.5 rounded border-slate-300"
                          />
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-slate-900">{perm.name}</div>
                            <div className="text-[11px] font-mono text-blue-900">{perm.code}</div>
                            <div className="text-[11px] text-slate-500 mt-0.5">{perm.description}</div>
                          </div>
                        </label>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: หน่วยงาน */}
      {activeTab === 'departments' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-display text-sm font-semibold text-slate-900">
                โครงสร้างหน่วยงานภายใน ({departments.length} หน่วยงาน)
              </h3>
              <p className="text-xs text-slate-500">
                จัดการรายชื่อฝ่ายงานและหัวหน้าหน่วยงานสำหรับเชื่อมโยงกับข้อมูลพนักงาน
              </p>
            </div>
            {canManageSys && (
              <button
                type="button"
                onClick={() => {
                  setDeptId(undefined);
                  setDeptCode('');
                  setDeptName('');
                  setDeptHead('');
                  setDeptDesc('');
                  setDeptModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#0F2744] rounded-lg hover:bg-[#16365C]"
              >
                <Plus className="w-3.5 h-3.5" />
                เพิ่มหน่วยงาน
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {departments.map((d) => (
              <div key={d.id} className="bg-white border border-slate-200 rounded-xl p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="px-2 py-0.5 text-[11px] font-mono font-bold bg-blue-50 text-blue-900 border border-blue-200 rounded">
                    {d.code}
                  </span>
                  <span className="text-xs font-medium text-slate-600 tabular-nums">
                    {deptHeadcounts[d.name] || 0} บุคลากร
                  </span>
                </div>
                <h4 className="font-display text-sm font-semibold text-slate-900">{d.name}</h4>
                <p className="text-xs text-slate-600">
                  หัวหน้าหน่วยงาน: <span className="font-medium text-slate-800">{d.headName || '-'}</span>
                </p>
                {d.description && <p className="text-xs text-slate-500">{d.description}</p>}
                {canManageSys && (
                  <div className="pt-2 border-t border-slate-100 flex justify-end">
                    <button
                      type="button"
                      onClick={() => {
                        setDeptId(d.id);
                        setDeptCode(d.code);
                        setDeptName(d.name);
                        setDeptHead(d.headName || '');
                        setDeptDesc(d.description || '');
                        setDeptModalOpen(true);
                      }}
                      className="text-xs font-medium text-blue-900 hover:underline"
                    >
                      แก้ไขหน่วยงาน
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 4: สิทธิ์การลา & วันหยุดประจำปี */}
      {activeTab === 'leave_holidays' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Leave Types Management */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div>
              <h3 className="font-display text-base font-semibold text-slate-900">
                จัดการสิทธิ์การลา (Leave Entitlements)
              </h3>
              <p className="text-xs text-slate-500">กำหนดประเภทวันลา โควตาประจำปี อายุงานขั้นต่ำ และเงื่อนไขใบรับรองแพทย์</p>
            </div>

            <div className="space-y-2">
              {leaveTypes.map((lt) => (
                <div
                  key={lt.id}
                  className="p-3 bg-slate-50 border border-slate-200 rounded-lg flex items-center justify-between gap-3"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[11px] font-bold px-1.5 py-0.5 bg-blue-50 text-blue-900 border border-blue-200 rounded">
                        {lt.code}
                      </span>
                      <span className="text-xs font-semibold text-slate-900">{lt.name}</span>
                    </div>
                    <div className="text-[11px] text-slate-600 mt-1">
                      โควตา {lt.defaultDaysPerYear} วัน/ปี · อายุงานขั้นต่ำ {lt.minTenureMonths} เดือน ·{' '}
                      {lt.requiresMedicalCert ? 'ต้องแนบใบรับรองแพทย์' : 'ไม่ต้องแนบใบรับรองแพทย์'}
                    </div>
                  </div>
                  {canManageLeavePolicy && (
                    <button
                      type="button"
                      onClick={() => {
                        setLtId(lt.id);
                        setLtCode(lt.code);
                        setLtName(lt.name);
                        setLtDays(lt.defaultDaysPerYear);
                        setLtTenure(lt.minTenureMonths);
                        setLtMedCert(lt.requiresMedicalCert);
                      }}
                      className="text-xs font-medium text-blue-900 hover:underline shrink-0"
                    >
                      แก้ไข
                    </button>
                  )}
                </div>
              ))}
            </div>

            {canManageLeavePolicy && (
              <form onSubmit={handleSaveLeaveType} className="pt-3 border-t border-slate-200 space-y-3">
                <div className="text-xs font-semibold text-slate-800">
                  {ltId ? 'แก้ไขสิทธิ์การลา' : 'เพิ่ม / อัปเดตประเภทการลา'}
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <input
                    type="text"
                    required
                    value={ltCode}
                    onChange={(e) => setLtCode(e.target.value)}
                    placeholder="รหัส เช่น MATERNITY"
                    className="h-9 px-3 text-xs font-mono border border-slate-300 rounded-lg"
                  />
                  <input
                    type="text"
                    required
                    value={ltName}
                    onChange={(e) => setLtName(e.target.value)}
                    placeholder="ชื่อประเภทการลา"
                    className="h-9 px-3 text-xs border border-slate-300 rounded-lg"
                  />
                  <div>
                    <label className="block text-[11px] text-slate-500 mb-0.5">วัน/ปี</label>
                    <input
                      type="number"
                      min={0}
                      max={365}
                      value={ltDays}
                      onChange={(e) => setLtDays(Number(e.target.value))}
                      className="w-full h-9 px-3 text-xs border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-500 mb-0.5">อายุงานขั้นต่ำ (เดือน)</label>
                    <input
                      type="number"
                      min={0}
                      max={120}
                      value={ltTenure}
                      onChange={(e) => setLtTenure(Number(e.target.value))}
                      className="w-full h-9 px-3 text-xs border border-slate-300 rounded-lg"
                    />
                  </div>
                </div>
                <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={ltMedCert}
                    onChange={(e) => setLtMedCert(e.target.checked)}
                    className="rounded border-slate-300"
                  />
                  บังคับแนบใบรับรองแพทย์
                </label>
                <div className="flex justify-end gap-2">
                  {ltId && (
                    <button
                      type="button"
                      onClick={() => {
                        setLtId(undefined);
                        setLtCode('');
                        setLtName('');
                      }}
                      className="px-3 py-1.5 text-xs text-slate-600 border border-slate-300 rounded-lg"
                    >
                      ล้างค่า
                    </button>
                  )}
                  <button
                    type="submit"
                    disabled={savingLt}
                    className="px-4 py-1.5 text-xs font-medium text-white bg-[#0F2744] rounded-lg hover:bg-[#16365C]"
                  >
                    {savingLt ? 'กำลังบันทึก...' : 'บันทึกประเภทการลา'}
                  </button>
                </div>
              </form>
            )}
          </div>

          {/* Annual Holidays Management */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div>
              <h3 className="font-display text-base font-semibold text-slate-900">
                ปฏิทินวันหยุดประจำปี ({annualHolidays.length} วัน)
              </h3>
              <p className="text-xs text-slate-500">กำหนดวันหยุดนักขัตฤกษ์และวันหยุดประจำมูลนิธิฯ</p>
            </div>

            <div className="space-y-2 max-h-72 overflow-y-auto">
              {annualHolidays.map((h) => (
                <div
                  key={h.id}
                  className="p-3 bg-slate-50 border border-slate-200 rounded-lg flex items-center justify-between gap-2"
                >
                  <div>
                    <div className="text-xs font-semibold text-slate-900">{h.name}</div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      {formatThaiDate(h.date)} · {h.category}
                    </div>
                  </div>
                  {canManageHolidays && (
                    <button
                      type="button"
                      onClick={() => void handleDeleteHoliday(h.id)}
                      className="p-1.5 text-slate-500 hover:text-red-700 hover:bg-red-50 rounded"
                      title="ลบวันหยุด"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>

            {canManageHolidays && (
              <form onSubmit={handleAddHoliday} className="pt-3 border-t border-slate-200 space-y-3">
                <div className="text-xs font-semibold text-slate-800">เพิ่มวันหยุดประจำปี</div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <input
                    type="date"
                    required
                    value={holDate}
                    onChange={(e) => setHolDate(e.target.value)}
                    className="h-9 px-3 text-xs border border-slate-300 rounded-lg"
                  />
                  <input
                    type="text"
                    required
                    value={holName}
                    onChange={(e) => setHolName(e.target.value)}
                    placeholder="ชื่อวันหยุด"
                    className="h-9 px-3 text-xs border border-slate-300 rounded-lg"
                  />
                  <select
                    value={holCat}
                    onChange={(e) => setHolCat(e.target.value as 'public' | 'foundation' | 'special')}
                    className="h-9 px-3 text-xs bg-white border border-slate-300 rounded-lg"
                  >
                    <option value="public">วันหยุดราชการ/นักขัตฤกษ์</option>
                    <option value="foundation">วันหยุดมูลนิธิฯ</option>
                    <option value="special">วันหยุดพิเศษ</option>
                  </select>
                </div>
                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={savingHol}
                    className="px-4 py-1.5 text-xs font-medium text-white bg-[#0F2744] rounded-lg hover:bg-[#16365C]"
                  >
                    {savingHol ? 'กำลังบันทึก...' : 'เพิ่มวันหยุด'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* TAB 5: Audit Logs (Strictly SUPER_ADMIN / ADMIN only) */}
      {activeTab === 'audit' && isStrictAdmin && (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row gap-3 items-center justify-between">
            <div className="relative w-full sm:max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={auditSearch}
                onChange={(e) => setAuditSearch(e.target.value)}
                placeholder="ค้นหาผู้ดำเนินการ, Action, รายละเอียด, IP, Device..."
                className="w-full h-10 pl-9 pr-3 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <select
              value={auditModule}
              onChange={(e) => setAuditModule(e.target.value)}
              className="w-full sm:w-52 h-10 px-3 text-xs bg-white border border-slate-300 rounded-lg"
            >
              <option value="all">ทุกโมดูล</option>
              <option value="auth">การยืนยันตัวตน (auth)</option>
              <option value="employee">พนักงาน (employee)</option>
              <option value="rbac">สิทธิ์ผู้ใช้งาน (rbac)</option>
              <option value="department">หน่วยงาน (department)</option>
              <option value="leave">สิทธิ์การลา/วันหยุด (leave)</option>
            </select>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                    <th className="py-3 px-4 whitespace-nowrap">วันที่ / เวลา</th>
                    <th className="py-3 px-4">ผู้ดำเนินการ</th>
                    <th className="py-3 px-4 whitespace-nowrap">รายการ</th>
                    <th className="py-3 px-4 whitespace-nowrap">Module</th>
                    <th className="py-3 px-4">รายละเอียด</th>
                    <th className="py-3 px-4 whitespace-nowrap">IP Address</th>
                    <th className="py-3 px-4 whitespace-nowrap">Device</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {filteredAuditLogs.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-10 text-center text-slate-500">
                        ยังไม่มีบันทึก Audit Log ที่ตรงกับเงื่อนไข
                      </td>
                    </tr>
                  ) : (
                    filteredAuditLogs.map((log) => (
                      <tr key={log.id} className="hover:bg-slate-50/70">
                        <td className="py-3 px-4 text-slate-600 tabular-nums whitespace-nowrap">
                          {formatThaiDateTime(log.createdAt)}
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-medium text-slate-900">{log.actorName}</div>
                          <div className="font-mono text-[11px] text-slate-500">{log.userId}</div>
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <span className="px-2 py-0.5 font-mono text-[11px] font-semibold bg-slate-100 text-slate-800 border border-slate-200 rounded">
                            {log.action}
                          </span>
                        </td>
                        <td className="py-3 px-4 font-mono text-blue-900 whitespace-nowrap">{log.module}</td>
                        <td className="py-3 px-4 text-slate-700">{log.description}</td>
                        <td className="py-3 px-4 font-mono text-slate-500 whitespace-nowrap">
                          {log.ipAddress}
                        </td>
                        <td className="py-3 px-4 text-slate-500 whitespace-nowrap">
                          {log.device || '-'}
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

      {/* TAB 6: ตั้งค่าระบบ & สำรองข้อมูล */}
      {activeTab === 'settings' && isStrictAdmin && (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <UserCheck className="w-5 h-5 text-blue-900 mt-0.5 shrink-0" />
              <div>
                <h3 className="font-display text-sm font-semibold text-slate-900">
                  กำหนดเส้นทางอนุมัติใบลาและคำร้อง (Approval Workflow)
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  ค่ามาตรฐาน: ระดับที่ 1 หัวหน้าฝ่าย → ระดับที่ 2 ผู้จัดการมูลนิธิร่วมกุศลสมุทรปราการ
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg w-fit">
              <button
                type="button"
                onClick={() => handleRouteToggle('two_step')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  isTwoStep ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                2 ขั้นตอน (หัวหน้าฝ่าย → ผู้จัดการ)
              </button>
              <button
                type="button"
                onClick={() => handleRouteToggle('manager_only')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  !isTwoStep ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                ตรงถึงผู้จัดการ (1 ขั้นตอน)
              </button>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <HardDrive className="w-5 h-5 text-emerald-700 mt-0.5 shrink-0" />
              <div>
                <h3 className="font-display text-sm font-semibold text-slate-900">
                  สำรองและกู้คืนข้อมูลถาวร (Persistent Data Backup & Restore)
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  ข้อมูลทุกโมดูลถูกจัดเก็บถาวรใน Volume (/app/data) และฐานข้อมูลกลาง สามารถสำรองหรือกู้คืนไฟล์ JSON ได้ทุกเมื่อ
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => exportBackupJson()}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5 text-blue-900" />
                สำรองข้อมูล (.json)
              </button>
              <label className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 cursor-pointer whitespace-nowrap">
                <Upload className="w-3.5 h-3.5" />
                กู้คืนข้อมูล (.json)
                <input
                  type="file"
                  accept=".json,application/json"
                  className="hidden"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    const text = await file.text();
                    const res = await importBackupJson(text);
                    if (res.ok) {
                      showNotice(`กู้คืนข้อมูลสำเร็จ (${res.restoredCount} รายการ)`);
                    } else {
                      showNotice(res.error || 'กู้คืนข้อมูลไม่สำเร็จ', 'error');
                    }
                    e.target.value = '';
                  }}
                />
              </label>
            </div>
          </div>
        </div>
      )}

      {/* Employee Modals */}
      <EmployeeModalForm
        open={formModalOpen}
        editingEmployee={editingEmployee}
        allEmployees={effectiveEmployees}
        departments={departments}
        currentActorRole={currentActorRole}
        needsUnlock={!apiToken && !isCloudSynced}
        currentUserLabel={currentStaff?.fullName}
        onUnlockWithPassword={(pw) =>
          loginWithPassword(currentStaff?.username || currentStaff?.employeeCode || '', pw)
        }
        onClose={() => {
          setFormModalOpen(false);
          setEditingEmployee(null);
        }}
        onSubmit={handleSaveEmployee}
      />

      <EmployeeDetailModal
        employee={detailEmployee}
        roles={rbacRoles}
        leaveRequests={leaveRequests}
        auditLogs={auditLogs}
        isStrictAdmin={isStrictAdmin}
        onClose={() => setDetailEmployee(null)}
      />

      <TransferEmployeeModal
        employee={transferTarget}
        departments={departments}
        allEmployees={effectiveEmployees}
        onClose={() => setTransferTarget(null)}
        onConfirm={handleTransferEmployee}
      />

      <ChangeRoleModal
        employee={changeRoleTarget}
        currentActorRole={currentActorRole}
        onClose={() => setChangeRoleTarget(null)}
        onConfirm={handleChangeRoleConfirm}
      />

      <ResetPasswordModal
        employee={resetTarget}
        onClose={() => setResetTarget(null)}
        onConfirm={handleConfirmResetPassword}
      />

      <TempCredentialsModal
        credentials={tempCreds}
        onClose={() => setTempCreds(null)}
      />

      {/* Soft Delete Confirmation Dialog */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md p-5 space-y-4">
            <div className="flex items-center gap-2 text-red-700">
              <AlertTriangle className="w-5 h-5" />
              <h3 className="font-display text-base font-semibold text-slate-900">
                ยืนยันการลบพนักงาน (Soft Delete)
              </h3>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              ต้องการเปลี่ยนสถานะพนักงาน <strong>{deleteTarget.fullName}</strong> ({deleteTarget.employeeCode})
              เป็น <span className="font-mono font-semibold text-red-700">DELETED</span> ใช่หรือไม่?
              ข้อมูลประวัติการทำงานและ Audit Log จะยังคงถูกเก็บรักษาไว้และสามารถกู้คืนได้ภายหลัง
            </p>
            {!apiToken && !isCloudSynced && (
              <div className="p-2.5 bg-amber-50 border border-amber-200 rounded-lg space-y-1.5">
                <label className="block text-[11px] font-semibold text-amber-900">
                  ยืนยันรหัสผ่าน / PIN ผู้ดูแลระบบเพื่อลบข้อมูล
                </label>
                <input
                  type="password"
                  value={confirmUnlockPass}
                  onChange={(e) => setConfirmUnlockPass(e.target.value)}
                  placeholder="กรอกรหัสผ่าน หรือ PIN (เช่น 123456)"
                  className="w-full h-9 px-2.5 text-xs bg-white border border-amber-300 rounded"
                />
              </div>
            )}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setDeleteTarget(null);
                  setConfirmUnlockPass('');
                }}
                className="px-4 py-2 text-xs text-slate-700 border border-slate-300 rounded-lg"
              >
                ยกเลิก
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleConfirmSoftDelete}
                className="px-4 py-2 text-xs font-medium text-white bg-red-700 rounded-lg hover:bg-red-800 disabled:opacity-60"
              >
                {deleting ? 'กำลังดำเนินการ...' : 'ยืนยัน Soft Delete'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Restore Employee Confirmation Dialog */}
      {restoreTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md p-5 space-y-4">
            <h3 className="font-display text-base font-semibold text-emerald-800">
              ยืนยันการกู้คืนข้อมูลพนักงาน
            </h3>
            <p className="text-xs text-slate-600">
              ต้องการกู้คืนบัญชีของ <strong>{restoreTarget.fullName}</strong> ({restoreTarget.employeeCode})
              กลับสู่สถานะ <span className="font-mono font-semibold text-emerald-700">ACTIVE</span> ใช่หรือไม่?
            </p>
            {!apiToken && !isCloudSynced && (
              <div className="p-2.5 bg-amber-50 border border-amber-200 rounded-lg space-y-1.5">
                <label className="block text-[11px] font-semibold text-amber-900">
                  ยืนยันรหัสผ่าน / PIN ผู้ดูแลระบบเพื่อกู้คืนข้อมูล
                </label>
                <input
                  type="password"
                  value={confirmUnlockPass}
                  onChange={(e) => setConfirmUnlockPass(e.target.value)}
                  placeholder="กรอกรหัสผ่าน หรือ PIN (เช่น 123456)"
                  className="w-full h-9 px-2.5 text-xs bg-white border border-amber-300 rounded"
                />
              </div>
            )}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setRestoreTarget(null);
                  setConfirmUnlockPass('');
                }}
                className="px-4 py-2 text-xs text-slate-700 border border-slate-300 rounded-lg"
              >
                ยกเลิก
              </button>
              <button
                type="button"
                onClick={handleConfirmRestore}
                className="px-4 py-2 text-xs font-medium text-white bg-emerald-700 rounded-lg hover:bg-emerald-800"
              >
                ยืนยันกู้คืนข้อมูล
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Excel Import Modal */}
      {importModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-lg p-5 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-semibold text-slate-900">
                นำเข้าข้อมูลพนักงานจาก Excel (.xlsx)
              </h3>
              <button
                type="button"
                onClick={() => setImportModalOpen(false)}
                className="p-1 text-slate-500 hover:bg-slate-100 rounded"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              ระบบจะตรวจสอบรหัสพนักงาน เลขบัตรประชาชน อีเมล อายุ (&gt;18 ปี) และเบอร์โทรไทยอัตโนมัติ
              หากไม่ได้ระบุ Username/รหัสผ่าน ระบบจะสร้างให้อัตโนมัติและเข้ารหัส bcrypt 12 rounds
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleDownloadImportTemplate}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50"
              >
                <Download className="w-3.5 h-3.5" />
                ดาวน์โหลดไฟล์ตัวอย่าง (.xlsx)
              </button>
              <label className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#0F2744] rounded-lg hover:bg-[#16365C] cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                {importingExcel ? 'กำลังนำเข้า...' : 'เลือกไฟล์ Excel เพื่อนำเข้า'}
                <input
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  disabled={importingExcel}
                  className="hidden"
                  onChange={handleExcelFileUpload}
                />
              </label>
            </div>

            {importResult && (
              <div className="space-y-3 pt-2 border-t border-slate-200 text-xs">
                <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-emerald-900">
                  นำเข้าสำเร็จ <strong>{importResult.importedCount}</strong> รายการ
                  {importResult.skipped.length > 0 && ` · ข้าม ${importResult.skipped.length} รายการ`}
                </div>
                {importResult.credentials.length > 0 && (
                  <div className="space-y-1 max-h-40 overflow-y-auto">
                    <div className="font-semibold text-slate-700">รหัสผ่านชั่วคราวที่สร้างอัตโนมัติ:</div>
                    {importResult.credentials.map((c) => (
                      <div key={c.employeeCode} className="p-2 bg-slate-50 border border-slate-200 rounded flex justify-between">
                        <span>{c.fullName} ({c.employeeCode})</span>
                        <span className="font-mono text-blue-900">
                          {c.username} / {c.temporaryPassword}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
                {importResult.skipped.length > 0 && (
                  <div className="space-y-1 max-h-32 overflow-y-auto">
                    <div className="font-semibold text-red-700">รายการที่ข้าม:</div>
                    {importResult.skipped.map((s, idx) => (
                      <div key={idx} className="text-red-700">
                        แถว {s.rowNumber} ({s.employeeCode}): {s.reason}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Department Add/Edit Modal */}
      {deptModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveDepartment}
            className="bg-white border border-slate-200 rounded-xl w-full max-w-md p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-semibold text-slate-900">
                {deptId ? 'แก้ไขหน่วยงาน' : 'เพิ่มหน่วยงานใหม่'}
              </h3>
              <button
                type="button"
                onClick={() => setDeptModalOpen(false)}
                className="p-1 text-slate-500 hover:bg-slate-100 rounded"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">รหัสหน่วยงาน *</label>
              <input
                type="text"
                required
                value={deptCode}
                onChange={(e) => setDeptCode(e.target.value)}
                placeholder="เช่น EMS, ADM, FIN"
                className="w-full h-10 px-3 text-sm font-mono border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">ชื่อหน่วยงาน *</label>
              <input
                type="text"
                required
                value={deptName}
                onChange={(e) => setDeptName(e.target.value)}
                placeholder="เช่น ฝ่ายการเงินและบัญชี"
                className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">หัวหน้าหน่วยงาน</label>
              <input
                type="text"
                value={deptHead}
                onChange={(e) => setDeptHead(e.target.value)}
                className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">รายละเอียด</label>
              <textarea
                rows={2}
                value={deptDesc}
                onChange={(e) => setDeptDesc(e.target.value)}
                className="w-full p-2.5 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeptModalOpen(false)}
                className="px-4 py-2 text-xs text-slate-700 border border-slate-300 rounded-lg"
              >
                ยกเลิก
              </button>
              <button
                type="submit"
                disabled={savingDept}
                className="px-4 py-2 text-xs font-medium text-white bg-[#0F2744] rounded-lg hover:bg-[#16365C]"
              >
                {savingDept ? 'กำลังบันทึก...' : 'บันทึกหน่วยงาน'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
