import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { getCriterionLabelVi, getConditionLabelVi } from '../src/utils/assessment-labels.ts';

test('criterion labels match published assessment rubrics, including legacy criteria', () => {
  const criteria = {
    requirements: 'Vấn đề và yêu cầu',
    architecture: 'Kiến trúc và thiết kế',
    code_quality: 'Chất lượng mã nguồn',
    functionality: 'Chức năng và hoàn thiện',
    testing: 'Kiểm thử và độ tin cậy',
    security: 'Bảo mật và dữ liệu',
    documentation: 'Tài liệu và triển khai',
    applicability: 'Tính ứng dụng',
  };
  for (const [code, label] of Object.entries(criteria)) {
    assert.equal(getCriterionLabelVi(code, 'English label'), label);
    assert.equal(getCriterionLabelVi(code.toUpperCase().replaceAll('_', '-')), label);
  }
});

test('mandatory conditions use affirmative pass requirements for both rubric versions', () => {
  const conditions = {
    reviewable_evidence: 'Có demo, sản phẩm hoặc tài liệu đủ để kiểm tra và có quyền chia sẻ cho mục đích đánh giá',
    core_functions: 'Kiểm tra được các chức năng chính trong phạm vi công bố',
    no_copyright_violation: 'Không có dấu hiệu vi phạm bản quyền',
    no_copyright_violations: 'Không có dấu hiệu vi phạm bản quyền',
    no_copyright_vuilations: 'Không có dấu hiệu vi phạm bản quyền',
    no_serious_fabrication: 'Không có bằng chứng giả mạo nghiêm trọng',
    no_concealed_critical_vulnerabilities: 'Không che giấu lỗ hổng nghiêm trọng đã xác nhận trong phạm vi đánh giá',
  };
  for (const [code, label] of Object.entries(conditions)) {
    assert.equal(getConditionLabelVi(code, 'English description'), label);
  }
});

test('unknown codes retain the rubric snapshot label or the code if no label is available', () => {
  assert.equal(getCriterionLabelVi('future_criterion', 'Tiêu chí mới'), 'Tiêu chí mới');
  assert.equal(getConditionLabelVi('future_condition', 'Điều kiện mới'), 'Điều kiện mới');
  assert.equal(getCriterionLabelVi('future_criterion'), 'future_criterion');
  assert.equal(getConditionLabelVi('future_condition'), 'future_condition');
});

test('assessor history and report views share the Vietnamese label helpers', () => {
  const history = readFileSync('src/pages/admin/AssessorDetailPage.tsx', 'utf8');
  assert.match(history, /getCriterionLabelVi\(s\.code,/);
  assert.match(history, /getConditionLabelVi\(c\.code,/);
  assert.doesNotMatch(history, />\{[sc]\.code\}<\/p>/);
  for (const file of [
    'src/components/project-verifications/VerificationReportView.tsx',
    'src/components/verificator/VerificationReportPanel.tsx',
  ]) {
    const source = readFileSync(file, 'utf8');
    assert.match(source, /from ['"]\.\.\/\.\.\/utils\/assessment-labels['"]/);
    assert.match(source, /getCriterionLabelVi\(item\.code,/);
    assert.match(source, /getConditionLabelVi\(cond\.code,/);
  }
});
