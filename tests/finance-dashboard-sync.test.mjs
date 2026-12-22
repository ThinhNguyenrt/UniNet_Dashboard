import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { AxiosError } from 'axios';
import {
  calculateCommissionPreview,
  calculateUninetSnapshotAmount,
  parseCommissionRateInput,
  parseMoneyBigInt,
} from '../src/utils/finance-money.ts';
import { parseVerificationPaymentError } from '../src/utils/admin-verification-helpers.ts';

function makeAxiosError(status, data, code = 'ERR_BAD_REQUEST') {
  return new AxiosError(
    'Request failed',
    code,
    undefined,
    undefined,
    status !== undefined
      ? {
          status,
          statusText: String(status),
          headers: {},
          config: {},
          data,
        }
      : undefined
  );
}

test('parseCommissionRateInput validates strict integer 0..100', () => {
  assert.equal(parseCommissionRateInput('0'), 0);
  assert.equal(parseCommissionRateInput('70'), 70);
  assert.equal(parseCommissionRateInput('100'), 100);
  assert.equal(parseCommissionRateInput('  60  '), 60);

  // Reject invalid formats without silent coercion
  assert.equal(parseCommissionRateInput(''), null);
  assert.equal(parseCommissionRateInput('   '), null);
  assert.equal(parseCommissionRateInput('70.5'), null);
  assert.equal(parseCommissionRateInput('70,5'), null);
  assert.equal(parseCommissionRateInput('-1'), null);
  assert.equal(parseCommissionRateInput('101'), null);
  assert.equal(parseCommissionRateInput('abc'), null);
  assert.equal(parseCommissionRateInput('70%'), null);
});

test('calculateCommissionPreview matches midpoint-away-from-zero VND rounding', () => {
  assert.deepEqual(calculateCommissionPreview(100000n, 70), {
    assessorAmount: '70000',
    uninetAmount: '30000',
  });
  assert.deepEqual(calculateCommissionPreview(100000n, 0), {
    assessorAmount: '0',
    uninetAmount: '100000',
  });
  assert.deepEqual(calculateCommissionPreview(100000n, 100), {
    assessorAmount: '100000',
    uninetAmount: '0',
  });
  // Midpoint: 1 * 50 / 100 = 0.5 -> rounds away from zero to 1
  assert.deepEqual(calculateCommissionPreview(1n, 50), {
    assessorAmount: '1',
    uninetAmount: '0',
  });
  // Total always equals base fee
  const odd = calculateCommissionPreview(333333n, 70);
  assert.equal(BigInt(odd.assessorAmount) + BigInt(odd.uninetAmount), 333333n);
});

test('calculateUninetSnapshotAmount preserves BigInt precision and handles nulls', () => {
  assert.equal(calculateUninetSnapshotAmount('500000', '350000'), '150000');
  assert.equal(
    calculateUninetSnapshotAmount('9007199254740993', '1'),
    '9007199254740992'
  );
  assert.equal(calculateUninetSnapshotAmount('500000', '0'), '500000');
  assert.equal(calculateUninetSnapshotAmount('500000', '500000'), '0');
  assert.equal(calculateUninetSnapshotAmount('500000', null), null);
  assert.equal(calculateUninetSnapshotAmount('500000', undefined), null);
  assert.equal(calculateUninetSnapshotAmount('100', '200'), null);
  assert.equal(parseMoneyBigInt('0'), 0n);
  assert.equal(parseMoneyBigInt(undefined), null);
  assert.equal(parseMoneyBigInt('invalid'), null);
});

test('finance-errors.ts defines all documented commission and snapshot messages', () => {
  const errorsSrc = fs.readFileSync(
    path.resolve('src/utils/finance-errors.ts'),
    'utf-8'
  );
  assert.match(errorsSrc, /VERIFICATION_COMMISSION_INVALID/);
  assert.match(errorsSrc, /Tỷ lệ hoa hồng phải là số nguyên từ 0 đến 100\./);
  assert.match(errorsSrc, /VERIFICATION_COMMISSION_SNAPSHOT_MISSING/);
  assert.match(
    errorsSrc,
    /Giao dịch lịch sử chưa có thông tin hoa hồng\. Vui lòng liên hệ bộ phận kế toán để đối soát\./
  );
  assert.match(errorsSrc, /getVerificationCommissionErrorMessage/);
  assert.match(errorsSrc, /Vui lòng nhập tỷ lệ hoa hồng hợp lệ\./);
  assert.match(errorsSrc, /Phiên đăng nhập đã hết hạn\./);
  assert.match(
    errorsSrc,
    /Bạn không có quyền xem hoặc cập nhật tỷ lệ hoa hồng\./
  );
  assert.match(errorsSrc, /Không thể lưu tỷ lệ hoa hồng\. Vui lòng thử lại\./);
  assert.match(errorsSrc, /Không thể tải tỷ lệ hoa hồng\. Vui lòng thử lại\./);
});

test('parseVerificationPaymentError maps VERIFICATION_COMMISSION_SNAPSHOT_MISSING', () => {
  const parsed = parseVerificationPaymentError(
    makeAxiosError(409, { code: 'VERIFICATION_COMMISSION_SNAPSHOT_MISSING' }),
    'recover'
  );
  assert.equal(
    parsed.message,
    'Giao dịch lịch sử chưa có thông tin hoa hồng. Vui lòng liên hệ bộ phận kế toán để đối soát.'
  );
  assert.equal(parsed.isConflict, true);
});

test('Dashboard finance pages follow backend contract and do not use localStorage for commission', () => {
  const read = (rel) => fs.readFileSync(path.resolve(rel), 'utf-8');

  const settings = read('src/pages/accountant/AccountantSettingsPage.tsx');
  assert.doesNotMatch(settings, /localStorage/);
  assert.doesNotMatch(settings, /uninet_financial_commission_settings/);
  assert.match(settings, /getVerificationCommission/);
  assert.match(settings, /setVerificationCommission/);
  assert.match(settings, /finance\.wallet\.credit/);
  assert.match(
    settings,
    /Tỷ lệ mới chỉ áp dụng cho các giao dịch thẩm định tạo mới sau khi cập nhật\. Giao dịch đã tạo giữ nguyên tỷ lệ đã ghi nhận\./
  );

  const stats = read('src/pages/accountant/AccountantStatisticsPage.tsx');
  assert.match(stats, /verificationHeldAmount/);
  assert.match(stats, /verificationPlatformRevenue/);
  assert.match(stats, /verificationAssessorIncome/);
  assert.match(stats, /Cơ cấu phân chia thẩm định đã ghi nhận/);
  assert.doesNotMatch(stats, /Math\.max\(10,/);
  assert.doesNotMatch(stats, /totalRevenue/);
  assert.match(stats, /PaymentSnapshotInline/);
  assert.match(stats, /PaymentSnapshotSection/);

  const adminFinance = read('src/pages/admin/FinancePage.tsx');
  assert.match(adminFinance, /verificationHeldAmount/);
  assert.match(adminFinance, /verificationPlatformRevenue/);
  assert.match(adminFinance, /verificationAssessorIncome/);
  assert.match(adminFinance, /PaymentSnapshotInline/);
  assert.match(adminFinance, /PaymentSnapshotSection/);

  const service = read('src/services/finance.service.ts');
  assert.match(service, /\/verification-commission/);
  assert.match(service, /appliedCommissionRate\?: number \| null/);
  assert.match(service, /verificationAssessorAmount\?: string \| null/);
});
