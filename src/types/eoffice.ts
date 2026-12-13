export type UserRole = 'Admin' | 'Manager' | 'Supervisor' | 'Registrar' | 'Staff';

export type RbacRoleCode =
  | 'SUPER_ADMIN'
  | 'ADMIN'
  | 'HR'
  | 'MANAGER'
  | 'SUPERVISOR'
  | 'OFFICER'
  | 'EMPLOYEE'
  | 'GUEST';

export type EmployeeStatus =
  | 'ACTIVE'
  | 'INACTIVE'
  | 'SUSPENDED'
  | 'RESIGNED'
  | 'RETIRED'
  | 'DELETED';

export type PermissionCode =
  | 'employee.view'
  | 'employee.create'
  | 'employee.update'
  | 'employee.delete'
  | 'employee.restore'
  | 'employee.resetpassword'
  | 'employee.transfer'
  | 'employee.salary.view'
  | 'document.view'
  | 'document.create'
  | 'document.edit'
  | 'document.delete'
  | 'approval.create'
  | 'approval.approve'
  | 'approval.reject'
  | 'leave.manage'
  | 'holiday.manage'
  | 'report.view'
  | 'report.export'
  | 'audit.view'
  | 'system.setting';

export interface RoleDefinition {
  id: string;
  code: RbacRoleCode;
  name: string;
  description: string;
  permissions: PermissionCode[];
  createdAt?: string;
  updatedAt?: string;
}

export interface PermissionDefinition {
  id: string;
  code: PermissionCode;
  module: string;
  name: string;
  description: string;
}

export interface DepartmentUnit {
  id: string;
  code: string;
  name: string;
  headName?: string;
  description?: string;
  createdAt?: string;
}

export interface WorkHistoryEntry {
  id: string;
  date: string;
  action: 'HIRED' | 'TRANSFER' | 'PROMOTION' | 'ROLE_CHANGE' | 'STATUS_CHANGE' | 'UPDATED';
  title: string;
  department: string;
  position: string;
  detail: string;
  actorName: string;
}

export interface LeaveTypePolicy {
  id: string;
  code: string;
  name: string;
  defaultDaysPerYear: number;
  minTenureMonths: number;
  requiresMedicalCert: boolean;
  description?: string;
  isActive: boolean;
}

export interface AnnualHoliday {
  id: string;
  date: string; // YYYY-MM-DD
  name: string;
  category: 'public' | 'foundation' | 'special';
  description?: string;
  createdAt?: string;
}

export interface FileRecord {
  id: string;
  ownerId: string;
  module: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  createdAt: string;
}

export interface AuditLogEntry {
  id: string;
  userId: string;
  actorName: string;
  action: string;
  module: string;
  description: string;
  ipAddress: string;
  device?: string;
  createdAt: string;
}

export type StaffStatus = 'Active' | 'Inactive';

export interface ElectronicSignature {
  dataUrl: string;
  signerName: string;
  signerPosition: string;
  signedAt: string;
  sha256: string;
  inkColor: 'blue' | 'black';
  method: 'draw' | 'upload' | 'auto';
}

export interface StaffMember {
  id: string;
  orgId: string;
  employeeCode: string;
  citizenId?: string;
  prefix?: string;
  firstName?: string;
  lastName?: string;
  fullName: string;
  gender?: string;
  birthDate?: string; // YYYY-MM-DD
  hireDate?: string; // YYYY-MM-DD
  email: string;
  phone: string;
  address?: string;
  emergencyContact?: string;
  department: string;
  position: string;
  startDate: string; // YYYY-MM-DD (synced with hireDate)
  username?: string;
  profileImage?: string;
  role: UserRole;
  rbacRole?: RbacRoleCode;
  status: StaffStatus;
  rbacStatus?: EmployeeStatus;
  supervisorId?: string;
  supervisorName?: string;
  approverId?: string;
  approverName?: string;
  salary?: number;
  annualLeaveQuota?: number;
  personalLeaveQuota?: number;
  workHistory?: WorkHistoryEntry[];
  pinHash: string;
  authUid?: string;
  signatureDataUrl?: string;
  lastActiveAt?: string;
  lastDevice?: string;
  isOnline?: boolean;
  deletedAt?: string;
  createdBy: string;
  createdAt?: string;
  updatedAt?: string;
}

export type IncomingPriority = 'ปกติ' | 'ด่วน' | 'ด่วนมาก' | 'ด่วนที่สุด';
export type IncomingConfidentiality = 'ปกติ' | 'ลับ' | 'ลับมาก' | 'ลับที่สุด';
export type IncomingDocumentCategory = 'ภายนอก' | 'ภายใน';
export type IncomingTrackingStatus =
  | 'รับเรื่องแล้ว'
  | 'อยู่ระหว่างดำเนินการ'
  | 'รอข้อมูลเพิ่มเติม'
  | 'รายงานผลแล้ว'
  | 'ปิดงานแล้ว';

export interface RegistryDocument {
  id: string;
  orgId: string;
  docNumber: string;
  docDate: string; // YYYY-MM-DD (วันที่รับ/วันที่ออก)
  receiveTime?: string; // HH:mm
  sourceDocNo?: string; // เลขที่หนังสือต้นทาง
  sourceDocDate?: string; // YYYY-MM-DD วันที่หนังสือต้นทาง
  documentCategory?: IncomingDocumentCategory; // ภายนอก | ภายใน
  documentSubType?: string; // หนังสือราชการ, บันทึกข้อความ, ฯลฯ
  receiveChannel?: string; // กระดาษ / อิเล็กทรอนิกส์
  priority?: IncomingPriority;
  confidentiality?: IncomingConfidentiality;
  fromOrg: string;
  senderName?: string;
  toOrg: string;
  subject: string;
  detail?: string;
  handlerName: string;
  attachmentName?: string;
  attachmentData?: string;
  attachmentMime?: string;
  attachmentSizeKb?: number;
  maxAttachmentKb?: number;
  ocrText?: string;
  notes?: string;
  workflowStep?: number; // 1..8
  trackingStatus?: IncomingTrackingStatus;
  assignedDept?: string;
  assignedToId?: string;
  assignedToName?: string;
  dueDate?: string; // YYYY-MM-DD
  instructionType?: string;
  instructionText?: string;
  executiveSignature?: ElectronicSignature;
  actionResultNote?: string;
  closedAt?: string;
  closedBy?: string;
  linkedOutgoingId?: string;
  linkedOutgoingDocNo?: string;
  linkedIncomingId?: string;
  linkedIncomingDocNo?: string;
  createdBy: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface DocumentAssignment {
  id: string;
  orgId: string;
  documentId: string;
  docNumber: string;
  assignedToId: string;
  assignedToName: string;
  assignedDept: string;
  assignedById: string;
  assignedByName: string;
  dueDate: string; // YYYY-MM-DD
  instructionType: string;
  instructionText: string;
  status: IncomingTrackingStatus;
  progressNote?: string;
  completedAt?: string;
  createdBy: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface DocumentComment {
  id: string;
  orgId: string;
  documentId: string;
  docNumber: string;
  authorId: string;
  authorName: string;
  authorRole: string;
  authorPosition: string;
  commentType: 'comment' | 'instruction' | 'progress' | 'closure';
  commentText: string;
  signature?: ElectronicSignature;
  createdBy: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface DocumentTrackingLog {
  id: string;
  orgId: string;
  documentId: string;
  docNumber: string;
  workflowStep: number;
  stepLabel: string;
  trackingStatus: IncomingTrackingStatus;
  actionTitle: string;
  actionDetail?: string;
  actorId: string;
  actorName: string;
  actorRole: string;
  targetDept?: string;
  targetPerson?: string;
  createdBy: string;
  createdAt?: string;
  updatedAt?: string;
}

export type LeaveRequestCategory = 'leave' | 'special';
export type LeaveRequestStatus = 'pending_supervisor' | 'pending_manager' | 'approved' | 'rejected';

export interface LeaveRequest {
  id: string;
  orgId: string;
  docNumber: string; // e.g., 69/001
  requestCategory: LeaveRequestCategory;
  leaveType: string; // ลาพักผ่อน | ลาป่วย | ลากิจ | ลาอื่น ๆ | ขอเปลี่ยนวันหยุด | ขอสลับเวรปฏิบัติงาน
  date: string;
  location: string;
  subject: string;
  applicantStaffId: string;
  applicantName: string;
  position: string;
  reason: string;
  startDate: string;
  endDate: string;
  totalDays: number;
  medicalCertName?: string;
  medicalCertData?: string;
  status: LeaveRequestStatus;
  currentStep: number;
  approvalRoute: string[]; // e.g. ['supervisor', 'manager']
  applicantSignature?: ElectronicSignature;
  supervisorSignature?: ElectronicSignature;
  managerSignature?: ElectronicSignature;
  rejectionReason?: string;
  createdBy: string;
  createdAt?: string;
  updatedAt?: string;
}

export type MedicalOperationalStatus =
  | 'ใช้งานปกติ'
  | 'ส่งซ่อม'
  | 'ชำรุด'
  | 'พักใช้งาน'
  | 'จำหน่ายออก';

export type MedicalAcquisitionMethod = 'จัดซื้อ' | 'รับบริจาค' | 'โอนย้าย';

export type MedicalMaintenanceTier = 'daily' | 'monthly' | 'annual';

export type MedicalMaintenanceLogType =
  | 'ตรวจความพร้อม'
  | 'PM'
  | 'Calibration'
  | 'เปลี่ยนอะไหล่/แบตเตอรี่'
  | 'ซ่อมบำรุง';

export interface MedicalMaintenanceCheckRow {
  label: string;
  status: 'pass' | 'warn' | 'fail';
  remark?: string;
}

export interface MedicalMaintenanceLog {
  id: string;
  orgId: string;
  assetId: string;
  assetCode: string;
  assetName: string;
  checkTier: MedicalMaintenanceTier;
  logType: MedicalMaintenanceLogType;
  performedDate: string; // YYYY-MM-DD
  inspectorName: string;
  vendorOrTechnician?: string;
  checkItems: MedicalMaintenanceCheckRow[];
  overallResult: 'pass' | 'warning' | 'fail';
  cost?: number;
  partsReplaced?: string;
  nextDueDate?: string;
  notes?: string;
  inspectorSignature?: ElectronicSignature;
  createdBy: string;
  createdAt?: string;
  updatedAt?: string;
}

export type KitchenOperationalStatus =
  | 'พร้อมใช้งาน'
  | 'ถูกยืม'
  | 'อยู่ระหว่างซ่อม'
  | 'ชำรุด'
  | 'รอจำหน่าย'
  | 'สูญหาย';

export type KitchenEquipmentCategory =
  | 'เครื่องครัวไฟฟ้า'
  | 'เครื่องทำความเย็น'
  | 'อุปกรณ์ประกอบอาหาร'
  | 'อุปกรณ์โรงทาน'
  | 'อุปกรณ์จัดกิจกรรม';

export type KitchenMaintenanceStatus =
  | 'รอรับเรื่อง'
  | 'ดำเนินการ'
  | 'ส่งซ่อม'
  | 'ซ่อมเสร็จ'
  | 'ปิดงาน';

export type KitchenMaintenanceUrgency = 'ปกติ' | 'เร่งด่วน' | 'ฉุกเฉิน';

export interface KitchenMaintenanceRecord {
  id: string;
  orgId: string;
  docNumber: string;
  assetId?: string;
  assetCode?: string;
  assetName: string;
  category?: string;
  reportDate: string; // YYYY-MM-DD
  reporterName: string;
  reporterPhone?: string;
  issueDescription: string;
  photoUrl?: string;
  urgency: KitchenMaintenanceUrgency;
  repairCost: number;
  vendorOrTechnician?: string;
  status: KitchenMaintenanceStatus;
  completedDate?: string;
  resolutionNotes?: string;
  sourceLoanId?: string;
  approverSignature?: ElectronicSignature;
  createdBy: string;
  createdAt?: string;
  updatedAt?: string;
}

export type KitchenStockGroup = 'ภาชนะ' | 'วัสดุสิ้นเปลือง';

export interface KitchenStockItem {
  id: string;
  orgId: string;
  code: string;
  name: string;
  stockGroup: KitchenStockGroup;
  subType: string;
  unit: string;
  currentStock: number;
  minStock: number;
  totalReceived: number;
  totalIssued: number;
  unitCost?: number;
  storageLocation?: string;
  lastTxnDate?: string;
  notes?: string;
  createdBy: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface KitchenStockTransaction {
  id: string;
  orgId: string;
  stockId: string;
  stockCode: string;
  stockName: string;
  stockGroup: KitchenStockGroup;
  unit: string;
  txnType: 'in' | 'out';
  quantity: number;
  balanceAfter: number;
  txnDate: string; // YYYY-MM-DD
  actorName: string;
  department?: string;
  purposeOrSource: string;
  refDocNo?: string;
  notes?: string;
  createdBy: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface InventoryItem {
  id: string;
  orgId: string;
  code: string;
  registryNumber?: string;
  name: string;
  category: string;
  subType?: string;
  brand?: string;
  model?: string;
  serialNumber?: string;
  imageDataUrl?: string;
  unit: string;
  totalStock: number;
  availableStock: number;
  condition: string;
  operationalStatus?: MedicalOperationalStatus | KitchenOperationalStatus;
  location?: string;
  receivedDate?: string;
  acquisitionMethod?: MedicalAcquisitionMethod;
  refDocNumber?: string;
  costPrice?: number;
  vendorOrDonor?: string;
  responsibleDept?: string;
  installLocation?: string;
  assignedVehicleId?: string;
  assignedVehicleCallsign?: string;
  custodianName?: string;
  pmCycleDays?: number;
  nextPmDate?: string;
  nextCalibrationDate?: string;
  warrantyExpiryDate?: string;
  licenseExpiryDate?: string;
  batteryReplacedDate?: string;
  batteryLifespanMonths?: number;
  usefulLifeYears?: number;
  lastCheckedAt?: string;
  lastCheckedBy?: string;
  notes?: string;
  createdBy: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface LoanLineItem {
  itemId: string;
  itemCode: string;
  itemName: string;
  unit: string;
  quantity: number;
}

export interface LoanChecklistEntry {
  label: string;
  checked: boolean;
  remark?: string;
}

export type LoanReturnCondition = 'ปกติ' | 'ชำรุด' | 'สูญหาย';

export type EquipmentLoanStatus =
  | 'pending_supervisor'
  | 'pending_manager'
  | 'approved'
  | 'borrowed'
  | 'returned'
  | 'rejected';

export interface EquipmentLoan {
  id: string;
  orgId: string;
  docNumber: string;
  borrowerName: string;
  borrowerPosition?: string;
  borrowerDepartment?: string;
  borrowerPhone?: string;
  purpose: string;
  borrowDate: string;
  dueDate: string;
  issueDate?: string;
  issuedByName?: string;
  returnDate?: string;
  returnedCondition?: LoanReturnCondition;
  returnedByName?: string;
  items: LoanLineItem[];
  status: EquipmentLoanStatus;
  borrowerSignature?: ElectronicSignature;
  supervisorSignature?: ElectronicSignature;
  staffSignature?: ElectronicSignature;
  approverSignature?: ElectronicSignature;
  issuedBySignature?: ElectronicSignature;
  supervisorNote?: string;
  rejectionReason?: string;
  preBorrowChecked?: boolean;
  preBorrowCheckItems?: LoanChecklistEntry[];
  preBorrowPhotoUrl?: string;
  preBorrowNotes?: string;
  postReturnChecked?: boolean;
  postReturnCheckItems?: LoanChecklistEntry[];
  returnPhotoUrl?: string;
  damageDescription?: string;
  estimatedDamageCost?: number;
  returnNotes?: string;
  createdBy: string;
  createdAt?: string;
  updatedAt?: string;
}

export type StandardVehicleType =
  | 'ALS'
  | 'BLS'
  | 'FR'
  | 'RESCUE'
  | 'COMMAND'
  | 'MOTORLANCE'
  | 'WATER RESCUE';

export interface VehicleDocuments {
  registrationDoc?: string;
  registrationFile?: string;
  insurancePolicyNo?: string;
  insuranceProvider?: string;
  insuranceExpiry?: string; // YYYY-MM-DD
  prbNo?: string;
  prbExpiry?: string; // YYYY-MM-DD
  taxExpiry?: string; // YYYY-MM-DD
  annualInspectionExpiry?: string; // YYYY-MM-DD
}

export interface Vehicle {
  id: string;
  orgId: string;
  vehicleNo?: string;
  callsign: string;
  plateNumber: string;
  vehicleType: string;
  brand?: string;
  model?: string;
  year?: number;
  vin?: string;
  engineNumber?: string;
  color?: string;
  mileage?: number;
  imageUrl?: string;
  station: string;
  parkingSpot?: string;
  driverName: string;
  crewNames?: string;
  status: 'ready' | 'on_mission' | 'maintenance';
  gpsLat?: number;
  gpsLng?: number;
  gpsSpeedKmh?: number;
  gpsUpdatedAt?: string;
  pmIntervalKm?: number;
  nextPmMileage?: number;
  nextPmDate?: string;
  documents?: VehicleDocuments;
  createdBy: string;
  createdAt?: string;
  updatedAt?: string;
}

export type InspectionCheckGroup = 'engine_body' | 'emergency_gear' | 'medical_equipment';

export interface InspectionCheckItem {
  no: number;
  group?: InspectionCheckGroup;
  label: string;
  status: 'normal' | 'warning' | 'fail';
  remark?: string;
}

export interface VehicleInspection {
  id: string;
  orgId: string;
  vehicleId: string;
  callsign: string;
  plateNumber: string;
  inspectionDate: string;
  shiftLabel?: string;
  mileageAtInspection?: number;
  inspectorName: string;
  checklist: InspectionCheckItem[];
  overallStatus: 'pass' | 'needs_repair';
  notes?: string;
  inspectorSignature?: ElectronicSignature;
  approverSignature?: ElectronicSignature;
  createdBy: string;
  createdAt?: string;
}

export type VehicleMaintenanceType = 'mileage_pm' | 'time_pm' | 'corrective' | 'inspection_fix';

export interface VehicleMaintenanceRecord {
  id: string;
  orgId: string;
  vehicleId: string;
  callsign: string;
  plateNumber: string;
  maintenanceType: VehicleMaintenanceType;
  scheduleCycle?: string;
  repairDate: string; // YYYY-MM-DD
  vendor: string;
  description: string;
  cost: number;
  mileageAtService?: number;
  nextDueDate?: string;
  nextDueMileage?: number;
  status: 'scheduled' | 'in_progress' | 'completed';
  receiptRef?: string;
  receiptImageUrl?: string;
  notes?: string;
  approverSignature?: ElectronicSignature;
  createdBy: string;
  createdAt?: string;
  updatedAt?: string;
}

export type VehicleMissionType =
  | 'รับผู้ป่วยฉุกเฉิน'
  | 'ส่งต่อผู้ป่วย'
  | 'กู้ภัย'
  | 'สาธารณกุศล'
  | 'สนับสนุนกิจกรรม'
  | 'ฝึกอบรม';

export interface VehicleMissionRecord {
  id: string;
  orgId: string;
  vehicleId: string;
  callsign: string;
  plateNumber: string;
  missionDate: string; // YYYY-MM-DD
  startTime: string; // HH:mm
  endTime?: string;
  startMileage: number;
  endMileage?: number;
  totalDistance?: number;
  driverName: string;
  crewNames?: string;
  missionType: VehicleMissionType;
  missionDetail: string;
  originLocation?: string;
  destinationLocation?: string;
  startLat?: number;
  startLng?: number;
  endLat?: number;
  endLng?: number;
  status: 'active' | 'completed' | 'cancelled';
  notes?: string;
  createdBy: string;
  createdAt?: string;
  updatedAt?: string;
}

export type FuelType = 'ดีเซล' | 'แก๊สโซฮอล์ 95' | 'แก๊สโซฮอล์ 91' | 'E20' | 'NGV/EV';

export interface FuelLogRecord {
  id: string;
  orgId: string;
  vehicleId: string;
  callsign: string;
  plateNumber: string;
  fuelDate: string; // YYYY-MM-DD
  stationName: string;
  fuelType: FuelType;
  liters: number;
  pricePerLiter: number;
  amount: number;
  mileage: number;
  previousMileage?: number;
  distanceKm?: number;
  kmPerLiter?: number;
  driverName: string;
  receiptRef?: string;
  notes?: string;
  createdBy: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface VehicleTireRecord {
  id: string;
  orgId: string;
  vehicleId: string;
  callsign: string;
  plateNumber: string;
  position: string;
  brand: string;
  model: string;
  size: string;
  installedDate: string; // YYYY-MM-DD
  installedMileage: number;
  replaceIntervalKm: number;
  maxAgeYears: number;
  treadDepthMm: number;
  minTreadDepthMm: number;
  cost: number;
  status: 'active' | 'warning' | 'replaced';
  notes?: string;
  createdBy: string;
  createdAt?: string;
  updatedAt?: string;
}

export type RepairCategory = 'vehicle' | 'medical' | 'office' | 'building';
export type RepairStatus = 'pending' | 'in_progress' | 'external_repair' | 'completed' | 'cancelled';

export interface RepairRequest {
  id: string;
  orgId: string;
  docNumber: string;
  category: RepairCategory;
  subCategory: string;
  assetName: string;
  locationOrPlate?: string;
  issueDescription: string;
  estimatedCost: number;
  status: RepairStatus;
  reporterName: string;
  repairNotes?: string;
  approverSignature?: ElectronicSignature;
  createdBy: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface PavilionAttachment {
  key: string;
  label: string;
  required: boolean;
  verified: boolean;
  fileName?: string;
  fileData?: string;
}

export interface PavilionScheduleRow {
  date: string;
  time: string;
  hostName: string;
}

export interface PavilionRequest {
  id: string;
  orgId: string;
  docNumber: string;
  pavilionName: string;
  applicantName: string;
  relationship: string;
  phone: string;
  checkInDate: string;
  checkInTime?: string;
  checkOutDate: string;
  checkOutTime?: string;
  cremationTemple?: string;
  cremationDate?: string;
  cremationTime?: string;
  ceremonyType: 'thai' | 'chinese' | 'mixed';
  lengJoeiColor?: 'silver' | 'red' | '';
  signageOptions?: string[];
  deceasedName: string;
  deceasedAge?: string;
  deceasedNickname?: string;
  bathingDate?: string;
  schedules?: PavilionScheduleRow[];
  cemeteryLocation?: string;
  cemeteryDate?: string;
  cemeteryTime?: string;
  otherNotes?: string;
  attachments?: PavilionAttachment[];
  status: 'pending' | 'verified' | 'approved' | 'rejected';
  applicantSignature?: ElectronicSignature;
  approverSignature?: ElectronicSignature;
  createdBy: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface FireReliefVictim {
  rowNo: number;
  houseNumber: string;
  fullName: string;
  damageType: 'full' | 'partial' | 'deceased' | 'other';
  maleCount: number;
  femaleCount: number;
  boyCount: number;
  girlCount: number;
  totalCount: number;
  assistanceDetail: string;
  receiverName: string;
}

export interface FireReliefAttachment {
  key: string;
  label: string;
  caseGroup: 'damaged' | 'deceased';
  required: boolean;
  verified: boolean;
  fileName?: string;
  fileData?: string;
}

export interface FireReliefRequest {
  id: string;
  orgId: string;
  docNumber: string; // e.g. อค.02-69/001
  incidentDate: string;
  incidentTime?: string;
  incidentLocation: string;
  certifiedDate?: string;
  victims: FireReliefVictim[];
  fullDamageCases: number;
  fullDamageRate: number;
  partialDamageCases: number;
  partialDamageRate: number;
  deceasedCases?: number;
  deceasedRate?: number;
  riceBagsPerCase: number;
  riceBagTotal: number;
  riceBagPrice: number;
  waterPacksPerCase: number;
  waterPackTotal: number;
  waterPackPrice: number;
  blanketsPerCase: number;
  blanketTotal: number;
  blanketPrice: number;
  extraReliefNote?: string;
  extraReliefValue?: number;
  totalValue: number;
  cashDisbursed: number;
  attachments?: FireReliefAttachment[];
  notes?: string;
  status: 'pending' | 'approved' | 'rejected';
  recorderName?: string;
  approverSignature?: ElectronicSignature;
  createdBy: string;
  createdAt?: string;
  updatedAt?: string;
}

export type NotificationCategory =
  | 'incoming'
  | 'outgoing'
  | 'leave'
  | 'approval'
  | 'loan'
  | 'pavilion'
  | 'repair'
  | 'fire_relief'
  | 'medical_alert'
  | 'fleet_alert'
  | 'kitchen_alert';

export interface NotificationItem {
  id: string;
  orgId: string;
  title: string;
  message: string;
  category: NotificationCategory;
  readBy?: string[];
  createdBy: string;
  createdAt: string;
}

export interface AppSettings {
  id: string;
  orgId: string;
  leaveApprovalSteps: ('supervisor' | 'manager')[];
  customVehicleTypes: string[];
  updatedBy: string;
  updatedAt?: string;
}

export type ModuleKey =
  | 'dashboard'
  | 'incoming'
  | 'outgoing'
  | 'leave'
  | 'medical'
  | 'kitchen'
  | 'fleet'
  | 'repair'
  | 'pavilion'
  | 'fire_relief'
  | 'reports'
  | 'admin';
