import { ShieldAlert } from 'lucide-react';
import { UsersPage } from './UsersPage';

const roles = [
  ['Verifier', 'Nhân viên xác minh', 'Nhân sự hệ thống', 'Xác minh sinh viên, đối tác và xem thông tin hồ sơ'],
  ['Moderator', 'Nhân viên kiểm duyệt', 'Nhân sự hệ thống', 'Kiểm duyệt nội dung và xử lý vi phạm theo quyền được cấp'],
  ['Accountant', 'Kế toán', 'Nhân sự hệ thống', 'Thanh toán, thu nhập, hoàn tiền, rút tiền, lệnh chi và báo cáo tài chính'],
  ['Admin', 'Quản trị viên', 'Quản trị hệ thống', 'Quản trị hệ thống và quản lý phân quyền nhân sự'],
];

export function StaffPage() {
  return (
    <div className="space-y-6">
      {/* Role scopes description */}
      <details className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <summary className="cursor-pointer font-semibold text-slate-900 text-sm flex items-center justify-between">
          <span className="flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-slate-500" />
            Vai trò và phạm vi quyền nhân sự
          </span>
          <span className="text-xs text-blue-600 font-normal">Nhấn để xem chi tiết</span>
        </summary>
        <p className="mt-3 text-xs text-slate-500">
          Nhân viên hệ thống chỉ gồm Admin, Accountant, Verifier và Moderator. Admin có thể giới hạn từng quyền trong phạm vi vai trò tương ứng.
        </p>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                {['STT', 'Role', 'Tên hiển thị', 'Nhóm', 'Chức năng'].map((label) => (
                  <th key={label} className="p-2.5 font-semibold">
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {roles.map((role, index) => (
                <tr key={role[0]} className="border-b border-slate-100 hover:bg-slate-50/50">
                  <td className="p-2.5 text-slate-400">{index + 1}</td>
                  {role.map((value, column) => (
                    <td key={column} className="p-2.5">
                      {column === 0 ? (
                        <code className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-mono text-slate-700">
                          {value}
                        </code>
                      ) : (
                        value
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>

      {/* Staff list */}
      <UsersPage staffOnly />
    </div>
  );
}
export default StaffPage;
