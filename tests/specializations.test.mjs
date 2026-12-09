import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { AxiosError } from 'axios';
import { roleNavigationConfig, isPathAllowedForRole } from '../src/data/navigation.ts';
import { safeNotificationTarget } from '../src/utils/notification-targets.ts';
import {
  parseSpecializationCatalogError,
  parseProjectSpecializationError,
  parseAssignmentDetailError,
  SAVE_FAILED_FALLBACK_MESSAGE,
} from '../src/utils/admin-verification-helpers.ts';

test('Admin navigation contains Danh mục ngành nghề under HỆ THỐNG', () => {
  const adminNav = roleNavigationConfig.admin;
  const item = adminNav.find((i) => i.id === 'admin-specializations');

  assert.ok(item, 'admin-specializations item must be present');
  assert.equal(item.label, 'Danh mục ngành nghề');
  assert.equal(item.path, '/admin/specializations');
  assert.equal(item.section, 'HỆ THỐNG');
});

test('Specializations route is restricted exclusively to Admin role', () => {
  assert.equal(isPathAllowedForRole('/admin/specializations', 'admin'), true);
  assert.equal(isPathAllowedForRole('/admin/specializations', 'moderator'), false);
  assert.equal(isPathAllowedForRole('/admin/specializations', 'accountant'), false);
  assert.equal(isPathAllowedForRole('/admin/specializations', 'verifier'), false);
});

test('safeNotificationTarget allows /admin/specializations for admin and rejects for other roles', () => {
  assert.equal(
    safeNotificationTarget('/admin/specializations', 'admin'),
    '/admin/specializations'
  );
  assert.equal(safeNotificationTarget('/admin/specializations', 'moderator'), null);
  assert.equal(safeNotificationTarget('/admin/specializations', 'accountant'), null);
  assert.equal(safeNotificationTarget('/admin/specializations', 'verifier'), null);
});

test('SpecializationsPage does not display technical IDs anywhere in user-facing JSX', () => {
  const pagePath = path.resolve('src/pages/admin/SpecializationsPage.tsx');
  const content = fs.readFileSync(pagePath, 'utf-8');

  // Must not render item.id or specialization.id as visible text
  assert.doesNotMatch(content, />\{item\.id\}</);
  assert.doesNotMatch(content, />\{specialization\.id\}</);
  assert.doesNotMatch(content, />ID:\s*\{/);
  assert.doesNotMatch(content, />Mã ID:\s*\{/);
  assert.doesNotMatch(content, /Mã hệ thống/);
  assert.doesNotMatch(content, /UUID/);
});

test('SpecializationsPage table rows do NOT contain edit or toggle buttons, only Xem chi tiết', () => {
  const pagePath = path.resolve('src/pages/admin/SpecializationsPage.tsx');
  const content = fs.readFileSync(pagePath, 'utf-8');

  // Locate the table body row section
  const tbodyIndex = content.indexOf('<tbody');
  const tbodyEndIndex = content.indexOf('</tbody>');
  assert.ok(tbodyIndex > 0 && tbodyEndIndex > tbodyIndex, 'Table body must exist');

  const tbodyContent = content.slice(tbodyIndex, tbodyEndIndex);

  // Must contain "Xem chi tiết"
  assert.match(tbodyContent, /Xem chi tiết/);

  // Must NOT have direct edit action in list rows
  assert.doesNotMatch(tbodyContent, /Chỉnh sửa/);
  assert.doesNotMatch(tbodyContent, /Xóa/);
  assert.doesNotMatch(tbodyContent, /type="checkbox"/);
  assert.doesNotMatch(tbodyContent, /onClick=\{.*setEditing/);
});

test('Specialization code format regex validation matches backend rules (1-100 uppercase alphanumeric and underscores)', () => {
  const codeRegex = /^[A-Z0-9_]+$/;

  // Valid codes
  assert.ok(codeRegex.test('SOFTWARE_ENGINEERING'));
  assert.ok(codeRegex.test('ARTIFICIAL_INTELLIGENCE'));
  assert.ok(codeRegex.test('INFORMATION_SECURITY'));
  assert.ok(codeRegex.test('DATA_SCIENCE_2026'));
  assert.ok(codeRegex.test('BLOCKCHAIN'));

  // Invalid codes (lowercase, spaces, dashes, symbols)
  assert.equal(codeRegex.test('software_engineering'), false);
  assert.equal(codeRegex.test('Software_Engineering'), false);
  assert.equal(codeRegex.test('SOFTWARE ENGINEERING'), false);
  assert.equal(codeRegex.test('SOFTWARE-ENGINEERING'), false);
  assert.equal(codeRegex.test('IT@UNINET'), false);
  assert.equal(codeRegex.test(''), false);
});

function makeAxiosError(status, data) {
  return new AxiosError('Request failed', 'ERR_BAD_REQUEST', undefined, undefined, {
    status,
    statusText: String(status),
    headers: {},
    config: {},
    data,
  });
}

test('parseSpecializationCatalogError maps all documented Vietnamese messages', () => {
  assert.equal(
    parseSpecializationCatalogError(makeAxiosError(409, { code: 'SPECIALIZATION_IN_USE' }), 'deactivate').message,
    'Không thể ngưng hoạt động chuyên ngành vì chuyên ngành này có thẩm định viên hoặc có dự án đã được phân công thẩm định viên.'
  );
  assert.equal(
    parseSpecializationCatalogError(makeAxiosError(409, { code: 'SPECIALIZATION_CONFLICT' }), 'deactivate').message,
    'Dữ liệu vừa được cập nhật. Vui lòng tải lại danh sách và thử lại.'
  );
  assert.equal(
    parseSpecializationCatalogError(makeAxiosError(409, { code: 'CONCURRENT_MODIFICATION' }), 'update').message,
    'Dữ liệu vừa được cập nhật. Vui lòng tải lại danh sách và thử lại.'
  );
  assert.equal(
    parseSpecializationCatalogError(makeAxiosError(404, { code: 'SPECIALIZATION_NOT_FOUND' }), 'update').message,
    'Không tìm thấy chuyên ngành. Vui lòng tải lại danh sách.'
  );
  assert.equal(
    parseSpecializationCatalogError(makeAxiosError(409, { code: 'SPECIALIZATION_CODE_EXISTS' }), 'create').message,
    'Mã chuyên ngành đã tồn tại. Vui lòng nhập mã khác.'
  );
  assert.equal(
    parseSpecializationCatalogError(makeAxiosError(400, { code: 'INVALID_SPECIALIZATION' }), 'create').message,
    'Mã chuyên ngành phải có từ 1 đến 100 ký tự, chỉ gồm chữ cái A–Z, chữ số và dấu gạch dưới. Tên chuyên ngành phải có từ 1 đến 255 ký tự.'
  );
  assert.equal(
    parseSpecializationCatalogError(makeAxiosError(400, { code: 'INVALID_PAGINATION' }), 'load').message,
    'Số trang phải lớn hơn 0 và số bản ghi mỗi trang phải từ 1 đến 100.'
  );
  assert.equal(
    parseSpecializationCatalogError(makeAxiosError(401, { code: 'UNAUTHORIZED' }), 'deactivate').message,
    'Phiên đăng nhập đã hết hạn hoặc không hợp lệ. Vui lòng đăng nhập lại.'
  );
  assert.equal(
    parseSpecializationCatalogError(makeAxiosError(403, { code: 'FORBIDDEN' }), 'deactivate').message,
    'Bạn không có quyền thực hiện thao tác này.'
  );
  assert.equal(
    parseSpecializationCatalogError(makeAxiosError(422, {}), 'update').message,
    SAVE_FAILED_FALLBACK_MESSAGE
  );
});

test('parseProjectSpecializationError and parseAssignmentDetailError map documented Vietnamese messages', () => {
  assert.equal(
    parseProjectSpecializationError(makeAxiosError(400, { code: 'INVALID_SPECIALIZATION' }), 'save').message,
    'Vui lòng chọn một chuyên ngành đang hoạt động.'
  );
  assert.equal(
    parseProjectSpecializationError(makeAxiosError(400, { code: 'SPECIALIZATION_REQUIRED' }), 'save').message,
    'Vui lòng chọn chuyên ngành cho dự án.'
  );
  assert.equal(
    parseProjectSpecializationError(makeAxiosError(409, { code: 'SPECIALIZATION_REQUIRED' }), 'save').message,
    'Vui lòng chọn chuyên ngành cho dự án.'
  );
  assert.equal(
    parseProjectSpecializationError(makeAxiosError(409, { code: 'SPECIALIZATION_INACTIVE' }), 'save').message,
    'Chuyên ngành của dự án đã ngưng hoạt động.'
  );
  assert.equal(
    parseProjectSpecializationError(makeAxiosError(409, { code: 'SPECIALIZATION_LOCKED' }), 'save').message,
    'Không thể đổi chuyên ngành sau khi dự án đã có yêu cầu thẩm định.'
  );
  assert.equal(
    parseProjectSpecializationError(makeAxiosError(404, { code: 'PROJECT_NOT_FOUND' }), 'save').message,
    'Không tìm thấy dự án.'
  );
  assert.equal(
    parseProjectSpecializationError(makeAxiosError(500, {}), 'save').message,
    'Không lưu được thay đổi. Vui lòng thử lại.'
  );
  assert.equal(
    parseAssignmentDetailError(makeAxiosError(404, { code: 'ASSIGNMENT_NOT_FOUND' })).message,
    'Không tìm thấy lượt phân công thẩm định.'
  );
  assert.equal(
    parseAssignmentDetailError(makeAxiosError(403, undefined)).message,
    'Bạn không có quyền thực hiện thao tác này.'
  );
  assert.equal(
    parseAssignmentDetailError(makeAxiosError(401, undefined)).message,
    'Phiên đăng nhập đã hết hạn hoặc không hợp lệ. Vui lòng đăng nhập lại.'
  );
});

test('SpecializationsPage implements deactivation confirmation dialog, messages, and catalog reload', () => {
  const content = fs.readFileSync(path.resolve('src/pages/admin/SpecializationsPage.tsx'), 'utf-8');
  assert.match(content, /Ngưng hoạt động/);
  assert.match(content, /Bạn có muốn ngưng hoạt động chuyên ngành này không\?/);
  assert.match(content, /Đã ngưng hoạt động chuyên ngành\./);
  assert.match(content, /Đã kích hoạt chuyên ngành\./);
  assert.match(content, /onReloadCatalog/);
});

test('AssignmentHistoryPanel reads project.details documents and media with name, type, and url', () => {
  const content = fs.readFileSync(
    path.resolve('src/components/project-verifications/AssignmentHistoryPanel.tsx'),
    'utf-8'
  );
  assert.match(content, /detail\.project\?\.details/);
  assert.match(content, /documents/);
  assert.match(content, /media/);
  assert.match(content, /file\.name/);
  assert.match(content, /file\.type/);
  assert.match(content, /file\.url/);
});

