import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  ADMIN_BOOTSTRAP_EMAIL,
  DEFAULT_APP_SETTINGS,
  ORG_ID,
  SEED_STAFF,
} from '../data/seedData';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  DEFAULT_ANNUAL_HOLIDAYS,
  DEFAULT_DEPARTMENTS,
  DEFAULT_LEAVE_TYPES,
  hasPermissionAccess,
  mapStatusToRbac,
  mapUserRoleToRbac,
  RBAC_PERMISSIONS,
  RBAC_ROLES,
} from '../lib/rbac';
import {
  AnnualHoliday,
  AppSettings,
  AuditLogEntry,
  DepartmentUnit,
  DocumentAssignment,
  DocumentComment,
  DocumentTrackingLog,
  EquipmentLoan,
  FireReliefRequest,
  FuelLogRecord,
  InventoryItem,
  KitchenMaintenanceRecord,
  KitchenStockItem,
  KitchenStockTransaction,
  LeaveRequest,
  LeaveTypePolicy,
  MedicalMaintenanceLog,
  NotificationCategory,
  NotificationItem,
  PavilionRequest,
  PermissionCode,
  PermissionDefinition,
  RbacRoleCode,
  RegistryDocument,
  RepairRequest,
  RoleDefinition,
  StaffMember,
  UserRole,
  Vehicle,
  VehicleInspection,
  VehicleMaintenanceRecord,
  VehicleMissionRecord,
  VehicleTireRecord,
} from '../types/eoffice';
import { DEFAULT_PIN_SEED_HASH, sha256Hex } from '../utils/crypto';
import { PrintPreviewModal } from '../components/PrintPreviewModal';

const LEGACY_CACHE_KEY = 'rk_eoffice_state_v1';
const CACHE_KEY = 'rk_eoffice_state_v2';
const SAMPLE_PURGED_KEY = 'rk_sample_purged_v2';

const LEGACY_SAMPLE_RECORD_IDS: Record<string, string[]> = {
  incoming_docs: ['inc_001', 'inc_002'],
  outgoing_docs: ['out_001'],
  leave_requests: ['leave_001', 'leave_002'],
  medical_items: ['med_001', 'med_002', 'med_003', 'med_004'],
  medical_loans: ['mloan_001'],
  kitchen_items: ['kit_001', 'kit_002', 'kit_003'],
  kitchen_loans: ['kloan_001'],
  vehicles: ['veh_400', 'veh_401', 'veh_402', 'veh_403', 'veh_404', 'veh_405'],
  repairs: ['rep_001', 'rep_002'],
  pavilion_requests: ['pav_001'],
  notifications: ['notif_init_1'],
};

interface CachedState {
  staff: StaffMember[];
  incomingDocs: RegistryDocument[];
  documentAssignments: DocumentAssignment[];
  documentComments: DocumentComment[];
  documentTracking: DocumentTrackingLog[];
  outgoingDocs: RegistryDocument[];
  leaveRequests: LeaveRequest[];
  medicalItems: InventoryItem[];
  medicalLoans: EquipmentLoan[];
  medicalMaintenanceLogs: MedicalMaintenanceLog[];
  kitchenItems: InventoryItem[];
  kitchenLoans: EquipmentLoan[];
  kitchenMaintenance: KitchenMaintenanceRecord[];
  kitchenStockItems: KitchenStockItem[];
  kitchenStockTxns: KitchenStockTransaction[];
  vehicles: Vehicle[];
  vehicleInspections: VehicleInspection[];
  vehicleMaintenance: VehicleMaintenanceRecord[];
  fuelLogs: FuelLogRecord[];
  vehicleMissions: VehicleMissionRecord[];
  vehicleTires: VehicleTireRecord[];
  repairs: RepairRequest[];
  pavilionRequests: PavilionRequest[];
  fireReliefRequests: FireReliefRequest[];
  notifications: NotificationItem[];
  settings: AppSettings;
}

function getDefaultCache(): CachedState {
  return {
    staff: SEED_STAFF,
    incomingDocs: [],
    documentAssignments: [],
    documentComments: [],
    documentTracking: [],
    outgoingDocs: [],
    leaveRequests: [],
    medicalItems: [],
    medicalLoans: [],
    medicalMaintenanceLogs: [],
    kitchenItems: [],
    kitchenLoans: [],
    kitchenMaintenance: [],
    kitchenStockItems: [],
    kitchenStockTxns: [],
    vehicles: [],
    vehicleInspections: [],
    vehicleMaintenance: [],
    fuelLogs: [],
    vehicleMissions: [],
    vehicleTires: [],
    repairs: [],
    pavilionRequests: [],
    fireReliefRequests: [],
    notifications: [],
    settings: DEFAULT_APP_SETTINGS,
  };
}

function filterOutSampleIds<T extends { id: string }>(items: unknown, sampleIds: string[]): T[] {
  if (!Array.isArray(items)) return [];
  const sampleSet = new Set(sampleIds);
  return items.filter((item): item is T => Boolean(item && typeof item === 'object' && 'id' in item && !sampleSet.has((item as { id: string }).id)));
}

function loadLocalCache(): CachedState {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return { ...getDefaultCache(), ...parsed };
    }
    const legacyRaw = localStorage.getItem(LEGACY_CACHE_KEY);
    if (legacyRaw) {
      const parsed = JSON.parse(legacyRaw);
      const cleaned: CachedState = {
        ...getDefaultCache(),
        staff: Array.isArray(parsed.staff) && parsed.staff.length > 0 ? parsed.staff : SEED_STAFF,
        incomingDocs: filterOutSampleIds<RegistryDocument>(parsed.incomingDocs, LEGACY_SAMPLE_RECORD_IDS.incoming_docs),
        outgoingDocs: filterOutSampleIds<RegistryDocument>(parsed.outgoingDocs, LEGACY_SAMPLE_RECORD_IDS.outgoing_docs),
        leaveRequests: filterOutSampleIds<LeaveRequest>(parsed.leaveRequests, LEGACY_SAMPLE_RECORD_IDS.leave_requests),
        medicalItems: filterOutSampleIds<InventoryItem>(parsed.medicalItems, LEGACY_SAMPLE_RECORD_IDS.medical_items),
        medicalLoans: filterOutSampleIds<EquipmentLoan>(parsed.medicalLoans, LEGACY_SAMPLE_RECORD_IDS.medical_loans),
        kitchenItems: filterOutSampleIds<InventoryItem>(parsed.kitchenItems, LEGACY_SAMPLE_RECORD_IDS.kitchen_items),
        kitchenLoans: filterOutSampleIds<EquipmentLoan>(parsed.kitchenLoans, LEGACY_SAMPLE_RECORD_IDS.kitchen_loans),
        vehicles: filterOutSampleIds<Vehicle>(parsed.vehicles, LEGACY_SAMPLE_RECORD_IDS.vehicles),
        vehicleInspections: Array.isArray(parsed.vehicleInspections) ? parsed.vehicleInspections : [],
        repairs: filterOutSampleIds<RepairRequest>(parsed.repairs, LEGACY_SAMPLE_RECORD_IDS.repairs),
        pavilionRequests: filterOutSampleIds<PavilionRequest>(parsed.pavilionRequests, LEGACY_SAMPLE_RECORD_IDS.pavilion_requests),
        notifications: filterOutSampleIds<NotificationItem>(parsed.notifications, LEGACY_SAMPLE_RECORD_IDS.notifications),
        settings: parsed.settings || DEFAULT_APP_SETTINGS,
      };
      localStorage.setItem(CACHE_KEY, JSON.stringify(cleaned));
      localStorage.removeItem(LEGACY_CACHE_KEY);
      return cleaned;
    }
    return getDefaultCache();
  } catch {
    return getDefaultCache();
  }
}

function saveLocalCache(state: CachedState) {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors
  }
}

const PERSISTED_ARRAY_KEYS: (keyof Omit<CachedState, 'settings'>)[] = [
  'staff',
  'incomingDocs',
  'documentAssignments',
  'documentComments',
  'documentTracking',
  'outgoingDocs',
  'leaveRequests',
  'medicalItems',
  'medicalLoans',
  'medicalMaintenanceLogs',
  'kitchenItems',
  'kitchenLoans',
  'kitchenMaintenance',
  'kitchenStockItems',
  'kitchenStockTxns',
  'vehicles',
  'vehicleInspections',
  'vehicleMaintenance',
  'fuelLogs',
  'vehicleMissions',
  'vehicleTires',
  'repairs',
  'pavilionRequests',
  'fireReliefRequests',
  'notifications',
];

function mergeRecordArrays<T extends { id: string; createdAt?: string; updatedAt?: string }>(
  primary: T[],
  secondary: T[],
  deletedIds: string[] = []
): T[] {
  const deletedSet = new Set(deletedIds);
  const map = new Map<string, T>();
  for (const item of primary) {
    if (item && item.id && !deletedSet.has(item.id)) {
      map.set(item.id, item);
    }
  }
  for (const item of secondary) {
    if (!item || !item.id || deletedSet.has(item.id)) continue;
    const prev = map.get(item.id);
    if (!prev) {
      map.set(item.id, item);
    } else {
      const prevTime = Date.parse(String(prev.updatedAt || prev.createdAt || '')) || 0;
      const nextTime = Date.parse(String(item.updatedAt || item.createdAt || '')) || 0;
      map.set(item.id, nextTime > prevTime ? { ...prev, ...item } : prev);
    }
  }
  return Array.from(map.values());
}

async function postJsonSafe(url: string, payload: unknown): Promise<Response | null> {
  try {
    return await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
  } catch {
    return null;
  }
}

function normalizeTimestamp(val: unknown): string {
  if (!val) return new Date().toISOString();
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (typeof val === 'object' && val !== null && 'toDate' in val && typeof (val as { toDate: () => Date }).toDate === 'function') {
    return (val as { toDate: () => Date }).toDate().toISOString();
  }
  if (typeof val === 'string') return val;
  return new Date().toISOString();
}

function playNotificationChime() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    [587.33, 880].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.11);
      gain.gain.setValueAtTime(0.06, now + idx * 0.11);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.11 + 0.25);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.11);
      osc.stop(now + idx * 0.11 + 0.26);
    });
  } catch {
    // Audio playback blocked before interaction
  }
}

export interface EOfficeContextValue extends CachedState {
  firebaseUser: User | null;
  authReady: boolean;
  isCloudSynced: boolean;
  isOnline: boolean;
  currentStaff: StaffMember | null;
  apiToken: string | null;
  rbacRoles: RoleDefinition[];
  rbacPermissions: PermissionDefinition[];
  departments: DepartmentUnit[];
  leaveTypes: LeaveTypePolicy[];
  annualHolidays: AnnualHoliday[];
  auditLogs: AuditLogEntry[];
  soundEnabled: boolean;
  setSoundEnabled: (enabled: boolean) => void;
  loginWithGoogle: () => Promise<{ ok: boolean; error?: string }>;
  loginWithPassword: (username: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  loginWithCredentials: (identifier: string, pin: string, mode: 'code' | 'email') => Promise<{ ok: boolean; error?: string }>;
  switchDutyStaff: (staffId: string, pin?: string) => Promise<{ ok: boolean; error?: string }>;
  changeOwnPin: (oldPin: string, newPin: string) => Promise<{ ok: boolean; error?: string }>;
  logout: () => Promise<void>;
  ensureApiToken: () => Promise<string | null>;
  apiRequest: <T = unknown>(url: string, init?: RequestInit) => Promise<{ ok: boolean; status: number; data?: T; message?: string }>;
  hasRbacPermission: (permission: PermissionCode) => boolean;
  setRbacRolesState: React.Dispatch<React.SetStateAction<RoleDefinition[]>>;
  setRbacPermissionsState: React.Dispatch<React.SetStateAction<PermissionDefinition[]>>;
  setDepartmentsState: React.Dispatch<React.SetStateAction<DepartmentUnit[]>>;
  setLeaveTypesState: React.Dispatch<React.SetStateAction<LeaveTypePolicy[]>>;
  setAnnualHolidaysState: React.Dispatch<React.SetStateAction<AnnualHoliday[]>>;
  setAuditLogsState: React.Dispatch<React.SetStateAction<AuditLogEntry[]>>;
  pushNotification: (title: string, message: string, category: NotificationCategory) => Promise<void>;
  markAllNotificationsRead: () => Promise<void>;
  saveRecord: <T extends { id: string }>(collectionName: string, record: T, isNew: boolean) => Promise<void>;
  removeRecord: (collectionName: string, id: string) => Promise<void>;
  saveStaffMember: (member: StaffMember, isNew: boolean) => Promise<void>;
  deleteStaffMember: (staffId: string) => Promise<void>;
  updateAppSettings: (next: AppSettings) => Promise<void>;
  exportBackupJson: () => Promise<void>;
  importBackupJson: (jsonText: string) => Promise<{ ok: boolean; restoredCount: number; error?: string }>;
  openPrintPreview: (
    title: string,
    fileName: string,
    htmlContent: string,
    orientation?: 'portrait' | 'landscape'
  ) => void;
  canApproveTier1: boolean;
  canApproveTier2: boolean;
  canManageRegistry: boolean;
  canDeleteRegistry: boolean;
  canManageUsers: boolean;
}

const EOfficeContext = createContext<EOfficeContextValue | null>(null);

export const EOfficeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [cache, setCache] = useState<CachedState>(() => loadLocalCache());
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isOnline, setIsOnline] = useState(() => (typeof navigator !== 'undefined' ? navigator.onLine : true));
  const [apiToken, setApiToken] = useState<string | null>(null);
  const [rbacRoles, setRbacRolesState] = useState<RoleDefinition[]>(RBAC_ROLES);
  const [rbacPermissions, setRbacPermissionsState] = useState<PermissionDefinition[]>(RBAC_PERMISSIONS);
  const [departments, setDepartmentsState] = useState<DepartmentUnit[]>(DEFAULT_DEPARTMENTS);
  const [leaveTypes, setLeaveTypesState] = useState<LeaveTypePolicy[]>(DEFAULT_LEAVE_TYPES);
  const [annualHolidays, setAnnualHolidaysState] = useState<AnnualHoliday[]>(DEFAULT_ANNUAL_HOLIDAYS);
  const [auditLogs, setAuditLogsState] = useState<AuditLogEntry[]>([]);
  const [currentStaffId, setCurrentStaffId] = useState<string | null>(() => {
    try {
      return localStorage.getItem('rk_active_staff_id');
    } catch {
      return null;
    }
  });
  const [soundEnabled, setSoundEnabledState] = useState<boolean>(() => {
    try {
      return localStorage.getItem('rk_notif_sound') !== 'false';
    } catch {
      return true;
    }
  });

  const [printModal, setPrintModal] = useState<{
    open: boolean;
    title: string;
    fileName: string;
    htmlContent: string;
    orientation: 'portrait' | 'landscape';
  }>({ open: false, title: '', fileName: 'document', htmlContent: '', orientation: 'portrait' });

  const prevNotifCountRef = useRef<number>(cache.notifications.length);
  const seededCloudRef = useRef(false);
  const deletedIdsRef = useRef<Record<string, string[]>>({});
  const cloudSyncTimerRef = useRef<number | null>(null);
  const apiTokenRef = useRef<string | null>(null);

  const applyApiToken = useCallback((token: string | null) => {
    apiTokenRef.current = token;
    setApiToken(token);
  }, []);

  const updateCache = useCallback((updater: (prev: CachedState) => CachedState) => {
    setCache((prev) => {
      const next = updater(prev);
      saveLocalCache(next);
      return next;
    });
  }, []);

  // Hydrate persistent state from server volume (/app/data) on startup
  useEffect(() => {
    let cancelled = false;
    const hydrateFromServer = async () => {
      try {
        const res = await fetch('/api/storage/state');
        if (!res.ok) return;
        const data = (await res.json()) as {
          ok?: boolean;
          store?: Partial<CachedState> & {
            deletedIds?: Record<string, string[]>;
            roles?: RoleDefinition[];
            permissions?: PermissionDefinition[];
            departments?: DepartmentUnit[];
            leaveTypes?: LeaveTypePolicy[];
            annualHolidays?: AnnualHoliday[];
            auditLogs?: AuditLogEntry[];
          };
        };
        if (!data.ok || !data.store || cancelled) return;

        const serverStore = data.store;
        if (serverStore.deletedIds && typeof serverStore.deletedIds === 'object') {
          deletedIdsRef.current = serverStore.deletedIds;
        }
        if (Array.isArray(serverStore.roles) && serverStore.roles.length > 0) {
          setRbacRolesState(serverStore.roles);
        }
        if (Array.isArray(serverStore.permissions) && serverStore.permissions.length > 0) {
          setRbacPermissionsState(serverStore.permissions);
        }
        if (Array.isArray(serverStore.departments) && serverStore.departments.length > 0) {
          setDepartmentsState(serverStore.departments);
        }
        if (Array.isArray(serverStore.leaveTypes) && serverStore.leaveTypes.length > 0) {
          setLeaveTypesState(serverStore.leaveTypes);
        }
        if (Array.isArray(serverStore.annualHolidays) && serverStore.annualHolidays.length > 0) {
          setAnnualHolidaysState(serverStore.annualHolidays);
        }
        if (Array.isArray(serverStore.auditLogs)) {
          setAuditLogsState(serverStore.auditLogs);
        }

        let mergedForSync: CachedState | null = null;
        updateCache((prev) => {
          const next: CachedState = { ...prev };
          for (const key of PERSISTED_ARRAY_KEYS) {
            const serverArr = Array.isArray(serverStore[key]) ? (serverStore[key] as Array<{ id: string }>) : [];
            const prevArr = Array.isArray(prev[key]) ? (prev[key] as Array<{ id: string }>) : [];
            if (key === 'staff') {
              const delStaff = serverStore.deletedIds?.staff || [];
              next.staff =
                serverArr.length > 0
                  ? mergeRecordArrays(serverArr as StaffMember[], prevArr as StaffMember[], delStaff)
                  : prev.staff;
            } else {
              (next[key] as Array<{ id: string }>) = mergeRecordArrays(
                serverArr,
                prevArr,
                []
              );
            }
          }
          if (serverStore.settings && typeof serverStore.settings === 'object') {
            next.settings = { ...DEFAULT_APP_SETTINGS, ...serverStore.settings };
          }
          mergedForSync = next;
          return next;
        });

        if (mergedForSync) {
          void postJsonSafe('/api/storage/sync', { state: mergedForSync, mode: 'merge' });
        }
      } catch {
        // Offline or static-only mode; localStorage & Firestore remain active
      }
    };

    void hydrateFromServer();
    return () => {
      cancelled = true;
    };
  }, [updateCache]);

  const setSoundEnabled = useCallback((enabled: boolean) => {
    setSoundEnabledState(enabled);
    try {
      localStorage.setItem('rk_notif_sound', String(enabled));
    } catch {
      // ignore
    }
  }, []);

  // Online / Offline listeners
  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  const exchangeFirebaseToken = useCallback(async (user: User): Promise<string | null> => {
    try {
      if (!user.emailVerified) return null;
      const idToken = await user.getIdToken();
      const resp = await fetch('/api/auth/firebase-token', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: JSON.stringify({ idToken }),
      });
      if (!resp.ok) return null;
      const data = (await resp.json()) as { success?: boolean; token?: string };
      if (data.success && data.token) {
        applyApiToken(data.token);
        return data.token;
      }
      return null;
    } catch {
      return null;
    }
  }, [applyApiToken]);

  const ensureApiToken = useCallback(async (): Promise<string | null> => {
    if (apiTokenRef.current) return apiTokenRef.current;
    const user = auth.currentUser;
    if (user && user.emailVerified) {
      return exchangeFirebaseToken(user);
    }
    return null;
  }, [exchangeFirebaseToken]);

  // Firebase Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      setAuthReady(true);
      if (user?.email?.toLowerCase() === ADMIN_BOOTSTRAP_EMAIL) {
        setCurrentStaffId('staff_01');
        try {
          localStorage.setItem('rk_active_staff_id', 'staff_01');
        } catch {
          // ignore
        }
      }
      if (user && user.emailVerified) {
        void exchangeFirebaseToken(user);
      }
    });
    return () => unsub();
  }, [exchangeFirebaseToken]);

  // Sync full employee directory from RBAC server whenever apiToken is acquired
  useEffect(() => {
    if (!apiToken) return;
    let cancelled = false;
    const syncEmployeesFromApi = async () => {
      try {
        const resp = await fetch('/api/employees?includeDeleted=true', {
          headers: {
            Authorization: `Bearer ${apiToken}`,
            'X-Requested-With': 'XMLHttpRequest',
          },
        });
        if (!resp.ok || cancelled) return;
        const json = (await resp.json()) as { success?: boolean; employees?: StaffMember[] };
        if (!json.success || !Array.isArray(json.employees) || cancelled) return;
        const delStaff = new Set(deletedIdsRef.current.staff || []);
        updateCache((prev) => ({
          ...prev,
          staff: mergeRecordArrays(
            json.employees!.map((emp) => {
              const prevMatch = prev.staff.find((s) => s.id === emp.id);
              return {
                ...(prevMatch || {}),
                ...emp,
                pinHash: prevMatch?.pinHash || DEFAULT_PIN_SEED_HASH,
              };
            }),
            prev.staff,
            Array.from(delStaff)
          ),
        }));
      } catch {
        // Ignore transient offline error
      }
    };
    void syncEmployeesFromApi();
    return () => {
      cancelled = true;
    };
  }, [apiToken, updateCache]);

  const isCloudSynced = Boolean(firebaseUser && firebaseUser.emailVerified);

  // Seed core roles, settings & real staff directory when Admin signs in for the first time,
  // and purge any previously-seeded sample operational records from Firestore.
  const seedFirestoreIfEmpty = useCallback(async (user: User) => {
    if (seededCloudRef.current) return;
    if (user.email?.toLowerCase() !== ADMIN_BOOTSTRAP_EMAIL) return;
    seededCloudRef.current = true;

    try {
      const staffSnap = await getDocs(
        query(collection(db, 'staff_directory'), where('orgId', '==', ORG_ID))
      );
      if (staffSnap.empty) {
        // Seed Role for Admin
        await setDoc(doc(db, 'roles', user.uid), {
          uid: user.uid,
          email: user.email,
          role: 'Admin',
          staffId: 'staff_01',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        // Seed App Settings
        await setDoc(doc(db, 'app_settings', DEFAULT_APP_SETTINGS.id), {
          ...DEFAULT_APP_SETTINGS,
          updatedBy: user.uid,
          updatedAt: serverTimestamp(),
        });

        // Seed Staff Directory + Staff Private
        for (const s of SEED_STAFF) {
          await setDoc(doc(db, 'staff_directory', s.id), {
            id: s.id,
            orgId: ORG_ID,
            employeeCode: s.employeeCode,
            fullName: s.fullName,
            department: s.department,
            position: s.position,
            startDate: s.startDate,
            role: s.role,
            status: s.status,
            ...(s.id === 'staff_01' ? { authUid: user.uid } : {}),
            createdBy: user.uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });

          await setDoc(doc(db, 'staff_private', s.id), {
            staffId: s.id,
            ...(s.id === 'staff_01' ? { authUid: user.uid } : {}),
            email: s.email,
            phone: s.phone,
            pinHash: s.pinHash,
            updatedAt: serverTimestamp(),
          });
        }
      }

      // One-time cleanup of legacy sample records in Firestore if previously seeded
      let alreadyPurged = false;
      try {
        alreadyPurged = localStorage.getItem(SAMPLE_PURGED_KEY) === 'true';
      } catch {
        alreadyPurged = false;
      }
      if (!alreadyPurged) {
        const deletes: Promise<void>[] = [];
        for (const [colName, ids] of Object.entries(LEGACY_SAMPLE_RECORD_IDS)) {
          for (const docId of ids) {
            deletes.push(deleteDoc(doc(db, colName, docId)).catch(() => undefined));
          }
        }
        await Promise.all(deletes);
        try {
          localStorage.setItem(SAMPLE_PURGED_KEY, 'true');
        } catch {
          // ignore
        }
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'seed_initial_data');
    }
  }, []);

  // Attach Real-Time Firestore listeners ONLY when verified user is signed in
  useEffect(() => {
    if (!firebaseUser || !firebaseUser.emailVerified) return;

    seedFirestoreIfEmpty(firebaseUser);

    const orgWhere = where('orgId', '==', ORG_ID);
    const unsubs: (() => void)[] = [];

    // Staff directory + private merge
    let latestDir: Partial<StaffMember>[] = [];
    let latestPrivate: Record<string, { email?: string; phone?: string; pinHash?: string; authUid?: string }> = {};

    const mergeStaff = () => {
      if (latestDir.length === 0) return;
      const delStaff = new Set(deletedIdsRef.current.staff || []);
      updateCache((prev) => {
        const cloudIds = new Set<string>();
        const mergedFromCloud: StaffMember[] = latestDir
          .filter((d) => Boolean(d.id && !delStaff.has(d.id)))
          .map((d) => {
            cloudIds.add(d.id!);
            const priv = latestPrivate[d.id!] || {};
            const existing = prev.staff.find((s) => s.id === d.id);
            const isLegacyAdminDoc =
              d.id === 'staff_01' &&
              (d.fullName === 'ผู้ดูแลระบบ' || d.employeeCode === '1');
            const combined: StaffMember = {
              ...(existing || {}),
              ...(d as StaffMember),
              ...(isLegacyAdminDoc
                ? {
                    employeeCode: 'ADM0001',
                    username: 'krisphipat.admin',
                    fullName: 'นายกริชพิพัฒน์ สลับทอง',
                    prefix: 'นาย',
                    firstName: 'กริชพิพัฒน์',
                    lastName: 'สลับทอง',
                    position: 'Admin / System Administrator',
                    rbacRole: 'SUPER_ADMIN' as RbacRoleCode,
                  }
                : {}),
              email: priv.email ?? existing?.email ?? '',
              phone: priv.phone ?? existing?.phone ?? '',
              pinHash: priv.pinHash || existing?.pinHash || DEFAULT_PIN_SEED_HASH,
              authUid: priv.authUid ?? d.authUid ?? existing?.authUid,
            };
            return {
              ...combined,
              rbacRole: mapUserRoleToRbac(combined.role, combined.rbacRole),
              rbacStatus: mapStatusToRbac(combined.status, combined.rbacStatus),
            };
          });
        const localOnlyStaff = prev.staff.filter(
          (s) => s && s.id && !cloudIds.has(s.id) && !delStaff.has(s.id)
        );
        return { ...prev, staff: [...mergedFromCloud, ...localOnlyStaff] };
      });
    };

    unsubs.push(
      onSnapshot(
        query(collection(db, 'staff_directory'), orgWhere),
        (snap) => {
          latestDir = snap.docs.map((docSnap) => {
            const d = docSnap.data();
            return {
              ...d,
              id: docSnap.id,
              createdAt: normalizeTimestamp(d.createdAt),
              updatedAt: normalizeTimestamp(d.updatedAt),
            } as Partial<StaffMember>;
          });
          mergeStaff();
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'staff_directory')
      )
    );

    const isBootstrapAdminUser = firebaseUser.email?.toLowerCase() === ADMIN_BOOTSTRAP_EMAIL;
    const privQuery = isBootstrapAdminUser
      ? collection(db, 'staff_private')
      : query(collection(db, 'staff_private'), where('authUid', '==', firebaseUser.uid));

    unsubs.push(
      onSnapshot(
        privQuery,
        (snap) => {
          const map: typeof latestPrivate = {};
          snap.docs.forEach((docSnap) => {
            const d = docSnap.data();
            map[docSnap.id] = {
              email: d.email,
              phone: d.phone,
              pinHash: d.pinHash,
              authUid: d.authUid,
            };
          });
          latestPrivate = map;
          mergeStaff();
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'staff_private')
      )
    );

    const scheduleMirrorToVolume = (nextState: CachedState) => {
      if (cloudSyncTimerRef.current) {
        window.clearTimeout(cloudSyncTimerRef.current);
      }
      cloudSyncTimerRef.current = window.setTimeout(() => {
        void postJsonSafe('/api/storage/sync', { state: nextState, mode: 'merge' });
      }, 600);
    };

    const subscribeCol = <K extends keyof CachedState>(
      colName: string,
      stateKey: K
    ) => {
      unsubs.push(
        onSnapshot(
          query(collection(db, colName), orgWhere),
          (snap) => {
            const cloudItems = snap.docs.map((docSnap) => {
              const d = docSnap.data();
              return {
                ...d,
                id: docSnap.id,
                createdAt: normalizeTimestamp(d.createdAt),
                ...(d.updatedAt ? { updatedAt: normalizeTimestamp(d.updatedAt) } : {}),
              };
            });
            const deletedIds = deletedIdsRef.current[colName] || [];
            updateCache((prev) => {
              const localArr = Array.isArray(prev[stateKey])
                ? (prev[stateKey] as unknown as Array<{ id: string; createdBy?: string }>)
                : [];
              const cloudIds = new Set(cloudItems.map((i) => i.id));
              const unsyncedLocal = localArr.filter(
                (item) =>
                  item &&
                  item.id &&
                  !cloudIds.has(item.id) &&
                  !deletedIds.includes(item.id) &&
                  item.createdBy === 'local'
              );
              const nextState = { ...prev, [stateKey]: [...cloudItems, ...unsyncedLocal] };
              scheduleMirrorToVolume(nextState);
              return nextState;
            });
          },
          (err) => handleFirestoreError(err, OperationType.LIST, colName)
        )
      );
    };

    subscribeCol('incoming_docs', 'incomingDocs');
    subscribeCol('document_assignments', 'documentAssignments');
    subscribeCol('document_comments', 'documentComments');
    subscribeCol('document_tracking', 'documentTracking');
    subscribeCol('outgoing_docs', 'outgoingDocs');
    subscribeCol('leave_requests', 'leaveRequests');
    subscribeCol('medical_items', 'medicalItems');
    subscribeCol('medical_loans', 'medicalLoans');
    subscribeCol('medical_maintenance_logs', 'medicalMaintenanceLogs');
    subscribeCol('kitchen_items', 'kitchenItems');
    subscribeCol('kitchen_loans', 'kitchenLoans');
    subscribeCol('kitchen_maintenance', 'kitchenMaintenance');
    subscribeCol('kitchen_stock', 'kitchenStockItems');
    subscribeCol('kitchen_stock_txns', 'kitchenStockTxns');
    subscribeCol('vehicles', 'vehicles');
    subscribeCol('vehicle_inspections', 'vehicleInspections');
    subscribeCol('maintenance', 'vehicleMaintenance');
    subscribeCol('fuel_logs', 'fuelLogs');
    subscribeCol('vehicle_missions', 'vehicleMissions');
    subscribeCol('vehicle_tires', 'vehicleTires');
    subscribeCol('repairs', 'repairs');
    subscribeCol('pavilion_requests', 'pavilionRequests');
    subscribeCol('fire_relief_requests', 'fireReliefRequests');
    subscribeCol('notifications', 'notifications');

    unsubs.push(
      onSnapshot(
        query(collection(db, 'app_settings'), orgWhere),
        (snap) => {
          if (!snap.empty) {
            const d = snap.docs[0].data();
            updateCache((prev) => ({
              ...prev,
              settings: {
                ...DEFAULT_APP_SETTINGS,
                ...d,
                id: snap.docs[0].id,
                updatedAt: normalizeTimestamp(d.updatedAt),
              },
            }));
          }
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'app_settings')
      )
    );

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [firebaseUser, seedFirestoreIfEmpty, updateCache]);

  // Trigger notification sound when new notification arrives
  useEffect(() => {
    if (cache.notifications.length > prevNotifCountRef.current && soundEnabled) {
      playNotificationChime();
    }
    prevNotifCountRef.current = cache.notifications.length;
  }, [cache.notifications.length, soundEnabled]);

  const currentStaff = cache.staff.find((s) => s.id === currentStaffId) || null;

  const loginWithGoogle = async (): Promise<{ ok: boolean; error?: string }> => {
    try {
      const result = await signInWithPopup(auth, googleProvider);
      const email = result.user.email?.toLowerCase() || '';
      const matched =
        email === ADMIN_BOOTSTRAP_EMAIL
          ? cache.staff.find((s) => s.id === 'staff_01') || cache.staff[0]
          : cache.staff.find((s) => s.email.toLowerCase() === email);

      if (matched) {
        if (matched.status === 'Inactive') {
          await signOut(auth);
          return { ok: false, error: 'บัญชีผู้ใช้งานนี้ถูกระงับสิทธิ์ชั่วคราว กรุณาติดต่อ Admin' };
        }
        setCurrentStaffId(matched.id);
        localStorage.setItem('rk_active_staff_id', matched.id);
      } else {
        // Fallback to Staff profile for verified Google Workspace account not yet in directory
        const guestStaff: StaffMember = {
          id: `staff_g_${result.user.uid.slice(0, 8)}`,
          orgId: ORG_ID,
          employeeCode: 'GW-USER',
          fullName: result.user.displayName || email,
          email,
          phone: '-',
          department: 'Google Workspace',
          position: 'ผู้ใช้งานภายนอก/สมาชิกใหม่',
          startDate: new Date().toISOString().slice(0, 10),
          role: 'Staff',
          status: 'Active',
          pinHash: '',
          authUid: result.user.uid,
          createdBy: result.user.uid,
        };
        updateCache((prev) => ({
          ...prev,
          staff: prev.staff.some((s) => s.id === guestStaff.id)
            ? prev.staff
            : [...prev.staff, guestStaff],
        }));
        setCurrentStaffId(guestStaff.id);
        localStorage.setItem('rk_active_staff_id', guestStaff.id);
      }
      if (result.user.emailVerified) {
        void exchangeFirebaseToken(result.user);
      }
      return { ok: true };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'ไม่สามารถเข้าสู่ระบบด้วย Google Workspace ได้';
      return { ok: false, error: msg };
    }
  };

  const loginWithPassword = async (
    username: string,
    password: string
  ): Promise<{ ok: boolean; error?: string }> => {
    try {
      const resp = await fetch('/api/auth/login', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: JSON.stringify({ username: username.trim(), password }),
      });
      const data = (await resp.json()) as {
        success?: boolean;
        token?: string;
        user?: StaffMember;
        message?: string;
      };
      if (!resp.ok || !data.success || !data.token || !data.user) {
        return { ok: false, error: data.message || 'ชื่อผู้ใช้งานหรือรหัสผ่านไม่ถูกต้อง' };
      }

      applyApiToken(data.token);
      updateCache((prev) => {
        const existing = prev.staff.find((s) => s.id === data.user!.id);
        const mergedStaff: StaffMember = {
          ...(existing || {}),
          ...data.user!,
          pinHash: existing?.pinHash || '',
        };
        const exists = prev.staff.some((s) => s.id === mergedStaff.id);
        return {
          ...prev,
          staff: exists
            ? prev.staff.map((s) => (s.id === mergedStaff.id ? mergedStaff : s))
            : [mergedStaff, ...prev.staff],
        };
      });
      setCurrentStaffId(data.user.id);
      try {
        localStorage.setItem('rk_active_staff_id', data.user.id);
      } catch {
        // ignore
      }
      return { ok: true };
    } catch {
      return { ok: false, error: 'ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ยืนยันตัวตนได้' };
    }
  };

  const loginWithCredentials = async (
    identifier: string,
    pin: string,
    mode: 'code' | 'email'
  ): Promise<{ ok: boolean; error?: string }> => {
    const cleanId = identifier.trim().toLowerCase();
    const matched = cache.staff.find(
      (s) =>
        s.rbacStatus !== 'DELETED' &&
        (mode === 'code'
          ? s.employeeCode.toLowerCase() === cleanId
          : s.email.toLowerCase() === cleanId)
    );
    if (!matched) {
      return { ok: false, error: mode === 'code' ? 'ไม่พบรหัสพนักงานในระบบ' : 'ไม่พบอีเมลนี้ในระบบ' };
    }
    if (matched.status === 'Inactive' || (matched.rbacStatus && matched.rbacStatus !== 'ACTIVE')) {
      return { ok: false, error: 'บัญชีนี้ถูกระงับสิทธิ์การใช้งาน กรุณาติดต่อผู้ดูแลระบบ' };
    }
    const enteredHash = await sha256Hex(pin.trim());
    if (enteredHash !== matched.pinHash) {
      return { ok: false, error: 'รหัส PIN ไม่ถูกต้อง (ค่าเริ่มต้นระบบคือ 123456)' };
    }

    // Best-effort obtain server JWT seamlessly in memory for RBAC API calls
    try {
      const resp = await fetch('/api/auth/login', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: JSON.stringify({
          username: matched.username || matched.employeeCode,
          password: pin.trim(),
        }),
      });
      if (resp.ok) {
        const data = (await resp.json()) as { success?: boolean; token?: string };
        if (data.success && data.token) {
          applyApiToken(data.token);
        }
      }
    } catch {
      // Offline cache login continues
    }

    setCurrentStaffId(matched.id);
    localStorage.setItem('rk_active_staff_id', matched.id);
    return { ok: true };
  };

  const switchDutyStaff = async (staffId: string, pin?: string): Promise<{ ok: boolean; error?: string }> => {
    const target = cache.staff.find((s) => s.id === staffId);
    if (!target || target.rbacStatus === 'DELETED') return { ok: false, error: 'ไม่พบข้อมูลบุคลากร' };
    if (target.status === 'Inactive' || (target.rbacStatus && target.rbacStatus !== 'ACTIVE')) {
      return { ok: false, error: 'บุคลากรนี้ถูกระงับสิทธิ์การใช้งาน' };
    }
    const isAdminActor =
      currentStaff?.role === 'Admin' ||
      currentStaff?.rbacRole === 'SUPER_ADMIN' ||
      currentStaff?.rbacRole === 'ADMIN';
    if (!isAdminActor && pin !== undefined) {
      const hash = await sha256Hex(pin.trim());
      if (hash !== target.pinHash) return { ok: false, error: 'รหัส PIN สำหรับสลับเวรไม่ถูกต้อง' };
    }

    if (pin && pin.trim()) {
      try {
        const resp = await fetch('/api/auth/login', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Requested-With': 'XMLHttpRequest',
          },
          body: JSON.stringify({
            username: target.username || target.employeeCode,
            password: pin.trim(),
          }),
        });
        if (resp.ok) {
          const data = (await resp.json()) as { success?: boolean; token?: string };
          applyApiToken(data.success && data.token ? data.token : null);
        } else {
          applyApiToken(null);
        }
      } catch {
        applyApiToken(null);
      }
    } else if (target.id !== currentStaff?.id) {
      applyApiToken(null);
    }

    setCurrentStaffId(target.id);
    localStorage.setItem('rk_active_staff_id', target.id);
    return { ok: true };
  };

  const changeOwnPin = async (oldPin: string, newPin: string): Promise<{ ok: boolean; error?: string }> => {
    if (!currentStaff) return { ok: false, error: 'ไม่พบผู้ใช้งานปัจจุบัน' };
    if (newPin.trim().length < 4) return { ok: false, error: 'รหัส PIN ใหม่ต้องมีอย่างน้อย 4 หลัก' };
    const oldHash = await sha256Hex(oldPin.trim());
    if (oldHash !== currentStaff.pinHash) {
      return { ok: false, error: 'รหัส PIN เดิมไม่ถูกต้อง' };
    }
    const newHash = await sha256Hex(newPin.trim());
    const updated: StaffMember = { ...currentStaff, pinHash: newHash };
    await saveStaffMember(updated, false);
    return { ok: true };
  };

  const logout = async () => {
    const tokenSnapshot = apiTokenRef.current || apiToken;
    applyApiToken(null);
    setCurrentStaffId(null);
    localStorage.removeItem('rk_active_staff_id');
    if (tokenSnapshot) {
      void fetch('/api/auth/logout', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${tokenSnapshot}`,
          'X-Requested-With': 'XMLHttpRequest',
        },
      }).catch(() => undefined);
    }
    if (auth.currentUser) {
      await signOut(auth);
    }
  };

  const apiRequest = useCallback(
    async <T = unknown,>(
      url: string,
      init: RequestInit = {}
    ): Promise<{ ok: boolean; status: number; data?: T; message?: string }> => {
      try {
        const headers = new Headers(init.headers);
        headers.set('X-Requested-With', 'XMLHttpRequest');
        if (init.body && !headers.has('Content-Type')) {
          headers.set('Content-Type', 'application/json');
        }
        let activeToken = apiTokenRef.current || apiToken;
        if (!activeToken && auth.currentUser?.emailVerified) {
          activeToken = await exchangeFirebaseToken(auth.currentUser);
        }
        if (activeToken) {
          headers.set('Authorization', `Bearer ${activeToken}`);
        }
        const resp = await fetch(url, { ...init, headers });
        const json = (await resp.json().catch(() => ({}))) as T & {
          success?: boolean;
          message?: string;
        };
        if (!resp.ok) {
          return {
            ok: false,
            status: resp.status,
            data: json,
            message: json.message || `เกิดข้อผิดพลาด (${resp.status})`,
          };
        }
        return { ok: true, status: resp.status, data: json };
      } catch (err) {
        return {
          ok: false,
          status: 0,
          message: err instanceof Error ? err.message : 'ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้',
        };
      }
    },
    [apiToken, exchangeFirebaseToken]
  );

  const mapStateKey = (colName: string): keyof CachedState | null => {
    const map: Record<string, keyof CachedState> = {
      incoming_docs: 'incomingDocs',
      document_assignments: 'documentAssignments',
      document_comments: 'documentComments',
      document_tracking: 'documentTracking',
      outgoing_docs: 'outgoingDocs',
      leave_requests: 'leaveRequests',
      medical_items: 'medicalItems',
      medical_loans: 'medicalLoans',
      medical_maintenance_logs: 'medicalMaintenanceLogs',
      kitchen_items: 'kitchenItems',
      kitchen_loans: 'kitchenLoans',
      kitchen_maintenance: 'kitchenMaintenance',
      kitchen_stock: 'kitchenStockItems',
      kitchen_stock_txns: 'kitchenStockTxns',
      vehicles: 'vehicles',
      vehicle_inspections: 'vehicleInspections',
      maintenance: 'vehicleMaintenance',
      fuel_logs: 'fuelLogs',
      vehicle_missions: 'vehicleMissions',
      vehicle_tires: 'vehicleTires',
      repairs: 'repairs',
      pavilion_requests: 'pavilionRequests',
      fire_relief_requests: 'fireReliefRequests',
      notifications: 'notifications',
    };
    return map[colName] || null;
  };

  const saveRecord = async <T extends { id: string }>(
    collectionName: string,
    record: T,
    isNew: boolean
  ) => {
    const stateKey = mapStateKey(collectionName);
    const nowIso = new Date().toISOString();
    const hasUpdatedAt =
      collectionName !== 'vehicle_inspections' && collectionName !== 'notifications';

    const localRecord = {
      ...record,
      orgId: ORG_ID,
      createdBy:
        isNew
          ? firebaseUser?.uid || currentStaff?.id || 'local'
          : (record as unknown as { createdBy?: string }).createdBy || 'local',
      createdAt:
        isNew
          ? nowIso
          : (record as unknown as { createdAt?: string }).createdAt || nowIso,
      ...(hasUpdatedAt ? { updatedAt: nowIso } : {}),
    };

    if (stateKey) {
      updateCache((prev) => {
        const list = prev[stateKey] as unknown as Array<{ id: string }>;
        const exists = list.some((item) => item.id === record.id);
        const nextList = exists
          ? list.map((item) => (item.id === record.id ? localRecord : item))
          : [localRecord, ...list];
        return { ...prev, [stateKey]: nextList };
      });
    }

    // Persist immediately to server persistent volume (/app/data)
    void postJsonSafe('/api/storage/upsert', {
      collectionName,
      record: localRecord,
    });

    if (isCloudSynced && firebaseUser) {
      try {
        const ref = doc(db, collectionName, record.id);
        // Strip undefined fields for Firestore strict validation
        const cleanPayload: Record<string, unknown> = {};
        Object.entries(localRecord).forEach(([k, v]) => {
          if (v !== undefined) cleanPayload[k] = v;
        });
        if (isNew) {
          cleanPayload.createdBy = firebaseUser.uid;
          cleanPayload.createdAt = serverTimestamp();
          if (hasUpdatedAt) cleanPayload.updatedAt = serverTimestamp();
          await setDoc(ref, cleanPayload);
        } else {
          // Preserve immutable fields, only pass serverTimestamp for updatedAt
          delete cleanPayload.createdAt;
          delete cleanPayload.createdBy;
          delete cleanPayload.orgId;
          delete cleanPayload.id;
          if (hasUpdatedAt) cleanPayload.updatedAt = serverTimestamp();
          await updateDoc(ref, cleanPayload);
        }
      } catch (err) {
        handleFirestoreError(err, isNew ? OperationType.CREATE : OperationType.UPDATE, `${collectionName}/${record.id}`);
      }
    }
  };

  const removeRecord = async (collectionName: string, id: string) => {
    const stateKey = mapStateKey(collectionName);
    deletedIdsRef.current[collectionName] = Array.from(
      new Set([...(deletedIdsRef.current[collectionName] || []), id])
    );

    if (stateKey) {
      updateCache((prev) => {
        const list = prev[stateKey] as unknown as Array<{ id: string }>;
        return { ...prev, [stateKey]: list.filter((i) => i.id !== id) };
      });
    }

    void postJsonSafe('/api/storage/upsert', {
      collectionName,
      deleteId: id,
    });

    if (isCloudSynced) {
      try {
        await deleteDoc(doc(db, collectionName, id));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `${collectionName}/${id}`);
      }
    }
  };

  const saveStaffMember = async (member: StaffMember, isNew: boolean) => {
    const nowIso = new Date().toISOString();
    const ensuredPinHash = member.pinHash || DEFAULT_PIN_SEED_HASH;
    const ensuredStartDate = member.startDate || member.hireDate || nowIso.slice(0, 10);
    const nextMember: StaffMember = {
      ...member,
      orgId: ORG_ID,
      startDate: ensuredStartDate,
      pinHash: ensuredPinHash,
      updatedAt: nowIso,
      createdAt: isNew ? nowIso : member.createdAt || nowIso,
    };
    updateCache((prev) => {
      const exists = prev.staff.some((s) => s.id === member.id);
      return {
        ...prev,
        staff: exists
          ? prev.staff.map((s) => (s.id === member.id ? nextMember : s))
          : [...prev.staff, nextMember],
      };
    });

    await postJsonSafe('/api/storage/upsert', {
      staffMember: nextMember,
    });

    if (isCloudSynced && firebaseUser) {
      try {
        const dirRef = doc(db, 'staff_directory', member.id);
        const privRef = doc(db, 'staff_private', member.id);
        const [dirSnap, privSnap] = await Promise.all([getDoc(dirRef), getDoc(privRef)]);

        const mutableDirFields: Record<string, unknown> = {
          employeeCode: member.employeeCode,
          fullName: member.fullName,
          department: member.department || 'สำนักงานมูลนิธิร่วมกุศลสมุทรปราการ',
          position: member.position || 'เจ้าหน้าที่',
          startDate: ensuredStartDate,
          role: member.role,
          status: member.status,
          ...(member.authUid ? { authUid: member.authUid } : {}),
          ...(member.signatureDataUrl ? { signatureDataUrl: member.signatureDataUrl } : {}),
          updatedAt: serverTimestamp(),
        };

        if (!dirSnap.exists()) {
          await setDoc(dirRef, {
            id: member.id,
            orgId: ORG_ID,
            ...mutableDirFields,
            createdBy: firebaseUser.uid,
            createdAt: serverTimestamp(),
          });
        } else {
          await updateDoc(dirRef, mutableDirFields);
        }

        const privPayload: Record<string, unknown> = {
          staffId: member.id,
          ...(member.authUid ? { authUid: member.authUid } : {}),
          email: member.email || '',
          phone: member.phone || '',
          pinHash: ensuredPinHash,
          updatedAt: serverTimestamp(),
        };

        if (!privSnap.exists()) {
          await setDoc(privRef, privPayload);
        } else {
          await updateDoc(privRef, privPayload);
        }
      } catch (err) {
        console.warn('Firestore staff mirror warning:', err instanceof Error ? err.message : err);
      }
    }
  };

  const deleteStaffMember = async (staffId: string) => {
    deletedIdsRef.current.staff = Array.from(
      new Set([...(deletedIdsRef.current.staff || []), staffId])
    );
    updateCache((prev) => ({
      ...prev,
      staff: prev.staff.filter((s) => s.id !== staffId),
    }));

    await postJsonSafe('/api/storage/upsert', {
      deleteStaffId: staffId,
    });

    if (isCloudSynced) {
      try {
        await deleteDoc(doc(db, 'staff_directory', staffId));
        await deleteDoc(doc(db, 'staff_private', staffId));
      } catch (err) {
        console.warn('Firestore staff delete warning:', err instanceof Error ? err.message : err);
      }
    }
  };

  const updateAppSettings = async (next: AppSettings) => {
    const updated: AppSettings = {
      ...next,
      orgId: ORG_ID,
      updatedBy: firebaseUser?.uid || currentStaff?.id || 'admin',
      updatedAt: new Date().toISOString(),
    };
    updateCache((prev) => ({ ...prev, settings: updated }));

    void postJsonSafe('/api/storage/upsert', {
      settings: updated,
    });

    if (isCloudSynced && firebaseUser) {
      try {
        await setDoc(doc(db, 'app_settings', updated.id), {
          ...updated,
          updatedBy: firebaseUser.uid,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `app_settings/${updated.id}`);
      }
    }
  };

  const exportBackupJson = async () => {
    const dateSlug = new Date().toISOString().slice(0, 10);
    const payload = {
      version: 2,
      exportedAt: new Date().toISOString(),
      ...cache,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `eoffice-backup-${dateSlug}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const importBackupJson = async (
    jsonText: string
  ): Promise<{ ok: boolean; restoredCount: number; error?: string }> => {
    try {
      const parsed = JSON.parse(jsonText) as Partial<CachedState>;
      if (!parsed || typeof parsed !== 'object') {
        return { ok: false, restoredCount: 0, error: 'ไฟล์สำรองข้อมูลไม่ถูกต้อง' };
      }

      let restoredCount = 0;
      let nextSnapshot: CachedState | null = null;
      updateCache((prev) => {
        const next: CachedState = { ...prev };
        for (const key of PERSISTED_ARRAY_KEYS) {
          const incomingArr = Array.isArray(parsed[key]) ? (parsed[key] as Array<{ id: string }>) : [];
          if (incomingArr.length > 0) {
            restoredCount += incomingArr.length;
            const prevArr = Array.isArray(prev[key]) ? (prev[key] as Array<{ id: string }>) : [];
            (next[key] as Array<{ id: string }>) = mergeRecordArrays(prevArr, incomingArr, []);
          }
        }
        if (parsed.settings && typeof parsed.settings === 'object') {
          next.settings = { ...DEFAULT_APP_SETTINGS, ...parsed.settings };
        }
        nextSnapshot = next;
        return next;
      });

      if (nextSnapshot) {
        await postJsonSafe('/api/storage/restore', nextSnapshot);
      }

      return { ok: true, restoredCount };
    } catch (err) {
      return {
        ok: false,
        restoredCount: 0,
        error: err instanceof Error ? err.message : 'ไม่สามารถอ่านไฟล์ JSON ได้',
      };
    }
  };

  const pushNotification = async (
    title: string,
    message: string,
    category: NotificationCategory
  ) => {
    const notif: NotificationItem = {
      id: `notif_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      orgId: ORG_ID,
      title,
      message,
      category,
      readBy: [],
      createdBy: firebaseUser?.uid || currentStaff?.id || 'system',
      createdAt: new Date().toISOString(),
    };
    await saveRecord('notifications', notif, true);
  };

  const markAllNotificationsRead = async () => {
    const readerId = currentStaff?.id || firebaseUser?.uid || 'user';
    const unread = cache.notifications.filter((n) => !n.readBy?.includes(readerId));
    for (const item of unread) {
      const nextRead = [...(item.readBy || []), readerId];
      await saveRecord('notifications', { ...item, readBy: nextRead }, false);
    }
  };

  const openPrintPreview = (
    title: string,
    fileName: string,
    htmlContent: string,
    orientation: 'portrait' | 'landscape' = 'portrait'
  ) => {
    setPrintModal({ open: true, title, fileName, htmlContent, orientation });
  };

  const activeRole: UserRole = currentStaff?.role || 'Staff';
  const activeRbacRole: RbacRoleCode = mapUserRoleToRbac(currentStaff?.role, currentStaff?.rbacRole);
  const hasRbacPermission = useCallback(
    (permission: PermissionCode) => hasPermissionAccess(activeRbacRole, permission, rbacRoles),
    [activeRbacRole, rbacRoles]
  );

  const canApproveTier1 =
    activeRole === 'Admin' ||
    activeRole === 'Manager' ||
    activeRole === 'Supervisor' ||
    hasRbacPermission('approval.approve');
  const canApproveTier2 =
    activeRole === 'Admin' ||
    activeRole === 'Manager' ||
    activeRbacRole === 'SUPER_ADMIN' ||
    activeRbacRole === 'ADMIN' ||
    activeRbacRole === 'MANAGER';
  const canManageRegistry =
    activeRole === 'Admin' ||
    activeRole === 'Manager' ||
    activeRole === 'Registrar' ||
    hasRbacPermission('document.create');
  const canDeleteRegistry =
    activeRole === 'Admin' ||
    activeRole === 'Manager' ||
    activeRole === 'Registrar' ||
    hasRbacPermission('document.delete');
  const canManageUsers =
    activeRole === 'Admin' ||
    activeRbacRole === 'SUPER_ADMIN' ||
    activeRbacRole === 'ADMIN' ||
    activeRbacRole === 'HR';

  return (
    <EOfficeContext.Provider
      value={{
        ...cache,
        firebaseUser,
        authReady,
        isCloudSynced,
        isOnline,
        currentStaff,
        apiToken,
        rbacRoles,
        rbacPermissions,
        departments,
        leaveTypes,
        annualHolidays,
        auditLogs,
        soundEnabled,
        setSoundEnabled,
        loginWithGoogle,
        loginWithPassword,
        loginWithCredentials,
        switchDutyStaff,
        changeOwnPin,
        logout,
        ensureApiToken,
        apiRequest,
        hasRbacPermission,
        setRbacRolesState,
        setRbacPermissionsState,
        setDepartmentsState,
        setLeaveTypesState,
        setAnnualHolidaysState,
        setAuditLogsState,
        pushNotification,
        markAllNotificationsRead,
        saveRecord,
        removeRecord,
        saveStaffMember,
        deleteStaffMember,
        updateAppSettings,
        exportBackupJson,
        importBackupJson,
        openPrintPreview,
        canApproveTier1,
        canApproveTier2,
        canManageRegistry,
        canDeleteRegistry,
        canManageUsers,
      }}
    >
      {children}
      <PrintPreviewModal
        open={printModal.open}
        title={printModal.title}
        fileName={printModal.fileName}
        htmlContent={printModal.htmlContent}
        orientation={printModal.orientation}
        onClose={() => setPrintModal((p) => ({ ...p, open: false }))}
      />
    </EOfficeContext.Provider>
  );
};

export function useEOffice(): EOfficeContextValue {
  const ctx = useContext(EOfficeContext);
  if (!ctx) throw new Error('useEOffice must be used within EOfficeProvider');
  return ctx;
}
