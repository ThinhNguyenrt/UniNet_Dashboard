import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { isDetailDashboardPath } from '../src/data/navigation.ts';

test('isDetailDashboardPath hides Header breadcrumb on detail pages while keeping list pages visible', () => {
  // List / top-level dashboard routes keep breadcrumb
  assert.equal(isDetailDashboardPath('/admin/users'), false);
  assert.equal(isDetailDashboardPath('/admin/project-verifications'), false);
  assert.equal(isDetailDashboardPath('/admin/assessor-onboardings'), false);
  assert.equal(isDetailDashboardPath('/moderator/complaints'), false);
  assert.equal(isDetailDashboardPath('/accountant/withdrawals'), false);
  assert.equal(isDetailDashboardPath('/verifier/student-verifications'), false);

  // Detail routes hide breadcrumb (URL remains unchanged)
  assert.equal(isDetailDashboardPath('/admin/users/7ffbe6ee-57f9-4c4b-8cb2-0c33403107ce'), true);
  assert.equal(isDetailDashboardPath('/admin/student-verifications/00000000-0000-4000-8000-000000000501'), true);
  assert.equal(isDetailDashboardPath('/admin/partner-verifications/00000000-0000-4000-8000-000000000502'), true);
  assert.equal(isDetailDashboardPath('/admin/project-verifications/00000000-0000-4000-8000-000000000001'), true);
  assert.equal(isDetailDashboardPath('/admin/assessor-onboardings/00000000-0000-4000-8000-000000000002'), true);
  assert.equal(isDetailDashboardPath('/admin/complaints/00000000-0000-4000-8000-000000000003'), true);
  assert.equal(isDetailDashboardPath('/moderator/complaints/00000000-0000-4000-8000-000000000003'), true);
  assert.equal(isDetailDashboardPath('/moderator/users/7ffbe6ee-57f9-4c4b-8cb2-0c33403107ce'), true);
  assert.equal(isDetailDashboardPath('/verifier/student-verifications/00000000-0000-4000-8000-000000000501'), true);
  assert.equal(isDetailDashboardPath('/verifier/users/7ffbe6ee-57f9-4c4b-8cb2-0c33403107ce'), true);
});

test('Header hides Breadcrumb nav when on detail pages', () => {
  const headerContent = fs.readFileSync(
    path.resolve('src/components/layout/Header.tsx'),
    'utf-8'
  );
  assert.match(headerContent, /isDetailDashboardPath\(location\.pathname\)/);
  assert.match(headerContent, /!isDetailPage\s*&&\s*\(\s*<nav aria-label="Breadcrumb"/);
});

test('Dashboard views do not render raw internal IDs or ID-derived short codes', () => {
  const read = (relPath) => fs.readFileSync(path.resolve(relPath), 'utf-8');

  const onboardingView = read('src/components/admin/AssessorOnboardingDetailView.tsx');
  assert.doesNotMatch(onboardingView, /detail\.accountId\s*\|\|\s*'—'/);
  assert.doesNotMatch(onboardingView, /detail\.reviewedByAccountId\s*\|\|\s*'—'/);
  assert.doesNotMatch(onboardingView, /Account ID/);

  const evidencePanel = read('src/components/project-verifications/EvidenceModerationPanel.tsx');
  assert.doesNotMatch(evidencePanel, /\{evidenceModeration\.id\}/);
  assert.doesNotMatch(evidencePanel, /\{task\.projectTaskId\}/);

  const financePage = read('src/pages/admin/FinancePage.tsx');
  assert.doesNotMatch(financePage, />\{r\.id\}</);
  assert.doesNotMatch(financePage, />\{e\.accountId\}</);
  assert.doesNotMatch(financePage, /'Mã lệnh',\s*detail\.id/);
  assert.doesNotMatch(financePage, /'Tài khoản',\s*detail\.accountId/);

  const financeDialog = read('src/components/management/FinanceActionDialog.tsx');
  assert.doesNotMatch(financeDialog, />\{action\.row\.id\}</);
  assert.doesNotMatch(financeDialog, /Mã:\s*<\/span>/);

  const statsPage = read('src/pages/accountant/AccountantStatisticsPage.tsx');
  assert.doesNotMatch(statsPage, /\{p\.id\.slice/);
  assert.doesNotMatch(statsPage, /\{selectedPayment\.id\}/);

  const withdrawalsPage = read('src/pages/accountant/AccountantWithdrawalsPage.tsx');
  assert.doesNotMatch(withdrawalsPage, /WD-\$\{/);
  assert.doesNotMatch(withdrawalsPage, /WD-\{activeRecord\.id/);
  assert.doesNotMatch(withdrawalsPage, /\{w\.accountId/);
  assert.doesNotMatch(withdrawalsPage, /\{activeRecord\.accountId\}/);

  const refundsPage = read('src/pages/accountant/AccountantRefundsPage.tsx');
  assert.doesNotMatch(refundsPage, /RF-\$\{/);
  assert.doesNotMatch(refundsPage, /RF-\{activeRecord\.id/);
  assert.doesNotMatch(refundsPage, /TX-\$\{/);
  assert.doesNotMatch(refundsPage, /TX-\{activeRecord\.transactionId/);
  assert.doesNotMatch(refundsPage, /TX:\s*\{activeRecord\.transactionId\}/);
  assert.doesNotMatch(refundsPage, /\{r\.requestedByUserId\.slice/);
  assert.doesNotMatch(refundsPage, /\{activeRecord\.requestedByUserId\s*\|\|\s*'Hệ thống'\}/);

  const revenuePage = read('src/pages/admin/RevenuePage.tsx');
  assert.doesNotMatch(revenuePage, /TXN-/);

  const activityLogsPage = read('src/pages/ActivityLogsPage.tsx');
  assert.doesNotMatch(activityLogsPage, /\{selectedLog\.id\}/);
  assert.doesNotMatch(activityLogsPage, /#(AS|PRJ|POST|CMP)-/);
});
