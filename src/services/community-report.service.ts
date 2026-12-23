import axios from 'axios';
import { apiClient, getApiErrorMessage } from './api';
import {
  COMMUNITY_REPORT_ERROR_MESSAGES,
  type ContentReportResponse,
  type ContentReportQuery,
  type ReviewContentReportRequest,
} from '../types/community-report';

export interface BusinessApiError {
  code?: string;
  message: string;
  status?: number;
}

export const communityReportService = {
  /**
   * Lấy danh sách báo cáo vi phạm cộng đồng (GET /community/reports)
   * Query: targetType ('Post' | 'Project'), status (0 = Open, 1 = Resolved, 2 = Dismissed), page (1-1000000), pageSize (1-50)
   * Response là mảng trực tiếp, không có totalItems.
   */
  getReports: async (
    query?: ContentReportQuery,
    signal?: AbortSignal
  ): Promise<ContentReportResponse[]> => {
    const page = Math.min(1000000, Math.max(1, Math.floor(query?.page ?? 1)));
    const pageSize = Math.min(50, Math.max(1, Math.floor(query?.pageSize ?? 10)));
    const params: Record<string, unknown> = {
      page,
      pageSize,
    };
    if (query?.targetType === 'Post' || query?.targetType === 'Project') {
      params.targetType = query.targetType;
    }
    if (query?.status !== undefined && query?.status !== null) {
      params.status = query.status;
    }

    const response = await apiClient.get<ContentReportResponse[]>('/community/reports', {
      params,
      signal,
    });
    return response.data;
  },

  /**
   * Lấy chi tiết một báo cáo vi phạm theo UUID (GET /community/reports/{reportId})
   * Lưu ý: reportId = ContentReport.id, KHÔNG phải projectId.
   * Với targetType = 'Project', BE trả kèm object `project` đầy đủ (kể cả khi Hidden).
   */
  getReportById: async (
    reportId: string,
    signal?: AbortSignal
  ): Promise<ContentReportResponse> => {
    const response = await apiClient.get<ContentReportResponse>(
      `/community/reports/${encodeURIComponent(reportId)}`,
      { signal }
    );
    return response.data;
  },

  /**
   * Đưa ra quyết định kiểm duyệt báo cáo (PATCH /community/reports/{reportId}/review)
   * Body: { isViolation: boolean }
   * - isViolation = false: Không vi phạm (status -> 1 Resolved, giữ nguyên trạng thái bài/dự án)
   * - isViolation = true: Xác nhận vi phạm (status -> 2 Dismissed, ẩn bài đăng hoặc ẩn dự án & đóng recruitment)
   * Lưu ý: Response PATCH không có object `project` đầy đủ — FE cần refetch detail và list.
   */
  reviewReport: async (
    reportId: string,
    isViolation: boolean,
    signal?: AbortSignal
  ): Promise<ContentReportResponse> => {
    const payload: ReviewContentReportRequest = { isViolation };
    const response = await apiClient.patch<ContentReportResponse>(
      `/community/reports/${encodeURIComponent(reportId)}/review`,
      payload,
      {
        headers: {
          'Content-Type': 'application/json',
        },
        signal,
      }
    );
    return response.data;
  },

  /**
   * Trích xuất thông tin lỗi nghiệp vụ từ backend và ánh xạ thông báo tiếng Việt chuẩn
   */
  extractBusinessError: (error: unknown): BusinessApiError => {
    if (axios.isAxiosError(error)) {
      const data = error.response?.data as { code?: string; message?: string } | undefined;
      const status = error.response?.status;
      const code = data && typeof data === 'object' ? data.code?.trim() : undefined;

      if (code && COMMUNITY_REPORT_ERROR_MESSAGES[code]) {
        return {
          code,
          message: COMMUNITY_REPORT_ERROR_MESSAGES[code],
          status,
        };
      }
      if (status === 403) {
        return {
          code: code || 'FORBIDDEN',
          message: COMMUNITY_REPORT_ERROR_MESSAGES.FORBIDDEN,
          status,
        };
      }
      if (data && typeof data === 'object') {
        return {
          code,
          message: data.message || getApiErrorMessage(error),
          status,
        };
      }
      return {
        message: getApiErrorMessage(error),
        status,
      };
    }
    return {
      message: error instanceof Error ? error.message : 'Đã có lỗi xảy ra. Vui lòng thử lại.',
    };
  },
};
