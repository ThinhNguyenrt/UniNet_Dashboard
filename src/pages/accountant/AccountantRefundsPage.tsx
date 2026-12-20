import { FinancePage } from '../admin/FinancePage';

/**
 * Trang yêu cầu hoàn tiền dùng chung cho Admin và Accountant.
 * Sử dụng thống nhất FinancePage và finance.service (/api/admin/finance),
 * không gọi API quảng cáo cũ dành riêng cho Admin.
 */
export function AccountantRefundsPage() {
  return <FinancePage initialTab="refunds" />;
}
