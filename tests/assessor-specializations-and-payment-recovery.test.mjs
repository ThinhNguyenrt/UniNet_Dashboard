import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { AxiosError } from 'axios';
import {
  BOOKING_REVIEW_DIAGNOSTIC_CODES,
  PAYMENT_DIAGNOSTIC_LABELS,
  UNCERTAIN_RESULT_MESSAGE,
  isBookingRecoveryEligible,
  mergeSpecializationIdsForAdd,
  parseAssessorSpecializationError,
  parseVerificationPaymentError,
  translatePaymentDiagnostic,
} from '../src/utils/admin-verification-helpers.ts';
import {
  BackendProjectStatus,
  ProjectVerificationStatus,
  VerificationBookingStatus,
  VerificationPaymentStatus,
} from '../src/types/admin-project-verifications.ts';

function makeAxiosError(status, data, code = 'ERR_BAD_REQUEST') {
  const err = new AxiosError('Request failed', code, undefined, undefined, status ? {
    status,
    statusText: String(status),
    headers: {},
    config: {},
    data,
  } : undefined);
  return err;
}

function makeEligibleDetail(overrides = {}) {
  const pkgId = '00000000-0000-4000-8000-000000000013';
  const txId = '00000000-0000-4000-8000-000000000011';
  const base = {
    verification: {
      id: '00000000-0000-4000-8000-000000000012',
      projectId: '00000000-0000-4000-8000-000000000014',
      projectTitle: 'Gear Track',
      status: ProjectVerificationStatus.Pending,
      submittedAt: '2026-12-01T09:50:00Z',
      scheduledStartAt: '2026-12-03T02:00:00Z',
      scheduledEndAt: '2026-12-03T03:30:00Z',
      createdAt: '2026-12-01T09:50:00Z',
      updatedAt: '2026-12-01T10:07:01Z',
      bookingStatus: VerificationBookingStatus.Expired,
      reservationId: '00000000-0000-4000-8000-000000000015',
      reservedUntil: '2026-12-01T10:05:00Z',
      bookingConfirmedAt: null,
      assignmentEligibleAt: null,
    },
    project: {
      id: '00000000-0000-4000-8000-000000000014',
      title: 'Gear Track',
      projectField: 'CNTT',
      description: 'Demo',
      status: BackendProjectStatus.Completed,
    },
    packageId: pkgId,
    meetingStartAt: null,
    meetingEndAt: null,
    assignments: [],
    payments: [
      {
        transactionId: txId,
        packageId: pkgId,
        status: VerificationPaymentStatus.Success,
        amount: 150000,
        paidAt: '2026-12-01T10:07:00Z',
        refunds: [],
        requiresManualReview: true,
        failureReason: 'LATE_PAYMENT_REVIEW_REQUIRED',
      },
    ],
    finalResult: null,
  };
  return { ...base, ...overrides };
}

const FIXED_NOW_MS = new Date('2026-12-02T08:00:00Z').getTime();

test('mergeSpecializationIdsForAdd appends new ID and deduplicates preserving order', () => {
  const existing = [
    { id: '00000000-0000-4000-8000-000000000001' },
    { id: '00000000-0000-4000-8000-000000000002' },
    { id: '00000000-0000-4000-8000-000000000001' },
  ];
  assert.deepEqual(
    mergeSpecializationIdsForAdd(existing, '00000000-0000-4000-8000-000000000003'),
    [
      '00000000-0000-4000-8000-000000000001',
      '00000000-0000-4000-8000-000000000002',
      '00000000-0000-4000-8000-000000000003',
    ]
  );
  assert.deepEqual(
    mergeSpecializationIdsForAdd(existing, '00000000-0000-4000-8000-000000000002'),
    [
      '00000000-0000-4000-8000-000000000001',
      '00000000-0000-4000-8000-000000000002',
    ]
  );
});

test('translatePaymentDiagnostic maps all 11 documented codes and handles unknown codes', () => {
  const expectedCodes = [
    'LATE_PAYMENT_REVIEW_REQUIRED',
    'BOOKING_PAYMENT_REVIEW_REQUIRED',
    'DUPLICATE_PAYMENT_REVIEW_REQUIRED',
    'PARTIAL_PAYMENT_PENDING',
    'PARTIAL_PAYMENT_REVIEW_REQUIRED',
    'PROVIDER_PAYMENT_CLOSED',
    'CLOSED_PAYMENT_RECONCILIATION_REQUIRED',
    'PROVIDER_REJECTED',
    'PROVIDER_STATUS_UNKNOWN',
    'INVALID_PROVIDER_SIGNATURE',
    'INVALID_PROVIDER_RESPONSE',
  ];

  assert.equal(Object.keys(PAYMENT_DIAGNOSTIC_LABELS).length, expectedCodes.length);
  for (const code of expectedCodes) {
    const label = translatePaymentDiagnostic(code);
    assert.ok(label && label.length > 0);
    assert.equal(label, PAYMENT_DIAGNOSTIC_LABELS[code]);
  }

  const unknown = translatePaymentDiagnostic('CUSTOM_PAYOS_EDGE_CODE', 'reconcile');
  assert.ok(unknown && unknown.includes('CUSTOM_PAYOS_EDGE_CODE'));
  assert.equal(translatePaymentDiagnostic(null), null);
});

test('parseAssessorSpecializationError maps documented HTTP and network errors', () => {
  assert.equal(
    parseAssessorSpecializationError(
      makeAxiosError(400, { code: 'INVALID_SPECIALIZATION', message: 'Provide at most 30 valid specialization IDs.' })
    ).message,
    'Vui lòng chọn tối đa 30 chuyên ngành đang hoạt động.'
  );
  assert.equal(
    parseAssessorSpecializationError(
      makeAxiosError(404, { code: 'ASSESSOR_NOT_FOUND', message: 'Assessor profile not found.' })
    ).message,
    'Không tìm thấy hồ sơ thẩm định viên.'
  );
  const conflict = parseAssessorSpecializationError(
    makeAxiosError(409, { code: 'SPECIALIZATION_CONFLICT', message: 'Specializations changed concurrently.' })
  );
  assert.equal(conflict.message, 'Dữ liệu vừa được cập nhật. Vui lòng tải lại danh sách và thử lại.');
  assert.equal(conflict.isConflict, true);

  assert.equal(
    parseAssessorSpecializationError(makeAxiosError(401, undefined)).message,
    'Phiên đăng nhập đã hết hạn hoặc không hợp lệ. Vui lòng đăng nhập lại.'
  );
  assert.equal(
    parseAssessorSpecializationError(makeAxiosError(403, undefined)).message,
    'Bạn không có quyền thực hiện thao tác này.'
  );

  const timeout = parseAssessorSpecializationError(makeAxiosError(undefined, undefined, 'ECONNABORTED'));
  assert.equal(timeout.message, UNCERTAIN_RESULT_MESSAGE);
  assert.equal(timeout.isUncertain, true);

  const server503 = parseAssessorSpecializationError(makeAxiosError(503, { message: 'Unavailable' }));
  assert.equal(server503.message, UNCERTAIN_RESULT_MESSAGE);
  assert.equal(server503.isUncertain, true);
});

test('parseVerificationPaymentError maps all reconcile and recover error codes', () => {
  const cases = [
    [401, { code: 'UNAUTHORIZED' }, 'reconcile', 'Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại.'],
    [403, { code: 'FORBIDDEN' }, 'recover', 'Bạn không có quyền thực hiện thao tác này.'],
    [404, { code: 'TRANSACTION_NOT_FOUND' }, 'reconcile', 'Không tìm thấy giao dịch của hồ sơ này.'],
    [409, { code: 'UNSUPPORTED_PAYMENT_PROVIDER' }, 'reconcile', 'Giao dịch này không hỗ trợ đối soát qua nhà cung cấp hiện tại.'],
    [409, { code: 'PAYMENT_DATA_MISMATCH' }, 'reconcile', 'Thông tin giao dịch chưa khớp hoặc PayOS chưa xác nhận đủ tiền.'],
    [409, { code: 'PAYMENT_ASSOCIATION_MISMATCH' }, 'reconcile', 'Giao dịch không khớp người yêu cầu hoặc gói thẩm định.'],
    [409, { code: 'PAYMENT_CONFLICT' }, 'reconcile', 'Giao dịch vừa thay đổi. Vui lòng tải lại trước khi đối soát lại.'],
    [400, { code: 'INVALID_REASON' }, 'recover', 'Nhập lý do khôi phục từ 1 đến 2000 ký tự.'],
    [400, { errors: { Reason: ['Reason must contain 1 to 2000 characters.'] } }, 'recover', 'Nhập lý do khôi phục từ 1 đến 2000 ký tự.'],
    [404, { code: 'VERIFICATION_NOT_FOUND' }, 'recover', 'Không tìm thấy hồ sơ thẩm định.'],
    [404, { code: 'PAYMENT_NOT_FOUND' }, 'recover', 'Giao dịch không thuộc hồ sơ thẩm định này.'],
    [409, { code: 'BOOKING_RECOVERY_NOT_ALLOWED' }, 'recover', 'Lịch không đủ điều kiện khôi phục. Kiểm tra giờ họp, phân công và báo cáo.'],
    [409, { code: 'PAYMENT_NOT_RECOVERABLE' }, 'recover', 'Cần đúng một giao dịch thành công đang chờ xử lý lịch và không có hoàn tiền đang chờ hoặc đã hoàn tất.'],
    [409, { code: 'BOOKING_CAPACITY_UNAVAILABLE' }, 'recover', 'Khung giờ họp ban đầu đã hết chỗ.'],
    [409, { code: 'PROJECT_NOT_COMPLETED' }, 'recover', 'Chỉ dự án đã hoàn thành mới đủ điều kiện thẩm định.'],
    [409, { code: 'VERIFICATION_CONFLICT' }, 'recover', 'Hồ sơ vừa thay đổi. Vui lòng tải lại trước khi thử lại.'],
    [500, { message: 'Internal error' }, 'recover', UNCERTAIN_RESULT_MESSAGE],
  ];

  for (const [status, data, op, expected] of cases) {
    assert.equal(parseVerificationPaymentError(makeAxiosError(status, data), op).message, expected);
  }
});

test('isBookingRecoveryEligible validates all recovery conditions and ignores reconciliationRequired', () => {
  const txId = '00000000-0000-4000-8000-000000000011';
  const pkgId = '00000000-0000-4000-8000-000000000013';

  // Eligible directly from detail.payments (reopening case)
  const eligible = makeEligibleDetail();
  assert.equal(isBookingRecoveryEligible(eligible, txId, null, FIXED_NOW_MS), true);

  // Eligible for Held booking with BOOKING_PAYMENT_REVIEW_REQUIRED
  const heldDetail = makeEligibleDetail();
  heldDetail.verification.bookingStatus = VerificationBookingStatus.Held;
  heldDetail.payments[0].failureReason = 'BOOKING_PAYMENT_REVIEW_REQUIRED';
  assert.equal(isBookingRecoveryEligible(heldDetail, txId, null, FIXED_NOW_MS), true);

  // Eligible after reconcile even with reconciliationRequired: false
  for (const code of BOOKING_REVIEW_DIAGNOSTIC_CODES) {
    const txRes = {
      id: txId,
      packageId: pkgId,
      amountVnd: 150000,
      currency: 'VND',
      status: 1,
      provider: 'PayOS',
      createdAt: '2026-12-01T09:50:00Z',
      updatedAt: '2026-12-01T10:07:01Z',
      reconciliationRequired: false,
      requiresReview: true,
      diagnosticCode: code,
    };
    assert.equal(isBookingRecoveryEligible(eligible, txId, txRes, FIXED_NOW_MS), true);
  }

  // Not eligible if already Confirmed (bookingStatus = 2)
  const confirmed = makeEligibleDetail();
  confirmed.verification.bookingStatus = VerificationBookingStatus.Confirmed;
  assert.equal(isBookingRecoveryEligible(confirmed, txId, null, FIXED_NOW_MS), false);

  // Not eligible if schedule is in the past
  const pastSchedule = makeEligibleDetail();
  pastSchedule.verification.scheduledStartAt = '2026-12-01T12:00:00Z';
  pastSchedule.verification.scheduledEndAt = '2026-12-01T13:00:00Z';
  assert.equal(isBookingRecoveryEligible(pastSchedule, txId, null, FIXED_NOW_MS), false);

  // Not eligible if project is not Completed
  const activeProject = makeEligibleDetail();
  activeProject.project.status = BackendProjectStatus.Active;
  assert.equal(isBookingRecoveryEligible(activeProject, txId, null, FIXED_NOW_MS), false);

  // Not eligible if assignment exists
  const hasAssignment = makeEligibleDetail();
  hasAssignment.assignments = [{ id: 'a1', assignedToUserId: 'u1', status: 0, assignedAt: '2026-12-01T10:00:00Z' }];
  assert.equal(isBookingRecoveryEligible(hasAssignment, txId, null, FIXED_NOW_MS), false);

  // Not eligible if pending or success refund exists on this transaction
  const pendingRefund = makeEligibleDetail();
  pendingRefund.payments[0].refunds = [{ id: 'r1', amount: 150000, status: 0, reason: 'req' }];
  assert.equal(isBookingRecoveryEligible(pendingRefund, txId, null, FIXED_NOW_MS), false);

  // Failed refund on this transaction does NOT block
  const failedRefund = makeEligibleDetail();
  failedRefund.payments[0].refunds = [{ id: 'r1', amount: 150000, status: 2, reason: 'failed' }];
  assert.equal(isBookingRecoveryEligible(failedRefund, txId, null, FIXED_NOW_MS), true);

  // Another Pending or Success transaction blocks recovery
  const otherSuccess = makeEligibleDetail();
  otherSuccess.payments.push({
    transactionId: '00000000-0000-4000-8000-000000000099',
    packageId: pkgId,
    status: VerificationPaymentStatus.Pending,
    amount: 150000,
    refunds: [],
  });
  assert.equal(isBookingRecoveryEligible(otherSuccess, txId, null, FIXED_NOW_MS), false);

  // Package mismatch blocks recovery
  const mismatchPkg = makeEligibleDetail();
  mismatchPkg.payments[0].packageId = '00000000-0000-4000-8000-999999999999';
  assert.equal(isBookingRecoveryEligible(mismatchPkg, txId, null, FIXED_NOW_MS), false);
});

test('New UI components do not expose raw internal IDs in user-facing JSX', () => {
  const assessorPanel = fs.readFileSync(
    path.resolve('src/components/admin/AssessorSpecializationsPanel.tsx'),
    'utf-8'
  );
  const paymentDialog = fs.readFileSync(
    path.resolve('src/components/project-verifications/PaymentReconcileDialog.tsx'),
    'utf-8'
  );
  const detailPage = fs.readFileSync(
    path.resolve('src/pages/admin/ProjectVerificationDetailPage.tsx'),
    'utf-8'
  );

  // Never display raw UUIDs or ID labels in AssessorSpecializationsPanel
  assert.doesNotMatch(assessorPanel, />\{userId\}</);
  assert.doesNotMatch(assessorPanel, />\{item\.id\}</);
  assert.doesNotMatch(assessorPanel, /ID:/);

  // Never display transactionId, verificationId, packageId, reservationId, or providerPaymentLinkId in PaymentReconcileDialog
  assert.doesNotMatch(paymentDialog, /\{payment\.transactionId\}/);
  assert.doesNotMatch(paymentDialog, /\{reconcileResult\.id\}/);
  assert.doesNotMatch(paymentDialog, /\{currentDetail\.verification\.id\}/);
  assert.doesNotMatch(paymentDialog, /\{currentDetail\.packageId\}/);
  assert.doesNotMatch(paymentDialog, /\{reconcileResult\.providerPaymentLinkId\}/);
  assert.doesNotMatch(paymentDialog, /Mã giao dịch:/);

  // Ensure ProjectVerificationDetailPage integrates PaymentReconcileDialog without exposing transactionId/refund.id
  assert.match(detailPage, /PaymentReconcileDialog/);
  assert.match(detailPage, /Đối soát thanh toán/);
  assert.doesNotMatch(detailPage, />\{p\.transactionId\}</);
  assert.doesNotMatch(detailPage, />\{ref\.id\}</);
});
