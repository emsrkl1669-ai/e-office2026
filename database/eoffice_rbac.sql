-- ============================================================
-- e-Office 2026 Employee Management & RBAC SQL Script (MySQL)
-- ============================================================

CREATE DATABASE IF NOT EXISTS eoffice_2026
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE eoffice_2026;

-- 1. Departments Table
CREATE TABLE IF NOT EXISTS departments (
  id VARCHAR(64) PRIMARY KEY,
  code VARCHAR(24) NOT NULL UNIQUE,
  name VARCHAR(150) NOT NULL UNIQUE,
  head_name VARCHAR(150) NULL,
  description VARCHAR(255) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2. Roles Table
CREATE TABLE IF NOT EXISTS roles (
  id VARCHAR(64) PRIMARY KEY,
  code VARCHAR(50) NOT NULL UNIQUE,
  name VARCHAR(120) NOT NULL,
  description VARCHAR(255) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3. Permissions Table
CREATE TABLE IF NOT EXISTS permissions (
  id VARCHAR(64) PRIMARY KEY,
  code VARCHAR(80) NOT NULL UNIQUE,
  module VARCHAR(60) NOT NULL,
  name VARCHAR(120) NOT NULL,
  description VARCHAR(255) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 4. Role-Permissions Mapping Table
CREATE TABLE IF NOT EXISTS role_permissions (
  role_id VARCHAR(64) NOT NULL,
  permission_id VARCHAR(64) NOT NULL,
  assigned_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (role_id, permission_id),
  CONSTRAINT fk_rp_role FOREIGN KEY (role_id) REFERENCES roles(id) ON DELETE CASCADE,
  CONSTRAINT fk_rp_permission FOREIGN KEY (permission_id) REFERENCES permissions(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 5. Employees Table
CREATE TABLE IF NOT EXISTS employees (
  id VARCHAR(64) PRIMARY KEY,
  employee_code VARCHAR(32) NOT NULL UNIQUE,
  citizen_id VARCHAR(13) NOT NULL UNIQUE,
  prefix VARCHAR(30) NOT NULL,
  first_name VARCHAR(100) NOT NULL,
  last_name VARCHAR(100) NOT NULL,
  gender VARCHAR(20) NOT NULL DEFAULT 'ชาย',
  birth_date DATE NOT NULL,
  hire_date DATE NOT NULL,
  position VARCHAR(150) NOT NULL,
  department VARCHAR(150) NOT NULL,
  department_id VARCHAR(64) NULL,
  email VARCHAR(180) NOT NULL UNIQUE,
  phone VARCHAR(25) NOT NULL,
  address TEXT NULL,
  emergency_contact VARCHAR(200) NULL,
  username VARCHAR(80) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  profile_image LONGTEXT NULL,
  supervisor_id VARCHAR(64) NULL,
  approver_id VARCHAR(64) NULL,
  salary DECIMAL(12, 2) NULL,
  role VARCHAR(50) NOT NULL DEFAULT 'EMPLOYEE',
  role_id VARCHAR(64) NOT NULL,
  status ENUM('ACTIVE', 'INACTIVE', 'SUSPENDED', 'RESIGNED', 'RETIRED', 'DELETED') NOT NULL DEFAULT 'ACTIVE',
  deleted_at DATETIME(3) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  INDEX idx_employees_status (status),
  INDEX idx_employees_department (department),
  CONSTRAINT fk_emp_role FOREIGN KEY (role_id) REFERENCES roles(id) ON DELETE RESTRICT,
  CONSTRAINT fk_emp_dept FOREIGN KEY (department_id) REFERENCES departments(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 6. Employee-Roles Mapping Table
CREATE TABLE IF NOT EXISTS employee_roles (
  employee_id VARCHAR(64) NOT NULL,
  role_id VARCHAR(64) NOT NULL,
  assigned_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (employee_id, role_id),
  CONSTRAINT fk_er_employee FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE,
  CONSTRAINT fk_er_role FOREIGN KEY (role_id) REFERENCES roles(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 7. Leave Types Table
CREATE TABLE IF NOT EXISTS leave_types (
  id VARCHAR(64) PRIMARY KEY,
  code VARCHAR(40) NOT NULL UNIQUE,
  name VARCHAR(100) NOT NULL,
  default_days_per_year INT NOT NULL DEFAULT 0,
  min_tenure_months INT NOT NULL DEFAULT 0,
  requires_medical_cert BOOLEAN NOT NULL DEFAULT FALSE,
  description VARCHAR(255) NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 8. Leave Requests Table
CREATE TABLE IF NOT EXISTS leave_requests (
  id VARCHAR(64) PRIMARY KEY,
  doc_number VARCHAR(32) NOT NULL UNIQUE,
  employee_id VARCHAR(64) NOT NULL,
  leave_type_id VARCHAR(64) NOT NULL,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  total_days INT NOT NULL,
  reason TEXT NOT NULL,
  status VARCHAR(40) NOT NULL DEFAULT 'pending_supervisor',
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  CONSTRAINT fk_lr_emp FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE,
  CONSTRAINT fk_lr_type FOREIGN KEY (leave_type_id) REFERENCES leave_types(id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 9. Annual Holidays Table
CREATE TABLE IF NOT EXISTS annual_holidays (
  id VARCHAR(64) PRIMARY KEY,
  holiday_date DATE NOT NULL UNIQUE,
  name VARCHAR(150) NOT NULL,
  category VARCHAR(40) NOT NULL DEFAULT 'public',
  description VARCHAR(255) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 10. Audit Logs Table
CREATE TABLE IF NOT EXISTS audit_logs (
  id VARCHAR(64) PRIMARY KEY,
  user_id VARCHAR(64) NULL,
  action VARCHAR(80) NOT NULL,
  module VARCHAR(80) NOT NULL,
  description TEXT NOT NULL,
  ip_address VARCHAR(64) NOT NULL,
  device VARCHAR(200) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  INDEX idx_audit_user (user_id),
  INDEX idx_audit_module (module),
  INDEX idx_audit_created (created_at),
  CONSTRAINT fk_audit_emp FOREIGN KEY (user_id) REFERENCES employees(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 11. Notifications Table
CREATE TABLE IF NOT EXISTS notifications (
  id VARCHAR(64) PRIMARY KEY,
  employee_id VARCHAR(64) NOT NULL,
  title VARCHAR(200) NOT NULL,
  message TEXT NOT NULL,
  category VARCHAR(50) NOT NULL,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  CONSTRAINT fk_notif_emp FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 12. Files Table
CREATE TABLE IF NOT EXISTS files (
  id VARCHAR(64) PRIMARY KEY,
  owner_id VARCHAR(64) NOT NULL,
  module VARCHAR(60) NOT NULL,
  file_name VARCHAR(255) NOT NULL,
  mime_type VARCHAR(120) NOT NULL,
  size_bytes INT NOT NULL,
  storage_url TEXT NOT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  CONSTRAINT fk_files_emp FOREIGN KEY (owner_id) REFERENCES employees(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================
-- Seed Data: Roles, Departments & Primary System Administrator
-- ============================================================
INSERT INTO roles (id, code, name, description) VALUES
  ('role_super_admin', 'SUPER_ADMIN', 'ผู้ดูแลระบบสูงสุด', 'Full Access ทุกโมดูลในระบบ'),
  ('role_admin', 'ADMIN', 'ผู้ดูแลระบบ', 'จัดการพนักงาน สิทธิ์ เงินเดือน และ Audit Log'),
  ('role_hr', 'HR', 'ทรัพยากรบุคคล', 'ดูแลข้อมูลบุคลากร โอนย้าย และสิทธิ์การลา'),
  ('role_manager', 'MANAGER', 'ผู้จัดการ', 'อนุมัติคำร้องและใบลาระดับ 2'),
  ('role_supervisor', 'SUPERVISOR', 'หัวหน้างาน', 'อนุมัติคำร้องและใบลาระดับ 1'),
  ('role_officer', 'OFFICER', 'เจ้าหน้าที่', 'งานสารบรรณและทะเบียนเอกสาร'),
  ('role_employee', 'EMPLOYEE', 'พนักงาน', 'ยื่นใบลาและคำร้องออนไลน์'),
  ('role_guest', 'GUEST', 'ผู้เยี่ยมชม', 'ดูข้อมูลทั่วไปแบบอ่านอย่างเดียว')
ON DUPLICATE KEY UPDATE name = VALUES(name), description = VALUES(description);

INSERT INTO employees (
  id, employee_code, citizen_id, prefix, first_name, last_name, gender, birth_date, hire_date,
  position, department, phone, email, username, password_hash, role, role_id, status
) VALUES (
  'staff_01', 'ADM0001', '1100000000001', 'นาย', 'กริชพิพัฒน์', 'สลับทอง', 'ชาย', '1990-01-01', '2024-01-01',
  'System Administrator', 'ฝ่ายบริหารและอำนวยการ', '02-000-1669',
  'emsrkl1669@gmail.com', 'krisphipat.admin',
  '$2b$12$PLACEHOLDER_RUN_PRISMA_SEED_TO_HASH_12_ROUNDS', 'SUPER_ADMIN', 'role_super_admin', 'ACTIVE'
) ON DUPLICATE KEY UPDATE username = VALUES(username);
