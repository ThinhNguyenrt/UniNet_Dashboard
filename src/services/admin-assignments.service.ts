import axios from 'axios';
import { apiClient, getApiErrorMessage } from './api';
import {
  ASSESSOR_STATS_ERROR_MESSAGES,
  type AssessorStatistics,
  type AssessorStatisticsPage,
} from '../types/assessor-statistics';
import type {
  AssignmentsResponse,
  AssignmentDetailResponse,
  AssignmentResponse,
  SuitableVerificatorResponse,
  SuitableAssessorsResponse,
  AssessorAvailabilityItem,
  CreateAssignmentRequest,
  ReplaceVerificatorRequest,
  VerificationAssignmentStatus,
} from '../types/admin-project-verifications';

export const adminAssignmentsService = {
  /**
   * Lấy danh sách toàn bộ phân công thẩm định (Dành cho Admin)
   */
  async getAssignments(
    status?: VerificationAssignmentStatus,
    page = 1,
    pageSize = 10,
    signal?: AbortSignal
  ): Promise<AssignmentsResponse> {
    const params = new URLSearchParams();
    if (status !== undefined && status !== null) {
      params.append('status', status.toString());
    }
    params.append('page', page.toString());
    params.append('pageSize', pageSize.toString());

    const response = await apiClient.get<AssignmentsResponse>(
      `/assignments?${params.toString()}`,
      { signal }
    );
    return response.data;
  },

  /**
   * Lấy lịch sử thẩm định của một thẩm định viên theo profileId
   * GET /api/assignments?assessorId={profileId}&page=1&pageSize=10&status=...
   */
  async getAssessorHistory(
    profileId: string,
    page = 1,
    pageSize = 10,
    status?: VerificationAssignmentStatus,
    signal?: AbortSignal
  ): Promise<AssignmentsResponse> {
    if (!profileId) {
      throw new Error('Thiếu mã hồ sơ thẩm định viên.');
    }
    const { data } = await apiClient.get<AssignmentsResponse>('/assignments', {
      params: {
        assessorId: profileId,
        page,
        pageSize,
        status,
      },
      signal,
    });
    return data;
  },

  /**
   * Xem chi tiết một phân công (kèm deadline, replacement metadata, rubric...)
   */
  async getAssignmentDetail(
    assignmentId: string,
    signal?: AbortSignal
  ): Promise<AssignmentDetailResponse> {
    const response = await apiClient.get<AssignmentDetailResponse>(
      `/assignments/${assignmentId}`,
      { signal }
    );
    return response.data;
  },

  /**
   * Tải danh sách người thẩm định phù hợp (Candidates)
   * Nếu có replaceAssignmentId, backend sẽ áp dụng điều kiện cho trường hợp thay người
   */
  async getCandidates(
    projectVerificationId: string,
    replaceAssignmentId?: string,
    signal?: AbortSignal
  ): Promise<SuitableVerificatorResponse[]> {
    const params = new URLSearchParams();
    params.append('projectVerificationId', projectVerificationId);
    if (replaceAssignmentId) {
      params.append('replaceAssignmentId', replaceAssignmentId);
    }

    const response = await apiClient.get<SuitableVerificatorResponse[]>(
      `/assignments/availability?${params.toString()}`,
      { signal }
    );
    return response.data;
  },

  /**
   * Lấy danh sách chuyên gia thẩm định phù hợp chuyên ngành của dự án
   * GET /api/admin/projects/{projectId}/suitable-assessors?page=...&pageSize=...
   */
  async getSuitableAssessors(
    projectId: string,
    page = 1,
    pageSize = 20,
    signal?: AbortSignal
  ): Promise<SuitableAssessorsResponse> {
    const response = await apiClient.get<SuitableAssessorsResponse>(
      `/admin/projects/${projectId}/suitable-assessors?page=${page}&pageSize=${pageSize}`,
      { signal }
    );
    return response.data;
  },

  /**
   * Kiểm tra khả năng nhận lịch của các assessor cho hồ sơ thẩm định cụ thể
   * GET /api/assignments/availability?projectVerificationId={verificationId}
   */
  async getAvailability(
    projectVerificationId: string,
    signal?: AbortSignal
  ): Promise<AssessorAvailabilityItem[]> {
    const response = await apiClient.get<AssessorAvailabilityItem[]>(
      `/assignments/availability?projectVerificationId=${projectVerificationId}`,
      { signal }
    );
    return response.data;
  },

  /**
   * Phân công người thẩm định cho hồ sơ
   */
  async createAssignment(data: CreateAssignmentRequest): Promise<AssignmentResponse> {
    const response = await apiClient.post<AssignmentResponse>('/assignments', data);
    return response.data;
  },

  /**
   * Thay thế người thẩm định (Reassign)
   */
  async replaceVerificator(
    assignmentId: string,
    data: ReplaceVerificatorRequest
  ): Promise<AssignmentResponse> {
    const response = await apiClient.post<AssignmentResponse>(
      `/assignments/${assignmentId}/replace`,
      data
    );
    return response.data;
  },

  /**
   * Thống kê toàn bộ Assessor có phân trang (Admin active + verification.evidence.review)
   * GET /api/assignments/statistics?page=1&pageSize=10
   */
  async getStatistics(
    page = 1,
    pageSize = 10,
    signal?: AbortSignal
  ): Promise<AssessorStatisticsPage> {
    const clampedPage = Math.max(1, Math.floor(page));
    const clampedPageSize = Math.min(100, Math.max(1, Math.floor(pageSize)));
    const response = await apiClient.get<AssessorStatisticsPage>(
      '/assignments/statistics',
      {
        params: { page: clampedPage, pageSize: clampedPageSize },
        signal,
      }
    );
    return response.data;
  },

  /**
   * Thống kê chi tiết một Assessor theo UserProfile.Id (không phải AccountId)
   * GET /api/assignments/statistics/{assessorId}
   */
  async getAssessorStatistics(
    assessorId: string,
    signal?: AbortSignal
  ): Promise<AssessorStatistics> {
    const response = await apiClient.get<AssessorStatistics>(
      `/assignments/statistics/${encodeURIComponent(assessorId)}`,
      { signal }
    );
    return response.data;
  },

  /**
   * Trích xuất lỗi API thống kê Assessor theo đúng mã lỗi BE
   */
  extractStatisticsError(error: unknown): {
    code?: string;
    status?: number;
    message: string;
  } {
    if (axios.isAxiosError(error)) {
      const status = error.response?.status;
      const data = error.response?.data as { code?: string; message?: string } | undefined;
      const code = data?.code?.trim();

      if (code && ASSESSOR_STATS_ERROR_MESSAGES[code]) {
        return { code, status, message: ASSESSOR_STATS_ERROR_MESSAGES[code] };
      }
      if (status === 403) {
        return {
          code: code || 'FORBIDDEN',
          status,
          message: ASSESSOR_STATS_ERROR_MESSAGES.FORBIDDEN,
        };
      }
      if (status === 404) {
        return {
          code: code || 'ASSESSOR_NOT_FOUND',
          status,
          message:
            code === 'ASSESSOR_NOT_FOUND'
              ? ASSESSOR_STATS_ERROR_MESSAGES.ASSESSOR_NOT_FOUND
              : 'Endpoint thống kê thẩm định chưa sẵn sàng hoặc không tìm thấy dữ liệu.',
        };
      }
      if (status === 401) {
        return {
          code: code || 'UNAUTHORIZED',
          status,
          message: ASSESSOR_STATS_ERROR_MESSAGES.UNAUTHORIZED,
        };
      }
      return {
        code,
        status,
        message: data?.message || getApiErrorMessage(error, 'Không thể tải thống kê thẩm định viên.'),
      };
    }
    return {
      message:
        error instanceof Error ? error.message : 'Không thể tải thống kê thẩm định viên.',
    };
  },
};

