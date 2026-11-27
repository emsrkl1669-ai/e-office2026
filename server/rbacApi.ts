import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import bcrypt from 'bcryptjs';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import {
  DEFAULT_ANNUAL_HOLIDAYS,
  DEFAULT_DEPARTMENTS,
  DEFAULT_LEAVE_TYPES,
  DEFAULT_ROLE_PERMISSIONS,
  RBAC_PERMISSIONS,
  RBAC_ROLES,
  hasPermissionAccess,
  hasRoleAccess,
  mapRbacToStaffStatus,
  mapRbacToUserRole,
  mapStatusToRbac,
  mapUserRoleToRbac,
} from '../src/lib/rbac';
import {
  changeEmployeeRoleSchema,
  createEmployeeSchema,
  permissionCreateSchema,
  rbacLoginSchema,
  resetPasswordSchema,
  roleUpsertSchema,
  transferEmployeeSchema,
  updateEmployeeSchema,
} from '../src/lib/validation';
import type {
  AnnualHoliday,
  AuditLogEntry,
  DepartmentUnit,
  EmployeeStatus,
  LeaveTypePolicy,
  PermissionCode,
  PermissionDefinition,
  RbacRoleCode,
  RoleDefinition,
  StaffMember,
  WorkHistoryEntry,
} from '../src/types/eoffice';

const BCRYPT_ROUNDS = 12;
const ORG_ID = 'ruamkuson_samutprakan';
const ADMIN_BOOTSTRAP_EMAIL = 'emsrkl1669@gmail.com';
const DEFAULT_PIN_SHA256 = '8d969eef6ecad3c29a3a629280e686cf0c3f5d5a86aff3ca12020c923adc6c92';
// Precomputed 12-round bcrypt hash for initial seed superadmin bootstrap account
const SEED_SUPERADMIN_BCRYPT_HASH = '$2b$12$kh/iPXDDWdei33tsRUJ7TOGctuDvUse4RAGW1JPBJ4WhLZFpCtgfa';

const EPHEMERAL_JWT_SECRET = crypto.randomBytes(32).toString('hex');
function getJwtSecret(): string {
  return process.env.JWT_SECRET?.trim() || EPHEMERAL_JWT_SECRET;
}

export interface OnlineSessionInfo {
  employeeId: string;
  lastSeen: string;
  device?: string;
  ipAddress?: string;
}

export interface RbacStoreSlice {
  staff: StaffMember[];
  roles: RoleDefinition[];
  permissions: PermissionDefinition[];
  departments: DepartmentUnit[];
  leaveTypes: LeaveTypePolicy[];
  annualHolidays: AnnualHoliday[];
  leaveRequests?: unknown[];
  notifications?: unknown[];
  auditLogs: AuditLogEntry[];
  onlineSessions: Record<string, OnlineSessionInfo>;
}

interface AuthSecretsFile {
  passwordHashes: Record<string, string>;
}

export interface StoreBridge<T extends RbacStoreSlice> {
  dataDir: string;
  readStore: () => T;
  withStoreLock: <R>(fn: (current: T) => { next?: T; result: R }) => Promise<R>;
}

interface JwtClaims {
  sub: string;
  employeeCode: string;
  username: string;
  role: RbacRoleCode;
  fullName: string;
}

interface AuthedRequest extends Request {
  authUser?: JwtClaims;
}

// --- Sliding-Window In-Memory Rate Limiter (Brute Force Protection) ---
const rateBuckets = new Map<string, { count: number; resetAt: number }>();

export function createRateLimiter(opts: { windowMs: number; maxAttempts: number; keyPrefix: string }) {
  return (req: Request, res: Response, next: NextFunction) => {
    const ip = getClientIp(req);
    const key = `${opts.keyPrefix}:${ip}`;
    const now = Date.now();
    const current = rateBuckets.get(key);

    if (!current || current.resetAt <= now) {
      rateBuckets.set(key, { count: 1, resetAt: now + opts.windowMs });
      next();
      return;
    }

    if (current.count >= opts.maxAttempts) {
      const retrySec = Math.ceil((current.resetAt - now) / 1000);
      res.status(429).json({
        success: false,
        message: `มีการร้องขอถี่เกินไป กรุณาลองใหม่ในอีก ${retrySec} วินาที`,
      });
      return;
    }

    current.count += 1;
    rateBuckets.set(key, current);
    next();
  };
}

// --- CSRF / Same-Origin Verification Guard ---
function csrfOriginGuard(req: Request, res: Response, next: NextFunction) {
  if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') {
    next();
    return;
  }

  const origin = req.headers.origin;
  const hostHeader = String(req.headers['x-forwarded-host'] || req.headers.host || '')
    .split(',')[0]
    .trim();
  const xRequestedWith = req.headers['x-requested-with'];

  if (origin && hostHeader) {
    try {
      const parsedOrigin = new URL(origin);
      if (parsedOrigin.host === hostHeader) {
        next();
        return;
      }
    } catch {
      // fall through
    }
  }

  if (xRequestedWith === 'XMLHttpRequest' || req.headers.authorization?.startsWith('Bearer ')) {
    next();
    return;
  }

  if (!origin && !req.headers.referer) {
    next();
    return;
  }

  res.status(403).json({
    success: false,
    message: 'คำขอไม่ผ่านการตรวจสอบความปลอดภัย CSRF/Origin',
  });
}

function getClientIp(req: Request): string {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.trim()) {
    return fwd.split(',')[0].trim();
  }
  return req.ip || req.socket.remoteAddress || '127.0.0.1';
}

function parseDeviceLabel(req: Request): string {
  const ua = String(req.headers['user-agent'] || '').trim();
  if (!ua) return 'Unknown Device';
  let os = 'Desktop';
  if (/Android/i.test(ua)) os = 'Android';
  else if (/iPhone|iPad|iPod/i.test(ua)) os = 'iOS';
  else if (/Windows/i.test(ua)) os = 'Windows';
  else if (/Macintosh|Mac OS X/i.test(ua)) os = 'macOS';
  else if (/Linux/i.test(ua)) os = 'Linux';

  let browser = 'Client';
  if (/Edg\//i.test(ua)) browser = 'Edge';
  else if (/Chrome\//i.test(ua)) browser = 'Chrome';
  else if (/Firefox\//i.test(ua)) browser = 'Firefox';
  else if (/Safari\//i.test(ua)) browser = 'Safari';
  else if (/curl|node|fetch/i.test(ua)) browser = 'API Client';

  return `${browser} / ${os}`;
}

function isStrictAdminRole(role?: RbacRoleCode): boolean {
  return role === 'SUPER_ADMIN' || role === 'ADMIN';
}

function readAuthSecrets(dataDir: string): AuthSecretsFile {
  const secretsPath = path.join(dataDir, 'eoffice-auth-secrets.json');
  try {
    if (!fs.existsSync(secretsPath)) return { passwordHashes: {} };
    const parsed = JSON.parse(fs.readFileSync(secretsPath, 'utf-8')) as Partial<AuthSecretsFile>;
    return {
      passwordHashes:
        parsed.passwordHashes && typeof parsed.passwordHashes === 'object' ? parsed.passwordHashes : {},
    };
  } catch {
    return { passwordHashes: {} };
  }
}

function writeAuthSecrets(dataDir: string, next: AuthSecretsFile): void {
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }
  const secretsPath = path.join(dataDir, 'eoffice-auth-secrets.json');
  const tmpPath = `${secretsPath}.${process.pid}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(next, null, 2), 'utf-8');
  fs.renameSync(tmpPath, secretsPath);
}

function sanitizeEmployee(
  emp: StaffMember,
  onlineSessions: Record<string, OnlineSessionInfo>,
  viewerRole?: RbacRoleCode
): Omit<StaffMember, 'pinHash'> {
  const session = onlineSessions[emp.id];
  const isOnline = Boolean(
    session && Date.now() - Date.parse(session.lastSeen) < 30 * 60 * 1000
  );
  const rbacRole = mapUserRoleToRbac(emp.role, emp.rbacRole);
  const rbacStatus = mapStatusToRbac(emp.status, emp.rbacStatus);

  const { pinHash: _ignoredPin, ...safeCopy } = emp as StaffMember & { passwordHash?: string };
  delete (safeCopy as { passwordHash?: string }).passwordHash;

  // Special Rule: Salary is strictly restricted to SUPER_ADMIN and ADMIN only
  if (!isStrictAdminRole(viewerRole)) {
    delete safeCopy.salary;
  }

  return {
    ...safeCopy,
    hireDate: emp.hireDate || emp.startDate,
    rbacRole,
    rbacStatus,
    isOnline,
    lastActiveAt: session?.lastSeen || emp.lastActiveAt,
    lastDevice: session?.device || emp.lastDevice,
  };
}

function appendAuditLog<T extends RbacStoreSlice>(
  store: T,
  entry: Omit<AuditLogEntry, 'id' | 'createdAt'>
): T {
  const newLog: AuditLogEntry = {
    ...entry,
    id: `audit_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
    createdAt: new Date().toISOString(),
  };
  const nextLogs = [newLog, ...(store.auditLogs || [])].slice(0, 2000);
  return {
    ...store,
    auditLogs: nextLogs,
  };
}

function generateAutoUsername(
  firstName: string,
  employeeCode: string,
  existingStaff: StaffMember[]
): string {
  const asciiName = firstName
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
    .slice(0, 12);
  const asciiCode = employeeCode
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '')
    .slice(0, 16);
  const base = asciiName ? `${asciiName}.${asciiCode || 'staff'}` : `emp_${asciiCode || Date.now()}`;
  let candidate = base.length >= 3 ? base : `emp_${base}`;
  let suffix = 1;
  while (existingStaff.some((s) => s.username?.toLowerCase() === candidate.toLowerCase())) {
    candidate = `${base}_${suffix}`;
    suffix += 1;
  }
  return candidate;
}

function generateTempPassword(): string {
  return `Rk@${crypto.randomBytes(3).toString('hex')}9`;
}

// Cache Google Firebase public X.509 certificates for cryptographic ID token verification
let cachedFirebaseCerts: { certs: Record<string, string>; expiresAt: number } | null = null;
async function getFirebasePublicCerts(): Promise<Record<string, string>> {
  if (cachedFirebaseCerts && cachedFirebaseCerts.expiresAt > Date.now()) {
    return cachedFirebaseCerts.certs;
  }
  const resp = await fetch(
    'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com'
  );
  if (!resp.ok) throw new Error('Failed to fetch Google Firebase public keys');
  const certs = (await resp.json()) as Record<string, string>;
  cachedFirebaseCerts = { certs, expiresAt: Date.now() + 3600 * 1000 };
  return certs;
}

function readFirebaseProjectId(): string | null {
  try {
    const cfgPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (!fs.existsSync(cfgPath)) return null;
    const cfg = JSON.parse(fs.readFileSync(cfgPath, 'utf-8')) as { projectId?: string };
    return cfg.projectId || null;
  } catch {
    return null;
  }
}

export async function seedRbacDefaults<T extends RbacStoreSlice>(bridge: StoreBridge<T>) {
  await bridge.withStoreLock((current) => {
    let changed = false;
    const next = { ...current };
    const nowIso = new Date().toISOString();

    // Sync permissions list when updated
    const existingPermCodes = new Set((next.permissions || []).map((p) => p.code));
    if (
      !Array.isArray(next.permissions) ||
      next.permissions.length !== RBAC_PERMISSIONS.length ||
      RBAC_PERMISSIONS.some((p) => !existingPermCodes.has(p.code))
    ) {
      next.permissions = RBAC_PERMISSIONS;
      changed = true;
    }

    // Sync 8 roles cleanly, upgrading legacy DIRECTOR/USER roles
    const existingRoles = Array.isArray(next.roles) ? next.roles : [];
    const existingRoleCodes = new Set(existingRoles.map((r) => r.code));
    if (
      existingRoles.length !== RBAC_ROLES.length ||
      RBAC_ROLES.some((r) => !existingRoleCodes.has(r.code))
    ) {
      next.roles = RBAC_ROLES.map((defRole) => {
        const prev = existingRoles.find((r) => r.code === defRole.code);
        return {
          ...defRole,
          permissions:
            defRole.code === 'SUPER_ADMIN' || defRole.code === 'ADMIN'
              ? defRole.permissions
              : prev?.permissions?.length
              ? (prev.permissions.filter((p) =>
                  RBAC_PERMISSIONS.some((rp) => rp.code === p)
                ) as PermissionCode[])
              : defRole.permissions,
          createdAt: prev?.createdAt || nowIso,
          updatedAt: nowIso,
        };
      });
      changed = true;
    }

    if (!Array.isArray(next.departments) || next.departments.length === 0) {
      next.departments = DEFAULT_DEPARTMENTS.map((d) => ({
        ...d,
        createdAt: d.createdAt || nowIso,
      }));
      changed = true;
    } else {
      // Ensure ADM department head reflects primary system administrator
      next.departments = next.departments.map((d) =>
        d.code === 'ADM' && (!d.headName || d.headName === 'หัวหน้างานธุรการ')
          ? { ...d, headName: 'นายกริชพิพัฒน์ สลับทอง' }
          : d
      );
    }

    if (!Array.isArray(next.leaveTypes) || next.leaveTypes.length === 0) {
      next.leaveTypes = DEFAULT_LEAVE_TYPES;
      changed = true;
    }

    if (!Array.isArray(next.annualHolidays) || next.annualHolidays.length === 0) {
      next.annualHolidays = DEFAULT_ANNUAL_HOLIDAYS.map((h) => ({ ...h, createdAt: nowIso }));
      changed = true;
    }

    if (!Array.isArray(next.auditLogs)) {
      next.auditLogs = [];
      changed = true;
    }

    if (!next.onlineSessions || typeof next.onlineSessions !== 'object') {
      next.onlineSessions = {};
      changed = true;
    }

    let staffList = Array.isArray(next.staff) ? [...next.staff] : [];
    const secrets = readAuthSecrets(bridge.dataDir);
    let secretsDirty = false;

    // Migrate placeholder emp_superadmin password hash to primary admin staff_01 if present
    const legacyPlaceholder = staffList.find(
      (s) => s.id === 'emp_superadmin' && s.firstName === 'ผู้ดูแลระบบ'
    );
    if (legacyPlaceholder) {
      if (secrets.passwordHashes['emp_superadmin'] && !secrets.passwordHashes['staff_01']) {
        secrets.passwordHashes['staff_01'] = secrets.passwordHashes['emp_superadmin'];
        secretsDirty = true;
      }
      staffList = staffList.filter((s) => s.id !== 'emp_superadmin');
      changed = true;
    }

    // Ensure Primary System Administrator: นายกริชพิพัฒน์ สลับทอง (ADM0001 / krisphipat.admin / SUPER_ADMIN)
    const adminIdx = staffList.findIndex(
      (s) => s.id === 'staff_01' || s.employeeCode === 'ADM0001' || s.username === 'krisphipat.admin'
    );
    const primaryAdminRecord: StaffMember = {
      id: adminIdx >= 0 ? staffList[adminIdx].id : 'staff_01',
      orgId: ORG_ID,
      employeeCode: 'ADM0001',
      citizenId: staffList[adminIdx]?.citizenId || '1100000000001',
      prefix: 'นาย',
      firstName: 'กริชพิพัฒน์',
      lastName: 'สลับทอง',
      fullName: 'นายกริชพิพัฒน์ สลับทอง',
      gender: staffList[adminIdx]?.gender || 'ชาย',
      birthDate: staffList[adminIdx]?.birthDate || '1990-01-01',
      hireDate: staffList[adminIdx]?.hireDate || staffList[adminIdx]?.startDate || '2024-01-01',
      startDate: staffList[adminIdx]?.startDate || '2024-01-01',
      email: staffList[adminIdx]?.email || ADMIN_BOOTSTRAP_EMAIL,
      phone: staffList[adminIdx]?.phone || '02-000-1669',
      address: staffList[adminIdx]?.address || 'มูลนิธิร่วมกุศลสมุทรปราการ',
      emergencyContact: staffList[adminIdx]?.emergencyContact || 'ศูนย์กู้ชีพ 1669',
      department: staffList[adminIdx]?.department || 'ฝ่ายบริหารและอำนวยการ',
      position: 'Admin / System Administrator',
      username: 'krisphipat.admin',
      role: 'Admin',
      rbacRole: 'SUPER_ADMIN',
      status: 'Active',
      rbacStatus: 'ACTIVE',
      annualLeaveQuota: staffList[adminIdx]?.annualLeaveQuota ?? 10,
      personalLeaveQuota: staffList[adminIdx]?.personalLeaveQuota ?? 3,
      pinHash: staffList[adminIdx]?.pinHash || DEFAULT_PIN_SHA256,
      authUid: staffList[adminIdx]?.authUid,
      signatureDataUrl: staffList[adminIdx]?.signatureDataUrl,
      workHistory: staffList[adminIdx]?.workHistory?.length
        ? staffList[adminIdx].workHistory
        : [
            {
              id: 'wh_adm0001_init',
              date: '2024-01-01',
              action: 'HIRED',
              title: 'บรรจุและแต่งตั้งเป็นผู้ดูแลระบบหลัก (SUPER_ADMIN)',
              department: 'ฝ่ายบริหารและอำนวยการ',
              position: 'Admin / System Administrator',
              detail: 'แต่งตั้งผู้ดูแลระบบหลัก e-Office 2026 มูลนิธิร่วมกุศลสมุทรปราการ',
              actorName: 'ระบบหลัก e-Office',
            },
          ],
      createdBy: staffList[adminIdx]?.createdBy || 'system_seed',
      createdAt: staffList[adminIdx]?.createdAt || nowIso,
      updatedAt: nowIso,
    };

    if (adminIdx === -1) {
      staffList.unshift(primaryAdminRecord);
      changed = true;
    } else if (
      staffList[adminIdx].employeeCode !== 'ADM0001' ||
      staffList[adminIdx].username !== 'krisphipat.admin' ||
      staffList[adminIdx].fullName !== 'นายกริชพิพัฒน์ สลับทอง' ||
      staffList[adminIdx].rbacRole !== 'SUPER_ADMIN'
    ) {
      staffList[adminIdx] = { ...staffList[adminIdx], ...primaryAdminRecord };
      changed = true;
    }

    if (!secrets.passwordHashes[primaryAdminRecord.id]) {
      secrets.passwordHashes[primaryAdminRecord.id] = process.env.SUPERADMIN_INITIAL_PASSWORD
        ? bcrypt.hashSync(process.env.SUPERADMIN_INITIAL_PASSWORD, BCRYPT_ROUNDS)
        : SEED_SUPERADMIN_BCRYPT_HASH;
      secretsDirty = true;
    }

    if (secretsDirty) {
      writeAuthSecrets(bridge.dataDir, secrets);
    }

    // Normalize legacy role/status mappings across all employees
    next.staff = staffList.map((s) => {
      const normalizedRole = mapUserRoleToRbac(s.role, s.rbacRole);
      const normalizedStatus = mapStatusToRbac(s.status, s.rbacStatus);
      const normalizedUsername = s.username || s.employeeCode.toLowerCase();
      if (
        s.rbacRole !== normalizedRole ||
        s.rbacStatus !== normalizedStatus ||
        s.username !== normalizedUsername
      ) {
        changed = true;
      }
      return {
        ...s,
        rbacRole: normalizedRole,
        rbacStatus: normalizedStatus,
        username: normalizedUsername,
      };
    });

    return changed ? { next, result: true } : { result: false };
  });
}

export function createRbacRouter<T extends RbacStoreSlice>(bridge: StoreBridge<T>) {
  const router = express.Router();
  router.use(csrfOriginGuard);

  const authRateLimit = createRateLimiter({
    windowMs: 15 * 60 * 1000,
    maxAttempts: 25,
    keyPrefix: 'auth_login',
  });

  const apiRateLimit = createRateLimiter({
    windowMs: 60 * 1000,
    maxAttempts: 240,
    keyPrefix: 'rbac_api',
  });

  router.use(apiRateLimit);

  // Middleware: authorize(allowedRoles, optionalPermission)
  const authorize = (allowedRoles: RbacRoleCode[], requiredPermission?: PermissionCode) => {
    return (req: AuthedRequest, res: Response, next: NextFunction) => {
      const authHeader = req.headers.authorization;
      if (!authHeader || !authHeader.startsWith('Bearer ')) {
        res.status(401).json({
          success: false,
          message: 'กรุณาเข้าสู่ระบบก่อนใช้งาน',
        });
        return;
      }

      const token = authHeader.slice(7).trim();
      try {
        const decoded = jwt.verify(token, getJwtSecret()) as JwtClaims;
        const store = bridge.readStore();
        const actor = store.staff.find((s) => s.id === decoded.sub);

        if (!actor) {
          res.status(401).json({ success: false, message: 'ไม่พบบัญชีผู้ใช้งาน' });
          return;
        }

        const empStatus = mapStatusToRbac(actor.status, actor.rbacStatus);
        if (empStatus !== 'ACTIVE') {
          res.status(403).json({
            success: false,
            message: 'ไม่มีสิทธิ์เข้าถึงข้อมูล',
          });
          return;
        }

        const currentRole = mapUserRoleToRbac(actor.role, actor.rbacRole);
        const roleAllowed = hasRoleAccess(currentRole, allowedRoles);
        const permAllowed = requiredPermission
          ? hasPermissionAccess(currentRole, requiredPermission, store.roles)
          : true;

        if (!roleAllowed || !permAllowed) {
          res.status(403).json({
            success: false,
            message: 'ไม่มีสิทธิ์เข้าถึงข้อมูล',
          });
          return;
        }

        req.authUser = {
          sub: actor.id,
          employeeCode: actor.employeeCode,
          username: actor.username || actor.employeeCode,
          role: currentRole,
          fullName: actor.fullName,
        };
        next();
      } catch {
        res.status(401).json({
          success: false,
          message: 'เซสชันหมดอายุหรือไม่ถูกต้อง กรุณาเข้าสู่ระบบใหม่',
        });
      }
    };
  };

  // --- Auth Routes ---
  router.post('/auth/login', authRateLimit, async (req: Request, res: Response) => {
    const parsed = rbacLoginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: parsed.error.issues[0]?.message || 'ข้อมูลเข้าสู่ระบบไม่ถูกต้อง',
      });
      return;
    }

    const { username, password } = parsed.data;
    const cleanUser = username.trim().toLowerCase();
    const store = bridge.readStore();
    const secrets = readAuthSecrets(bridge.dataDir);
    const ipAddress = getClientIp(req);
    const device = parseDeviceLabel(req);

    const matched = store.staff.find(
      (s) =>
        s.username?.toLowerCase() === cleanUser ||
        s.employeeCode.toLowerCase() === cleanUser ||
        s.email.toLowerCase() === cleanUser ||
        (cleanUser === 'superadmin' && s.id === 'staff_01')
    );

    if (!matched) {
      await bridge.withStoreLock((cur) => ({
        next: appendAuditLog(cur, {
          userId: 'anonymous',
          actorName: cleanUser,
          action: 'LOGIN_FAILED',
          module: 'auth',
          description: `พยายามเข้าสู่ระบบด้วยชื่อผู้ใช้ ${cleanUser} แต่ไม่พบในระบบ`,
          ipAddress,
          device,
        }),
        result: null,
      }));
      res.status(401).json({ success: false, message: 'ชื่อผู้ใช้งานหรือรหัสผ่านไม่ถูกต้อง' });
      return;
    }

    const empStatus = mapStatusToRbac(matched.status, matched.rbacStatus);
    if (empStatus !== 'ACTIVE') {
      res.status(403).json({
        success: false,
        message: `บัญชีสถานะ ${empStatus} ไม่สามารถเข้าสู่ระบบได้`,
      });
      return;
    }

    const bcryptHash = secrets.passwordHashes[matched.id];
    let verified = false;
    if (bcryptHash) {
      verified = await bcrypt.compare(password, bcryptHash);
    }

    if (!verified && matched.pinHash) {
      const sha256 = crypto.createHash('sha256').update(password.trim()).digest('hex');
      if (sha256 === matched.pinHash) {
        verified = true;
      }
    }

    if (!verified) {
      await bridge.withStoreLock((cur) => ({
        next: appendAuditLog(cur, {
          userId: matched.id,
          actorName: matched.fullName,
          action: 'LOGIN_FAILED',
          module: 'auth',
          description: `รหัสผ่านไม่ถูกต้องสำหรับบัญชี ${matched.username || matched.employeeCode}`,
          ipAddress,
          device,
        }),
        result: null,
      }));
      res.status(401).json({ success: false, message: 'ชื่อผู้ใช้งานหรือรหัสผ่านไม่ถูกต้อง' });
      return;
    }

    const rbacRole = mapUserRoleToRbac(matched.role, matched.rbacRole);
    const claims: JwtClaims = {
      sub: matched.id,
      employeeCode: matched.employeeCode,
      username: matched.username || matched.employeeCode,
      role: rbacRole,
      fullName: matched.fullName,
    };
    const token = jwt.sign(claims, getJwtSecret(), { expiresIn: '12h' });

    const nowIso = new Date().toISOString();
    const updatedStore = await bridge.withStoreLock((cur) => {
      const nextSessions: Record<string, OnlineSessionInfo> = {
        ...(cur.onlineSessions || {}),
        [matched.id]: { employeeId: matched.id, lastSeen: nowIso, device, ipAddress },
      };
      const nextStaff = cur.staff.map((s) =>
        s.id === matched.id ? { ...s, lastActiveAt: nowIso, lastDevice: device } : s
      );
      const withSession = { ...cur, staff: nextStaff, onlineSessions: nextSessions };
      const withLog = appendAuditLog(withSession, {
        userId: matched.id,
        actorName: matched.fullName,
        action: 'LOGIN_SUCCESS',
        module: 'auth',
        description: `เข้าสู่ระบบสำเร็จ (${rbacRole})`,
        ipAddress,
        device,
      });
      return { next: withLog, result: withLog };
    });

    res.json({
      success: true,
      token,
      user: sanitizeEmployee(matched, updatedStore.onlineSessions, rbacRole),
      permissions:
        updatedStore.roles.find((r) => r.code === rbacRole)?.permissions ||
        DEFAULT_ROLE_PERMISSIONS[rbacRole],
    });
  });

  // Exchange cryptographically verified Firebase ID token for server RBAC JWT
  router.post('/auth/firebase-token', authRateLimit, async (req: Request, res: Response) => {
    try {
      const idToken = typeof req.body?.idToken === 'string' ? req.body.idToken.trim() : '';
      if (!idToken) {
        res.status(400).json({ success: false, message: 'ไม่พบ Firebase ID Token' });
        return;
      }

      const projectId = readFirebaseProjectId();
      if (!projectId) {
        res.status(500).json({ success: false, message: 'ไม่พบการตั้งค่า Firebase Project' });
        return;
      }

      const decodedHeader = jwt.decode(idToken, { complete: true });
      const kid = decodedHeader?.header?.kid;
      if (!kid) {
        res.status(401).json({ success: false, message: 'โทเค็นไม่ถูกต้อง' });
        return;
      }

      const certs = await getFirebasePublicCerts();
      const cert = certs[kid];
      if (!cert) {
        res.status(401).json({ success: false, message: 'ไม่พบกุญแจรับรอง Firebase Token' });
        return;
      }

      const verifiedPayload = jwt.verify(idToken, cert, {
        algorithms: ['RS256'],
        audience: projectId,
        issuer: `https://securetoken.google.com/${projectId}`,
      }) as { email?: string; email_verified?: boolean; sub?: string };

      if (!verifiedPayload.email || !verifiedPayload.email_verified) {
        res.status(403).json({ success: false, message: 'อีเมลยังไม่ได้รับการยืนยัน' });
        return;
      }

      const email = verifiedPayload.email.toLowerCase();
      const store = bridge.readStore();
      const matched =
        email === ADMIN_BOOTSTRAP_EMAIL
          ? store.staff.find((s) => s.id === 'staff_01' || s.email.toLowerCase() === email)
          : store.staff.find((s) => s.email.toLowerCase() === email);

      if (!matched) {
        res.status(403).json({ success: false, message: 'ไม่พบบัญชีบุคลากรสำหรับอีเมลนี้' });
        return;
      }

      const rbacRole =
        email === ADMIN_BOOTSTRAP_EMAIL
          ? 'SUPER_ADMIN'
          : mapUserRoleToRbac(matched.role, matched.rbacRole);
      const claims: JwtClaims = {
        sub: matched.id,
        employeeCode: matched.employeeCode,
        username: matched.username || matched.employeeCode,
        role: rbacRole,
        fullName: matched.fullName,
      };
      const token = jwt.sign(claims, getJwtSecret(), { expiresIn: '12h' });
      const ipAddress = getClientIp(req);
      const device = parseDeviceLabel(req);
      const nowIso = new Date().toISOString();

      await bridge.withStoreLock((cur) => {
        const nextStaff = cur.staff.map((s) =>
          s.id === matched.id ? { ...s, lastActiveAt: nowIso, lastDevice: device } : s
        );
        return {
          next: appendAuditLog(
            {
              ...cur,
              staff: nextStaff,
              onlineSessions: {
                ...(cur.onlineSessions || {}),
                [matched.id]: { employeeId: matched.id, lastSeen: nowIso, device, ipAddress },
              },
            },
            {
              userId: matched.id,
              actorName: matched.fullName,
              action: 'GOOGLE_SSO_LOGIN',
              module: 'auth',
              description: `เข้าสู่ระบบผ่าน Google Workspace SSO (${rbacRole})`,
              ipAddress,
              device,
            }
          ),
          result: null,
        };
      });

      res.json({
        success: true,
        token,
        role: rbacRole,
        permissions:
          store.roles.find((r) => r.code === rbacRole)?.permissions ||
          DEFAULT_ROLE_PERMISSIONS[rbacRole],
      });
    } catch {
      res.status(401).json({ success: false, message: 'ไม่สามารถยืนยันตัวตน Firebase Token ได้' });
    }
  });

  router.post('/auth/logout', async (req: AuthedRequest, res: Response) => {
    const authHeader = req.headers.authorization;
    if (authHeader?.startsWith('Bearer ')) {
      try {
        const decoded = jwt.verify(authHeader.slice(7).trim(), getJwtSecret()) as JwtClaims;
        const ipAddress = getClientIp(req);
        const device = parseDeviceLabel(req);
        await bridge.withStoreLock((cur) => {
          const nextSessions = { ...(cur.onlineSessions || {}) };
          delete nextSessions[decoded.sub];
          const next = appendAuditLog(
            { ...cur, onlineSessions: nextSessions },
            {
              userId: decoded.sub,
              actorName: decoded.fullName,
              action: 'LOGOUT',
              module: 'auth',
              description: `ออกจากระบบ (${decoded.username})`,
              ipAddress,
              device,
            }
          );
          return { next, result: null };
        });
      } catch {
        // ignore invalid token on logout
      }
    }
    res.json({ success: true });
  });

  // --- RBAC Dashboard Summary (7 Required KPIs) ---
  router.get(
    '/rbac/dashboard',
    authorize(['SUPER_ADMIN', 'ADMIN', 'HR', 'MANAGER', 'SUPERVISOR', 'OFFICER'], 'employee.view'),
    (req: AuthedRequest, res: Response) => {
      const store = bridge.readStore();
      const nonDeleted = store.staff.filter((s) => mapStatusToRbac(s.status, s.rbacStatus) !== 'DELETED');
      const now = Date.now();
      const todayIso = new Date().toISOString().slice(0, 10);

      const onlineUsers = Object.values(store.onlineSessions || {}).filter(
        (sess) => now - Date.parse(sess.lastSeen) < 30 * 60 * 1000
      ).length;

      const activeEmployees = nonDeleted.filter(
        (s) => mapStatusToRbac(s.status, s.rbacStatus) === 'ACTIVE'
      ).length;

      const suspendedCount = nonDeleted.filter((s) => {
        const st = mapStatusToRbac(s.status, s.rbacStatus);
        return st === 'SUSPENDED' || st === 'INACTIVE';
      }).length;

      const adminCount = nonDeleted.filter((s) => {
        const r = mapUserRoleToRbac(s.role, s.rbacRole);
        return r === 'SUPER_ADMIN' || r === 'ADMIN';
      }).length;

      const retiredCount = nonDeleted.filter(
        (s) => mapStatusToRbac(s.status, s.rbacStatus) === 'RETIRED'
      ).length;

      const resignedCount = nonDeleted.filter(
        (s) => mapStatusToRbac(s.status, s.rbacStatus) === 'RESIGNED'
      ).length;

      const approvedLeaves = Array.isArray(store.leaveRequests)
        ? (store.leaveRequests as Array<{
            status?: string;
            startDate?: string;
            endDate?: string;
            applicantStaffId?: string;
          }>)
        : [];
      const onLeaveStaffIds = new Set(
        approvedLeaves
          .filter(
            (lv) =>
              lv.status === 'approved' &&
              lv.startDate &&
              lv.endDate &&
              lv.startDate <= todayIso &&
              lv.endDate >= todayIso
          )
          .map((lv) => lv.applicantStaffId || '')
          .filter(Boolean)
      );

      res.json({
        success: true,
        summary: {
          totalEmployees: nonDeleted.length,
          activeEmployees,
          suspendedCount,
          adminCount,
          onlineUsers: Math.max(onlineUsers, req.authUser ? 1 : 0),
          onLeaveCount: onLeaveStaffIds.size,
          retiredCount,
          resignedCount,
          deletedCount: store.staff.length - nonDeleted.length,
        },
      });
    }
  );

  // --- Employees API ---
  router.get(
    '/employees',
    authorize(['SUPER_ADMIN', 'ADMIN', 'HR', 'MANAGER', 'SUPERVISOR', 'OFFICER'], 'employee.view'),
    (req: AuthedRequest, res: Response) => {
      const store = bridge.readStore();
      const search = String(req.query.search || '').trim().toLowerCase();
      const statusFilter = String(req.query.status || '').trim().toUpperCase();
      const roleFilter = String(req.query.role || '').trim().toUpperCase();
      const deptFilter = String(req.query.department || '').trim();
      const includeDeleted = req.query.includeDeleted === 'true';

      const list = store.staff
        .map((s) => sanitizeEmployee(s, store.onlineSessions || {}, req.authUser?.role))
        .filter((s) => {
          if (!includeDeleted && s.rbacStatus === 'DELETED') return false;
          if (statusFilter && statusFilter !== 'ALL' && s.rbacStatus !== statusFilter) return false;
          if (roleFilter && roleFilter !== 'ALL' && s.rbacRole !== roleFilter) return false;
          if (deptFilter && deptFilter !== 'ALL' && s.department !== deptFilter) return false;
          if (!search) return true;
          return (
            s.employeeCode.toLowerCase().includes(search) ||
            (s.citizenId || '').toLowerCase().includes(search) ||
            s.fullName.toLowerCase().includes(search) ||
            (s.username || '').toLowerCase().includes(search) ||
            s.email.toLowerCase().includes(search) ||
            s.position.toLowerCase().includes(search) ||
            s.department.toLowerCase().includes(search)
          );
        });

      res.json({ success: true, employees: list });
    }
  );

  router.get(
    '/employees/:id',
    authorize(['SUPER_ADMIN', 'ADMIN', 'HR', 'MANAGER', 'SUPERVISOR', 'OFFICER'], 'employee.view'),
    (req: AuthedRequest, res: Response) => {
      const store = bridge.readStore();
      const found = store.staff.find((s) => s.id === req.params.id);
      if (!found) {
        res.status(404).json({ success: false, message: 'ไม่พบข้อมูลบุคลากร' });
        return;
      }
      res.json({
        success: true,
        employee: sanitizeEmployee(found, store.onlineSessions || {}, req.authUser?.role),
      });
    }
  );

  // Add Employee (Strictly SUPER_ADMIN / ADMIN only)
  router.post(
    '/employees',
    authorize(['SUPER_ADMIN', 'ADMIN'], 'employee.create'),
    async (req: AuthedRequest, res: Response) => {
      const parsed = createEmployeeSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          success: false,
          message: parsed.error.issues[0]?.message || 'ข้อมูลบุคลากรไม่ถูกต้อง',
          errors: parsed.error.flatten().fieldErrors,
        });
        return;
      }

      const data = parsed.data;
      const store = bridge.readStore();

      if (data.role === 'SUPER_ADMIN' && req.authUser?.role !== 'SUPER_ADMIN') {
        res.status(403).json({ success: false, message: 'ไม่มีสิทธิ์เข้าถึงข้อมูล' });
        return;
      }

      const activeStaff = store.staff.filter(
        (s) => mapStatusToRbac(s.status, s.rbacStatus) !== 'DELETED'
      );

      if (
        activeStaff.some((s) => s.employeeCode.toLowerCase() === data.employeeCode.toLowerCase())
      ) {
        res.status(409).json({ success: false, message: 'รหัสพนักงานนี้มีอยู่ในระบบแล้ว' });
        return;
      }

      if (activeStaff.some((s) => (s.citizenId || '') === data.citizenId)) {
        res.status(409).json({ success: false, message: 'เลขบัตรประชาชน 13 หลักนี้มีอยู่ในระบบแล้ว' });
        return;
      }

      if (activeStaff.some((s) => s.email.toLowerCase() === data.email.toLowerCase())) {
        res.status(409).json({ success: false, message: 'อีเมลนี้ถูกใช้งานในระบบแล้ว' });
        return;
      }

      const finalUsername = data.username?.trim()
        ? data.username.trim()
        : generateAutoUsername(data.firstName, data.employeeCode, store.staff);

      if (activeStaff.some((s) => s.username?.toLowerCase() === finalUsername.toLowerCase())) {
        res.status(409).json({ success: false, message: 'ชื่อผู้ใช้งาน (Username) นี้มีอยู่แล้ว' });
        return;
      }

      const temporaryPassword = data.password?.trim() ? data.password.trim() : generateTempPassword();
      const passwordHash = await bcrypt.hash(temporaryPassword, BCRYPT_ROUNDS);
      const pinHash = crypto.createHash('sha256').update('123456').digest('hex');
      const nowIso = new Date().toISOString();
      const fullName = `${data.prefix}${data.firstName} ${data.lastName}`.trim();

      const supervisorRef = data.supervisorId
        ? store.staff.find((s) => s.id === data.supervisorId)
        : undefined;
      const approverRef = data.approverId
        ? store.staff.find((s) => s.id === data.approverId)
        : undefined;

      const initialHistory: WorkHistoryEntry = {
        id: `wh_${Date.now()}_${crypto.randomBytes(2).toString('hex')}`,
        date: data.hireDate,
        action: 'HIRED',
        title: `บรรจุเข้าปฏิบัติงานตำแหน่ง ${data.position}`,
        department: data.department,
        position: data.position,
        detail: `สร้างบัญชีอัตโนมัติ (Username: ${finalUsername}, สิทธิ์: ${data.role})`,
        actorName: req.authUser?.fullName || 'System Admin',
      };

      const newEmployee: StaffMember = {
        id: `emp_${Date.now()}_${crypto.randomBytes(2).toString('hex')}`,
        orgId: ORG_ID,
        employeeCode: data.employeeCode,
        citizenId: data.citizenId,
        prefix: data.prefix,
        firstName: data.firstName,
        lastName: data.lastName,
        fullName,
        gender: data.gender,
        birthDate: data.birthDate,
        hireDate: data.hireDate,
        startDate: data.hireDate,
        position: data.position,
        department: data.department,
        phone: data.phone,
        email: data.email,
        address: data.address || '',
        emergencyContact: data.emergencyContact || '',
        username: finalUsername,
        profileImage: data.profileImage || undefined,
        role: mapRbacToUserRole(data.role),
        rbacRole: data.role,
        status: mapRbacToStaffStatus(data.status as EmployeeStatus),
        rbacStatus: data.status as EmployeeStatus,
        supervisorId: supervisorRef?.id || data.supervisorId || undefined,
        supervisorName: supervisorRef?.fullName,
        approverId: approverRef?.id || data.approverId || undefined,
        approverName: approverRef?.fullName,
        salary: data.salary,
        annualLeaveQuota: data.annualLeaveQuota ?? 10,
        personalLeaveQuota: data.personalLeaveQuota ?? 3,
        workHistory: [initialHistory],
        pinHash,
        createdBy: req.authUser?.sub || 'admin',
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      const secrets = readAuthSecrets(bridge.dataDir);
      secrets.passwordHashes[newEmployee.id] = passwordHash;
      writeAuthSecrets(bridge.dataDir, secrets);

      const ipAddress = getClientIp(req);
      const device = parseDeviceLabel(req);
      const updated = await bridge.withStoreLock((cur) => {
        const nextNotifications = Array.isArray(cur.notifications) ? [...cur.notifications] : [];
        if (data.sendWelcomeEmail !== false) {
          nextNotifications.unshift({
            id: `notif_welcome_${Date.now()}`,
            orgId: ORG_ID,
            title: `แจ้งเปิดบัญชีพนักงานใหม่: ${fullName}`,
            message: `ระบบสร้างบัญชี ${finalUsername} และส่งคำเชิญไปยัง ${data.email} แล้ว`,
            category: 'system',
            readBy: [],
            createdBy: req.authUser?.sub || 'system',
            createdAt: nowIso,
          });
        }
        const withStaff = {
          ...cur,
          staff: [...cur.staff, newEmployee],
          notifications: nextNotifications.slice(0, 200),
        };
        const withLog = appendAuditLog(withStaff, {
          userId: req.authUser?.sub || 'system',
          actorName: req.authUser?.fullName || 'System',
          action: 'ADD_EMPLOYEE',
          module: 'employee',
          description: `เพิ่มพนักงานใหม่: ${fullName} (${newEmployee.employeeCode}) Username ${finalUsername} สิทธิ์ ${data.role}`,
          ipAddress,
          device,
        });
        return { next: withLog, result: withLog };
      });

      res.status(201).json({
        success: true,
        employee: sanitizeEmployee(newEmployee, updated.onlineSessions || {}, req.authUser?.role),
        temporaryCredentials: {
          username: finalUsername,
          temporaryPassword,
          email: newEmployee.email,
          fullName: newEmployee.fullName,
          emailDispatched: data.sendWelcomeEmail !== false,
        },
      });
    }
  );

  // Bulk Excel Import (Strictly SUPER_ADMIN / ADMIN only)
  router.post(
    '/employees/import',
    authorize(['SUPER_ADMIN', 'ADMIN'], 'employee.create'),
    async (req: AuthedRequest, res: Response) => {
      const rawRows = Array.isArray(req.body?.rows) ? (req.body.rows as Record<string, unknown>[]) : [];
      if (rawRows.length === 0) {
        res.status(400).json({ success: false, message: 'ไม่พบข้อมูลแถวสำหรับนำเข้า' });
        return;
      }
      if (rawRows.length > 500) {
        res.status(400).json({ success: false, message: 'นำเข้าได้สูงสุด 500 รายการต่อครั้ง' });
        return;
      }

      const store = bridge.readStore();
      const secrets = readAuthSecrets(bridge.dataDir);
      const workingStaff = [...store.staff];
      const importedEmployees: StaffMember[] = [];
      const credentials: Array<{
        employeeCode: string;
        fullName: string;
        email: string;
        username: string;
        temporaryPassword: string;
      }> = [];
      const skipped: Array<{ rowNumber: number; employeeCode: string; reason: string }> = [];
      const defaultPinHash = crypto.createHash('sha256').update('123456').digest('hex');
      const nowIso = new Date().toISOString();

      for (let i = 0; i < rawRows.length; i++) {
        const row = rawRows[i];
        const parsed = createEmployeeSchema.safeParse({
          employeeCode: String(row.employeeCode || row.EmployeeCode || '').trim(),
          citizenId: String(row.citizenId || row.CitizenID || row.CitizenId || '').trim(),
          prefix: String(row.prefix || row.Prefix || 'นาย').trim(),
          firstName: String(row.firstName || row.FirstName || '').trim(),
          lastName: String(row.lastName || row.LastName || '').trim(),
          gender: String(row.gender || row.Gender || 'ชาย').trim(),
          birthDate: String(row.birthDate || row.BirthDate || '1995-01-01').trim(),
          hireDate: String(row.hireDate || row.HireDate || row.startDate || nowIso.slice(0, 10)).trim(),
          position: String(row.position || row.Position || 'เจ้าหน้าที่').trim(),
          department: String(row.department || row.Department || 'สำนักงานมูลนิธิร่วมกุศลสมุทรปราการ').trim(),
          phone: String(row.phone || row.Phone || '').trim(),
          email: String(row.email || row.Email || '').trim(),
          address: String(row.address || row.Address || '').trim(),
          emergencyContact: String(row.emergencyContact || row.EmergencyContact || '').trim(),
          username: String(row.username || row.Username || '').trim(),
          password: String(row.password || row.Password || '').trim(),
          role: String(row.role || row.Role || 'EMPLOYEE').trim().toUpperCase(),
          status: String(row.status || row.Status || 'ACTIVE').trim().toUpperCase(),
          salary: row.salary !== undefined && row.salary !== '' ? Number(row.salary) : undefined,
        });

        const rowLabel = String(row.employeeCode || row.EmployeeCode || `แถวที่ ${i + 2}`);
        if (!parsed.success) {
          skipped.push({
            rowNumber: i + 2,
            employeeCode: rowLabel,
            reason: parsed.error.issues[0]?.message || 'ข้อมูลไม่ครบถ้วนหรือรูปแบบไม่ถูกต้อง',
          });
          continue;
        }

        const data = parsed.data;
        const activePool = workingStaff.filter(
          (s) => mapStatusToRbac(s.status, s.rbacStatus) !== 'DELETED'
        );
        if (activePool.some((s) => s.employeeCode.toLowerCase() === data.employeeCode.toLowerCase())) {
          skipped.push({ rowNumber: i + 2, employeeCode: data.employeeCode, reason: 'รหัสพนักงานซ้ำ' });
          continue;
        }
        if (activePool.some((s) => s.citizenId === data.citizenId)) {
          skipped.push({ rowNumber: i + 2, employeeCode: data.employeeCode, reason: 'เลขบัตรประชาชนซ้ำ' });
          continue;
        }
        if (activePool.some((s) => s.email.toLowerCase() === data.email.toLowerCase())) {
          skipped.push({ rowNumber: i + 2, employeeCode: data.employeeCode, reason: 'อีเมลซ้ำ' });
          continue;
        }

        const username = data.username?.trim()
          ? data.username.trim()
          : generateAutoUsername(data.firstName, data.employeeCode, workingStaff);
        if (activePool.some((s) => s.username?.toLowerCase() === username.toLowerCase())) {
          skipped.push({ rowNumber: i + 2, employeeCode: data.employeeCode, reason: 'Username ซ้ำ' });
          continue;
        }

        const tempPass = data.password?.trim() ? data.password.trim() : generateTempPassword();
        const passwordHash = await bcrypt.hash(tempPass, BCRYPT_ROUNDS);
        const fullName = `${data.prefix}${data.firstName} ${data.lastName}`.trim();
        const empId = `emp_${Date.now()}_${i}_${crypto.randomBytes(2).toString('hex')}`;

        const newEmp: StaffMember = {
          id: empId,
          orgId: ORG_ID,
          employeeCode: data.employeeCode,
          citizenId: data.citizenId,
          prefix: data.prefix,
          firstName: data.firstName,
          lastName: data.lastName,
          fullName,
          gender: data.gender,
          birthDate: data.birthDate,
          hireDate: data.hireDate,
          startDate: data.hireDate,
          position: data.position,
          department: data.department,
          phone: data.phone,
          email: data.email,
          address: data.address,
          emergencyContact: data.emergencyContact,
          username,
          role: mapRbacToUserRole(data.role),
          rbacRole: data.role,
          status: mapRbacToStaffStatus(data.status as EmployeeStatus),
          rbacStatus: data.status as EmployeeStatus,
          salary: data.salary,
          annualLeaveQuota: 10,
          personalLeaveQuota: 3,
          workHistory: [
            {
              id: `wh_imp_${Date.now()}_${i}`,
              date: data.hireDate,
              action: 'HIRED',
              title: `นำเข้าข้อมูลบุคลากรตำแหน่ง ${data.position}`,
              department: data.department,
              position: data.position,
              detail: 'นำเข้าจากไฟล์ Excel เข้าระบบ e-Office',
              actorName: req.authUser?.fullName || 'System Admin',
            },
          ],
          pinHash: defaultPinHash,
          createdBy: req.authUser?.sub || 'admin',
          createdAt: nowIso,
          updatedAt: nowIso,
        };

        secrets.passwordHashes[empId] = passwordHash;
        workingStaff.push(newEmp);
        importedEmployees.push(newEmp);
        credentials.push({
          employeeCode: newEmp.employeeCode,
          fullName: newEmp.fullName,
          email: newEmp.email,
          username,
          temporaryPassword: tempPass,
        });
      }

      if (importedEmployees.length > 0) {
        writeAuthSecrets(bridge.dataDir, secrets);
        const ipAddress = getClientIp(req);
        const device = parseDeviceLabel(req);
        await bridge.withStoreLock((cur) => {
          const withStaff = { ...cur, staff: [...cur.staff, ...importedEmployees] };
          const withLog = appendAuditLog(withStaff, {
            userId: req.authUser?.sub || 'system',
            actorName: req.authUser?.fullName || 'System',
            action: 'IMPORT_EMPLOYEES',
            module: 'employee',
            description: `นำเข้าข้อมูลพนักงานจาก Excel สำเร็จ ${importedEmployees.length} รายการ (ข้าม ${skipped.length} รายการ)`,
            ipAddress,
            device,
          });
          return { next: withLog, result: null };
        });
      }

      res.json({
        success: true,
        importedCount: importedEmployees.length,
        skipped,
        credentials,
      });
    }
  );

  // Update Employee
  router.put(
    '/employees/:id',
    authorize(['SUPER_ADMIN', 'ADMIN', 'HR'], 'employee.update'),
    async (req: AuthedRequest, res: Response) => {
      const parsed = updateEmployeeSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          success: false,
          message: parsed.error.issues[0]?.message || 'ข้อมูลแก้ไขบุคลากรไม่ถูกต้อง',
          errors: parsed.error.flatten().fieldErrors,
        });
        return;
      }

      const data = parsed.data;
      const targetId = req.params.id;
      const store = bridge.readStore();
      const existing = store.staff.find((s) => s.id === targetId);
      if (!existing) {
        res.status(404).json({ success: false, message: 'ไม่พบข้อมูลบุคลากร' });
        return;
      }

      const actorIsAdmin = isStrictAdminRole(req.authUser?.role);
      const prevRole = mapUserRoleToRbac(existing.role, existing.rbacRole);

      // Special Rule: Non-Admin (HR) cannot change Role, Salary, or edit ADMIN/SUPER_ADMIN accounts
      if (!actorIsAdmin) {
        if (prevRole === 'SUPER_ADMIN' || prevRole === 'ADMIN') {
          res.status(403).json({ success: false, message: 'ไม่มีสิทธิ์เข้าถึงข้อมูล' });
          return;
        }
        if (data.role !== prevRole || data.salary !== undefined) {
          res.status(403).json({ success: false, message: 'ไม่มีสิทธิ์เข้าถึงข้อมูล' });
          return;
        }
      }

      if (data.role === 'SUPER_ADMIN' && req.authUser?.role !== 'SUPER_ADMIN') {
        res.status(403).json({ success: false, message: 'ไม่มีสิทธิ์เข้าถึงข้อมูล' });
        return;
      }

      // Check duplicates excluding self
      const otherStaff = store.staff.filter(
        (s) => s.id !== targetId && mapStatusToRbac(s.status, s.rbacStatus) !== 'DELETED'
      );
      if (otherStaff.some((s) => s.employeeCode.toLowerCase() === data.employeeCode.toLowerCase())) {
        res.status(409).json({ success: false, message: 'รหัสพนักงานซ้ำกับบุคลากรอื่น' });
        return;
      }
      if (otherStaff.some((s) => (s.citizenId || '') === data.citizenId)) {
        res.status(409).json({ success: false, message: 'เลขบัตรประชาชนซ้ำกับบุคลากรอื่น' });
        return;
      }
      if (otherStaff.some((s) => s.email.toLowerCase() === data.email.toLowerCase())) {
        res.status(409).json({ success: false, message: 'อีเมลซ้ำกับบุคลากรอื่น' });
        return;
      }
      if (otherStaff.some((s) => s.username?.toLowerCase() === data.username.toLowerCase())) {
        res.status(409).json({ success: false, message: 'Username ซ้ำกับบุคลากรอื่น' });
        return;
      }

      if (data.password && data.password.trim()) {
        if (!actorIsAdmin) {
          res.status(403).json({ success: false, message: 'ไม่มีสิทธิ์เข้าถึงข้อมูล' });
          return;
        }
        const secrets = readAuthSecrets(bridge.dataDir);
        secrets.passwordHashes[targetId] = await bcrypt.hash(data.password, BCRYPT_ROUNDS);
        writeAuthSecrets(bridge.dataDir, secrets);
      }

      const nowIso = new Date().toISOString();
      const fullName = `${data.prefix}${data.firstName} ${data.lastName}`.trim();
      const prevStatus = mapStatusToRbac(existing.status, existing.rbacStatus);

      const supervisorRef = data.supervisorId
        ? store.staff.find((s) => s.id === data.supervisorId)
        : undefined;
      const approverRef = data.approverId
        ? store.staff.find((s) => s.id === data.approverId)
        : undefined;

      const historyEntries = [...(existing.workHistory || [])];
      if (existing.department !== data.department || existing.position !== data.position) {
        historyEntries.unshift({
          id: `wh_upd_${Date.now()}`,
          date: nowIso.slice(0, 10),
          action: existing.department !== data.department ? 'TRANSFER' : 'PROMOTION',
          title:
            existing.department !== data.department
              ? `เปลี่ยนหน่วยงานเป็น ${data.department}`
              : `ปรับตำแหน่งเป็น ${data.position}`,
          department: data.department,
          position: data.position,
          detail: `เดิม: ${existing.position} (${existing.department})`,
          actorName: req.authUser?.fullName || 'System Admin',
        });
      }
      if (prevRole !== data.role) {
        historyEntries.unshift({
          id: `wh_role_${Date.now()}`,
          date: nowIso.slice(0, 10),
          action: 'ROLE_CHANGE',
          title: `เปลี่ยนสิทธิ์ผู้ใช้งานเป็น ${data.role}`,
          department: data.department,
          position: data.position,
          detail: `เปลี่ยนสิทธิ์จาก ${prevRole} เป็น ${data.role}`,
          actorName: req.authUser?.fullName || 'System Admin',
        });
      }
      if (prevStatus !== data.status) {
        historyEntries.unshift({
          id: `wh_st_${Date.now()}`,
          date: nowIso.slice(0, 10),
          action: 'STATUS_CHANGE',
          title: `เปลี่ยนสถานะเป็น ${data.status}`,
          department: data.department,
          position: data.position,
          detail: `เปลี่ยนสถานะจาก ${prevStatus} เป็น ${data.status}`,
          actorName: req.authUser?.fullName || 'System Admin',
        });
      }

      const updatedEmp: StaffMember = {
        ...existing,
        employeeCode: data.employeeCode,
        citizenId: data.citizenId,
        prefix: data.prefix,
        firstName: data.firstName,
        lastName: data.lastName,
        fullName,
        gender: data.gender,
        birthDate: data.birthDate,
        hireDate: data.hireDate,
        startDate: data.hireDate,
        position: data.position,
        department: data.department,
        phone: data.phone,
        email: data.email,
        address: data.address ?? existing.address,
        emergencyContact: data.emergencyContact ?? existing.emergencyContact,
        username: data.username,
        profileImage: data.profileImage !== undefined ? data.profileImage || undefined : existing.profileImage,
        role: mapRbacToUserRole(data.role),
        rbacRole: data.role,
        status: mapRbacToStaffStatus(data.status as EmployeeStatus),
        rbacStatus: data.status as EmployeeStatus,
        supervisorId: data.supervisorId ? data.supervisorId : undefined,
        supervisorName: supervisorRef?.fullName,
        approverId: data.approverId ? data.approverId : undefined,
        approverName: approverRef?.fullName,
        salary: actorIsAdmin && data.salary !== undefined ? data.salary : existing.salary,
        annualLeaveQuota: data.annualLeaveQuota ?? existing.annualLeaveQuota ?? 10,
        personalLeaveQuota: data.personalLeaveQuota ?? existing.personalLeaveQuota ?? 3,
        workHistory: historyEntries,
        updatedAt: nowIso,
      };

      const ipAddress = getClientIp(req);
      const device = parseDeviceLabel(req);
      const updatedStore = await bridge.withStoreLock((cur) => {
        const nextStaff = cur.staff.map((s) => (s.id === targetId ? updatedEmp : s));
        const roleChangedNote =
          prevRole !== data.role ? ` (เปลี่ยนสิทธิ์จาก ${prevRole} เป็น ${data.role})` : '';
        const withLog = appendAuditLog(
          { ...cur, staff: nextStaff },
          {
            userId: req.authUser?.sub || 'system',
            actorName: req.authUser?.fullName || 'System',
            action: prevRole !== data.role ? 'CHANGE_ROLE' : 'UPDATE_EMPLOYEE',
            module: 'employee',
            description: `แก้ไขข้อมูลบุคลากร: ${fullName} (${updatedEmp.employeeCode}) สถานะ ${data.status}${roleChangedNote}`,
            ipAddress,
            device,
          }
        );
        return { next: withLog, result: withLog };
      });

      res.json({
        success: true,
        employee: sanitizeEmployee(updatedEmp, updatedStore.onlineSessions || {}, req.authUser?.role),
      });
    }
  );

  // Transfer Department & Supervisor/Approver
  router.post(
    '/employees/:id/transfer',
    authorize(['SUPER_ADMIN', 'ADMIN', 'HR'], 'employee.transfer'),
    async (req: AuthedRequest, res: Response) => {
      const parsed = transferEmployeeSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          success: false,
          message: parsed.error.issues[0]?.message || 'ข้อมูลการย้ายหน่วยงานไม่ถูกต้อง',
        });
        return;
      }
      const targetId = req.params.id;
      const store = bridge.readStore();
      const existing = store.staff.find((s) => s.id === targetId);
      if (!existing) {
        res.status(404).json({ success: false, message: 'ไม่พบข้อมูลบุคลากร' });
        return;
      }

      const data = parsed.data;
      const nowIso = new Date().toISOString();
      const supervisorRef = data.supervisorId
        ? store.staff.find((s) => s.id === data.supervisorId)
        : undefined;
      const approverRef = data.approverId
        ? store.staff.find((s) => s.id === data.approverId)
        : undefined;

      const entry: WorkHistoryEntry = {
        id: `wh_tr_${Date.now()}`,
        date: nowIso.slice(0, 10),
        action: 'TRANSFER',
        title: `โอนย้ายหน่วยงาน: ${existing.department} → ${data.department}`,
        department: data.department,
        position: data.position,
        detail: `${data.reason} (ตำแหน่งเดิม: ${existing.position})`,
        actorName: req.authUser?.fullName || 'System Admin',
      };

      const transferred: StaffMember = {
        ...existing,
        department: data.department,
        position: data.position,
        supervisorId: data.supervisorId || existing.supervisorId,
        supervisorName: supervisorRef?.fullName || existing.supervisorName,
        approverId: data.approverId || existing.approverId,
        approverName: approverRef?.fullName || existing.approverName,
        workHistory: [entry, ...(existing.workHistory || [])],
        updatedAt: nowIso,
      };

      const ipAddress = getClientIp(req);
      const device = parseDeviceLabel(req);
      const updatedStore = await bridge.withStoreLock((cur) => {
        const nextStaff = cur.staff.map((s) => (s.id === targetId ? transferred : s));
        const withLog = appendAuditLog(
          { ...cur, staff: nextStaff },
          {
            userId: req.authUser?.sub || 'system',
            actorName: req.authUser?.fullName || 'System',
            action: 'TRANSFER_EMPLOYEE',
            module: 'employee',
            description: `โอนย้ายหน่วยงาน ${existing.fullName}: ${existing.department} → ${data.department} (${data.position})`,
            ipAddress,
            device,
          }
        );
        return { next: withLog, result: withLog };
      });

      res.json({
        success: true,
        employee: sanitizeEmployee(transferred, updatedStore.onlineSessions || {}, req.authUser?.role),
      });
    }
  );

  // Change Employee Role (Strictly SUPER_ADMIN / ADMIN only)
  router.post(
    '/employees/:id/change-role',
    authorize(['SUPER_ADMIN', 'ADMIN'], 'system.setting'),
    async (req: AuthedRequest, res: Response) => {
      const parsed = changeEmployeeRoleSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          success: false,
          message: parsed.error.issues[0]?.message || 'ข้อมูลบทบาทไม่ถูกต้อง',
        });
        return;
      }

      const targetId = req.params.id;
      const store = bridge.readStore();
      const existing = store.staff.find((s) => s.id === targetId);
      if (!existing) {
        res.status(404).json({ success: false, message: 'ไม่พบข้อมูลบุคลากร' });
        return;
      }

      const nextRole = parsed.data.role;
      if (nextRole === 'SUPER_ADMIN' && req.authUser?.role !== 'SUPER_ADMIN') {
        res.status(403).json({ success: false, message: 'ไม่มีสิทธิ์เข้าถึงข้อมูล' });
        return;
      }

      const prevRole = mapUserRoleToRbac(existing.role, existing.rbacRole);
      const nowIso = new Date().toISOString();
      const entry: WorkHistoryEntry = {
        id: `wh_rc_${Date.now()}`,
        date: nowIso.slice(0, 10),
        action: 'ROLE_CHANGE',
        title: `เปลี่ยนสิทธิ์การใช้งานเป็น ${nextRole}`,
        department: existing.department,
        position: existing.position,
        detail: `${parsed.data.reason} (${prevRole} → ${nextRole})`,
        actorName: req.authUser?.fullName || 'System Admin',
      };

      const updatedEmp: StaffMember = {
        ...existing,
        role: mapRbacToUserRole(nextRole),
        rbacRole: nextRole,
        workHistory: [entry, ...(existing.workHistory || [])],
        updatedAt: nowIso,
      };

      const ipAddress = getClientIp(req);
      const device = parseDeviceLabel(req);
      const updatedStore = await bridge.withStoreLock((cur) => {
        const nextStaff = cur.staff.map((s) => (s.id === targetId ? updatedEmp : s));
        const withLog = appendAuditLog(
          { ...cur, staff: nextStaff },
          {
            userId: req.authUser?.sub || 'system',
            actorName: req.authUser?.fullName || 'System',
            action: 'CHANGE_ROLE',
            module: 'rbac',
            description: `เปลี่ยนสิทธิ์ ${existing.fullName} (${existing.employeeCode}): ${prevRole} → ${nextRole}`,
            ipAddress,
            device,
          }
        );
        return { next: withLog, result: withLog };
      });

      res.json({
        success: true,
        employee: sanitizeEmployee(updatedEmp, updatedStore.onlineSessions || {}, req.authUser?.role),
      });
    }
  );

  // Soft Delete Employee (Strictly SUPER_ADMIN / ADMIN only)
  router.delete(
    '/employees/:id',
    authorize(['SUPER_ADMIN', 'ADMIN'], 'employee.delete'),
    async (req: AuthedRequest, res: Response) => {
      const targetId = req.params.id;
      if (targetId === req.authUser?.sub) {
        res.status(400).json({ success: false, message: 'ไม่สามารถลบบัญชีของตนเองได้' });
        return;
      }

      const store = bridge.readStore();
      const existing = store.staff.find((s) => s.id === targetId);
      if (!existing) {
        res.status(404).json({ success: false, message: 'ไม่พบข้อมูลบุคลากร' });
        return;
      }

      if (
        mapUserRoleToRbac(existing.role, existing.rbacRole) === 'SUPER_ADMIN' &&
        req.authUser?.role !== 'SUPER_ADMIN'
      ) {
        res.status(403).json({ success: false, message: 'ไม่มีสิทธิ์เข้าถึงข้อมูล' });
        return;
      }

      const nowIso = new Date().toISOString();
      const softDeleted: StaffMember = {
        ...existing,
        status: 'Inactive',
        rbacStatus: 'DELETED',
        deletedAt: nowIso,
        workHistory: [
          {
            id: `wh_del_${Date.now()}`,
            date: nowIso.slice(0, 10),
            action: 'STATUS_CHANGE',
            title: 'ลบข้อมูลพนักงานแบบ Soft Delete',
            department: existing.department,
            position: existing.position,
            detail: 'เปลี่ยนสถานะเป็น DELETED และเก็บรักษาประวัติทั้งหมด',
            actorName: req.authUser?.fullName || 'System Admin',
          },
          ...(existing.workHistory || []),
        ],
        updatedAt: nowIso,
      };

      const ipAddress = getClientIp(req);
      const device = parseDeviceLabel(req);
      await bridge.withStoreLock((cur) => {
        const nextSessions = { ...(cur.onlineSessions || {}) };
        delete nextSessions[targetId];
        const nextStaff = cur.staff.map((s) => (s.id === targetId ? softDeleted : s));
        const withLog = appendAuditLog(
          { ...cur, staff: nextStaff, onlineSessions: nextSessions },
          {
            userId: req.authUser?.sub || 'system',
            actorName: req.authUser?.fullName || 'System',
            action: 'DELETE_EMPLOYEE',
            module: 'employee',
            description: `ลบพนักงาน (Soft Delete): ${existing.fullName} (${existing.employeeCode})`,
            ipAddress,
            device,
          }
        );
        return { next: withLog, result: null };
      });

      res.json({ success: true, message: 'ลบบุคลากรแบบ Soft Delete เรียบร้อยแล้ว' });
    }
  );

  // Restore Soft-Deleted Employee (Strictly SUPER_ADMIN / ADMIN only)
  router.post(
    '/employees/:id/restore',
    authorize(['SUPER_ADMIN', 'ADMIN'], 'employee.restore'),
    async (req: AuthedRequest, res: Response) => {
      const targetId = req.params.id;
      const store = bridge.readStore();
      const existing = store.staff.find((s) => s.id === targetId);
      if (!existing) {
        res.status(404).json({ success: false, message: 'ไม่พบข้อมูลบุคลากร' });
        return;
      }

      const nowIso = new Date().toISOString();
      const restoredEmp: StaffMember = {
        ...existing,
        status: 'Active',
        rbacStatus: 'ACTIVE',
        deletedAt: undefined,
        workHistory: [
          {
            id: `wh_res_${Date.now()}`,
            date: nowIso.slice(0, 10),
            action: 'STATUS_CHANGE',
            title: 'กู้คืนข้อมูลพนักงานกลับสู่สถานะ ACTIVE',
            department: existing.department,
            position: existing.position,
            detail: 'กู้คืนบัญชีจากรายการ Soft Delete',
            actorName: req.authUser?.fullName || 'System Admin',
          },
          ...(existing.workHistory || []),
        ],
        updatedAt: nowIso,
      };

      const ipAddress = getClientIp(req);
      const device = parseDeviceLabel(req);
      const updatedStore = await bridge.withStoreLock((cur) => {
        const nextStaff = cur.staff.map((s) => (s.id === targetId ? restoredEmp : s));
        const withLog = appendAuditLog(
          { ...cur, staff: nextStaff },
          {
            userId: req.authUser?.sub || 'system',
            actorName: req.authUser?.fullName || 'System',
            action: 'RESTORE_EMPLOYEE',
            module: 'employee',
            description: `กู้คืนข้อมูลพนักงาน: ${existing.fullName} (${existing.employeeCode}) → ACTIVE`,
            ipAddress,
            device,
          }
        );
        return { next: withLog, result: withLog };
      });

      res.json({
        success: true,
        employee: sanitizeEmployee(restoredEmp, updatedStore.onlineSessions || {}, req.authUser?.role),
      });
    }
  );

  // Reset Password (bcrypt 12 rounds)
  router.post(
    '/employees/:id/reset-password',
    authorize(['SUPER_ADMIN', 'ADMIN'], 'employee.resetpassword'),
    async (req: AuthedRequest, res: Response) => {
      const parsed = resetPasswordSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          success: false,
          message: parsed.error.issues[0]?.message || 'รหัสผ่านใหม่ไม่ถูกต้อง',
        });
        return;
      }

      const targetId = req.params.id;
      const store = bridge.readStore();
      const existing = store.staff.find((s) => s.id === targetId);
      if (!existing) {
        res.status(404).json({ success: false, message: 'ไม่พบข้อมูลบุคลากร' });
        return;
      }

      const passwordHash = await bcrypt.hash(parsed.data.newPassword, BCRYPT_ROUNDS);
      const secrets = readAuthSecrets(bridge.dataDir);
      secrets.passwordHashes[targetId] = passwordHash;
      writeAuthSecrets(bridge.dataDir, secrets);

      const pinHash = crypto.createHash('sha256').update(parsed.data.newPassword.trim()).digest('hex');
      const ipAddress = getClientIp(req);
      const device = parseDeviceLabel(req);

      await bridge.withStoreLock((cur) => {
        const nextStaff = cur.staff.map((s) =>
          s.id === targetId ? { ...s, pinHash, updatedAt: new Date().toISOString() } : s
        );
        const withLog = appendAuditLog(
          { ...cur, staff: nextStaff },
          {
            userId: req.authUser?.sub || 'system',
            actorName: req.authUser?.fullName || 'System',
            action: 'RESET_PASSWORD',
            module: 'employee',
            description: `รีเซ็ตรหัสผ่าน (bcrypt 12 rounds) ให้กับ ${existing.fullName} (${existing.employeeCode})`,
            ipAddress,
            device,
          }
        );
        return { next: withLog, result: null };
      });

      res.json({ success: true, message: 'รีเซ็ตรหัสผ่านเรียบร้อยแล้ว' });
    }
  );

  // --- Roles & Permissions API ---
  router.get(
    '/roles',
    authorize(['SUPER_ADMIN', 'ADMIN', 'HR', 'MANAGER', 'SUPERVISOR', 'OFFICER', 'EMPLOYEE', 'GUEST']),
    (_req: Request, res: Response) => {
      const store = bridge.readStore();
      res.json({ success: true, roles: store.roles || RBAC_ROLES });
    }
  );

  router.post(
    '/roles',
    authorize(['SUPER_ADMIN', 'ADMIN'], 'system.setting'),
    async (req: AuthedRequest, res: Response) => {
      const parsed = roleUpsertSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          success: false,
          message: parsed.error.issues[0]?.message || 'ข้อมูลบทบาทไม่ถูกต้อง',
        });
        return;
      }

      const data = parsed.data;
      if (data.code === 'SUPER_ADMIN' && req.authUser?.role !== 'SUPER_ADMIN') {
        res.status(403).json({ success: false, message: 'ไม่มีสิทธิ์เข้าถึงข้อมูล' });
        return;
      }

      const nowIso = new Date().toISOString();
      const ipAddress = getClientIp(req);
      const device = parseDeviceLabel(req);

      const updatedRoles = await bridge.withStoreLock((cur) => {
        const currentRoles = [...(cur.roles || RBAC_ROLES)];
        const idx = currentRoles.findIndex((r) => r.code === data.code);
        const nextRole: RoleDefinition = {
          id: idx >= 0 ? currentRoles[idx].id : `role_${data.code.toLowerCase()}`,
          code: data.code,
          name: data.name,
          description: data.description || '',
          permissions: data.permissions,
          createdAt: idx >= 0 ? currentRoles[idx].createdAt : nowIso,
          updatedAt: nowIso,
        };
        if (idx >= 0) {
          currentRoles[idx] = nextRole;
        } else {
          currentRoles.push(nextRole);
        }

        const withLog = appendAuditLog(
          { ...cur, roles: currentRoles },
          {
            userId: req.authUser?.sub || 'system',
            actorName: req.authUser?.fullName || 'System',
            action: 'UPDATE_ROLE_PERMISSIONS',
            module: 'rbac',
            description: `ปรับปรุงสิทธิ์บทบาท ${data.code} (${data.permissions.length} สิทธิ์)`,
            ipAddress,
            device,
          }
        );
        return { next: withLog, result: currentRoles };
      });

      res.json({ success: true, roles: updatedRoles });
    }
  );

  router.get(
    '/permissions',
    authorize(['SUPER_ADMIN', 'ADMIN', 'HR', 'MANAGER', 'SUPERVISOR', 'OFFICER', 'EMPLOYEE', 'GUEST']),
    (_req: Request, res: Response) => {
      const store = bridge.readStore();
      res.json({ success: true, permissions: store.permissions || RBAC_PERMISSIONS });
    }
  );

  router.post(
    '/permissions',
    authorize(['SUPER_ADMIN', 'ADMIN'], 'system.setting'),
    async (req: AuthedRequest, res: Response) => {
      const parsed = permissionCreateSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          success: false,
          message: parsed.error.issues[0]?.message || 'ข้อมูลสิทธิ์ไม่ถูกต้อง',
        });
        return;
      }

      const data = parsed.data;
      const ipAddress = getClientIp(req);
      const device = parseDeviceLabel(req);

      const updatedPerms = await bridge.withStoreLock((cur) => {
        const currentPerms = [...(cur.permissions || RBAC_PERMISSIONS)];
        const idx = currentPerms.findIndex((p) => p.code === data.code);
        const nextPerm: PermissionDefinition = {
          id: idx >= 0 ? currentPerms[idx].id : `perm_${Date.now()}`,
          code: data.code,
          module: data.module,
          name: data.name,
          description: data.description || '',
        };
        if (idx >= 0) currentPerms[idx] = nextPerm;
        else currentPerms.push(nextPerm);

        const withLog = appendAuditLog(
          { ...cur, permissions: currentPerms },
          {
            userId: req.authUser?.sub || 'system',
            actorName: req.authUser?.fullName || 'System',
            action: 'UPSERT_PERMISSION',
            module: 'rbac',
            description: `อัปเดตสิทธิ์ ${data.code} (${data.name})`,
            ipAddress,
            device,
          }
        );
        return { next: withLog, result: currentPerms };
      });

      res.json({ success: true, permissions: updatedPerms });
    }
  );

  // --- Departments API ---
  router.get(
    '/departments',
    authorize(['SUPER_ADMIN', 'ADMIN', 'HR', 'MANAGER', 'SUPERVISOR', 'OFFICER', 'EMPLOYEE', 'GUEST']),
    (_req: Request, res: Response) => {
      const store = bridge.readStore();
      res.json({ success: true, departments: store.departments || DEFAULT_DEPARTMENTS });
    }
  );

  router.post(
    '/departments',
    authorize(['SUPER_ADMIN', 'ADMIN'], 'system.setting'),
    async (req: AuthedRequest, res: Response) => {
      const code = String(req.body?.code || '').trim().toUpperCase().slice(0, 24);
      const name = String(req.body?.name || '').trim().slice(0, 150);
      const headName = String(req.body?.headName || '').trim().slice(0, 150);
      const description = String(req.body?.description || '').trim().slice(0, 255);

      if (!code || !name) {
        res.status(400).json({ success: false, message: 'กรุณาระบุรหัสและชื่อหน่วยงาน' });
        return;
      }

      const ipAddress = getClientIp(req);
      const device = parseDeviceLabel(req);
      const nextDepts = await bridge.withStoreLock((cur) => {
        const list = [...(cur.departments || DEFAULT_DEPARTMENTS)];
        const existingIdx = list.findIndex((d) => d.code === code || d.id === req.body?.id);
        const dept: DepartmentUnit = {
          id: existingIdx >= 0 ? list[existingIdx].id : `dept_${Date.now()}`,
          code,
          name,
          headName: headName || undefined,
          description: description || undefined,
          createdAt: existingIdx >= 0 ? list[existingIdx].createdAt : new Date().toISOString(),
        };
        if (existingIdx >= 0) list[existingIdx] = dept;
        else list.push(dept);

        const withLog = appendAuditLog(
          { ...cur, departments: list },
          {
            userId: req.authUser?.sub || 'system',
            actorName: req.authUser?.fullName || 'System',
            action: 'UPSERT_DEPARTMENT',
            module: 'department',
            description: `บันทึกหน่วยงาน ${code}: ${name}`,
            ipAddress,
            device,
          }
        );
        return { next: withLog, result: list };
      });

      res.json({ success: true, departments: nextDepts });
    }
  );

  // --- Leave Types & Annual Holidays API ---
  router.get(
    '/leave-types',
    authorize(['SUPER_ADMIN', 'ADMIN', 'HR', 'MANAGER', 'SUPERVISOR', 'OFFICER', 'EMPLOYEE', 'GUEST']),
    (_req: Request, res: Response) => {
      const store = bridge.readStore();
      res.json({
        success: true,
        leaveTypes: store.leaveTypes?.length ? store.leaveTypes : DEFAULT_LEAVE_TYPES,
      });
    }
  );

  router.post(
    '/leave-types',
    authorize(['SUPER_ADMIN', 'ADMIN', 'HR'], 'leave.manage'),
    async (req: AuthedRequest, res: Response) => {
      const code = String(req.body?.code || '').trim().toUpperCase().slice(0, 32);
      const name = String(req.body?.name || '').trim().slice(0, 120);
      const defaultDaysPerYear = Math.max(0, Math.min(365, Number(req.body?.defaultDaysPerYear ?? 0)));
      const minTenureMonths = Math.max(0, Math.min(120, Number(req.body?.minTenureMonths ?? 0)));
      const requiresMedicalCert = Boolean(req.body?.requiresMedicalCert);
      const isActive = req.body?.isActive !== false;
      const description = String(req.body?.description || '').trim().slice(0, 255);

      if (!code || !name) {
        res.status(400).json({ success: false, message: 'กรุณาระบุรหัสและชื่อประเภทการลา' });
        return;
      }

      const ipAddress = getClientIp(req);
      const device = parseDeviceLabel(req);
      const nextLeaveTypes = await bridge.withStoreLock((cur) => {
        const list = [...(cur.leaveTypes?.length ? cur.leaveTypes : DEFAULT_LEAVE_TYPES)];
        const idx = list.findIndex((lt) => lt.id === req.body?.id || lt.code === code);
        const policy: LeaveTypePolicy = {
          id: idx >= 0 ? list[idx].id : `lt_${Date.now()}`,
          code,
          name,
          defaultDaysPerYear,
          minTenureMonths,
          requiresMedicalCert,
          description: description || undefined,
          isActive,
        };
        if (idx >= 0) list[idx] = policy;
        else list.push(policy);

        const withLog = appendAuditLog(
          { ...cur, leaveTypes: list },
          {
            userId: req.authUser?.sub || 'system',
            actorName: req.authUser?.fullName || 'System',
            action: 'UPSERT_LEAVE_TYPE',
            module: 'leave',
            description: `อัปเดตสิทธิ์การลา ${name} (${defaultDaysPerYear} วัน/ปี, อายุงานขั้นต่ำ ${minTenureMonths} เดือน)`,
            ipAddress,
            device,
          }
        );
        return { next: withLog, result: list };
      });

      res.json({ success: true, leaveTypes: nextLeaveTypes });
    }
  );

  router.get(
    '/annual-holidays',
    authorize(['SUPER_ADMIN', 'ADMIN', 'HR', 'MANAGER', 'SUPERVISOR', 'OFFICER', 'EMPLOYEE', 'GUEST']),
    (_req: Request, res: Response) => {
      const store = bridge.readStore();
      res.json({
        success: true,
        annualHolidays: store.annualHolidays?.length
          ? store.annualHolidays
          : DEFAULT_ANNUAL_HOLIDAYS,
      });
    }
  );

  router.post(
    '/annual-holidays',
    authorize(['SUPER_ADMIN', 'ADMIN', 'HR'], 'holiday.manage'),
    async (req: AuthedRequest, res: Response) => {
      const date = String(req.body?.date || '').trim();
      const name = String(req.body?.name || '').trim().slice(0, 150);
      const categoryRaw = String(req.body?.category || 'public');
      const category =
        categoryRaw === 'foundation' || categoryRaw === 'special' ? categoryRaw : 'public';
      const description = String(req.body?.description || '').trim().slice(0, 255);

      if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !name) {
        res.status(400).json({ success: false, message: 'กรุณาระบุวันที่ (YYYY-MM-DD) และชื่อวันหยุด' });
        return;
      }

      const ipAddress = getClientIp(req);
      const device = parseDeviceLabel(req);
      const nextHolidays = await bridge.withStoreLock((cur) => {
        const list = [...(cur.annualHolidays || DEFAULT_ANNUAL_HOLIDAYS)];
        const idx = list.findIndex((h) => h.id === req.body?.id || h.date === date);
        const holiday: AnnualHoliday = {
          id: idx >= 0 ? list[idx].id : `hol_${Date.now()}`,
          date,
          name,
          category,
          description: description || undefined,
          createdAt: idx >= 0 ? list[idx].createdAt : new Date().toISOString(),
        };
        if (idx >= 0) list[idx] = holiday;
        else list.push(holiday);
        list.sort((a, b) => a.date.localeCompare(b.date));

        const withLog = appendAuditLog(
          { ...cur, annualHolidays: list },
          {
            userId: req.authUser?.sub || 'system',
            actorName: req.authUser?.fullName || 'System',
            action: 'UPSERT_ANNUAL_HOLIDAY',
            module: 'leave',
            description: `บันทึกวันหยุดประจำปี ${date}: ${name}`,
            ipAddress,
            device,
          }
        );
        return { next: withLog, result: list };
      });

      res.json({ success: true, annualHolidays: nextHolidays });
    }
  );

  router.delete(
    '/annual-holidays/:id',
    authorize(['SUPER_ADMIN', 'ADMIN', 'HR'], 'holiday.manage'),
    async (req: AuthedRequest, res: Response) => {
      const targetId = req.params.id;
      const ipAddress = getClientIp(req);
      const device = parseDeviceLabel(req);

      const nextHolidays = await bridge.withStoreLock((cur) => {
        const list = (cur.annualHolidays || []).filter((h) => h.id !== targetId);
        const removed = (cur.annualHolidays || []).find((h) => h.id === targetId);
        const withLog = appendAuditLog(
          { ...cur, annualHolidays: list },
          {
            userId: req.authUser?.sub || 'system',
            actorName: req.authUser?.fullName || 'System',
            action: 'DELETE_ANNUAL_HOLIDAY',
            module: 'leave',
            description: `ลบวันหยุดประจำปี: ${removed?.name || targetId}`,
            ipAddress,
            device,
          }
        );
        return { next: withLog, result: list };
      });

      res.json({ success: true, annualHolidays: nextHolidays });
    }
  );

  // --- Audit Logs API (Strictly SUPER_ADMIN / ADMIN only) ---
  router.get(
    '/audit-logs',
    authorize(['SUPER_ADMIN', 'ADMIN'], 'audit.view'),
    (req: Request, res: Response) => {
      const store = bridge.readStore();
      const search = String(req.query.search || '').trim().toLowerCase();
      const moduleFilter = String(req.query.module || '').trim().toLowerCase();

      const logs = (store.auditLogs || []).filter((log) => {
        if (moduleFilter && moduleFilter !== 'all' && log.module.toLowerCase() !== moduleFilter) {
          return false;
        }
        if (!search) return true;
        return (
          log.actorName.toLowerCase().includes(search) ||
          log.action.toLowerCase().includes(search) ||
          log.description.toLowerCase().includes(search) ||
          log.ipAddress.toLowerCase().includes(search) ||
          (log.device || '').toLowerCase().includes(search)
        );
      });

      res.json({ success: true, logs });
    }
  );

  return router;
}
