const normalizeRubricKey = (value?: string | null) =>
  (value || '').toLowerCase().replace(/[^a-z0-9]/g, '');

// Keep these labels aligned with the published backend rubrics (v1.0 and v2.0).
const CRITERION_LABELS_VI: Record<string, string> = {
  requirements: 'Vấn đề và yêu cầu',
  architecture: 'Kiến trúc và thiết kế',
  codequality: 'Chất lượng mã nguồn',
  functionality: 'Chức năng và hoàn thiện',
  testing: 'Kiểm thử và độ tin cậy',
  security: 'Bảo mật và dữ liệu',
  documentation: 'Tài liệu và triển khai',
  applicability: 'Tính ứng dụng',
};

const CONDITION_LABELS_VI: Record<string, string> = {
  reviewableevidence:
    'Có demo, sản phẩm hoặc tài liệu đủ để kiểm tra và có quyền chia sẻ cho mục đích đánh giá',
  corefunctions: 'Kiểm tra được các chức năng chính trong phạm vi công bố',
  noseriousfabrication: 'Không có bằng chứng giả mạo nghiêm trọng',
  noconcealedcriticalvulnerabilities:
    'Không che giấu lỗ hổng nghiêm trọng đã xác nhận trong phạm vi đánh giá',
  nocopyrightviolation: 'Không có dấu hiệu vi phạm bản quyền',
  nocopyrightviolations: 'Không có dấu hiệu vi phạm bản quyền',
  nocopyrightvuilations: 'Không có dấu hiệu vi phạm bản quyền',
};

export const getCriterionLabelVi = (code: string, fallbackName?: string | null) =>
  CRITERION_LABELS_VI[normalizeRubricKey(code)] ||
  CRITERION_LABELS_VI[normalizeRubricKey(fallbackName)] ||
  fallbackName ||
  code;

export const getConditionLabelVi = (code: string, fallbackDescription?: string | null) =>
  CONDITION_LABELS_VI[normalizeRubricKey(code)] ||
  CONDITION_LABELS_VI[normalizeRubricKey(fallbackDescription)] ||
  fallbackDescription ||
  code;
