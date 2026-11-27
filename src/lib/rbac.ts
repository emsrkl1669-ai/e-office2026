import {
  AnnualHoliday,
  DepartmentUnit,
  EmployeeStatus,
  LeaveTypePolicy,
  PermissionCode,
  PermissionDefinition,
  RbacRoleCode,
  RoleDefinition,
  StaffStatus,
  UserRole,
} from '../types/eoffice';

export const RBAC_PERMISSIONS: PermissionDefinition[] = [
  { id: 'perm_emp_view', code: 'employee.view', module: 'employee', name: 'ดูข้อมูลพนักงาน', description: 'ดูรายชื่อและข้อมูลพื้นฐานพนักงาน' },
  { id: 'perm_emp_create', code: 'employee.create', module: 'employee', name: 'เพิ่มพนักงาน', description: 'สร้างบัญชีพนักงานใหม่ (เฉพาะ Admin/Super Admin)' },
  { id: 'perm_emp_update', code: 'employee.update', module: 'employee', name: 'แก้ไขพนักงาน', description: 'แก้ไขประวัติ ตำแหน่ง หัวหน้างาน และสถานะ' },
  { id: 'perm_emp_delete', code: 'employee.delete', module: 'employee', name: 'ลบพนักงาน (Soft Delete)', description: 'ลบพนักงานแบบ Soft Delete (เฉพาะ Admin/Super Admin)' },
  { id: 'perm_emp_restore', code: 'employee.restore', module: 'employee', name: 'กู้คืนพนักงาน', description: 'กู้คืนข้อมูลพนักงานที่ถูกลบ (เฉพาะ Admin/Super Admin)' },
  { id: 'perm_emp_reset', code: 'employee.resetpassword', module: 'employee', name: 'รีเซ็ตรหัสผ่าน', description: 'ตั้งค่ารหัสผ่านชั่วคราวใหม่ให้พนักงาน' },
  { id: 'perm_emp_transfer', code: 'employee.transfer', module: 'employee', name: 'โอนย้ายหน่วยงาน', description: 'โอนย้ายหน่วยงานและปรับตำแหน่งงาน' },
  { id: 'perm_emp_salary', code: 'employee.salary.view', module: 'employee', name: 'ดูข้อมูลเงินเดือน', description: 'เข้าถึงข้อมูลเงินเดือนพนักงาน (เฉพาะ Admin/Super Admin)' },
  { id: 'perm_doc_view', code: 'document.view', module: 'document', name: 'ดูเอกสาร', description: 'ดูทะเบียนหนังสือรับ-ส่ง' },
  { id: 'perm_doc_create', code: 'document.create', module: 'document', name: 'สร้างเอกสาร', description: 'ลงทะเบียนหรือสร้างเอกสารใหม่' },
  { id: 'perm_doc_edit', code: 'document.edit', module: 'document', name: 'แก้ไขเอกสาร', description: 'แก้ไขรายละเอียดเอกสาร' },
  { id: 'perm_doc_delete', code: 'document.delete', module: 'document', name: 'ลบเอกสาร', description: 'ลบรายการเอกสาร' },
  { id: 'perm_app_create', code: 'approval.create', module: 'approval', name: 'สร้างคำร้องอนุมัติ', description: 'ยื่นใบลาและคำร้องออนไลน์' },
  { id: 'perm_app_approve', code: 'approval.approve', module: 'approval', name: 'อนุมัติคำร้อง', description: 'ลงนามอนุมัติเอกสารและใบลา' },
  { id: 'perm_app_reject', code: 'approval.reject', module: 'approval', name: 'ไม่อนุมัติคำร้อง', description: 'ปฏิเสธคำร้องพร้อมระบุเหตุผล' },
  { id: 'perm_leave_manage', code: 'leave.manage', module: 'leave', name: 'จัดการสิทธิ์การลา', description: 'กำหนดประเภทและโควตาวันลาประจำปี' },
  { id: 'perm_holiday_manage', code: 'holiday.manage', module: 'leave', name: 'จัดการวันหยุดประจำปี', description: 'เพิ่มและแก้ไขปฏิทินวันหยุดประจำปี' },
  { id: 'perm_rep_view', code: 'report.view', module: 'report', name: 'ดูรายงาน', description: 'ดูรายงานสรุปและสถิติ' },
  { id: 'perm_rep_export', code: 'report.export', module: 'report', name: 'ส่งออกรายงาน Excel/PDF', description: 'ส่งออกข้อมูล Excel, CSV และ PDF' },
  { id: 'perm_audit_view', code: 'audit.view', module: 'system', name: 'ดู Audit Log', description: 'ตรวจสอบประวัติการใช้งานระบบทั้งหมด (เฉพาะ Admin/Super Admin)' },
  { id: 'perm_sys_setting', code: 'system.setting', module: 'system', name: 'ตั้งค่าระบบ & เปลี่ยนสิทธิ์', description: 'เปลี่ยนสิทธิ์การใช้งาน สำรอง/กู้คืนระบบ (เฉพาะ Admin/Super Admin)' },
];

export const DEFAULT_ROLE_PERMISSIONS: Record<RbacRoleCode, PermissionCode[]> = {
  SUPER_ADMIN: RBAC_PERMISSIONS.map((p) => p.code),
  ADMIN: RBAC_PERMISSIONS.map((p) => p.code),
  HR: [
    'employee.view',
    'employee.update',
    'employee.transfer',
    'leave.manage',
    'holiday.manage',
    'document.view',
    'approval.create',
    'report.view',
    'report.export',
  ],
  MANAGER: [
    'employee.view',
    'document.view',
    'document.create',
    'document.edit',
    'approval.create',
    'approval.approve',
    'approval.reject',
    'report.view',
    'report.export',
  ],
  SUPERVISOR: [
    'employee.view',
    'document.view',
    'document.create',
    'approval.create',
    'approval.approve',
    'approval.reject',
    'report.view',
  ],
  OFFICER: [
    'employee.view',
    'document.view',
    'document.create',
    'document.edit',
    'approval.create',
    'report.view',
  ],
  EMPLOYEE: [
    'document.view',
    'approval.create',
    'report.view',
  ],
  GUEST: [
    'document.view',
  ],
};

export const RBAC_ROLES: RoleDefinition[] = [
  {
    id: 'role_super_admin',
    code: 'SUPER_ADMIN',
    name: 'ผู้ดูแลระบบสูงสุด (Super Admin)',
    description: 'Full Access ทุกโมดูล จัดการพนักงาน เงินเดือน RBAC และ Audit Log 100%',
    permissions: DEFAULT_ROLE_PERMISSIONS.SUPER_ADMIN,
  },
  {
    id: 'role_admin',
    code: 'ADMIN',
    name: 'ผู้ดูแลระบบ (Admin)',
    description: 'เพิ่ม/ลบพนักงาน เปลี่ยนสิทธิ์ ดูข้อมูลเงินเดือน และดู Audit Log',
    permissions: DEFAULT_ROLE_PERMISSIONS.ADMIN,
  },
  {
    id: 'role_hr',
    code: 'HR',
    name: 'เจ้าหน้าที่ทรัพยากรบุคคล (HR)',
    description: 'ดูทะเบียนประวัติ โอนย้ายหน่วยงาน จัดการสิทธิ์การลา และวันหยุดประจำปี',
    permissions: DEFAULT_ROLE_PERMISSIONS.HR,
  },
  {
    id: 'role_manager',
    code: 'MANAGER',
    name: 'ผู้จัดการ (Manager)',
    description: 'อนุมัติใบลา คำร้องขอใช้ศาลา ซ่อมบำรุง และพัสดุระดับ 2',
    permissions: DEFAULT_ROLE_PERMISSIONS.MANAGER,
  },
  {
    id: 'role_supervisor',
    code: 'SUPERVISOR',
    name: 'หัวหน้างาน (Supervisor)',
    description: 'ตรวจสอบและอนุมัติคำร้องระดับที่ 1 และกำกับดูแลทีมปฏิบัติงาน',
    permissions: DEFAULT_ROLE_PERMISSIONS.SUPERVISOR,
  },
  {
    id: 'role_officer',
    code: 'OFFICER',
    name: 'เจ้าหน้าที่ (Officer)',
    description: 'ลงทะเบียนหนังสือรับ-ส่ง และปฏิบัติงานสารบรรณ',
    permissions: DEFAULT_ROLE_PERMISSIONS.OFFICER,
  },
  {
    id: 'role_employee',
    code: 'EMPLOYEE',
    name: 'พนักงาน (Employee)',
    description: 'ยื่นใบลา คำร้องออนไลน์ และติดตามเอกสารของตนเอง',
    permissions: DEFAULT_ROLE_PERMISSIONS.EMPLOYEE,
  },
  {
    id: 'role_guest',
    code: 'GUEST',
    name: 'ผู้เยี่ยมชม (Guest)',
    description: 'เข้าดูข้อมูลประกาศและเอกสารทั่วไปแบบอ่านอย่างเดียว',
    permissions: DEFAULT_ROLE_PERMISSIONS.GUEST,
  },
];

export const DEFAULT_DEPARTMENTS: DepartmentUnit[] = [
  {
    id: 'dept_admin',
    code: 'ADM',
    name: 'สำนักงานมูลนิธิร่วมกุศลสมุทรปราการ',
    headName: 'นายกริชพิพัฒน์ สลับทอง',
    description: 'งานบริหารกลาง งานบุคคล และสารบรรณอิเล็กทรอนิกส์',
  },
  {
    id: 'dept_exec',
    code: 'EXE',
    name: 'ฝ่ายบริหารและอำนวยการ',
    headName: 'นางสาวศาตพร ภูมิโคกรักษ์',
    description: 'การอนุมัติคำร้อง นโยบาย และกำกับดูแลองค์กร',
  },
  {
    id: 'dept_ems',
    code: 'EMS',
    name: 'ฝ่ายกู้ชีพ-กู้ภัย',
    headName: 'หัวหน้าชุดปฏิบัติการกู้ชีพ',
    description: 'รถพยาบาล ALS/BLS/FR และการช่วยเหลือผู้ประสบภัย',
  },
  {
    id: 'dept_supply',
    code: 'SUP',
    name: 'ฝ่ายพัสดุและซ่อมบำรุง',
    headName: 'เจ้าหน้าที่คลังพัสดุ',
    description: 'ครุภัณฑ์การแพทย์ อุปกรณ์ครัว และซ่อมบำรุงยานพาหนะ',
  },
  {
    id: 'dept_pavilion',
    code: 'PAV',
    name: 'ฝ่ายศาลาและงานพิธีการ',
    headName: 'เจ้าหน้าที่ดูแลศาลาสวดอภิธรรม',
    description: 'งานขอใช้ศาลาและบริการช่วยเหลือผู้ยากไร้',
  },
];

export const DEFAULT_LEAVE_TYPES: LeaveTypePolicy[] = [
  {
    id: 'lt_annual',
    code: 'ANNUAL',
    name: 'ลาพักผ่อน',
    defaultDaysPerYear: 10,
    minTenureMonths: 12,
    requiresMedicalCert: false,
    description: 'พนักงานที่อายุงานครบ 1 ปีขึ้นไป ได้สิทธิ์ลาพักผ่อนปีละ 10 วัน',
    isActive: true,
  },
  {
    id: 'lt_personal',
    code: 'PERSONAL',
    name: 'ลากิจ',
    defaultDaysPerYear: 3,
    minTenureMonths: 0,
    requiresMedicalCert: false,
    description: 'พนักงานทุกคนได้รับสิทธิ์ลากิจปีละ 3 วัน',
    isActive: true,
  },
  {
    id: 'lt_sick',
    code: 'SICK',
    name: 'ลาป่วย',
    defaultDaysPerYear: 30,
    minTenureMonths: 0,
    requiresMedicalCert: true,
    description: 'บังคับแนบใบรับรองแพทย์ (PNG, JPG, PDF) ทุกครั้งที่ยื่นลาป่วย',
    isActive: true,
  },
];

export const DEFAULT_ANNUAL_HOLIDAYS: AnnualHoliday[] = [
  { id: 'hol_2026_01', date: '2026-01-01', name: 'วันขึ้นปีใหม่', category: 'public', description: 'วันหยุดราชการประจำปี' },
  { id: 'hol_2026_04', date: '2026-04-13', name: 'วันสงกรานต์', category: 'public', description: 'เทศกาลสงกรานต์' },
  { id: 'hol_2026_05', date: '2026-05-01', name: 'วันแรงงานแห่งชาติ', category: 'public', description: 'วันหยุดประจำปี' },
  { id: 'hol_2026_12', date: '2026-12-05', name: 'วันคล้ายวันพระบรมราชสมภพ ร.9 / วันพ่อแห่งชาติ', category: 'public', description: 'วันหยุดราชการประจำปี' },
];

export function mapUserRoleToRbac(role?: UserRole, explicit?: string): RbacRoleCode {
  if (explicit) {
    if (explicit === 'DIRECTOR') return 'MANAGER';
    if (explicit === 'USER') return 'EMPLOYEE';
    if (
      explicit === 'SUPER_ADMIN' ||
      explicit === 'ADMIN' ||
      explicit === 'HR' ||
      explicit === 'MANAGER' ||
      explicit === 'SUPERVISOR' ||
      explicit === 'OFFICER' ||
      explicit === 'EMPLOYEE' ||
      explicit === 'GUEST'
    ) {
      return explicit;
    }
  }
  switch (role) {
    case 'Admin':
      return 'ADMIN';
    case 'Manager':
      return 'MANAGER';
    case 'Supervisor':
      return 'SUPERVISOR';
    case 'Registrar':
      return 'OFFICER';
    default:
      return 'EMPLOYEE';
  }
}

export function mapRbacToUserRole(rbacRole: RbacRoleCode): UserRole {
  switch (rbacRole) {
    case 'SUPER_ADMIN':
    case 'ADMIN':
      return 'Admin';
    case 'MANAGER':
      return 'Manager';
    case 'SUPERVISOR':
      return 'Supervisor';
    case 'HR':
    case 'OFFICER':
      return 'Registrar';
    default:
      return 'Staff';
  }
}

export function mapStatusToRbac(status?: StaffStatus, explicit?: string): EmployeeStatus {
  if (
    explicit === 'ACTIVE' ||
    explicit === 'INACTIVE' ||
    explicit === 'SUSPENDED' ||
    explicit === 'RESIGNED' ||
    explicit === 'RETIRED' ||
    explicit === 'DELETED'
  ) {
    return explicit;
  }
  return status === 'Inactive' ? 'INACTIVE' : 'ACTIVE';
}

export function mapRbacToStaffStatus(rbacStatus: EmployeeStatus): StaffStatus {
  return rbacStatus === 'ACTIVE' ? 'Active' : 'Inactive';
}

export function hasRoleAccess(
  userRole: RbacRoleCode | undefined,
  allowedRoles: RbacRoleCode[]
): boolean {
  if (!userRole) return false;
  if (userRole === 'SUPER_ADMIN') return true;
  return allowedRoles.includes(userRole);
}

export function hasPermissionAccess(
  userRole: RbacRoleCode | undefined,
  permission: PermissionCode,
  rolesList: RoleDefinition[] = RBAC_ROLES
): boolean {
  if (!userRole) return false;
  if (userRole === 'SUPER_ADMIN') return true;
  const roleDef = rolesList.find((r) => r.code === userRole);
  if (!roleDef) return false;
  return roleDef.permissions.includes(permission);
}
