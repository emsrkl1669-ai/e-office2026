import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRightLeft,
  Calendar,
  Check,
  Copy,
  History,
  KeyRound,
  Lock,
  Mail,
  Shield,
  ShieldCheck,
  Upload,
  User,
  X,
} from 'lucide-react';
import { mapStatusToRbac, mapUserRoleToRbac, RBAC_PERMISSIONS } from '../lib/rbac';
import {
  calculateAgeFromBirthDate,
  changeEmployeeRoleSchema,
  createEmployeeSchema,
  resetPasswordSchema,
  transferEmployeeSchema,
  updateEmployeeSchema,
} from '../lib/validation';
import {
  AuditLogEntry,
  DepartmentUnit,
  EmployeeStatus,
  LeaveRequest,
  RbacRoleCode,
  RoleDefinition,
  StaffMember,
} from '../types/eoffice';
import { calculateTenure, formatThaiDate, formatThaiDateTime } from '../utils/leaveCalculator';

const PREFIXES = ['นาย', 'นาง', 'นางสาว', 'ว่าที่ ร.ต.', 'ดร.', 'นพ.', 'พญ.'];
const ASSIGNABLE_ROLES: RbacRoleCode[] = [
  'SUPER_ADMIN',
  'ADMIN',
  'HR',
  'MANAGER',
  'SUPERVISOR',
  'OFFICER',
  'EMPLOYEE',
  'GUEST',
];

export interface EmployeeFormValues {
  employeeCode: string;
  citizenId: string;
  prefix: string;
  firstName: string;
  lastName: string;
  gender: string;
  birthDate: string;
  hireDate: string;
  position: string;
  department: string;
  phone: string;
  email: string;
  address: string;
  emergencyContact: string;
  username: string;
  password: string;
  profileImage?: string;
  role: RbacRoleCode;
  status: EmployeeStatus;
  supervisorId?: string;
  approverId?: string;
  salary?: number;
  annualLeaveQuota?: number;
  personalLeaveQuota?: number;
  sendWelcomeEmail?: boolean;
}

interface EmployeeModalFormProps {
  open: boolean;
  editingEmployee: StaffMember | null;
  allEmployees: StaffMember[];
  departments: DepartmentUnit[];
  currentActorRole: RbacRoleCode;
  needsUnlock?: boolean;
  currentUserLabel?: string;
  onUnlockWithPassword?: (password: string) => Promise<{ ok: boolean; error?: string }>;
  onClose: () => void;
  onSubmit: (values: EmployeeFormValues) => Promise<{ ok: boolean; error?: string }>;
}

function splitFullName(emp: StaffMember): { prefix: string; firstName: string; lastName: string } {
  if (emp.prefix && emp.firstName && emp.lastName) {
    return { prefix: emp.prefix, firstName: emp.firstName, lastName: emp.lastName };
  }
  const raw = emp.fullName.trim();
  const matchedPrefix = PREFIXES.find((p) => raw.startsWith(p));
  const rest = matchedPrefix ? raw.slice(matchedPrefix.length).trim() : raw;
  const parts = rest.split(/\s+/);
  return {
    prefix: matchedPrefix || 'นาย',
    firstName: parts[0] || rest,
    lastName: parts.slice(1).join(' ') || '-',
  };
}

export const EmployeeModalForm: React.FC<EmployeeModalFormProps> = ({
  open,
  editingEmployee,
  allEmployees,
  departments,
  currentActorRole,
  needsUnlock = false,
  currentUserLabel,
  onUnlockWithPassword,
  onClose,
  onSubmit,
}) => {
  const isStrictAdmin = currentActorRole === 'SUPER_ADMIN' || currentActorRole === 'ADMIN';

  const [employeeCode, setEmployeeCode] = useState('');
  const [citizenId, setCitizenId] = useState('');
  const [prefix, setPrefix] = useState('นาย');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [gender, setGender] = useState('ชาย');
  const [birthDate, setBirthDate] = useState('1995-01-01');
  const [hireDate, setHireDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [position, setPosition] = useState('');
  const [department, setDepartment] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [address, setAddress] = useState('');
  const [emergencyContact, setEmergencyContact] = useState('');
  const [supervisorId, setSupervisorId] = useState('');
  const [approverId, setApproverId] = useState('');
  const [salaryStr, setSalaryStr] = useState('');
  const [annualLeaveQuota, setAnnualLeaveQuota] = useState(10);
  const [personalLeaveQuota, setPersonalLeaveQuota] = useState(3);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [profileImage, setProfileImage] = useState('');
  const [role, setRole] = useState<RbacRoleCode>('EMPLOYEE');
  const [status, setStatus] = useState<EmployeeStatus>('ACTIVE');
  const [sendWelcomeEmail, setSendWelcomeEmail] = useState(true);
  const [unlockPassword, setUnlockPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError('');
    setUnlockPassword('');
    if (editingEmployee) {
      const split = splitFullName(editingEmployee);
      setEmployeeCode(editingEmployee.employeeCode);
      setCitizenId(editingEmployee.citizenId || '1100000000000');
      setPrefix(split.prefix);
      setFirstName(split.firstName);
      setLastName(split.lastName);
      setGender(editingEmployee.gender || (split.prefix === 'นาย' ? 'ชาย' : 'หญิง'));
      setBirthDate(editingEmployee.birthDate || '1995-01-01');
      setHireDate(editingEmployee.hireDate || editingEmployee.startDate || new Date().toISOString().slice(0, 10));
      setPosition(editingEmployee.position);
      setDepartment(editingEmployee.department);
      setPhone(editingEmployee.phone);
      setEmail(editingEmployee.email);
      setAddress(editingEmployee.address || '');
      setEmergencyContact(editingEmployee.emergencyContact || '');
      setSupervisorId(editingEmployee.supervisorId || '');
      setApproverId(editingEmployee.approverId || '');
      setSalaryStr(editingEmployee.salary !== undefined ? String(editingEmployee.salary) : '');
      setAnnualLeaveQuota(editingEmployee.annualLeaveQuota ?? 10);
      setPersonalLeaveQuota(editingEmployee.personalLeaveQuota ?? 3);
      setUsername(editingEmployee.username || editingEmployee.employeeCode.toLowerCase());
      setPassword('');
      setProfileImage(editingEmployee.profileImage || '');
      setRole(mapUserRoleToRbac(editingEmployee.role, editingEmployee.rbacRole));
      setStatus(mapStatusToRbac(editingEmployee.status, editingEmployee.rbacStatus));
      setSendWelcomeEmail(false);
    } else {
      setEmployeeCode('');
      setCitizenId('');
      setPrefix('นาย');
      setFirstName('');
      setLastName('');
      setGender('ชาย');
      setBirthDate('1996-01-01');
      setHireDate(new Date().toISOString().slice(0, 10));
      setPosition('');
      setDepartment(departments[0]?.name || 'สำนักงานมูลนิธิร่วมกุศลสมุทรปราการ');
      setPhone('');
      setEmail('');
      setAddress('');
      setEmergencyContact('');
      setSupervisorId('');
      setApproverId('');
      setSalaryStr('');
      setAnnualLeaveQuota(10);
      setPersonalLeaveQuota(3);
      setUsername('');
      setPassword('');
      setProfileImage('');
      setRole('EMPLOYEE');
      setStatus('ACTIVE');
      setSendWelcomeEmail(true);
    }
  }, [open, editingEmployee, departments]);

  if (!open) return null;

  const computedAge = calculateAgeFromBirthDate(birthDate);

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!/^image\/(jpeg|png|webp)$/.test(file.type)) {
      setError('รูปโปรไฟล์รองรับเฉพาะไฟล์ JPG, PNG หรือ WebP');
      return;
    }
    if (file.size > 300 * 1024) {
      setError('ขนาดรูปโปรไฟล์ต้องไม่เกิน 300 KB');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setProfileImage(reader.result);
        setError('');
      }
    };
    reader.readAsDataURL(file);
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const salaryNum =
      isStrictAdmin && salaryStr.trim() !== '' && !Number.isNaN(Number(salaryStr))
        ? Number(salaryStr)
        : undefined;

    const payload: EmployeeFormValues = {
      employeeCode: employeeCode.trim(),
      citizenId: citizenId.trim(),
      prefix: prefix.trim(),
      firstName: firstName.trim(),
      lastName: lastName.trim(),
      gender,
      birthDate,
      hireDate,
      position: position.trim(),
      department: department.trim(),
      phone: phone.trim(),
      email: email.trim(),
      address: address.trim(),
      emergencyContact: emergencyContact.trim(),
      supervisorId: supervisorId || '',
      approverId: approverId || '',
      salary: salaryNum,
      annualLeaveQuota: Number(annualLeaveQuota) || 0,
      personalLeaveQuota: Number(personalLeaveQuota) || 0,
      username: username.trim(),
      password,
      profileImage: profileImage || undefined,
      role,
      status,
      sendWelcomeEmail,
    };

    const schema = editingEmployee ? updateEmployeeSchema : createEmployeeSchema;
    const parsed = schema.safeParse(payload);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message || 'กรุณาตรวจสอบข้อมูลให้ถูกต้อง');
      return;
    }

    setSubmitting(true);
    if (needsUnlock && onUnlockWithPassword) {
      if (!unlockPassword.trim()) {
        setSubmitting(false);
        setError('กรุณากรอกรหัสผ่าน หรือ PIN ผู้ดูแลระบบเพื่อยืนยันการบันทึกลงฐานข้อมูล');
        return;
      }
      const unlockRes = await onUnlockWithPassword(unlockPassword);
      if (!unlockRes.ok) {
        setSubmitting(false);
        setError(unlockRes.error || 'รหัสผ่านหรือ PIN ผู้ดูแลระบบไม่ถูกต้อง');
        return;
      }
    }

    const res = await onSubmit(payload);
    setSubmitting(false);
    if (!res.ok) {
      setError(res.error || 'ไม่สามารถบันทึกข้อมูลได้');
      return;
    }
    onClose();
  };

  const deptNames = Array.from(
    new Set([
      ...departments.map((d) => d.name),
      ...(department && !departments.some((d) => d.name === department) ? [department] : []),
    ])
  );

  const activeCandidates = allEmployees.filter(
    (s) =>
      s.id !== editingEmployee?.id &&
      mapStatusToRbac(s.status, s.rbacStatus) === 'ACTIVE'
  );

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-3xl max-h-[92vh] overflow-y-auto">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between sticky top-0 bg-white z-10">
          <div>
            <h3 className="font-display text-base font-semibold text-slate-900">
              {editingEmployee ? 'แก้ไขข้อมูลพนักงาน' : 'เพิ่มพนักงานใหม่ (Auto Onboarding)'}
            </h3>
            <p className="text-xs text-slate-500">
              ตรวจสอบอายุผู้สมัคร (&gt;18 ปี), เลขบัตร ปชช. 13 หลัก, เบอร์โทรไทย และเข้ารหัสรหัสผ่านด้วย bcrypt 12 rounds
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleFormSubmit} className="p-5 space-y-4">
          {/* Avatar */}
          <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4 p-3.5 bg-slate-50 border border-slate-200 rounded-lg">
            {profileImage ? (
              <img
                src={profileImage}
                alt="รูปโปรไฟล์"
                className="w-16 h-16 rounded-full object-cover border border-slate-300 shrink-0"
              />
            ) : (
              <div className="w-16 h-16 rounded-full bg-slate-200 flex items-center justify-center text-slate-500 shrink-0">
                <User className="w-7 h-7" />
              </div>
            )}
            <div className="space-y-1.5 flex-1">
              <div className="text-xs font-medium text-slate-700">รูปโปรไฟล์พนักงาน (ProfileImage)</div>
              <div className="flex items-center gap-2">
                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-100 cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  เลือกรูปภาพ (≤ 300KB)
                  <input type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={handleImageUpload} />
                </label>
                {profileImage && (
                  <button
                    type="button"
                    onClick={() => setProfileImage('')}
                    className="text-xs text-red-700 hover:underline"
                  >
                    ลบรูป
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Code & CitizenID */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                รหัสพนักงาน (EmployeeCode) *
              </label>
              <input
                type="text"
                required
                value={employeeCode}
                onChange={(e) => setEmployeeCode(e.target.value)}
                placeholder="เช่น EMP0025 หรือ ADM0001"
                className="w-full h-10 px-3 text-sm font-mono border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                เลขบัตรประชาชน 13 หลัก (CitizenID) *
              </label>
              <input
                type="text"
                required
                maxLength={13}
                value={citizenId}
                onChange={(e) => setCitizenId(e.target.value.replace(/\D/g, ''))}
                placeholder="ตัวเลข 13 หลัก"
                className="w-full h-10 px-3 text-sm font-mono border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          {/* Name & Gender */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
            <div className="sm:col-span-3">
              <label className="block text-xs font-medium text-slate-700 mb-1">คำนำหน้า *</label>
              <select
                value={prefix}
                onChange={(e) => setPrefix(e.target.value)}
                className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-lg"
              >
                {PREFIXES.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-3">
              <label className="block text-xs font-medium text-slate-700 mb-1">ชื่อ (FirstName) *</label>
              <input
                type="text"
                required
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div className="sm:col-span-4">
              <label className="block text-xs font-medium text-slate-700 mb-1">นามสกุล (LastName) *</label>
              <input
                type="text"
                required
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">เพศ *</label>
              <select
                value={gender}
                onChange={(e) => setGender(e.target.value)}
                className="w-full h-10 px-2.5 text-sm bg-white border border-slate-300 rounded-lg"
              >
                <option value="ชาย">ชาย</option>
                <option value="หญิง">หญิง</option>
                <option value="ไม่ระบุ">ไม่ระบุ</option>
              </select>
            </div>
          </div>

          {/* BirthDate, HireDate, Phone, Email */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                วันเกิด (อายุ {computedAge >= 0 ? `${computedAge} ปี` : '-'}) *
              </label>
              <input
                type="date"
                required
                value={birthDate}
                onChange={(e) => setBirthDate(e.target.value)}
                className="w-full h-10 px-3 text-xs border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">วันที่เริ่มงาน (HireDate) *</label>
              <input
                type="date"
                required
                value={hireDate}
                onChange={(e) => setHireDate(e.target.value)}
                className="w-full h-10 px-3 text-xs border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">เบอร์โทรศัพท์ *</label>
              <input
                type="text"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="08x-xxx-xxxx"
                className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">อีเมล (Email) *</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          {/* Position & Department */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">ตำแหน่ง (Position) *</label>
              <input
                type="text"
                required
                value={position}
                onChange={(e) => setPosition(e.target.value)}
                placeholder="เช่น เจ้าหน้าที่กู้ชีพ / ธุรการ"
                className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">หน่วยงาน (Department) *</label>
              <select
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-lg"
              >
                {deptNames.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Supervisor & Approver */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">หัวหน้างานโดยตรง (Supervisor)</label>
              <select
                value={supervisorId}
                onChange={(e) => setSupervisorId(e.target.value)}
                className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-lg"
              >
                <option value="">-- ยังไม่ระบุ --</option>
                {activeCandidates.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.fullName} ({s.position})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">ผู้อนุมัติเอกสาร (Document Approver)</label>
              <select
                value={approverId}
                onChange={(e) => setApproverId(e.target.value)}
                className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-lg"
              >
                <option value="">-- ใช้เส้นทางมาตรฐาน (ผู้จัดการมูลนิธิฯ) --</option>
                {activeCandidates.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.fullName} ({s.position})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Address & Emergency Contact */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">ที่อยู่ปัจจุบัน (Address)</label>
              <input
                type="text"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="บ้านเลขที่ ถนน ตำบล อำเภอ จังหวัด"
                className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">ผู้ติดต่อฉุกเฉิน (Emergency Contact)</label>
              <input
                type="text"
                value={emergencyContact}
                onChange={(e) => setEmergencyContact(e.target.value)}
                placeholder="ชื่อ-เบอร์โทรผู้ติดต่อฉุกเฉิน"
                className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          {/* Salary (Strict Admin Only) & Leave Quotas */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {isStrictAdmin && (
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  เงินเดือน (บาท) · เฉพาะ Admin
                </label>
                <input
                  type="number"
                  min={0}
                  step="100"
                  value={salaryStr}
                  onChange={(e) => setSalaryStr(e.target.value)}
                  placeholder="ระบุเงินเดือน (ถ้ามี)"
                  className="w-full h-10 px-3 text-sm font-mono border border-slate-300 rounded-lg"
                />
              </div>
            )}
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">โควตาลาพักผ่อน (วัน/ปี)</label>
              <input
                type="number"
                min={0}
                max={60}
                value={annualLeaveQuota}
                onChange={(e) => setAnnualLeaveQuota(Number(e.target.value))}
                className="w-full h-10 px-3 text-sm font-mono border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">โควตาลากิจ (วัน/ปี)</label>
              <input
                type="number"
                min={0}
                max={30}
                value={personalLeaveQuota}
                onChange={(e) => setPersonalLeaveQuota(Number(e.target.value))}
                className="w-full h-10 px-3 text-sm font-mono border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          {/* Username & Password */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {editingEmployee ? 'Username *' : 'Username (เว้นว่างเพื่อให้ระบบสร้างอัตโนมัติ)'}
              </label>
              <input
                type="text"
                required={Boolean(editingEmployee)}
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder={editingEmployee ? 'somchai.k' : 'เว้นว่าง = สร้างอัตโนมัติ'}
                className="w-full h-10 px-3 text-sm font-mono border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {editingEmployee
                  ? 'รหัสผ่านใหม่ (เว้นว่างถ้าไม่เปลี่ยน)'
                  : 'รหัสผ่านชั่วคราว (เว้นว่าง = สุ่มรหัสอัตโนมัติ)'}
              </label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={editingEmployee ? '••••••••' : 'เว้นว่าง = สุ่มรหัสผ่านชั่วคราว'}
                className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          {/* Role & Status */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                บทบาทสิทธิ์ (Role) {!isStrictAdmin && '· แก้ไขได้เฉพาะ Admin'}
              </label>
              <select
                value={role}
                disabled={!isStrictAdmin}
                onChange={(e) => setRole(e.target.value as RbacRoleCode)}
                className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-lg disabled:bg-slate-100"
              >
                {ASSIGNABLE_ROLES.filter(
                  (r) => r !== 'SUPER_ADMIN' || currentActorRole === 'SUPER_ADMIN' || role === 'SUPER_ADMIN'
                ).map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">สถานะ (Status) *</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as EmployeeStatus)}
                className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-lg"
              >
                <option value="ACTIVE">ACTIVE (ปฏิบัติงานปกติ)</option>
                <option value="INACTIVE">INACTIVE (ปิดใช้งานชั่วคราว)</option>
                <option value="SUSPENDED">SUSPENDED (ระงับสิทธิ์ชั่วคราว)</option>
                <option value="RESIGNED">RESIGNED (ลาออก)</option>
                <option value="RETIRED">RETIRED (เกษียณอายุ)</option>
                {editingEmployee && mapStatusToRbac(editingEmployee.status, editingEmployee.rbacStatus) === 'DELETED' && (
                  <option value="DELETED">DELETED (ถูกลบแล้ว)</option>
                )}
              </select>
            </div>
          </div>

          {!editingEmployee && (
            <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer pt-1">
              <input
                type="checkbox"
                checked={sendWelcomeEmail}
                onChange={(e) => setSendWelcomeEmail(e.target.checked)}
                className="rounded border-slate-300"
              />
              <span>สร้างรหัสผ่านชั่วคราวพร้อมแสดงหน้าต่างส่งอีเมลแจ้งข้อมูลเข้าใช้งานหลังบันทึก</span>
            </label>
          )}

          {needsUnlock && onUnlockWithPassword && (
            <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-900">
                <Lock className="w-3.5 h-3.5 shrink-0" />
                <span>
                  ยืนยันรหัสผ่าน / PIN ผู้ดูแลระบบ ({currentUserLabel || 'Admin'}) เพื่อบันทึกลงเซิร์ฟเวอร์
                </span>
              </div>
              <input
                type="password"
                value={unlockPassword}
                onChange={(e) => setUnlockPassword(e.target.value)}
                placeholder="กรอกรหัสผ่าน หรือ PIN (เช่น 123456)"
                className="w-full h-9 px-3 text-xs bg-white border border-amber-300 rounded-lg"
              />
            </div>
          )}

          {error && (
            <div className="flex items-start gap-2 p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50"
            >
              ยกเลิก
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 text-sm font-medium text-white bg-[#0F2744] rounded-lg hover:bg-[#16365C] disabled:opacity-60"
            >
              {submitting ? 'กำลังบันทึก...' : 'บันทึกข้อมูลพนักงาน'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

interface EmployeeDetailModalProps {
  employee: StaffMember | null;
  roles: RoleDefinition[];
  leaveRequests: LeaveRequest[];
  auditLogs: AuditLogEntry[];
  isStrictAdmin: boolean;
  onClose: () => void;
}

export const EmployeeDetailModal: React.FC<EmployeeDetailModalProps> = ({
  employee,
  roles,
  leaveRequests,
  auditLogs,
  isStrictAdmin,
  onClose,
}) => {
  const [detailTab, setDetailTab] = useState<'info' | 'work' | 'leave' | 'access'>('info');

  useEffect(() => {
    if (employee) setDetailTab('info');
  }, [employee]);

  const employeeLeaves = useMemo(() => {
    if (!employee) return [];
    return leaveRequests.filter((l) => l.applicantStaffId === employee.id);
  }, [employee, leaveRequests]);

  const employeeAccessLogs = useMemo(() => {
    if (!employee || !isStrictAdmin) return [];
    return auditLogs
      .filter((log) => log.userId === employee.id || log.description.includes(employee.employeeCode))
      .slice(0, 30);
  }, [employee, auditLogs, isStrictAdmin]);

  if (!employee) return null;
  const rbacRole = mapUserRoleToRbac(employee.role, employee.rbacRole);
  const rbacStatus = mapStatusToRbac(employee.status, employee.rbacStatus);
  const roleDef = roles.find((r) => r.code === rbacRole);
  const tenure = calculateTenure(employee.hireDate || employee.startDate);
  const age = employee.birthDate ? calculateAgeFromBirthDate(employee.birthDate) : -1;

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-2xl max-h-[92vh] overflow-y-auto">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between sticky top-0 bg-white z-10">
          <h3 className="font-display text-base font-semibold text-slate-900">
            แฟ้มประวัติบุคลากรอิเล็กทรอนิกส์
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {/* Header Profile */}
          <div className="flex items-center gap-4">
            {employee.profileImage ? (
              <img
                src={employee.profileImage}
                alt={employee.fullName}
                className="w-16 h-16 rounded-full object-cover border border-slate-200"
              />
            ) : (
              <div className="w-16 h-16 rounded-full bg-[#0F2744] text-white text-lg font-bold flex items-center justify-center">
                {(employee.firstName || employee.fullName).slice(0, 2)}
              </div>
            )}
            <div className="min-w-0 flex-1">
              <h4 className="font-display text-lg font-semibold text-slate-900">{employee.fullName}</h4>
              <p className="text-xs text-slate-600">
                {employee.position} · {employee.department}
              </p>
              <div className="flex flex-wrap items-center gap-2 mt-1.5">
                <span className="px-2 py-0.5 text-[11px] font-mono font-semibold bg-blue-50 text-blue-900 border border-blue-200 rounded">
                  {employee.employeeCode}
                </span>
                <span className="px-2 py-0.5 text-[11px] font-semibold bg-indigo-50 text-indigo-800 border border-indigo-200 rounded">
                  {rbacRole}
                </span>
                <span className="px-2 py-0.5 text-[11px] font-semibold bg-slate-100 text-slate-800 border border-slate-300 rounded">
                  {rbacStatus}
                </span>
              </div>
            </div>
          </div>

          {/* Detail Sub-tabs */}
          <div className="flex flex-wrap gap-1 border-b border-slate-200 pb-2">
            {(
              [
                { key: 'info', label: 'ข้อมูลทั่วไป & สิทธิ์' },
                { key: 'work', label: `ประวัติการทำงาน (${employee.workHistory?.length || 0})` },
                { key: 'leave', label: `ประวัติการลา (${employeeLeaves.length})` },
                { key: 'access', label: 'ประวัติการเข้าใช้งาน' },
              ] as const
            ).map((t) => (
              <button
                key={t.key}
                type="button"
                onClick={() => setDetailTab(t.key)}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors ${
                  detailTab === t.key
                    ? 'bg-[#0F2744] text-white'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {detailTab === 'info' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs bg-slate-50 border border-slate-200 rounded-lg p-4">
                <div>
                  <span className="text-slate-500">Username:</span>
                  <p className="font-mono font-medium text-slate-900 mt-0.5">{employee.username || '-'}</p>
                </div>
                <div>
                  <span className="text-slate-500">เลขบัตรประชาชน:</span>
                  <p className="font-mono font-medium text-slate-900 mt-0.5">{employee.citizenId || '-'}</p>
                </div>
                <div>
                  <span className="text-slate-500">เพศ / วันเกิด:</span>
                  <p className="font-medium text-slate-900 mt-0.5">
                    {employee.gender || '-'} · {employee.birthDate ? formatThaiDate(employee.birthDate) : '-'}{' '}
                    {age >= 0 ? `(${age} ปี)` : ''}
                  </p>
                </div>
                <div>
                  <span className="text-slate-500">วันที่เริ่มงาน / อายุงาน:</span>
                  <p className="font-medium text-slate-900 mt-0.5">
                    {formatThaiDate(employee.hireDate || employee.startDate)} ({tenure.years} ปี {tenure.months} เดือน)
                  </p>
                </div>
                <div>
                  <span className="text-slate-500">อีเมล:</span>
                  <p className="font-medium text-slate-900 mt-0.5">{employee.email}</p>
                </div>
                <div>
                  <span className="text-slate-500">เบอร์โทรศัพท์:</span>
                  <p className="font-medium text-slate-900 mt-0.5">{employee.phone}</p>
                </div>
                <div>
                  <span className="text-slate-500">หัวหน้างานโดยตรง:</span>
                  <p className="font-medium text-slate-900 mt-0.5">{employee.supervisorName || '-'}</p>
                </div>
                <div>
                  <span className="text-slate-500">ผู้อนุมัติเอกสาร:</span>
                  <p className="font-medium text-slate-900 mt-0.5">
                    {employee.approverName || 'ผู้จัดการมูลนิธิฯ (มาตรฐาน)'}
                  </p>
                </div>
                <div className="sm:col-span-2">
                  <span className="text-slate-500">ที่อยู่ปัจจุบัน:</span>
                  <p className="font-medium text-slate-900 mt-0.5">{employee.address || '-'}</p>
                </div>
                <div>
                  <span className="text-slate-500">ผู้ติดต่อฉุกเฉิน:</span>
                  <p className="font-medium text-slate-900 mt-0.5">{employee.emergencyContact || '-'}</p>
                </div>
                <div>
                  <span className="text-slate-500">โควตาวันลา (พักผ่อน / กิจ):</span>
                  <p className="font-medium text-slate-900 mt-0.5">
                    {employee.annualLeaveQuota ?? 10} วัน / {employee.personalLeaveQuota ?? 3} วัน
                  </p>
                </div>
                {isStrictAdmin && (
                  <div className="sm:col-span-2 pt-2 border-t border-slate-200">
                    <span className="text-slate-500">ฐานเงินเดือน (เข้าถึงได้เฉพาะ SUPER_ADMIN / ADMIN):</span>
                    <p className="font-mono font-bold text-blue-900 mt-0.5">
                      {employee.salary !== undefined
                        ? `${employee.salary.toLocaleString('th-TH')} บาท`
                        : 'ไม่ได้ระบุ'}
                    </p>
                  </div>
                )}
              </div>

              <div>
                <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800 mb-2">
                  <ShieldCheck className="w-4 h-4 text-blue-900" />
                  <span>สิทธิ์การใช้งานภายใต้บทบาท {roleDef?.name || rbacRole}</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {(roleDef?.permissions || []).map((permCode) => {
                    const permInfo = RBAC_PERMISSIONS.find((p) => p.code === permCode);
                    return (
                      <span
                        key={permCode}
                        className="px-2 py-1 text-[11px] bg-white border border-slate-200 rounded text-slate-700"
                        title={permInfo?.description}
                      >
                        {permInfo ? `${permInfo.name} (${permCode})` : permCode}
                      </span>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {detailTab === 'work' && (
            <div className="space-y-2.5">
              {(employee.workHistory || []).length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500 bg-slate-50 rounded-lg border border-slate-200">
                  ยังไม่มีประวัติการปรับตำแหน่งหรือโอนย้ายหน่วยงาน (เริ่มงาน {formatThaiDate(employee.startDate)})
                </div>
              ) : (
                (employee.workHistory || []).map((wh) => (
                  <div key={wh.id} className="p-3 bg-slate-50 border border-slate-200 rounded-lg text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-slate-900">{wh.title}</span>
                      <span className="font-mono text-[11px] text-slate-500">{formatThaiDate(wh.date)}</span>
                    </div>
                    <div className="text-slate-600 mt-1">
                      {wh.position} · {wh.department}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      {wh.detail} (ผู้บันทึก: {wh.actorName})
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {detailTab === 'leave' && (
            <div className="space-y-2">
              {employeeLeaves.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500 bg-slate-50 rounded-lg border border-slate-200">
                  <Calendar className="w-5 h-5 mx-auto text-slate-400 mb-1" />
                  ยังไม่มีประวัติการยื่นใบลาในระบบ
                </div>
              ) : (
                employeeLeaves.map((lv) => (
                  <div
                    key={lv.id}
                    className="p-3 bg-slate-50 border border-slate-200 rounded-lg text-xs flex items-center justify-between gap-3"
                  >
                    <div>
                      <div className="font-semibold text-slate-900">
                        {lv.leaveType} ({lv.totalDays} วัน)
                      </div>
                      <div className="text-slate-600 mt-0.5">
                        {formatThaiDate(lv.startDate)} – {formatThaiDate(lv.endDate)} · {lv.reason}
                      </div>
                    </div>
                    <span className="px-2 py-0.5 text-[11px] font-semibold rounded border bg-white text-slate-700 whitespace-nowrap">
                      {lv.status}
                    </span>
                  </div>
                ))
              )}
            </div>
          )}

          {detailTab === 'access' && (
            <div className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 bg-slate-50 border border-slate-200 rounded-lg text-xs">
                <div>
                  <span className="text-slate-500">เข้าใช้งานล่าสุด:</span>
                  <p className="font-medium text-slate-900 mt-0.5">
                    {employee.lastActiveAt ? formatThaiDateTime(employee.lastActiveAt) : 'ยังไม่มีบันทึก'}
                  </p>
                </div>
                <div>
                  <span className="text-slate-500">อุปกรณ์ล่าสุด (Device):</span>
                  <p className="font-medium text-slate-900 mt-0.5">{employee.lastDevice || '-'}</p>
                </div>
              </div>

              {isStrictAdmin ? (
                employeeAccessLogs.length === 0 ? (
                  <div className="p-5 text-center text-xs text-slate-500 border border-slate-200 rounded-lg">
                    ยังไม่มีบันทึกกิจกรรมเฉพาะบุคคลใน Audit Log
                  </div>
                ) : (
                  <div className="space-y-2 max-h-60 overflow-y-auto">
                    {employeeAccessLogs.map((log) => (
                      <div key={log.id} className="p-2.5 border border-slate-200 rounded-lg text-xs">
                        <div className="flex items-center justify-between">
                          <span className="font-mono font-semibold text-blue-900">{log.action}</span>
                          <span className="text-[11px] text-slate-500">{formatThaiDateTime(log.createdAt)}</span>
                        </div>
                        <div className="text-slate-700 mt-0.5">{log.description}</div>
                        <div className="text-[11px] text-slate-400 font-mono mt-0.5">
                          IP: {log.ipAddress} · Device: {log.device || '-'}
                        </div>
                      </div>
                    ))}
                  </div>
                )
              ) : (
                <div className="p-4 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-800 flex items-center gap-2">
                  <History className="w-4 h-4 shrink-0" />
                  <span>ประวัติ Audit Log โดยละเอียดสงวนสิทธิ์ให้เฉพาะ Admin / Super Admin เท่านั้น</span>
                </div>
              )}
            </div>
          )}

          <div className="flex justify-end pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50"
            >
              ปิดหน้าต่าง
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

interface ResetPasswordModalProps {
  employee: StaffMember | null;
  onClose: () => void;
  onConfirm: (employeeId: string, newPassword: string) => Promise<{ ok: boolean; error?: string }>;
}

export const ResetPasswordModal: React.FC<ResetPasswordModalProps> = ({
  employee,
  onClose,
  onConfirm,
}) => {
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (employee) {
      setNewPassword('');
      setConfirmPassword('');
      setError('');
    }
  }, [employee]);

  if (!employee) return null;

  const handleGenerateRandom = () => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';
    let random = 'Rk@';
    for (let i = 0; i < 6; i++) {
      random += chars[Math.floor(Math.random() * chars.length)];
    }
    setNewPassword(random);
    setConfirmPassword(random);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const parsed = resetPasswordSchema.safeParse({ newPassword });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message || 'รหัสผ่านไม่ถูกต้อง');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('รหัสผ่านใหม่และการยืนยันรหัสผ่านไม่ตรงกัน');
      return;
    }
    setSaving(true);
    const res = await onConfirm(employee.id, newPassword);
    setSaving(false);
    if (!res.ok) {
      setError(res.error || 'ไม่สามารถรีเซ็ตรหัสผ่านได้');
      return;
    }
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
      <form
        onSubmit={handleSubmit}
        className="bg-white border border-slate-200 rounded-xl w-full max-w-md p-5 space-y-4"
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <KeyRound className="w-5 h-5 text-amber-700" />
            <h3 className="font-display text-base font-semibold text-slate-900">
              รีเซ็ตรหัสผ่านบุคลากร
            </h3>
          </div>
          <button type="button" onClick={onClose} className="p-1 text-slate-500 hover:bg-slate-100 rounded">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg text-xs">
          <div className="font-semibold text-slate-900">{employee.fullName}</div>
          <div className="text-slate-500 mt-0.5">
            รหัส {employee.employeeCode} · Username: {employee.username || employee.employeeCode}
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between mb-1">
            <label className="text-xs font-medium text-slate-700">
              รหัสผ่านใหม่ (อย่างน้อย 6 ตัวอักษร)
            </label>
            <button
              type="button"
              onClick={handleGenerateRandom}
              className="text-[11px] font-medium text-blue-900 hover:underline"
            >
              สุ่มรหัสผ่านอัตโนมัติ
            </button>
          </div>
          <input
            type="text"
            required
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            placeholder="กรอกรหัสผ่านใหม่"
            className="w-full h-10 px-3 text-sm font-mono border border-slate-300 rounded-lg"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">ยืนยันรหัสผ่านใหม่</label>
          <input
            type="text"
            required
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            placeholder="กรอกรหัสผ่านใหม่อีกครั้ง"
            className="w-full h-10 px-3 text-sm font-mono border border-slate-300 rounded-lg"
          />
        </div>

        {error && (
          <div className="p-2.5 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700">
            {error}
          </div>
        )}

        <div className="flex justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs text-slate-700 border border-slate-300 rounded-lg"
          >
            ยกเลิก
          </button>
          <button
            type="submit"
            disabled={saving}
            className="px-4 py-2 text-xs font-medium text-white bg-amber-700 rounded-lg hover:bg-amber-800 disabled:opacity-60"
          >
            {saving ? 'กำลังบันทึก...' : 'บันทึกรหัสผ่านใหม่'}
          </button>
        </div>
      </form>
    </div>
  );
};

interface TransferEmployeeModalProps {
  employee: StaffMember | null;
  departments: DepartmentUnit[];
  allEmployees: StaffMember[];
  onClose: () => void;
  onConfirm: (
    employeeId: string,
    payload: {
      department: string;
      position: string;
      supervisorId: string;
      approverId: string;
      reason: string;
    }
  ) => Promise<{ ok: boolean; error?: string }>;
}

export const TransferEmployeeModal: React.FC<TransferEmployeeModalProps> = ({
  employee,
  departments,
  allEmployees,
  onClose,
  onConfirm,
}) => {
  const [department, setDepartment] = useState('');
  const [position, setPosition] = useState('');
  const [supervisorId, setSupervisorId] = useState('');
  const [approverId, setApproverId] = useState('');
  const [reason, setReason] = useState('โอนย้ายหน่วยงาน / ปรับสายบังคับบัญชา');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (employee) {
      setDepartment(employee.department);
      setPosition(employee.position);
      setSupervisorId(employee.supervisorId || '');
      setApproverId(employee.approverId || '');
      setReason('โอนย้ายหน่วยงาน / ปรับสายบังคับบัญชา');
      setError('');
    }
  }, [employee]);

  if (!employee) return null;

  const activeCandidates = allEmployees.filter(
    (s) => s.id !== employee.id && mapStatusToRbac(s.status, s.rbacStatus) === 'ACTIVE'
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const parsed = transferEmployeeSchema.safeParse({
      department,
      position,
      supervisorId,
      approverId,
      reason,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message || 'ข้อมูลไม่ถูกต้อง');
      return;
    }
    setSaving(true);
    const res = await onConfirm(employee.id, parsed.data);
    setSaving(false);
    if (!res.ok) {
      setError(res.error || 'ไม่สามารถย้ายหน่วยงานได้');
      return;
    }
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
      <form
        onSubmit={handleSubmit}
        className="bg-white border border-slate-200 rounded-xl w-full max-w-md p-5 space-y-4"
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ArrowRightLeft className="w-5 h-5 text-indigo-800" />
            <h3 className="font-display text-base font-semibold text-slate-900">
              เปลี่ยนหน่วยงาน / กำหนดหัวหน้างาน
            </h3>
          </div>
          <button type="button" onClick={onClose} className="p-1 text-slate-500 hover:bg-slate-100 rounded">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg text-xs">
          <div className="font-semibold text-slate-900">{employee.fullName}</div>
          <div className="text-slate-500 mt-0.5">
            หน่วยงานเดิม: {employee.department} · {employee.position}
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">หน่วยงานใหม่ *</label>
          <select
            value={department}
            onChange={(e) => setDepartment(e.target.value)}
            className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-lg"
          >
            {departments.map((d) => (
              <option key={d.id} value={d.name}>
                {d.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">ตำแหน่ง *</label>
          <input
            type="text"
            required
            value={position}
            onChange={(e) => setPosition(e.target.value)}
            className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">หัวหน้างานโดยตรง</label>
          <select
            value={supervisorId}
            onChange={(e) => setSupervisorId(e.target.value)}
            className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-lg"
          >
            <option value="">-- ไม่ระบุ --</option>
            {activeCandidates.map((s) => (
              <option key={s.id} value={s.id}>
                {s.fullName} ({s.position})
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">ผู้อนุมัติเอกสาร</label>
          <select
            value={approverId}
            onChange={(e) => setApproverId(e.target.value)}
            className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-lg"
          >
            <option value="">-- มาตรฐาน (ผู้จัดการมูลนิธิฯ) --</option>
            {activeCandidates.map((s) => (
              <option key={s.id} value={s.id}>
                {s.fullName} ({s.position})
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">หมายเหตุคำสั่งย้าย</label>
          <input
            type="text"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg"
          />
        </div>

        {error && (
          <div className="p-2.5 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700">
            {error}
          </div>
        )}

        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="px-4 py-2 text-xs text-slate-700 border border-slate-300 rounded-lg">
            ยกเลิก
          </button>
          <button
            type="submit"
            disabled={saving}
            className="px-4 py-2 text-xs font-medium text-white bg-[#0F2744] rounded-lg hover:bg-[#16365C] disabled:opacity-60"
          >
            {saving ? 'กำลังบันทึก...' : 'ยืนยันการโอนย้าย'}
          </button>
        </div>
      </form>
    </div>
  );
};

interface ChangeRoleModalProps {
  employee: StaffMember | null;
  currentActorRole: RbacRoleCode;
  onClose: () => void;
  onConfirm: (employeeId: string, role: RbacRoleCode, reason: string) => Promise<{ ok: boolean; error?: string }>;
}

export const ChangeRoleModal: React.FC<ChangeRoleModalProps> = ({
  employee,
  currentActorRole,
  onClose,
  onConfirm,
}) => {
  const [role, setRole] = useState<RbacRoleCode>('EMPLOYEE');
  const [reason, setReason] = useState('ปรับปรุงสิทธิ์การใช้งานระบบ');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (employee) {
      setRole(mapUserRoleToRbac(employee.role, employee.rbacRole));
      setReason('ปรับปรุงสิทธิ์การใช้งานระบบ');
      setError('');
    }
  }, [employee]);

  if (!employee) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const parsed = changeEmployeeRoleSchema.safeParse({ role, reason });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message || 'ข้อมูลไม่ถูกต้อง');
      return;
    }
    setSaving(true);
    const res = await onConfirm(employee.id, role, reason);
    setSaving(false);
    if (!res.ok) {
      setError(res.error || 'ไม่สามารถเปลี่ยนสิทธิ์ได้');
      return;
    }
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
      <form
        onSubmit={handleSubmit}
        className="bg-white border border-slate-200 rounded-xl w-full max-w-md p-5 space-y-4"
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Shield className="w-5 h-5 text-purple-800" />
            <h3 className="font-display text-base font-semibold text-slate-900">
              เปลี่ยนสิทธิ์การใช้งาน (Change Role)
            </h3>
          </div>
          <button type="button" onClick={onClose} className="p-1 text-slate-500 hover:bg-slate-100 rounded">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg text-xs">
          <div className="font-semibold text-slate-900">{employee.fullName}</div>
          <div className="text-slate-500 mt-0.5">
            สิทธิ์ปัจจุบัน: {mapUserRoleToRbac(employee.role, employee.rbacRole)}
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">เลือกบทบาทสิทธิ์ใหม่ *</label>
          <select
            value={role}
            onChange={(e) => setRole(e.target.value as RbacRoleCode)}
            className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-lg"
          >
            {ASSIGNABLE_ROLES.filter(
              (r) => r !== 'SUPER_ADMIN' || currentActorRole === 'SUPER_ADMIN' || role === 'SUPER_ADMIN'
            ).map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">เหตุผลการเปลี่ยนสิทธิ์</label>
          <input
            type="text"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg"
          />
        </div>

        {error && (
          <div className="p-2.5 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700">
            {error}
          </div>
        )}

        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="px-4 py-2 text-xs text-slate-700 border border-slate-300 rounded-lg">
            ยกเลิก
          </button>
          <button
            type="submit"
            disabled={saving}
            className="px-4 py-2 text-xs font-medium text-white bg-purple-800 rounded-lg hover:bg-purple-900 disabled:opacity-60"
          >
            {saving ? 'กำลังบันทึก...' : 'ยืนยันเปลี่ยนสิทธิ์'}
          </button>
        </div>
      </form>
    </div>
  );
};

interface TempCredentialsModalProps {
  credentials: {
    username: string;
    temporaryPassword: string;
    email: string;
    fullName: string;
  } | null;
  onClose: () => void;
}

export const TempCredentialsModal: React.FC<TempCredentialsModalProps> = ({
  credentials,
  onClose,
}) => {
  const [copied, setCopied] = useState(false);
  if (!credentials) return null;

  const summaryText = `บัญชีเข้าใช้งานระบบ e-Office มูลนิธิร่วมกุศลสมุทรปราการ\nชื่อ-สกุล: ${credentials.fullName}\nUsername: ${credentials.username}\nรหัสผ่านชั่วคราว: ${credentials.temporaryPassword}\nกรุณาเปลี่ยนรหัสผ่านหลังจากเข้าสู่ระบบครั้งแรก`;

  const handleCopy = () => {
    void navigator.clipboard?.writeText(summaryText);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const mailtoHref = `mailto:${encodeURIComponent(credentials.email)}?subject=${encodeURIComponent(
    'แจ้งข้อมูลบัญชีเข้าใช้งานระบบ e-Office มูลนิธิร่วมกุศลสมุทรปราการ'
  )}&body=${encodeURIComponent(summaryText)}`;

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="font-display text-base font-semibold text-emerald-800">
            สร้างบัญชีและรหัสผ่านชั่วคราวสำเร็จ
          </h3>
          <button type="button" onClick={onClose} className="p-1 text-slate-500 hover:bg-slate-100 rounded">
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-xs text-slate-600">
          ระบบสร้าง Username และรหัสผ่านชั่วคราวให้ <strong>{credentials.fullName}</strong> พร้อมบันทึกแจ้งเตือนแล้ว
          กรุณาคัดลอกหรือส่งอีเมลแจ้งข้อมูลให้พนักงาน (รหัสผ่านนี้จะแสดงเพียงครั้งเดียว)
        </p>

        <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg space-y-2 text-xs">
          <div className="flex justify-between">
            <span className="text-slate-500">Username:</span>
            <span className="font-mono font-bold text-slate-900">{credentials.username}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-500">รหัสผ่านชั่วคราว:</span>
            <span className="font-mono font-bold text-blue-900">{credentials.temporaryPassword}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-500">อีเมลปลายทาง:</span>
            <span className="font-medium text-slate-900">{credentials.email}</span>
          </div>
        </div>

        <div className="flex flex-wrap justify-end gap-2">
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
            {copied ? 'คัดลอกแล้ว' : 'คัดลอกข้อมูล'}
          </button>
          <a
            href={mailtoHref}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-blue-900 rounded-lg hover:bg-blue-950"
          >
            <Mail className="w-3.5 h-3.5" />
            ส่งอีเมลแจ้งพนักงาน
          </a>
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-2 text-xs font-medium text-white bg-emerald-700 rounded-lg hover:bg-emerald-800"
          >
            เสร็จสิ้น
          </button>
        </div>
      </div>
    </div>
  );
};
