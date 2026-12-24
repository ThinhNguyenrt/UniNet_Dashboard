import { apiClient } from './api';
import type {
  AdminAssessorQuery,
  AdminAssessorsResponse,
  AdminAssessorDetail,
} from '../types/admin-assessors';

export const adminAssessorsService = {
  async list(
    query: AdminAssessorQuery = {},
    signal?: AbortSignal
  ): Promise<AdminAssessorsResponse> {
    const params: Record<string, string | number | undefined> = {
      page: query.page ?? 1,
      pageSize: query.pageSize ?? 20,
      keyword: query.keyword?.trim() || undefined,
      status: query.status, // 0 (Pending) is valid; do not use || undefined
      specializationId: query.specializationId || undefined,
    };
    const { data } = await apiClient.get<AdminAssessorsResponse>(
      '/admin/assessors',
      { params, signal }
    );
    return data;
  },

  async detail(
    profileId: string,
    signal?: AbortSignal
  ): Promise<AdminAssessorDetail> {
    if (!profileId) {
      throw new Error('Thiếu mã hồ sơ thẩm định viên.');
    }
    const { data } = await apiClient.get<AdminAssessorDetail>(
      '/admin/assessors/' + encodeURIComponent(profileId),
      { signal }
    );
    return data;
  },
};

