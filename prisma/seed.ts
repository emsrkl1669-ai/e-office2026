import bcrypt from 'bcryptjs';
import { DEFAULT_ROLE_PERMISSIONS, RBAC_PERMISSIONS, RBAC_ROLES } from '../src/lib/rbac';

/**
 * Prisma Seed Utility for e-Office 2026 (MySQL)
 * Usage: npx tsx prisma/seed.ts
 */
export async function buildSeedPayload() {
  const initialPassword = process.env.SUPERADMIN_INITIAL_PASSWORD || 'Admin@2026';
  const passwordHash = await bcrypt.hash(initialPassword, 12);

  return {
    roles: RBAC_ROLES,
    permissions: RBAC_PERMISSIONS,
    rolePermissions: DEFAULT_ROLE_PERMISSIONS,
    superAdmin: {
      id: 'staff_01',
      employeeCode: 'ADM0001',
      citizenId: '1100000000001',
      prefix: 'นาย',
      firstName: 'กริชพิพัฒน์',
      lastName: 'สลับทอง',
      gender: 'ชาย',
      birthDate: '1990-01-01',
      hireDate: '2024-01-01',
      position: 'System Administrator',
      department: 'ฝ่ายบริหารและอำนวยการ',
      phone: '02-000-1669',
      email: 'emsrkl1669@gmail.com',
      username: 'krisphipat.admin',
      passwordHash,
      status: 'ACTIVE' as const,
      roleCode: 'SUPER_ADMIN' as const,
    },
  };
}
