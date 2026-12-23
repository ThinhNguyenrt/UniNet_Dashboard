import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  formatGrowthDisplay,
  formatDifference,
  ASSESSOR_STATS_ERROR_MESSAGES,
} from '../src/types/assessor-statistics.ts';
import {
  ContentReportStatus,
  ProjectStatus,
  getContentReportStatusLabel,
  projectStatusLabels,
  COMMUNITY_REPORT_ERROR_MESSAGES,
  REVIEW_SUCCESS_MESSAGES,
} from '../src/types/community-report.ts';
import { roleNavigationConfig, isDetailDashboardPath } from '../src/data/navigation.ts';

test('formatGrowthDisplay handles zero, null, positive, and negative cases per BE contract', () => {
  // Both 0 -> 0% neutral
  assert.deepEqual(
    formatGrowthDisplay({ currentCount: 0, previousCount: 0, difference: 0, growthPercentage: 0 }),
    { text: '0%', tone: 'neutral' }
  );

  // Previous 0, current > 0 (null growth) -> "Tăng thêm X ca" positive
  assert.deepEqual(
    formatGrowthDisplay({ currentCount: 5, previousCount: 0, difference: 5, growthPercentage: null }),
    { text: 'Tăng thêm 5 ca', tone: 'positive' }
  );

  // Positive percentage (already rounded %, NOT multiplied by 100)
  assert.deepEqual(
    formatGrowthDisplay({ currentCount: 12, previousCount: 8, difference: 4, growthPercentage: 50 }),
    { text: '+50%', tone: 'positive' }
  );

  // Positive decimal percentage
  assert.deepEqual(
    formatGrowthDisplay({ currentCount: 8, previousCount: 6, difference: 2, growthPercentage: 33.33 }),
    { text: '+33.33%', tone: 'positive' }
  );

  // Negative percentage
  assert.deepEqual(
    formatGrowthDisplay({ currentCount: 32, previousCount: 40, difference: -8, growthPercentage: -20 }),
    { text: '-20%', tone: 'negative' }
  );

  // Difference helper
  assert.equal(formatDifference(4), '+4');
  assert.equal(formatDifference(-8), '-8');
  assert.equal(formatDifference(0), '0');
});

test('Assessor statistics error messages and Admin-only navigation rules', () => {
  assert.equal(ASSESSOR_STATS_ERROR_MESSAGES.ASSESSOR_NOT_FOUND, 'Không tìm thấy thẩm định viên.');
  assert.equal(
    ASSESSOR_STATS_ERROR_MESSAGES.FORBIDDEN,
    'Bạn không có quyền xem thống kê thẩm định.'
  );

  // Admin has assessor statistics nav item
  const adminStatsItem = roleNavigationConfig.admin.find(
    (item) => item.id === 'admin-assessor-statistics'
  );
  assert.ok(adminStatsItem);
  assert.equal(adminStatsItem.path, '/admin/assessor-statistics');

  // Moderator, verifier, accountant MUST NOT have assessor statistics nav item
  assert.equal(
    roleNavigationConfig.moderator.some((item) => item.path.includes('assessor-statistics')),
    false
  );
  assert.equal(
    roleNavigationConfig.verifier.some((item) => item.path.includes('assessor-statistics')),
    false
  );
  assert.equal(
    roleNavigationConfig.accountant.some((item) => item.path.includes('assessor-statistics')),
    false
  );

  // Detail route is recognized by isDetailDashboardPath
  assert.equal(isDetailDashboardPath('/admin/assessor-statistics'), false);
  assert.equal(
    isDetailDashboardPath('/admin/assessor-statistics/3fa85f64-5717-4562-b3fc-2c963f66afa6'),
    true
  );
});

test('Project content report statuses, labels, errors, and success messages match spec', () => {
  // ProjectStatus: Pending=0, Active=1, Completed=2, Hidden=3
  assert.equal(ProjectStatus.Pending, 0);
  assert.equal(ProjectStatus.Active, 1);
  assert.equal(ProjectStatus.Completed, 2);
  assert.equal(ProjectStatus.Hidden, 3);
  assert.equal(projectStatusLabels[ProjectStatus.Hidden], 'Đã ẩn');

  // ReportStatus label for Project reports
  assert.equal(getContentReportStatusLabel(ContentReportStatus.Open, 'Project'), 'Chờ xử lý');
  assert.equal(getContentReportStatusLabel(ContentReportStatus.Resolved, 'Project'), 'Không vi phạm');
  assert.equal(
    getContentReportStatusLabel(ContentReportStatus.Dismissed, 'Project'),
    'Vi phạm (đã xử lý ẩn)'
  );
  assert.equal(getContentReportStatusLabel(ContentReportStatus.Dismissed, 'Post'), 'Xác nhận vi phạm');

  // Required error codes
  assert.equal(COMMUNITY_REPORT_ERROR_MESSAGES.INVALID_PAGE, 'Tham số phân trang không hợp lệ.');
  assert.equal(
    COMMUNITY_REPORT_ERROR_MESSAGES.INVALID_REPORT_STATUS,
    'Trạng thái báo cáo không hợp lệ.'
  );
  assert.equal(
    COMMUNITY_REPORT_ERROR_MESSAGES.INVALID_REPORT_TARGET,
    'Loại đối tượng báo cáo không hợp lệ.'
  );
  assert.equal(
    COMMUNITY_REPORT_ERROR_MESSAGES.REVIEW_DECISION_REQUIRED,
    'Vui lòng chọn kết quả xử lý báo cáo.'
  );
  assert.equal(
    COMMUNITY_REPORT_ERROR_MESSAGES.FORBIDDEN,
    'Bạn không có quyền xử lý báo cáo.'
  );
  assert.equal(COMMUNITY_REPORT_ERROR_MESSAGES.REPORT_NOT_FOUND, 'Không tìm thấy báo cáo.');
  assert.equal(
    COMMUNITY_REPORT_ERROR_MESSAGES.PROJECT_NOT_FOUND,
    'Không tìm thấy dự án liên quan.'
  );
  assert.equal(
    COMMUNITY_REPORT_ERROR_MESSAGES.REPORT_ALREADY_REVIEWED,
    'Báo cáo đã được xử lý. Vui lòng tải lại.'
  );
  assert.equal(
    COMMUNITY_REPORT_ERROR_MESSAGES.PROJECT_VERIFICATION_PROTECTED,
    'Dự án đã đạt hoặc đang chờ thẩm định nên không thể ẩn.'
  );

  // Success messages
  assert.equal(
    REVIEW_SUCCESS_MESSAGES.violation,
    'Đã xác nhận vi phạm và xử lý báo cáo.'
  );
  assert.equal(
    REVIEW_SUCCESS_MESSAGES.noViolation,
    'Đã xác nhận báo cáo không vi phạm.'
  );
});

test('ComplaintDetailPage never calls GET /project-hub/{id} and Sidebar keeps project moderation removed', () => {
  const detailSource = fs.readFileSync(
    path.resolve('src/pages/moderator/ComplaintDetailPage.tsx'),
    'utf-8'
  );
  assert.doesNotMatch(detailSource, /project-hub/);

  const projectViewSource = fs.readFileSync(
    path.resolve('src/components/complaints/ReportedProjectDetailView.tsx'),
    'utf-8'
  );
  assert.doesNotMatch(projectViewSource, /project-hub/);

  const navSource = fs.readFileSync(path.resolve('src/data/navigation.ts'), 'utf-8');
  assert.doesNotMatch(navSource, /Kiểm duyệt dự án/);
});

