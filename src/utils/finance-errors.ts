import axios from 'axios';
import type { ApiErrorResponse } from '../types/auth';
import { getApiErrorMessage } from '../services/api';

export const FINANCE_ERROR_MESSAGES: Record<string, string> = {
  FORBIDDEN: 'Bạn không có quyền thực hiện thao tác tài chính này.',
  INVALID_STATE: 'Trạng thái giao dịch hoặc yêu cầu hoàn tiền không hợp lệ.',
  INVALID_REFUND_AMOUNT: 'Số tiền hoàn vượt quá số tiền có thể hoàn hoặc không hợp lệ.',
  SECOND_REVIEWER_REQUIRED:
    'Cần một nhân viên khác duyệt yêu cầu hoàn tiền. Không được tự duyệt yêu cầu do mình tạo.',
  MANDATORY_REFUND:
    'Hồ sơ thẩm định đã hủy bắt buộc phải hoàn tiền, không thể từ chối. Vui lòng tiếp tục đối soát.',
  REFUND_SOURCE_UNVERIFIED:
    'Chưa xác minh được tài khoản nguồn thanh toán. Vui lòng đối chiếu sao kê gốc và cung cấp mã tham chiếu sao kê nguồn.',
  REFUND_DESTINATION_MISMATCH:
    'Tài khoản ngân hàng nhận tiền không khớp với tài khoản nguồn đã thanh toán.',
  REFUND_TRANSFER_MISMATCH:
    'Số tiền chuyển khoản thực tế không khớp với số tiền yêu cầu hoàn tiền.',
  DUPLICATE_TRANSFER:
    'Mã tham chiếu giao dịch ngân hàng đi đã được sử dụng. Vui lòng kiểm tra lại sao kê.',
  FINANCE_CONFLICT:
    'Dữ liệu tài chính vừa được cập nhật bởi thao tác khác. Vui lòng tải lại danh sách trước khi thử lại.',
  VERIFICATION_ACTIVE:
    'Không thể hoàn tiền cho giao dịch thẩm định đang hoạt động hoặc lịch hẹn đã xác nhận.',
  CAMPAIGN_ALREADY_STARTED:
    'Không thể hoàn tiền cho chiến dịch quảng cáo đã bắt đầu phân phối.',
  PAYMENT_SOURCE_UNAVAILABLE:
    'Không thể lấy thông tin tài khoản nguồn từ cổng thanh toán. Trạng thái: Chờ đối soát.',
  PAYMENT_SOURCE_INCOMPLETE:
    'Thông tin tài khoản nguồn từ cổng thanh toán chưa đầy đủ. Trạng thái: Chờ đối soát.',
  PAYMENT_SOURCE_MULTIPLE:
    'Giao dịch có nhiều tài khoản nguồn, không được tự gộp thành một tài khoản. Vui lòng chuyển xử lý ngoại lệ/đối soát nguồn.',
  PAYMENT_SOURCE_MISMATCH:
    'Thông tin tài khoản nguồn không khớp với giao dịch. Tuyệt đối không xác nhận thủ công.',
  VERIFICATION_COMMISSION_INVALID:
    'Tỷ lệ hoa hồng phải là số nguyên từ 0 đến 100.',
  VERIFICATION_COMMISSION_SNAPSHOT_MISSING:
    'Giao dịch lịch sử chưa có thông tin hoa hồng. Vui lòng liên hệ bộ phận kế toán để đối soát.',
};

export const PAYMENT_SOURCE_DIAGNOSTIC_CODES = {
  UNAVAILABLE: 'PAYMENT_SOURCE_UNAVAILABLE',
  INCOMPLETE: 'PAYMENT_SOURCE_INCOMPLETE',
  MULTIPLE: 'PAYMENT_SOURCE_MULTIPLE',
  MISMATCH: 'PAYMENT_SOURCE_MISMATCH',
} as const;

export function getDiagnosticLabel(code: string | null | undefined): string | null {
  if (!code || !code.trim()) return null;
  const normalized = code.trim().toUpperCase();
  return FINANCE_ERROR_MESSAGES[normalized] || `Cần đối soát nguồn thanh toán (${normalized}).`;
}

export function isSourceMismatchDiagnostic(code: string | null | undefined): boolean {
  return (code || '').trim().toUpperCase() === PAYMENT_SOURCE_DIAGNOSTIC_CODES.MISMATCH;
}

export function isMultipleSourceDiagnostic(code: string | null | undefined): boolean {
  return (code || '').trim().toUpperCase() === PAYMENT_SOURCE_DIAGNOSTIC_CODES.MULTIPLE;
}

export function extractFinanceErrorCode(error: unknown): string {
  if (!axios.isAxiosError(error)) return '';
  const data = error.response?.data as (ApiErrorResponse & { diagnosticCode?: string }) | string | undefined;
  if (typeof data === 'string') {
    const trimmed = data.trim().toUpperCase();
    return FINANCE_ERROR_MESSAGES[trimmed] ? trimmed : '';
  }
  if (data && typeof data === 'object') {
    const code = (data.code || data.diagnosticCode || '').trim().toUpperCase();
    if (code) return code;
    const combined = `${data.error || ''} ${data.message || ''} ${data.title || ''}`.toUpperCase();
    for (const key of Object.keys(FINANCE_ERROR_MESSAGES)) {
      if (combined.includes(key)) return key;
    }
  }
  return '';
}

export function getFinanceErrorMessage(
  error: unknown,
  fallbackMessage = 'Đã có lỗi tài chính xảy ra. Vui lòng thử lại.'
): string {
  const code = extractFinanceErrorCode(error);
  if (code && FINANCE_ERROR_MESSAGES[code]) {
    return FINANCE_ERROR_MESSAGES[code];
  }
  if (axios.isAxiosError(error)) {
    if (error.response?.status === 403) {
      return FINANCE_ERROR_MESSAGES.FORBIDDEN;
    }
    if (error.response?.status === 409) {
      return FINANCE_ERROR_MESSAGES.FINANCE_CONFLICT;
    }
  }
  return getApiErrorMessage(error, fallbackMessage);
}

export function getVerificationCommissionErrorMessage(
  error: unknown,
  action: 'load' | 'save'
): string {
  const fallback =
    action === 'load'
      ? 'Không thể tải tỷ lệ hoa hồng. Vui lòng thử lại.'
      : 'Không thể lưu tỷ lệ hoa hồng. Vui lòng thử lại.';

  if (!axios.isAxiosError(error)) {
    return fallback;
  }

  const status = error.response?.status;
  const code = extractFinanceErrorCode(error);

  if (code === 'VERIFICATION_COMMISSION_INVALID') {
    return FINANCE_ERROR_MESSAGES.VERIFICATION_COMMISSION_INVALID;
  }
  if (status === 401) {
    return 'Phiên đăng nhập đã hết hạn.';
  }
  if (status === 403) {
    return 'Bạn không có quyền xem hoặc cập nhật tỷ lệ hoa hồng.';
  }
  if (status === 400) {
    return 'Vui lòng nhập tỷ lệ hoa hồng hợp lệ.';
  }
  if (!error.response || (status !== undefined && status >= 500)) {
    return fallback;
  }

  return getApiErrorMessage(error, fallback);
}

/**
 * Kiểm tra chuỗi payingAccount không chứa số tài khoản ngân hàng (chỉ cho phép alias như UNINET-MB).
 */
export function isValidPayingAccountAlias(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return false;
  // Không cho phép chuỗi chứa dãy số dài (>= 6 chữ số liên tiếp, có thể là số tài khoản)
  if (/\d{6,}/.test(trimmed.replace(/[\s-]/g, ''))) {
    return false;
  }
  return /^[A-Za-z0-9_-]{2,64}$/.test(trimmed);
}

/**
 * Kiểm tra mã tham chiếu sao kê nguồn không chứa số tài khoản ngân hàng dài.
 */
export function isValidSourceEvidenceReference(value: string): boolean {
  const trimmed = value.trim();
  return trimmed.length >= 2 && trimmed.length <= 150;
}

