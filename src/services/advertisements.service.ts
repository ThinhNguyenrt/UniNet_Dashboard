import { apiClient } from './api';
import type {
  CampaignsResponse,
  CampaignResponse,
  ModerateCampaignRequest,
  RefundApproval,
  RefundTransaction,
  RefundTransactionsResponse,
  ReviewRefundRequest,
} from '../types/advertisements';

export const advertisementsService = {
  /**
   * Lấy danh sách chiến dịch quảng cáo cho Admin/Moderator
   * GET /api/advertisements/admin/campaigns?page=1&pageSize=20
   */
  getAdminCampaigns: async (
    page = 1,
    pageSize = 20,
    signal?: AbortSignal
  ): Promise<CampaignsResponse> => {
    const response = await apiClient.get<CampaignsResponse>(
      '/advertisements/admin/campaigns',
      {
        params: { page, pageSize },
        signal,
      }
    );
    return response.data;
  },

  /**
   * Phê duyệt hoặc từ chối chiến dịch quảng cáo
   * POST /api/advertisements/admin/campaigns/{campaignId}/moderate
   */
  moderateCampaign: async (
    campaignId: string,
    req: ModerateCampaignRequest,
    signal?: AbortSignal
  ): Promise<CampaignResponse> => {
    const payload: ModerateCampaignRequest = {
      isApproved: req.isApproved,
      reason: req.reason ? req.reason.trim() : null,
    };
    const response = await apiClient.post<CampaignResponse>(
      `/advertisements/admin/campaigns/${encodeURIComponent(campaignId)}/moderate`,
      payload,
      { signal }
    );
    return response.data;
  },

  /**
   * Lấy danh sách yêu cầu hoàn tiền chiến dịch quảng cáo cho Admin/Kế toán
   * GET /api/advertisements/admin/refunds?approval=...&page=1&pageSize=20
   */
  getAdminRefunds: async (
    approval?: RefundApproval | null,
    page = 1,
    pageSize = 20,
    signal?: AbortSignal
  ): Promise<RefundTransactionsResponse> => {
    const params: Record<string, number> = { page, pageSize };
    if (approval !== undefined && approval !== null) {
      params.approval = approval;
    }

    const response = await apiClient.get<RefundTransactionsResponse>(
      '/advertisements/admin/refunds',
      {
        params,
        signal,
      }
    );
    return response.data;
  },

  /**
   * Admin/Kế toán duyệt hoặc từ chối yêu cầu hoàn tiền
   * POST /api/advertisements/admin/refunds/{refundId}/review
   */
  reviewCampaignRefund: async (
    refundId: string,
    req: ReviewRefundRequest,
    signal?: AbortSignal
  ): Promise<RefundTransaction> => {
    const payload: ReviewRefundRequest = {
      isApproved: req.isApproved,
      manualBankReference: req.manualBankReference
        ? req.manualBankReference.trim()
        : null,
      reviewReason: req.reviewReason ? req.reviewReason.trim() : null,
    };

    const response = await apiClient.post<RefundTransaction>(
      `/advertisements/admin/refunds/${encodeURIComponent(refundId)}/review`,
      payload,
      { signal }
    );
    return response.data;
  },
};