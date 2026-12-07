import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ProjectVerificationStatus,
  projectVerificationStatusLabels,
  VerificationAssignmentStatus,
  verificationAssignmentStatusLabels,
  VerificationBookingStatus,
  BackendProjectStatus,
} from '../src/types/admin-project-verifications.ts';
import { roleNavigationConfig, isPathAllowedForRole } from '../src/data/navigation.ts';
import { safeNotificationTarget } from '../src/utils/notification-targets.ts';
import {
  BOOKING_NOT_CONFIRMED_ASSIGNMENT_MESSAGE,
  VERIFICATOR_UNAVAILABLE_OR_INELIGIBLE_MESSAGE,
  parseAssignVerificatorError,
  parseReplaceVerificatorError,
  translateAssignBookingErrorMessage,
  formatCriterionWeight,
} from '../src/utils/admin-verification-helpers.ts';
import { AxiosError } from 'axios';

test('ProjectVerificationStatus has 5 distinct outcomes matching backend enum', () => {
  assert.equal(ProjectVerificationStatus.Pending, 0);
  assert.equal(ProjectVerificationStatus.Verified, 1);
  assert.equal(ProjectVerificationStatus.Failed, 2);
  assert.equal(ProjectVerificationStatus.Cancelled, 3);
  assert.equal(ProjectVerificationStatus.InsufficientEvidence, 4);

  assert.equal(projectVerificationStatusLabels[ProjectVerificationStatus.Pending], 'Chờ thẩm định');
  assert.equal(projectVerificationStatusLabels[ProjectVerificationStatus.Verified], 'Đạt chuẩn (Verified)');
  assert.equal(projectVerificationStatusLabels[ProjectVerificationStatus.Failed], 'Không đạt (Failed)');
  assert.equal(projectVerificationStatusLabels[ProjectVerificationStatus.Cancelled], 'Đã hủy');
  assert.equal(
    projectVerificationStatusLabels[ProjectVerificationStatus.InsufficientEvidence],
    'Chưa đủ cơ sở đánh giá'
  );
});

test('VerificationAssignmentStatus has 4 states matching backend', () => {
  assert.equal(VerificationAssignmentStatus.Assigned, 0);
  assert.equal(VerificationAssignmentStatus.Completed, 1);
  assert.equal(VerificationAssignmentStatus.Overdue, 2);
  assert.equal(VerificationAssignmentStatus.Cancelled, 3);
});

test('BackendProjectStatus aligns with backend Pending=0, Active=1, Completed=2, Rejected=3', () => {
  assert.equal(BackendProjectStatus.Pending, 0);
  assert.equal(BackendProjectStatus.Active, 1);
  assert.equal(BackendProjectStatus.Completed, 2);
  assert.equal(BackendProjectStatus.Rejected, 3);
});

test('Admin navigation includes Project Verifications menu item in QUẢN LÝ & XÁC MINH', () => {
  const adminNav = roleNavigationConfig.admin;
  const item = adminNav.find((n) => n.id === 'admin-project-verifications');
  assert.ok(item, 'Menu Thẩm định dự án phải tồn tại trong admin nav');
  assert.equal(item.path, '/admin/project-verifications');
  assert.equal(item.label, 'Thẩm định dự án');
  assert.equal(item.section, 'QUẢN LÝ & XÁC MINH');
});

test('Admin role allows /admin/project-verifications and detail paths, disallows other roles', () => {
  assert.ok(isPathAllowedForRole('/admin/project-verifications', 'admin'));
  assert.ok(isPathAllowedForRole('/admin/project-verifications/11111111-1111-1111-1111-111111111111', 'admin'));

  assert.equal(isPathAllowedForRole('/admin/project-verifications', 'moderator'), false);
  assert.equal(isPathAllowedForRole('/admin/project-verifications', 'verifier'), false);
  assert.equal(isPathAllowedForRole('/admin/project-verifications', 'accountant'), false);
});

test('safeNotificationTarget accepts project verification list and detail deep links for admin', () => {
  const canonicalId = 'e3753bc2-29b3-4501-8bdd-b69c44d53688';
  const validDetail = `/admin/project-verifications/${canonicalId}`;
  assert.equal(safeNotificationTarget(validDetail, 'admin'), validDetail);
  assert.equal(safeNotificationTarget('/admin/project-verifications', 'admin'), '/admin/project-verifications');

  // Must reject non-admin roles
  assert.equal(safeNotificationTarget(validDetail, 'moderator'), null);
  assert.equal(safeNotificationTarget(validDetail, 'verifier'), null);
  assert.equal(safeNotificationTarget(validDetail, 'accountant'), null);
});

test('project verification no longer exposes project classification', async () => {
  const contract = await import('../src/types/admin-project-verifications.ts');
  assert.equal('ProjectOrigin' in contract, false);
  const { readFileSync } = await import('node:fs');
  const detail = readFileSync('src/pages/admin/ProjectVerificationDetailPage.tsx', 'utf8');
  assert.doesNotMatch(detail, /Loại dự án|Nguồn dự án|project\.origin/);
});

test('ProjectVerificationDetailPage does not display raw UUIDs in user-facing JSX', async () => {
  const fs = await import('node:fs');
  const path = await import('node:path');
  const detailPageContent = fs.readFileSync(
    path.resolve('src/pages/admin/ProjectVerificationDetailPage.tsx'),
    'utf-8'
  );

  // 1. Must not display Hồ sơ #{verification.id}
  assert.doesNotMatch(detailPageContent, /Hồ sơ #\{verification\.id\}/);
  // 2. Must not display packageId directly as text
  assert.doesNotMatch(detailPageContent, />\{detail\.packageId\}</);
  // 3. Must not display project.leaderId or project.id directly
  assert.doesNotMatch(detailPageContent, />\{project\.leaderId\}</);
  assert.doesNotMatch(detailPageContent, />\{project\.id\}</);
  // 4. Must not display verification.reservationId directly
  assert.doesNotMatch(detailPageContent, />\{verification\.reservationId\}</);
  assert.doesNotMatch(detailPageContent, /\{verification\.reservationId \|\|/);
  // 5. Must not display transactionId directly as text
  assert.doesNotMatch(detailPageContent, /Mã GD:\s*\{p\.transactionId\}/);

  // 6. Must not have "Bằng chứng cấp 1" or "Minh chứng cấp 1" in tabs
  assert.doesNotMatch(detailPageContent, /Bằng chứng cấp 1/);
  assert.doesNotMatch(detailPageContent, /Minh chứng cấp 1/);
  assert.doesNotMatch(detailPageContent, /EvidenceModerationPanel/);

  // 7. Must display project skills section
  assert.match(detailPageContent, /Kỹ năng & Công nghệ dự án/);
  // 8. Must display team members section including leader and without "Tài khoản hệ thống" label
  assert.match(detailPageContent, /Danh sách thành viên tham gia/);
  assert.match(detailPageContent, /Trưởng nhóm/);
  assert.doesNotMatch(detailPageContent, /Tài khoản hệ thống/);
  assert.doesNotMatch(detailPageContent, /Trưởng dự án \/ Người phụ trách/);
});

test('AssignmentHistoryPanel does not display technical IDs in user-facing JSX', async () => {
  const fs = await import('node:fs');
  const path = await import('node:path');
  const panelContent = fs.readFileSync(
    path.resolve('src/components/project-verifications/AssignmentHistoryPanel.tsx'),
    'utf-8'
  );

  // Must not display ID: {assignment.id}
  assert.doesNotMatch(panelContent, /ID:\s*\{assignment\.id\}/);
  // Must not display adminId or assignedToUserId directly
  assert.doesNotMatch(panelContent, /Admin chỉ định ID/);
  assert.doesNotMatch(panelContent, /Thẩm định viên ID/);
  // Must not fallback to assignedToUserId when assignedToFullName is missing
  assert.doesNotMatch(panelContent, /assignment\.assignedToFullName \|\| assignment\.assignedToUserId/);
});

test('ReplaceVerificatorDialog does not expose raw assignment UUID', async () => {
  const fs = await import('node:fs');
  const path = await import('node:path');
  const dialogContent = fs.readFileSync(
    path.resolve('src/components/project-verifications/ReplaceVerificatorDialog.tsx'),
    'utf-8'
  );

  // Must not display Mã phân công hiện tại: {assignment.id}
  assert.doesNotMatch(dialogContent, /Mã phân công hiện tại/);
  // Must not fallback to assignedToUserId
  assert.doesNotMatch(dialogContent, /assignment\.assignedToFullName \|\| assignment\.assignedToUserId/);
});

test('VerificationReportView does not expose raw report.id UUID', async () => {
  const fs = await import('node:fs');
  const path = await import('node:path');
  const reportContent = fs.readFileSync(
    path.resolve('src/components/project-verifications/VerificationReportView.tsx'),
    'utf-8'
  );

  // Must not display Mã báo cáo: {report.id}
  assert.doesNotMatch(reportContent, /Mã báo cáo:\s*<span[^>]*>\{report\.id\}<\/span>/);
});

test('ProjectVerificationsPage does not show assignment button outside record in table', async () => {
  const fs = await import('node:fs');
  const path = await import('node:path');
  const listPageContent = fs.readFileSync(
    path.resolve('src/pages/admin/ProjectVerificationsPage.tsx'),
    'utf-8'
  );

  // Must not have assign button or assign dialog item outside records
  assert.doesNotMatch(listPageContent, /Phân công assessor/);
  assert.doesNotMatch(listPageContent, /AssignVerificatorDialog/);
  assert.doesNotMatch(listPageContent, /setAssignDialogItem/);
  // Must still have Chi tiết button
  assert.match(listPageContent, /Chi tiết/);
});

test('ProjectVerificationDetailPage shows assign when unassigned and replace when assigned', async () => {
  const fs = await import('node:fs');
  const path = await import('node:path');
  const detailContent = fs.readFileSync(
    path.resolve('src/pages/admin/ProjectVerificationDetailPage.tsx'),
    'utf-8'
  );

  // Must have logic for both canAssign and canReplace
  assert.match(detailContent, /canAssign/);
  assert.match(detailContent, /canReplace/);
  assert.match(detailContent, /activeAssignment/);

  // Quick actions must show replace button when active assignment exists
  assert.match(detailContent, /Thay thế người thẩm định/);
  // Overview tab must display assignment status card
  assert.match(detailContent, /Thông tin phân công thẩm định/);
});

test('ReplaceVerificatorDialog invokes replaceVerificator with assignment.id and reason', async () => {
  const fs = await import('node:fs');
  const path = await import('node:path');
  const dialogContent = fs.readFileSync(
    path.resolve('src/components/project-verifications/ReplaceVerificatorDialog.tsx'),
    'utf-8'
  );

  // Must invoke adminAssignmentsService.replaceVerificator with assignment.id
  assert.match(dialogContent, /adminAssignmentsService\.replaceVerificator\(assignment\.id/);
  assert.match(dialogContent, /assignedToUserId:\s*selectedUserId/);
  assert.match(dialogContent, /reason:\s*trimmedReason/);
});

test('ProjectVerificationDetailPage includes update specialization button and dialog', async () => {
  const fs = await import('node:fs');
  const path = await import('node:path');
  const detailContent = fs.readFileSync(
    path.resolve('src/pages/admin/ProjectVerificationDetailPage.tsx'),
    'utf-8'
  );

  // Must have update specialization button in header & overview
  assert.match(detailContent, /Cập nhật chuyên ngành/);
  assert.match(detailContent, /UpdateProjectSpecializationDialog/);
  assert.match(detailContent, /isUpdateSpecializationOpen/);
});

test('adminProjectVerificationsService has updateProjectSpecialization endpoint', async () => {
  const fs = await import('node:fs');
  const path = await import('node:path');
  const serviceContent = fs.readFileSync(
    path.resolve('src/services/admin-project-verifications.service.ts'),
    'utf-8'
  );

  // Must have updateProjectSpecialization calling PUT /admin/projects/${encodeURIComponent(projectId)}/specialization
  assert.match(serviceContent, /updateProjectSpecialization/);
  assert.match(serviceContent, /\/admin\/projects\/\$\{encodeURIComponent\(projectId\)\}\/specialization/);
  assert.match(serviceContent, /specializationId/);
});

test('UpdateProjectSpecializationDialog invokes updateProjectSpecialization with projectId and specializationId', async () => {
  const fs = await import('node:fs');
  const path = await import('node:path');
  const dialogContent = fs.readFileSync(
    path.resolve('src/components/project-verifications/UpdateProjectSpecializationDialog.tsx'),
    'utf-8'
  );

  assert.match(dialogContent, /adminProjectVerificationsService\.updateProjectSpecialization/);
  assert.match(dialogContent, /projectId/);
  assert.match(dialogContent, /selectedSpecializationId/);
});

test('ProjectVerificationDetailPage hides amber Trưởng nhóm badge and keeps role text', async () => {
  const fs = await import('node:fs');
  const path = await import('node:path');
  const detailPageContent = fs.readFileSync(
    path.resolve('src/pages/admin/ProjectVerificationDetailPage.tsx'),
    'utf-8'
  );

  assert.doesNotMatch(detailPageContent, /bg-amber-100 text-amber-800 border border-amber-200/);
  assert.match(detailPageContent, /Vai trò:\s*<strong[^>]*>\{member\.role\}<\/strong>/);
});

test('parseAssignVerificatorError translates unconfirmed booking payment message to Vietnamese', () => {
  const makeError = (status, data) =>
    new AxiosError('Request failed', 'ERR_BAD_REQUEST', undefined, undefined, {
      status,
      statusText: 'Error',
      headers: {},
      config: {},
      data,
    });

  const expected = 'Chỉ có những booking được xác nhận thanh toán thành công mới có thể phân công.';
  assert.equal(BOOKING_NOT_CONFIRMED_ASSIGNMENT_MESSAGE, expected);

  const payloads = [
    [409, { message: 'Only a booking confirmed by payment can be assigned.' }],
    [400, { message: 'Only a booking confirmed by payment can be assigned.' }],
    [409, { code: 'BOOKING_NOT_CONFIRMED', message: 'Only a booking confirmed by payment can be assigned.' }],
    [409, { detail: 'Only a booking confirmed by payment can be assigned.' }],
    [400, 'Only a booking confirmed by payment can be assigned.'],
  ];

  for (const [status, data] of payloads) {
    assert.equal(parseAssignVerificatorError(makeError(status, data), 'load').message, expected);
    assert.equal(parseAssignVerificatorError(makeError(status, data), 'submit').message, expected);
  }

  assert.equal(
    translateAssignBookingErrorMessage('Only a booking confirmed by payment can be assigned.'),
    expected
  );
  assert.equal(
    parseAssignVerificatorError(makeError(400, { code: 'INVALID_PAGINATION' }), 'load').shouldResetPage,
    true
  );
  assert.equal(
    parseAssignVerificatorError(makeError(409, { code: 'VERIFICATOR_UNAVAILABLE' }), 'submit')
      .shouldRefreshAvailability,
    true
  );
});

test('AssignVerificatorDialog and ReplaceVerificatorDialog use Vietnamese booking error translation', async () => {
  const fs = await import('node:fs');
  const path = await import('node:path');
  const assignDialogContent = fs.readFileSync(
    path.resolve('src/components/project-verifications/AssignVerificatorDialog.tsx'),
    'utf-8'
  );
  const replaceDialogContent = fs.readFileSync(
    path.resolve('src/components/project-verifications/ReplaceVerificatorDialog.tsx'),
    'utf-8'
  );

  assert.match(assignDialogContent, /parseAssignVerificatorError\(err,\s*'load'\)/);
  assert.match(assignDialogContent, /parseAssignVerificatorError\(err,\s*'submit'\)/);
  assert.match(replaceDialogContent, /parseReplaceVerificatorError/);
});

test('parseReplaceVerificatorError and parseAssignVerificatorError translate inactive/ineligible/conflicting schedule error', () => {
  const makeError = (status, data) =>
    new AxiosError('Request failed', 'ERR_BAD_REQUEST', undefined, undefined, {
      status,
      statusText: 'Error',
      headers: {},
      config: {},
      data,
    });

  const expected = 'Thẩm định viên không hoạt động, không đủ điều kiện hoặc đang bị trùng lịch.';
  assert.equal(VERIFICATOR_UNAVAILABLE_OR_INELIGIBLE_MESSAGE, expected);

  const payloads = [
    [409, { message: 'Verificator is inactive, ineligible or has a conflicting schedule.' }],
    [400, { detail: 'Verificator is inactive, ineligible or has a conflicting schedule.' }],
    [409, { code: 'VERIFICATOR_UNAVAILABLE', message: 'Verificator is inactive, ineligible or has a conflicting schedule.' }],
    [400, 'Verificator is inactive, ineligible or has a conflicting schedule.'],
  ];

  for (const [status, data] of payloads) {
    assert.equal(
      parseReplaceVerificatorError(makeError(status, data), 'Fallback').trim(),
      expected
    );
    const assignResult = parseAssignVerificatorError(makeError(status, data), 'submit');
    assert.equal(assignResult.message, expected);
    assert.equal(assignResult.shouldRefreshAvailability, true);
  }
});

test('formatCriterionWeight handles both percentage weights (0-100) and fractional weights (0-1)', async () => {
  // Backend percentage scale (like 10, 15, 20, 5) must NOT be multiplied by 100
  const percentWeights = [10, 15, 20, 20, 15, 10, 5, 5];
  assert.deepEqual(
    percentWeights.map((w) => formatCriterionWeight(w, percentWeights)),
    ['10%', '15%', '20%', '20%', '15%', '10%', '5%', '5%']
  );

  // Fractional scale (0..1 summing to 1) converts cleanly to percent
  const fractionalWeights = [0.1, 0.15, 0.2, 0.2, 0.15, 0.1, 0.05, 0.05];
  assert.deepEqual(
    fractionalWeights.map((w) => formatCriterionWeight(w, fractionalWeights)),
    ['10%', '15%', '20%', '20%', '15%', '10%', '5%', '5%']
  );

  // Small 1% weight inside a 100-sum rubric stays 1%
  assert.equal(formatCriterionWeight(1, [1, 19, 80]), '1%');
  // Zero and missing weights
  assert.equal(formatCriterionWeight(0, percentWeights), '0%');
  assert.equal(formatCriterionWeight(null, percentWeights), '—');
  assert.equal(formatCriterionWeight(undefined, percentWeights), '—');

  const fs = await import('node:fs');
  const path = await import('node:path');
  const reportContent = fs.readFileSync(
    path.resolve('src/components/project-verifications/VerificationReportView.tsx'),
    'utf-8'
  );
  assert.match(reportContent, /formatCriterionWeight/);
  assert.doesNotMatch(reportContent, /criterion\.weight \* 100/);
});



