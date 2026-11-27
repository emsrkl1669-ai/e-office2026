import React from 'react';
import { ArrowRightLeft, Edit3, Eye, KeyRound, RotateCcw, Shield, Trash2 } from 'lucide-react';
import { mapStatusToRbac, mapUserRoleToRbac } from '../lib/rbac';
import { EmployeeStatus, RbacRoleCode, StaffMember } from '../types/eoffice';

interface EmployeeDataTableProps {
  employees: StaffMember[];
  currentUserId?: string;
  canUpdate: boolean;
  canTransfer: boolean;
  canChangeRole: boolean;
  canResetPassword: boolean;
  canDelete: boolean;
  canRestore: boolean;
  onView: (employee: StaffMember) => void;
  onEdit: (employee: StaffMember) => void;
  onTransfer: (employee: StaffMember) => void;
  onChangeRole: (employee: StaffMember) => void;
  onResetPassword: (employee: StaffMember) => void;
  onSoftDelete: (employee: StaffMember) => void;
  onRestore: (employee: StaffMember) => void;
}

export const STATUS_BADGE: Record<EmployeeStatus, { label: string; cls: string }> = {
  ACTIVE: { label: 'ACTIVE (ปฏิบัติงาน)', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  INACTIVE: { label: 'INACTIVE (ปิดใช้งาน)', cls: 'bg-slate-100 text-slate-700 border-slate-300' },
  SUSPENDED: { label: 'SUSPENDED (ระงับสิทธิ์)', cls: 'bg-amber-50 text-amber-800 border-amber-200' },
  RESIGNED: { label: 'RESIGNED (ลาออก)', cls: 'bg-orange-50 text-orange-800 border-orange-200' },
  RETIRED: { label: 'RETIRED (เกษียณ)', cls: 'bg-sky-50 text-sky-800 border-sky-200' },
  DELETED: { label: 'DELETED (ถูกลบ)', cls: 'bg-red-50 text-red-700 border-red-200' },
};

export const ROLE_BADGE: Record<RbacRoleCode, string> = {
  SUPER_ADMIN: 'bg-purple-50 text-purple-900 border-purple-200',
  ADMIN: 'bg-blue-50 text-blue-900 border-blue-200',
  HR: 'bg-pink-50 text-pink-800 border-pink-200',
  MANAGER: 'bg-indigo-50 text-indigo-800 border-indigo-200',
  SUPERVISOR: 'bg-cyan-50 text-cyan-800 border-cyan-200',
  OFFICER: 'bg-teal-50 text-teal-800 border-teal-200',
  EMPLOYEE: 'bg-slate-100 text-slate-700 border-slate-200',
  GUEST: 'bg-stone-100 text-stone-600 border-stone-200',
};

export const EmployeeDataTable: React.FC<EmployeeDataTableProps> = ({
  employees,
  currentUserId,
  canUpdate,
  canTransfer,
  canChangeRole,
  canResetPassword,
  canDelete,
  canRestore,
  onView,
  onEdit,
  onTransfer,
  onChangeRole,
  onResetPassword,
  onSoftDelete,
  onRestore,
}) => {
  return (
    <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
              <th className="py-3 px-4 whitespace-nowrap">รหัส</th>
              <th className="py-3 px-4">ชื่อ - สกุล</th>
              <th className="py-3 px-4">ตำแหน่ง / หัวหน้างาน</th>
              <th className="py-3 px-4">หน่วยงาน</th>
              <th className="py-3 px-4 whitespace-nowrap">สถานะ</th>
              <th className="py-3 px-4 whitespace-nowrap">สิทธิ์</th>
              <th className="py-3 px-4 text-right whitespace-nowrap">จัดการ</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-sm">
            {employees.length === 0 ? (
              <tr>
                <td colSpan={7} className="py-10 text-center text-slate-500">
                  ไม่พบข้อมูลบุคลากรที่ตรงกับเงื่อนไขการค้นหา
                </td>
              </tr>
            ) : (
              employees.map((emp) => {
                const rbacRole = mapUserRoleToRbac(emp.role, emp.rbacRole);
                const rbacStatus = mapStatusToRbac(emp.status, emp.rbacStatus);
                const statusInfo = STATUS_BADGE[rbacStatus] || STATUS_BADGE.ACTIVE;
                const roleBadge = ROLE_BADGE[rbacRole] || ROLE_BADGE.EMPLOYEE;
                const isDeleted = rbacStatus === 'DELETED';
                const initials = (emp.firstName || emp.fullName || '?').slice(0, 2);

                return (
                  <tr
                    key={emp.id}
                    className={`hover:bg-slate-50/80 transition-colors ${isDeleted ? 'opacity-70 bg-red-50/20' : ''}`}
                  >
                    <td className="py-3 px-4 font-mono text-xs font-semibold text-blue-900 whitespace-nowrap">
                      {emp.employeeCode}
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-3">
                        <div className="relative shrink-0">
                          {emp.profileImage ? (
                            <img
                              src={emp.profileImage}
                              alt={emp.fullName}
                              className="w-9 h-9 rounded-full object-cover border border-slate-200"
                            />
                          ) : (
                            <div className="w-9 h-9 rounded-full bg-slate-200 text-slate-700 text-xs font-semibold flex items-center justify-center">
                              {initials}
                            </div>
                          )}
                          {emp.isOnline && !isDeleted && (
                            <span
                              title="กำลังออนไลน์"
                              className="absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full bg-emerald-500 border-2 border-white"
                            />
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="font-medium text-slate-900 truncate">{emp.fullName}</div>
                          <div className="text-xs text-slate-500 truncate">
                            {emp.username ? `@${emp.username} · ` : ''}
                            {emp.email}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-800">
                      <div>{emp.position}</div>
                      {emp.supervisorName && (
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          หัวหน้า: {emp.supervisorName}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600">{emp.department}</td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 text-[11px] font-semibold rounded border ${statusInfo.cls}`}
                      >
                        {statusInfo.label}
                      </span>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 text-[11px] font-semibold rounded border ${roleBadge}`}
                      >
                        {rbacRole}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-0.5">
                        <button
                          type="button"
                          onClick={() => onView(emp)}
                          className="p-1.5 text-slate-600 hover:text-blue-900 hover:bg-slate-100 rounded-lg"
                          title="ดูรายละเอียด & ประวัติพนักงาน"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        {canUpdate && !isDeleted && (
                          <button
                            type="button"
                            onClick={() => onEdit(emp)}
                            className="p-1.5 text-slate-600 hover:text-blue-900 hover:bg-slate-100 rounded-lg"
                            title="แก้ไขข้อมูลพนักงาน"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                        )}
                        {canTransfer && !isDeleted && (
                          <button
                            type="button"
                            onClick={() => onTransfer(emp)}
                            className="p-1.5 text-slate-600 hover:text-indigo-800 hover:bg-indigo-50 rounded-lg"
                            title="ย้ายหน่วยงาน / กำหนดหัวหน้างาน"
                          >
                            <ArrowRightLeft className="w-4 h-4" />
                          </button>
                        )}
                        {canChangeRole && !isDeleted && (
                          <button
                            type="button"
                            onClick={() => onChangeRole(emp)}
                            className="p-1.5 text-slate-600 hover:text-purple-800 hover:bg-purple-50 rounded-lg"
                            title="เปลี่ยนสิทธิ์การใช้งาน (Role)"
                          >
                            <Shield className="w-4 h-4" />
                          </button>
                        )}
                        {canResetPassword && !isDeleted && (
                          <button
                            type="button"
                            onClick={() => onResetPassword(emp)}
                            className="p-1.5 text-slate-600 hover:text-amber-700 hover:bg-amber-50 rounded-lg"
                            title="รีเซ็ตรหัสผ่าน"
                          >
                            <KeyRound className="w-4 h-4" />
                          </button>
                        )}
                        {canDelete && !isDeleted && emp.id !== currentUserId && (
                          <button
                            type="button"
                            onClick={() => onSoftDelete(emp)}
                            className="p-1.5 text-slate-500 hover:text-red-700 hover:bg-red-50 rounded-lg"
                            title="ลบพนักงาน (Soft Delete)"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                        {canRestore && isDeleted && (
                          <button
                            type="button"
                            onClick={() => onRestore(emp)}
                            className="p-1.5 text-emerald-700 hover:bg-emerald-50 rounded-lg"
                            title="กู้คืนข้อมูลพนักงาน (Restore)"
                          >
                            <RotateCcw className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
