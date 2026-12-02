import axios from 'axios';
import type { ApiErrorResponse } from '../types/auth.ts';
import type { Specialization } from '../types/specialization.ts';
import type {
  ProjectVerificationDetailResponse,
  TransactionResponse,
} from '../types/admin-project-verifications.ts';
import {
  BackendProjectStatus,
  ProjectVerificationStatus,
  VerificationBookingStatus,
  VerificationPaymentStatus,
} from '../types/admin-project-verifications.ts';

export const MAX_ASSESSOR_SPECIALIZATIONS = 30;
export const UNCERTAIN_RESULT_MESSAGE =
  'Chưa xác định được kết quả. Vui lòng tải lại chi tiết trước khi thử lại.';

export const BOOKING_REVIEW_DIAGNOSTIC_CODES = new Set<string>([
  'LATE_PAYMENT_REVIEW_REQUIRED',
  'BOOKING_PAYMENT_REVIEW_REQUIRED',
]);

export const PAYMENT_DIAGNOSTIC_LABELS: Record<string, string> = {
  LATE_PAYMENT_REVIEW_REQUIRED:
    'Đã ghi nhận thanh toán sau khi điều kiện giữ chỗ hết hiệu lực.',
  BOOKING_PAYMENT_REVIEW_REQUIRED:
    'Đã ghi nhận thanh toán nhưng chưa thể tự động xác nhận lịch.',
  DUPLICATE_PAYMENT_REVIEW_REQUIRED:
    'Phát hiện giao dịch thanh toán trùng cần kiểm tra.',
  PARTIAL_PAYMENT_PENDING:
    'Đã nhận một phần số tiền, đang chờ thanh toán đủ.',
  PARTIAL_PAYMENT_REVIEW_REQUIRED:
    'Giao dịch thanh toán một phần cần kiểm tra.',
  PROVIDER_PAYMENT_CLOSED:
    'Lệnh thanh toán đã đóng và chưa ghi nhận tiền.',
  CLOSED_PAYMENT_RECONCILIATION_REQUIRED:
    'Lệnh thanh toán đã đóng nhưng chưa xác định được số tiền đã nhận.',
  PROVIDER_REJECTED:
    'PayOS từ chối yêu cầu đối soát.',
  PROVIDER_STATUS_UNKNOWN:
    'Chưa xác minh được trạng thái với PayOS.',
  INVALID_PROVIDER_SIGNATURE:
    'Không xác thực được chữ ký phản hồi từ PayOS.',
  INVALID_PROVIDER_RESPONSE:
    'Phản hồi từ PayOS không đủ dữ liệu hoặc không hợp lệ.',
};

export function translatePaymentDiagnostic(
  code?: string | null,
  operation: 'reconcile' | 'payment' = 'reconcile'
): string | null {
  if (!code || !code.trim()) return null;
  const normalized = code.trim();
  if (PAYMENT_DIAGNOSTIC_LABELS[normalized]) {
    return PAYMENT_DIAGNOSTIC_LABELS[normalized];
  }
  if (/^[A-Z0-9_]+$/.test(normalized)) {
    return operation === 'reconcile'
      ? `Chưa xác định được chi tiết đối soát thanh toán (Mã kỹ thuật: ${normalized}).`
      : `Giao dịch có chẩn đoán cần kiểm tra (Mã kỹ thuật: ${normalized}).`;
  }
  return normalized;
}

function isNetworkTimeoutOrServerError(error: unknown): boolean {
  if (!axios.isAxiosError(error)) {
    return false;
  }
  const status = error.response?.status;
  if (status !== undefined && status >= 500) {
    return true;
  }
  if (
    error.code === 'ECONNABORTED' ||
    error.code === 'ERR_NETWORK' ||
    error.message.toLowerCase().includes('timeout') ||
    error.message === 'Network Error' ||
    !error.response
  ) {
    return true;
  }
  return false;
}

function extractApiErrorBody(error: unknown): ApiErrorResponse | undefined {
  if (!axios.isAxiosError(error)) return undefined;
  const data = error.response?.data;
  if (data && typeof data === 'object' && !Array.isArray(data)) {
    return data as ApiErrorResponse;
  }
  return undefined;
}

function hasValidationFieldError(
  errors: Record<string, string[]> | undefined,
  fieldName: string
): boolean {
  if (!errors || typeof errors !== 'object') return false;
  const target = fieldName.toLowerCase();
  return Object.keys(errors).some((key) => key.toLowerCase() === target);
}

export interface ParsedMutationError {
  message: string;
  isConflict: boolean;
  isUncertain: boolean;
  isInvalidReason: boolean;
  isAuthError: boolean;
}

export function parseAssessorSpecializationError(
  error: unknown
): ParsedMutationError {
  if (isNetworkTimeoutOrServerError(error)) {
    return {
      message: UNCERTAIN_RESULT_MESSAGE,
      isConflict: false,
      isUncertain: true,
      isInvalidReason: false,
      isAuthError: false,
    };
  }

  if (axios.isAxiosError(error)) {
    const status = error.response?.status;
    const body = extractApiErrorBody(error);
    const code = body?.code?.trim() || '';

    if (status === 401 || code === 'UNAUTHORIZED') {
      return {
        message: 'Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại.',
        isConflict: false,
        isUncertain: false,
        isInvalidReason: false,
        isAuthError: true,
      };
    }

    if (status === 403 || code === 'FORBIDDEN') {
      return {
        message: 'Bạn không có quyền thực hiện thao tác này.',
        isConflict: false,
        isUncertain: false,
        isInvalidReason: false,
        isAuthError: true,
      };
    }

    if (
      code === 'INVALID_SPECIALIZATION' ||
      (status === 400 &&
        (hasValidationFieldError(body?.errors, 'specializationIds') ||
          Boolean(body?.errors && Object.keys(body.errors).length > 0)))
    ) {
      return {
        message: 'Chọn tối đa 30 chuyên ngành hợp lệ và đang hoạt động.',
        isConflict: false,
        isUncertain: false,
        isInvalidReason: false,
        isAuthError: false,
      };
    }

    if (status === 404 || code === 'ASSESSOR_NOT_FOUND') {
      return {
        message: 'Không tìm thấy hồ sơ thẩm định viên.',
        isConflict: false,
        isUncertain: false,
        isInvalidReason: false,
        isAuthError: false,
      };
    }

    if (status === 409 || code === 'SPECIALIZATION_CONFLICT') {
      return {
        message:
          'Danh sách chuyên ngành vừa thay đổi. Vui lòng tải lại và chọn lại.',
        isConflict: true,
        isUncertain: false,
        isInvalidReason: false,
        isAuthError: false,
      };
    }

    if (body?.message && typeof body.message === 'string') {
      return {
        message: body.message,
        isConflict: false,
        isUncertain: false,
        isInvalidReason: false,
        isAuthError: false,
      };
    }
  }

  return {
    message: 'Không thể cập nhật chuyên ngành cho thẩm định viên. Vui lòng thử lại.',
    isConflict: false,
    isUncertain: false,
    isInvalidReason: false,
    isAuthError: false,
  };
}

const VERIFICATION_PAYMENT_ERROR_MAP: Record<string, string> = {
  UNAUTHORIZED: 'Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại.',
  FORBIDDEN: 'Bạn không có quyền thực hiện thao tác này.',
  TRANSACTION_NOT_FOUND: 'Không tìm thấy giao dịch của hồ sơ này.',
  UNSUPPORTED_PAYMENT_PROVIDER:
    'Giao dịch này không hỗ trợ đối soát qua nhà cung cấp hiện tại.',
  PAYMENT_DATA_MISMATCH:
    'Thông tin giao dịch chưa khớp hoặc PayOS chưa xác nhận đủ tiền.',
  PAYMENT_ASSOCIATION_MISMATCH:
    'Giao dịch không khớp người yêu cầu hoặc gói thẩm định.',
  PAYMENT_CONFLICT:
    'Giao dịch vừa thay đổi. Vui lòng tải lại trước khi đối soát lại.',
  INVALID_REASON: 'Nhập lý do khôi phục từ 1 đến 2000 ký tự.',
  VERIFICATION_NOT_FOUND: 'Không tìm thấy hồ sơ thẩm định.',
  PAYMENT_NOT_FOUND: 'Giao dịch không thuộc hồ sơ thẩm định này.',
  BOOKING_RECOVERY_NOT_ALLOWED:
    'Lịch không đủ điều kiện khôi phục. Kiểm tra giờ họp, phân công và báo cáo.',
  PAYMENT_NOT_RECOVERABLE:
    'Cần đúng một giao dịch thành công đang chờ xử lý lịch và không có hoàn tiền đang chờ hoặc đã hoàn tất.',
  BOOKING_CAPACITY_UNAVAILABLE: 'Khung giờ họp ban đầu đã hết chỗ.',
  PROJECT_NOT_COMPLETED:
    'Chỉ dự án đã hoàn thành mới đủ điều kiện thẩm định.',
  VERIFICATION_CONFLICT:
    'Hồ sơ vừa thay đổi. Vui lòng tải lại trước khi thử lại.',
};

export function parseVerificationPaymentError(
  error: unknown,
  operation: 'reconcile' | 'recover'
): ParsedMutationError {
  if (isNetworkTimeoutOrServerError(error)) {
    return {
      message: UNCERTAIN_RESULT_MESSAGE,
      isConflict: false,
      isUncertain: true,
      isInvalidReason: false,
      isAuthError: false,
    };
  }

  if (axios.isAxiosError(error)) {
    const status = error.response?.status;
    const body = extractApiErrorBody(error);
    const code = body?.code?.trim() || '';

    if (status === 401 || code === 'UNAUTHORIZED') {
      return {
        message: VERIFICATION_PAYMENT_ERROR_MAP.UNAUTHORIZED,
        isConflict: false,
        isUncertain: false,
        isInvalidReason: false,
        isAuthError: true,
      };
    }

    if (status === 403 || code === 'FORBIDDEN') {
      return {
        message: VERIFICATION_PAYMENT_ERROR_MAP.FORBIDDEN,
        isConflict: false,
        isUncertain: false,
        isInvalidReason: false,
        isAuthError: true,
      };
    }

    if (
      code === 'INVALID_REASON' ||
      (status === 400 && hasValidationFieldError(body?.errors, 'reason'))
    ) {
      return {
        message: VERIFICATION_PAYMENT_ERROR_MAP.INVALID_REASON,
        isConflict: false,
        isUncertain: false,
        isInvalidReason: true,
        isAuthError: false,
      };
    }

    if (code && VERIFICATION_PAYMENT_ERROR_MAP[code]) {
      return {
        message: VERIFICATION_PAYMENT_ERROR_MAP[code],
        isConflict: status === 409,
        isUncertain: false,
        isInvalidReason: false,
        isAuthError: false,
      };
    }

    if (status === 400 && body?.errors) {
      const firstErr = Object.values(body.errors).flat()[0];
      if (firstErr) {
        return {
          message: firstErr,
          isConflict: false,
          isUncertain: false,
          isInvalidReason: false,
          isAuthError: false,
        };
      }
    }

    if (status === 404) {
      return {
        message:
          operation === 'reconcile'
            ? VERIFICATION_PAYMENT_ERROR_MAP.TRANSACTION_NOT_FOUND
            : VERIFICATION_PAYMENT_ERROR_MAP.VERIFICATION_NOT_FOUND,
        isConflict: false,
        isUncertain: false,
        isInvalidReason: false,
        isAuthError: false,
      };
    }

    if (status === 409) {
      return {
        message:
          body?.message ||
          (operation === 'reconcile'
            ? VERIFICATION_PAYMENT_ERROR_MAP.PAYMENT_CONFLICT
            : VERIFICATION_PAYMENT_ERROR_MAP.VERIFICATION_CONFLICT),
        isConflict: true,
        isUncertain: false,
        isInvalidReason: false,
        isAuthError: false,
      };
    }

    if (body?.message && typeof body.message === 'string') {
      return {
        message: body.message,
        isConflict: false,
        isUncertain: false,
        isInvalidReason: false,
        isAuthError: false,
      };
    }
  }

  return {
    message:
      operation === 'reconcile'
        ? 'Không thể đối soát giao dịch thanh toán. Vui lòng thử lại.'
        : 'Không thể khôi phục lịch thẩm định. Vui lòng thử lại.',
    isConflict: false,
    isUncertain: false,
    isInvalidReason: false,
    isAuthError: false,
  };
}

export function mergeSpecializationIdsForAdd(
  existing: Pick<Specialization, 'id'>[],
  newSpecializationId: string
): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const item of existing) {
    if (item.id && !seen.has(item.id)) {
      seen.add(item.id);
      result.push(item.id);
    }
  }
  if (newSpecializationId && !seen.has(newSpecializationId)) {
    seen.add(newSpecializationId);
    result.push(newSpecializationId);
  }
  return result;
}

export function isBookingRecoveryEligible(
  detail: ProjectVerificationDetailResponse,
  transactionId: string,
  reconcileResult?: TransactionResponse | null,
  nowMs: number = Date.now()
): boolean {
  const { verification, project, payments, assignments, finalResult } = detail;

  const targetPayment = payments.find((p) => p.transactionId === transactionId);
  if (!targetPayment) return false;

  // 1. Transaction must be Success, under booking review, and match verification packageId
  if (reconcileResult) {
    if (reconcileResult.status !== VerificationPaymentStatus.Success) return false;
    if (!reconcileResult.requiresReview) return false;
    if (
      !reconcileResult.diagnosticCode ||
      !BOOKING_REVIEW_DIAGNOSTIC_CODES.has(reconcileResult.diagnosticCode)
    ) {
      return false;
    }
    const txPackageId = reconcileResult.packageId || targetPayment.packageId;
    if (
      !txPackageId ||
      !detail.packageId ||
      txPackageId.toLowerCase() !== detail.packageId.toLowerCase()
    ) {
      return false;
    }
  } else {
    if (targetPayment.status !== VerificationPaymentStatus.Success) return false;
    if (!targetPayment.requiresManualReview) return false;
    if (
      !targetPayment.failureReason ||
      !BOOKING_REVIEW_DIAGNOSTIC_CODES.has(targetPayment.failureReason)
    ) {
      return false;
    }
    if (
      !targetPayment.packageId ||
      !detail.packageId ||
      targetPayment.packageId.toLowerCase() !== detail.packageId.toLowerCase()
    ) {
      return false;
    }
  }

  // 2. Verification must be Pending, booking Held or Expired, have reservationId, and future valid schedule
  if (verification.status !== ProjectVerificationStatus.Pending) return false;
  if (
    verification.bookingStatus !== VerificationBookingStatus.Held &&
    verification.bookingStatus !== VerificationBookingStatus.Expired
  ) {
    return false;
  }
  if (!verification.reservationId || !verification.reservationId.trim()) {
    return false;
  }
  if (!verification.scheduledStartAt || !verification.scheduledEndAt) {
    return false;
  }
  const startMs = new Date(verification.scheduledStartAt).getTime();
  const endMs = new Date(verification.scheduledEndAt).getTime();
  if (Number.isNaN(startMs) || Number.isNaN(endMs)) return false;
  if (startMs <= nowMs || endMs <= startMs) return false;

  // 3. Project must be Completed; no meeting occurred; no assignments, reports, or finalization
  if (project.status !== BackendProjectStatus.Completed) return false;
  if (detail.meetingStartAt || detail.meetingEndAt) return false;
  if (assignments.length > 0) return false;
  if (assignments.some((a) => Boolean(a.report))) return false;
  if (
    finalResult &&
    (finalResult.finalizedAt ||
      finalResult.finalizedByUserId ||
      (finalResult.reports && finalResult.reports.length > 0))
  ) {
    return false;
  }

  // 4. No Pending or Success refund on this transaction; no other Pending or Success payment in same verification
  const hasBlockingRefund = (targetPayment.refunds || []).some(
    (r) =>
      r.status === VerificationPaymentStatus.Pending ||
      r.status === VerificationPaymentStatus.Success
  );
  if (hasBlockingRefund) return false;

  const hasOtherActiveOrCompletedPayment = payments.some(
    (other) =>
      other.transactionId !== transactionId &&
      (other.status === VerificationPaymentStatus.Pending ||
        other.status === VerificationPaymentStatus.Success)
  );
  if (hasOtherActiveOrCompletedPayment) return false;

  return true;
}
