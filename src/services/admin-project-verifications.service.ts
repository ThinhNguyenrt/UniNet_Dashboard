import axios from 'axios';
import { apiClient } from './api';
import type {
  ProjectVerificationsResponse,
  ProjectVerificationDetailResponse,
  AdminVerificationDetailResponse,
  VerificationReportResponse,
  VerificationRefundResponse,
  ProjectVerificationFilter,
  SuitableAssessorSpecialization,
  TransactionResponse,
  RecoverPaidBookingRequest,
  ProjectVerificationResponse,
} from '../types/admin-project-verifications';

const packageCache = new Map<string, { id: string; name: string; code: string; price: number }>();

export const adminProjectVerificationsService = {
  /**
   * Danh sách hồ sơ thẩm định chung với bộ lọc
   */
  async list(
    filter: ProjectVerificationFilter = {},
    signal?: AbortSignal
  ): Promise<ProjectVerificationsResponse> {
    const params = new URLSearchParams();
    if (filter.status !== undefined && filter.status !== null) {
      params.append('status', filter.status.toString());
    }
    if (filter.from) {
      params.append('from', filter.from);
    }
    if (filter.to) {
      params.append('to', filter.to);
    }
    params.append('page', (filter.page || 1).toString());
    params.append('pageSize', (filter.pageSize || 10).toString());

    const response = await apiClient.get<ProjectVerificationsResponse>(
      `/admin/project-verifications?${params.toString()}`,
      { signal }
    );
    return response.data;
  },

  /**
   * Hàng đợi hồ sơ chờ phân công thẩm định viên
   */
  async getPendingAssignment(
    page = 1,
    pageSize = 10,
    signal?: AbortSignal
  ): Promise<ProjectVerificationsResponse> {
    const response = await apiClient.get<ProjectVerificationsResponse>(
      `/admin/project-verifications/pending-assignment?page=${page}&pageSize=${pageSize}`,
      { signal }
    );
    return response.data;
  },

  /**
   * Hàng đợi hồ sơ quá hạn (cuộc họp hoặc deadline phân công/báo cáo)
   */
  async getOverdue(
    page = 1,
    pageSize = 10,
    signal?: AbortSignal
  ): Promise<ProjectVerificationsResponse> {
    const response = await apiClient.get<ProjectVerificationsResponse>(
      `/admin/project-verifications/overdue?page=${page}&pageSize=${pageSize}`,
      { signal }
    );
    return response.data;
  },

  /**
   * Chi tiết hồ sơ thẩm định dự án (tự động unwrap detail)
   */
  async getDetail(
    verificationId: string,
    signal?: AbortSignal
  ): Promise<ProjectVerificationDetailResponse> {
    const response = await apiClient.get<AdminVerificationDetailResponse>(
      `/admin/project-verifications/${verificationId}`,
      { signal }
    );
    return { ...response.data.detail, projectDataSource: response.data.projectDataSource, currentProjectVersion: response.data.currentProjectVersion, currentProject: response.data.currentProject };
  },

  /**
   * Danh sách báo cáo thẩm định của hồ sơ
   */
  async getReports(
    verificationId: string,
    signal?: AbortSignal
  ): Promise<VerificationReportResponse[]> {
    const response = await apiClient.get<VerificationReportResponse[]>(
      `/admin/project-verifications/${verificationId}/reports`,
      { signal }
    );
    return response.data;
  },

  /**
   * Danh sách yêu cầu hoàn tiền của hồ sơ
   */
  async getRefunds(
    verificationId: string,
    signal?: AbortSignal
  ): Promise<VerificationRefundResponse[]> {
    const response = await apiClient.get<VerificationRefundResponse[]>(
      `/admin/project-verifications/${verificationId}/refunds`,
      { signal }
    );
    return response.data;
  },

  /**
   * Lấy thông tin gói dịch vụ theo ID (có cache tránh gọi lặp)
   */
  async getPackage(
    packageId: string,
    signal?: AbortSignal
  ): Promise<{ id: string; name: string; code: string; price: number } | null> {
    if (!packageId) return null;
    if (packageCache.has(packageId)) {
      return packageCache.get(packageId)!;
    }
    try {
      const response = await apiClient.get<{ id: string; name: string; code: string; price: number }>(
        `/packages/${packageId}`,
        { signal }
      );
      if (response.data) {
        packageCache.set(packageId, response.data);
      }
      return response.data;
    } catch {
      return null;
    }
  },

  /**
   * Cập nhật chuyên ngành của dự án
   * PUT /api/admin/projects/{projectId}/specialization
   * Request body: { specializationId }
   */
  async updateProjectSpecialization(
    projectId: string,
    specializationId: string,
    signal?: AbortSignal
  ): Promise<SuitableAssessorSpecialization> {
    try {
      const response = await apiClient.put<SuitableAssessorSpecialization>(
        `/admin/projects/${encodeURIComponent(projectId)}/specialization`,
        { specializationId },
        { signal }
      );
      return response.data;
    } catch (err: unknown) {
      if (axios.isAxiosError(err) && err.response?.status === 400 && !signal?.aborted) {
        try {
          const fallbackRes = await apiClient.put<SuitableAssessorSpecialization>(
            `/admin/projects/${encodeURIComponent(projectId)}/specialization`,
            JSON.stringify(specializationId),
            { headers: { 'Content-Type': 'application/json' }, signal }
          );
          return fallbackRes.data;
        } catch {
          throw err;
        }
      }
      throw err;
    }
  },

  /**
   * Đối soát giao dịch thanh toán phí thẩm định với PayOS
   * POST /api/admin/project-verifications/{verificationId}/payments/{transactionId}/reconcile (không body)
   */
  async reconcilePayment(
    verificationId: string,
    transactionId: string,
    signal?: AbortSignal
  ): Promise<TransactionResponse> {
    const response = await apiClient.post<TransactionResponse>(
      `/admin/project-verifications/${encodeURIComponent(verificationId)}/payments/${encodeURIComponent(transactionId)}/reconcile`,
      undefined,
      { signal }
    );
    return response.data;
  },

  /**
   * Khôi phục lịch thẩm định đã thanh toán
   * POST /api/admin/project-verifications/{verificationId}/recover-paid-booking
   */
  async recoverPaidBooking(
    verificationId: string,
    data: RecoverPaidBookingRequest,
    signal?: AbortSignal
  ): Promise<ProjectVerificationResponse> {
    const response = await apiClient.post<ProjectVerificationResponse>(
      `/admin/project-verifications/${encodeURIComponent(verificationId)}/recover-paid-booking`,
      {
        transactionId: data.transactionId,
        reason: data.reason,
      },
      { signal }
    );
    return response.data;
  },
};

