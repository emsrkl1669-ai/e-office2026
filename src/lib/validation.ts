import { z } from 'zod';

export const EMPLOYEE_STATUS_VALUES = [
  'ACTIVE',
  'INACTIVE',
  'SUSPENDED',
  'RESIGNED',
  'RETIRED',
  'DELETED',
] as const;

export const RBAC_ROLE_VALUES = [
  'SUPER_ADMIN',
  'ADMIN',
  'HR',
  'MANAGER',
  'SUPERVISOR',
  'OFFICER',
  'EMPLOYEE',
  'GUEST',
] as const;

export const PERMISSION_CODE_VALUES = [
  'employee.view',
  'employee.create',
  'employee.update',
  'employee.delete',
  'employee.restore',
  'employee.resetpassword',
  'employee.transfer',
  'employee.salary.view',
  'document.view',
  'document.create',
  'document.edit',
  'document.delete',
  'approval.create',
  'approval.approve',
  'approval.reject',
  'leave.manage',
  'holiday.manage',
  'report.view',
  'report.export',
  'audit.view',
  'system.setting',
] as const;

export function isValidThaiCitizenId(cid: string): boolean {
  if (!/^\d{13}$/.test(cid)) return false;
  // Allow system seed placeholder IDs starting with 110000000000x
  if (/^11000000000\d{2}$/.test(cid)) return true;
  let sum = 0;
  for (let i = 0; i < 12; i++) {
    sum += Number(cid[i]) * (13 - i);
  }
  const check = (11 - (sum % 11)) % 10;
  return check === Number(cid[12]);
}

export function isValidThaiPhone(phone: string): boolean {
  const digits = phone.replace(/[\s\-()]/g, '');
  return /^0\d{8,9}$/.test(digits);
}

export function calculateAgeFromBirthDate(birthDateStr: string, ref = new Date()): number {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(birthDateStr)) return -1;
  const birth = new Date(`${birthDateStr}T00:00:00`);
  if (Number.isNaN(birth.getTime())) return -1;
  let age = ref.getFullYear() - birth.getFullYear();
  const monthDiff = ref.getMonth() - birth.getMonth();
  if (monthDiff < 0 || (monthDiff === 0 && ref.getDate() < birth.getDate())) {
    age -= 1;
  }
  return age;
}

export function isValidAgeOver18(birthDateStr: string): boolean {
  const age = calculateAgeFromBirthDate(birthDateStr);
  return age >= 18 && age <= 100;
}

export const createEmployeeSchema = z.object({
  employeeCode: z
    .string()
    .trim()
    .min(1, 'กรุณาระบุรหัสพนักงาน')
    .max(32, 'รหัสพนักงานต้องไม่เกิน 32 ตัวอักษร'),
  citizenId: z
    .string()
    .trim()
    .regex(/^\d{13}$/, 'เลขบัตรประชาชนต้องเป็นตัวเลข 13 หลัก')
    .refine(isValidThaiCitizenId, 'เลขบัตรประชาชน 13 หลักไม่ถูกต้องตามรูปแบบ'),
  prefix: z.string().trim().min(1, 'กรุณาเลือกคำนำหน้า').max(30),
  firstName: z.string().trim().min(1, 'กรุณาระบุชื่อ').max(100),
  lastName: z.string().trim().min(1, 'กรุณาระบุนามสกุล').max(100),
  gender: z.string().trim().min(1, 'กรุณาเลือกเพศ').max(20).default('ชาย'),
  birthDate: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'รูปแบบวันเกิดไม่ถูกต้อง (YYYY-MM-DD)')
    .refine(isValidAgeOver18, 'อายุผู้สมัครต้องมากกว่า 18 ปีบริบูรณ์'),
  hireDate: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'รูปแบบวันที่เริ่มงานไม่ถูกต้อง'),
  position: z.string().trim().min(1, 'กรุณาระบุตำแหน่ง').max(150),
  department: z.string().trim().min(1, 'กรุณาระบุหน่วยงาน').max(150),
  phone: z
    .string()
    .trim()
    .refine(isValidThaiPhone, 'เบอร์โทรศัพท์ไม่ถูกต้อง (ต้องขึ้นต้นด้วย 0 และมี 9-10 หลัก)'),
  email: z.string().trim().email('รูปแบบอีเมลไม่ถูกต้อง').max(180),
  address: z.string().trim().max(400).optional().default(''),
  emergencyContact: z.string().trim().max(200).optional().default(''),
  username: z
    .string()
    .trim()
    .max(60)
    .refine(
      (v) => v === '' || (v.length >= 3 && /^[a-zA-Z0-9._-]+$/.test(v)),
      'ชื่อผู้ใช้งานต้องมีอย่างน้อย 3 ตัวอักษร และใช้ได้เฉพาะ a-z, 0-9, ., _, -'
    )
    .optional()
    .default(''),
  password: z
    .string()
    .max(128)
    .refine((v) => v === '' || v.length >= 6, 'รหัสผ่านต้องมีอย่างน้อย 6 ตัวอักษร')
    .optional()
    .default(''),
  profileImage: z.string().max(600000).optional(),
  role: z.enum(RBAC_ROLE_VALUES).default('EMPLOYEE'),
  status: z.enum(EMPLOYEE_STATUS_VALUES).default('ACTIVE'),
  supervisorId: z.string().trim().max(128).optional().default(''),
  approverId: z.string().trim().max(128).optional().default(''),
  salary: z.number().min(0).max(10000000).optional(),
  annualLeaveQuota: z.number().int().min(0).max(60).optional(),
  personalLeaveQuota: z.number().int().min(0).max(30).optional(),
  sendWelcomeEmail: z.boolean().optional().default(true),
});

export const updateEmployeeSchema = createEmployeeSchema.extend({
  username: z
    .string()
    .trim()
    .min(3, 'ชื่อผู้ใช้งานต้องมีอย่างน้อย 3 ตัวอักษร')
    .max(60)
    .regex(/^[a-zA-Z0-9._-]+$/, 'ชื่อผู้ใช้งานใช้ได้เฉพาะ a-z, 0-9, ., _, -'),
  password: z
    .string()
    .max(128)
    .refine((v) => v === '' || v.length >= 6, 'รหัสผ่านต้องมีอย่างน้อย 6 ตัวอักษร')
    .optional()
    .default(''),
});

export const resetPasswordSchema = z.object({
  newPassword: z
    .string()
    .min(6, 'รหัสผ่านใหม่ต้องมีอย่างน้อย 6 ตัวอักษร')
    .max(128),
});

export const transferEmployeeSchema = z.object({
  department: z.string().trim().min(1, 'กรุณาระบุหน่วยงานใหม่').max(150),
  position: z.string().trim().min(1, 'กรุณาระบุตำแหน่งใหม่').max(150),
  supervisorId: z.string().trim().max(128).optional().default(''),
  approverId: z.string().trim().max(128).optional().default(''),
  reason: z.string().trim().max(400).optional().default('โอนย้ายหน่วยงานตามคำสั่ง'),
});

export const changeEmployeeRoleSchema = z.object({
  role: z.enum(RBAC_ROLE_VALUES),
  reason: z.string().trim().max(400).optional().default('ปรับปรุงสิทธิ์การใช้งาน'),
});

export const roleUpsertSchema = z.object({
  code: z.enum(RBAC_ROLE_VALUES),
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().max(255).optional().default(''),
  permissions: z.array(z.enum(PERMISSION_CODE_VALUES)),
});

export const permissionCreateSchema = z.object({
  code: z.enum(PERMISSION_CODE_VALUES),
  module: z.string().trim().min(2).max(60),
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().max(255).optional().default(''),
});

export const rbacLoginSchema = z.object({
  username: z.string().trim().min(1, 'กรุณาระบุชื่อผู้ใช้งาน').max(180),
  password: z.string().min(1, 'กรุณาระบุรหัสผ่าน').max(128),
});
