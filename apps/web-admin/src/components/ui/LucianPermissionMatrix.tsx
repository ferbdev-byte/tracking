'use client';

import React, { useState, useMemo } from 'react';
import {
  ShieldCheck,
  Check,
  Eye,
  Lock,
  Minus,
  Search,
  Info,
} from 'lucide-react';
import './lucian-184.css';

export type PermissionLevel = 'FULL' | 'SCOPED' | 'VIEW' | 'NONE';

export interface PermissionRow {
  category: string;
  name: string;
  description: string;
  roles: {
    SUPER_ADMIN: PermissionLevel;
    ADMIN: PermissionLevel;
    MANAGER: PermissionLevel;
    IT: PermissionLevel;
    EMPLOYEE: PermissionLevel;
  };
}

const MATRIX_DATA: PermissionRow[] = [
  // Nhóm Giám sát & Vị trí
  {
    category: 'Vị trí & GPS Hiện trường',
    name: 'Bản đồ trực tiếp (Live Map)',
    description: 'Theo dõi vị trí GPS thời gian thực của nhân sự',
    roles: {
      SUPER_ADMIN: 'FULL',
      ADMIN: 'FULL',
      MANAGER: 'SCOPED',
      IT: 'VIEW',
      EMPLOYEE: 'NONE',
    },
  },
  {
    category: 'Vị trí & GPS Hiện trường',
    name: 'Lịch sử lộ trình di chuyển',
    description: 'Truy vấn nhật ký tọa độ và đường đi trong ca',
    roles: {
      SUPER_ADMIN: 'FULL',
      ADMIN: 'FULL',
      MANAGER: 'SCOPED',
      IT: 'VIEW',
      EMPLOYEE: 'NONE',
    },
  },

  // Nhóm Chấm công & Phép
  {
    category: 'Chấm công & Nghỉ phép',
    name: 'Đối soát chấm công & Geofence',
    description: 'Kiểm tra tính hợp lệ của lượt vào/ra ca làm việc',
    roles: {
      SUPER_ADMIN: 'FULL',
      ADMIN: 'FULL',
      MANAGER: 'SCOPED',
      IT: 'VIEW',
      EMPLOYEE: 'NONE',
    },
  },
  {
    category: 'Chấm công & Nghỉ phép',
    name: 'Phê duyệt đơn nghỉ phép',
    description: 'Duyệt hoặc từ chối các yêu cầu nghỉ phép của nhân viên',
    roles: {
      SUPER_ADMIN: 'FULL',
      ADMIN: 'FULL',
      MANAGER: 'SCOPED',
      IT: 'NONE',
      EMPLOYEE: 'NONE',
    },
  },
  {
    category: 'Chấm công & Nghỉ phép',
    name: 'Báo cáo & Xuất file thống kê',
    description: 'Xem KPI tỷ lệ đúng giờ và xuất file Excel/CSV',
    roles: {
      SUPER_ADMIN: 'FULL',
      ADMIN: 'FULL',
      MANAGER: 'SCOPED',
      IT: 'VIEW',
      EMPLOYEE: 'NONE',
    },
  },

  // Nhóm Quản trị Tổ chức & Người dùng
  {
    category: 'Quản trị Tổ chức & Tài khoản',
    name: 'Cơ cấu Phòng ban & Đội nhóm',
    description: 'Tạo, sửa hoặc xóa phòng ban và đội ngũ quản lý',
    roles: {
      SUPER_ADMIN: 'FULL',
      ADMIN: 'FULL',
      MANAGER: 'NONE',
      IT: 'NONE',
      EMPLOYEE: 'NONE',
    },
  },
  {
    category: 'Quản trị Tổ chức & Tài khoản',
    name: 'Quản lý Tài khoản & Phân quyền',
    description: 'Khởi tạo tài khoản, đổi mật khẩu, gán vai trò',
    roles: {
      SUPER_ADMIN: 'FULL',
      ADMIN: 'FULL',
      MANAGER: 'NONE',
      IT: 'NONE',
      EMPLOYEE: 'NONE',
    },
  },

  // Nhóm Kỹ thuật & An ninh
  {
    category: 'An ninh & Vận hành Kỹ thuật',
    name: 'Nhật ký kiểm toán (Audit Log)',
    description: 'Ghi lại mọi tác vụ nhạy cảm và truy vết an ninh',
    roles: {
      SUPER_ADMIN: 'FULL',
      ADMIN: 'VIEW',
      MANAGER: 'NONE',
      IT: 'FULL',
      EMPLOYEE: 'NONE',
    },
  },
  {
    category: 'An ninh & Vận hành Kỹ thuật',
    name: 'Giám sát Tài nguyên & Sức khỏe Máy chủ',
    description: 'Xem CPU, RAM, Latency và trạng thái Socket/DB',
    roles: {
      SUPER_ADMIN: 'FULL',
      ADMIN: 'NONE',
      MANAGER: 'NONE',
      IT: 'FULL',
      EMPLOYEE: 'NONE',
    },
  },
  {
    category: 'An ninh & Vận hành Kỹ thuật',
    name: 'Quản lý Phiên đăng nhập (Session Revoke)',
    description: 'Thu hồi phiên truy cập nghi vấn hoặc bất thường',
    roles: {
      SUPER_ADMIN: 'FULL',
      ADMIN: 'NONE',
      MANAGER: 'NONE',
      IT: 'FULL',
      EMPLOYEE: 'NONE',
    },
  },
];

const ROLES_LIST = [
  { key: 'SUPER_ADMIN', label: 'Super Admin' },
  { key: 'ADMIN', label: 'Admin' },
  { key: 'MANAGER', label: 'Manager' },
  { key: 'IT', label: 'IT DevOps' },
  { key: 'EMPLOYEE', label: 'Employee' },
] as const;

function renderPill(level: PermissionLevel) {
  switch (level) {
    case 'FULL':
      return (
        <span className="u184-pill full" title="Toàn quyền hệ thống">
          <Check size={12} strokeWidth={2.5} /> Toàn quyền
        </span>
      );
    case 'SCOPED':
      return (
        <span className="u184-pill scoped" title="Chỉ trong phạm vi phòng ban/đội nhóm được phân công">
          <ShieldCheck size={12} /> Đơn vị
        </span>
      );
    case 'VIEW':
      return (
        <span className="u184-pill view" title="Chỉ xem dữ liệu, không có quyền chỉnh sửa">
          <Eye size={12} /> Chỉ xem
        </span>
      );
    case 'NONE':
    default:
      return (
        <span className="u184-pill none" title="Không có quyền truy cập">
          <Minus size={12} /> Không có
        </span>
      );
  }
}

/**
 * Lucian UX/UI 184 - Role Permission Matrix
 * Bảng ma trận phân quyền minh bạch cho FieldPulse
 * Ràng buộc: Chế độ hiển thị tĩnh (Backend-enforced), không có cơ chế sửa UI khi backend chưa hỗ trợ dynamic permissions.
 */
export function LucianPermissionMatrix() {
  const [search, setSearch] = useState('');

  const filteredData = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return MATRIX_DATA;
    return MATRIX_DATA.filter(
      (item) =>
        item.name.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q)
    );
  }, [search]);

  // Phân nhóm theo danh mục
  const groupedCategories = useMemo(() => {
    const map = new Map<string, PermissionRow[]>();
    for (const row of filteredData) {
      if (!map.has(row.category)) {
        map.set(row.category, []);
      }
      map.get(row.category)!.push(row);
    }
    return Array.from(map.entries());
  }, [filteredData]);

  return (
    <div className="u184-matrix-container" role="region" aria-label="Ma trận phân quyền hệ thống">
      {/* Header */}
      <div className="u184-header">
        <div className="u184-title-group">
          <div className="flex items-center gap-2">
            <Lock size={18} className="text-[#38bdf8]" />
            <h3 className="font-bold text-sm text-[var(--fp-text-primary)]">
              Ma trận Phân quyền Vai trò
            </h3>
          </div>
          <span className="u184-badge-enforced" title="Chính sách bảo mật kiểm tra trực tiếp ở API Backend">
            <ShieldCheck size={13} /> Backend Enforced (Chỉ hiển thị)
          </span>
        </div>

        {/* Ô tìm kiếm quyền */}
        <div className="relative min-w-[220px]">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--fp-text-muted)]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm tính năng..."
            className="w-full h-8 pl-8 pr-3 text-xs rounded-lg bg-[var(--fp-bg-panel)] border border-[var(--fp-border)] text-[var(--fp-text-primary)] placeholder-[var(--fp-text-muted)] focus:outline-none focus:border-[#38bdf8]"
          />
        </div>
      </div>

      {/* Bảng ma trận */}
      <div className="u184-table-wrapper">
        <table className="u184-table">
          <thead>
            <tr>
              <th style={{ width: '32%' }}>Tính năng & Tác vụ</th>
              {ROLES_LIST.map((r) => (
                <th key={r.key} className="text-center" style={{ width: '13.6%' }}>
                  {r.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {groupedCategories.map(([category, rows]) => (
              <React.Fragment key={category}>
                <tr className="u184-category-row">
                  <td colSpan={6}>{category}</td>
                </tr>
                {rows.map((row) => (
                  <tr key={row.name}>
                    <td>
                      <div className="font-semibold text-[var(--fp-text-primary)]">{row.name}</div>
                      <div className="text-[11.5px] text-[var(--fp-text-muted)] mt-0.5">{row.description}</div>
                    </td>
                    {ROLES_LIST.map((r) => (
                      <td key={r.key} className="u184-perm-cell">
                        {renderPill(row.roles[r.key])}
                      </td>
                    ))}
                  </tr>
                ))}
              </React.Fragment>
            ))}
          </tbody>
        </table>
      </div>

      {/* Chú thích & Footer */}
      <div className="u184-footer">
        <div className="u184-legend">
          <span className="font-semibold">Chú giải:</span>
          <span className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-emerald-400" /> Toàn quyền</span>
          <span className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-purple-400" /> Theo đơn vị (Department/Team)</span>
          <span className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-amber-400" /> Chỉ xem</span>
          <span className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-slate-500" /> Không quyền</span>
        </div>
        <div className="flex items-center gap-1 text-[var(--fp-text-muted)]">
          <Info size={13} />
          <span>Mọi vi phạm quyền hạn sẽ lập tức bị chặn bằng mã lỗi 403 Forbidden tại API Gateway.</span>
        </div>
      </div>
    </div>
  );
}

export default LucianPermissionMatrix;
