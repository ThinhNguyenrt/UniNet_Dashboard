import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import axios from 'axios';
import {
  UserCheck,
  Plus,
  Search,
  Filter,
  RotateCcw,
  ChevronLeft,
  ChevronRight,
  Eye,
  X,
  AlertCircle,
  Loader2,
  Check,
  Copy,
  ExternalLink,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { assessorOnboardingService } from '../../services/assessor-onboarding.service';
import { formatAssessorOnboardingLink } from '../../utils/assessor-link';
import { getApiErrorMessage } from '../../services/api';
import {
  AssessorOnboardingStatus,
  formatOnboardingDateTime,
  getAssessorOnboardingStatusConfig,
} from '../../types/assessor-onboarding';
import type {
  AssessorOnboardingsListResponse,
  AssessorOnboardingListItem,
  AssessorInvitationResponse,
} from '../../types/assessor-onboarding';

interface AssessorInviteModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreated: (invitation: AssessorInvitationResponse) => void;
  onToast: (msg: string) => void;
}

export const AssessorInviteModal: React.FC<AssessorInviteModalProps> = ({
  isOpen,
  onClose,
  onCreated,
  onToast,
}) => {
  const [inviteEmail, setInviteEmail] = useState('');
  const [isInviting, setIsInviting] = useState(false);
  const [inviteError, setInviteError] = useState<string | null>(null);
  const [createdInvitation, setCreatedInvitation] = useState<AssessorInvitationResponse | null>(null);
  const [isCopiedLink, setIsCopiedLink] = useState(false);

  const resetAndClose = () => {
    if (isInviting) return;
    setInviteEmail('');
    setCreatedInvitation(null);
    setInviteError(null);
    setIsCopiedLink(false);
    onClose();
  };

  if (!isOpen) return null;

  const formattedOnboardingLink = createdInvitation
    ? formatAssessorOnboardingLink(createdInvitation.profileLink)
    : '';

  const handleCopyLink = async () => {
    if (!formattedOnboardingLink) return;
    try {
      await navigator.clipboard.writeText(formattedOnboardingLink);
      setIsCopiedLink(true);
      onToast('Đã sao chép liên kết.');
      setTimeout(() => setIsCopiedLink(false), 3000);
    } catch {
      setInviteError('Không thể sao chép liên kết. Vui lòng chọn và sao chép thủ công.');
    }
  };

  const handleCreateInvitation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isInviting) return;
    const cleanEmail = inviteEmail.trim();

    if (!cleanEmail) {
      setInviteError('Vui lòng nhập địa chỉ email của chuyên gia.');
      return;
    }
    if (cleanEmail.length > 255) {
      setInviteError('Địa chỉ email tối đa 255 ký tự.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setInviteError('Địa chỉ email không đúng định dạng.');
      return;
    }

    setIsInviting(true);
    setInviteError(null);

    try {
      const result = await assessorOnboardingService.invite({
        email: cleanEmail,
        autoApprove: false,
      });
      setCreatedInvitation(result);
      onToast('Đã tạo lời mời tham gia nền tảng.');
      onCreated(result);
    } catch (err: unknown) {
      if (axios.isAxiosError(err)) {
        const status = err.response?.status;
        const data = err.response?.data as { code?: string; message?: string } | undefined;
        const code = data?.code || '';
        const msg = getApiErrorMessage(err, 'Không thể tạo lời mời tham gia nền tảng.');

        if (status === 409) {
          if (code === 'EMAIL_ALREADY_REGISTERED' || msg.includes('EMAIL_ALREADY_REGISTERED')) {
            setInviteError('Email này đã được sử dụng bởi tài khoản khác.');
          } else if (code === 'ONBOARDING_ALREADY_OPEN' || msg.includes('ONBOARDING_ALREADY_OPEN')) {
            setInviteError('Email đang có hồ sơ tham gia chưa hoàn tất.');
          } else {
            setInviteError(msg);
          }
        } else if (status === 503 || code === 'CONTRACTS_DISABLED') {
          setInviteError('Chức năng hợp đồng/tham gia nền tảng chưa được cấu hình.');
        } else {
          setInviteError(msg);
        }
      } else {
        setInviteError('Không thể kết nối, vui lòng kiểm tra trạng thái hoặc thử lại.');
      }
    } finally {
      setIsInviting(false);
    }
  };

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) resetAndClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby="invite-assessor-modal-title"
    >
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xl max-w-lg w-full p-6 space-y-4">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <h2
            id="invite-assessor-modal-title"
            className="text-base font-bold text-slate-900 flex items-center gap-2"
          >
            <UserCheck className="w-4 h-4 text-blue-600 shrink-0" />
            <span>Tạo lời mời tham gia nền tảng cho thẩm định viên</span>
          </h2>
          <button
            type="button"
            onClick={resetAndClose}
            disabled={isInviting}
            aria-label="Đóng popup tạo lời mời"
            className="text-slate-400 hover:text-slate-600 disabled:opacity-50"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {createdInvitation ? (
          <div className="space-y-4 py-1 text-xs">
            <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl space-y-2">
              <div className="flex items-center gap-2 text-emerald-800 font-bold">
                <Check className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>Đã tạo lời mời tham gia nền tảng.</span>
              </div>
              <p className="text-slate-600 text-[11px] leading-relaxed">
                Email: <span className="font-semibold text-slate-800">{createdInvitation.email}</span>.
                Hệ thống sẽ xếp email vào hàng đợi nếu cấu hình gửi email đang bật. Bạn cũng có thể sao chép liên kết bên dưới gửi trực tiếp cho chuyên gia.
              </p>
            </div>

            <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-1.5">
              <span className="text-slate-600 font-medium block">
                Liên kết khai báo thông tin tham gia nền tảng:
              </span>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  readOnly
                  value={formattedOnboardingLink}
                  aria-label="Liên kết lời mời thẩm định viên"
                  className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded text-[11px] font-mono text-slate-800 select-all"
                />
                <button
                  type="button"
                  onClick={() => void handleCopyLink()}
                  className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded text-[11px] flex items-center gap-1 shrink-0 transition"
                >
                  {isCopiedLink ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{isCopiedLink ? 'Đã sao chép' : 'Sao chép'}</span>
                </button>
              </div>
              <p className="text-[10px] text-slate-500">
                Thời hạn hiệu lực: 7 ngày (hết hạn vào {formatOnboardingDateTime(createdInvitation.expiresAt)}).
              </p>
            </div>

            <div className="flex items-center justify-between gap-2.5 pt-3 border-t border-slate-100">
              <Link
                to={`/admin/assessors/onboardings/${encodeURIComponent(createdInvitation.id)}`}
                onClick={resetAndClose}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-xl transition"
              >
                <span>Xem hồ sơ</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </Link>
              <button
                type="button"
                onClick={resetAndClose}
                className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-800 bg-slate-100 rounded-xl transition"
              >
                Đóng
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={(e) => void handleCreateInvitation(e)} className="space-y-4 text-xs" noValidate>
            {inviteError && (
              <div
                role="alert"
                className="p-3 bg-red-50 text-red-700 text-xs rounded-xl border border-red-200 flex items-start gap-2"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{inviteError}</span>
              </div>
            )}

            <div className="space-y-1">
              <label htmlFor="invite-assessor-email" className="font-semibold text-slate-700 block">
                Địa chỉ email chuyên gia thẩm định <span className="text-red-500">*</span>
              </label>
              <input
                id="invite-assessor-email"
                type="email"
                value={inviteEmail}
                onChange={(e) => {
                  setInviteEmail(e.target.value);
                  if (inviteError) setInviteError(null);
                }}
                placeholder="expert@example.com"
                maxLength={255}
                autoFocus
                disabled={isInviting}
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 transition disabled:opacity-60"
              />
              <p className="text-[11px] text-slate-400">
                Liên kết mời có hiệu lực 7 ngày. Hồ sơ sẽ được quản trị viên xem xét phê duyệt sau khi chuyên gia ký hợp đồng.
              </p>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={resetAndClose}
                disabled={isInviting}
                className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-xl transition disabled:opacity-50"
              >
                Hủy bỏ
              </button>
              <button
                type="submit"
                disabled={isInviting}
                className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-xl shadow-xs transition flex items-center gap-2 disabled:opacity-50"
              >
                {isInviting ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Plus className="w-3.5 h-3.5" />
                )}
                <span>{isInviting ? 'Đang tạo...' : 'Tạo lời mời'}</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};

interface AssessorOnboardingsTabProps {
  reloadKey?: number;
  onOpenInvite?: () => void;
}

const getImportantMilestoneDate = (row: AssessorOnboardingListItem): { label: string; value: string } => {
  if (row.activatedAt) return { label: 'Kích hoạt', value: formatOnboardingDateTime(row.activatedAt) };
  if (row.reviewedAt) return { label: 'Xét duyệt', value: formatOnboardingDateTime(row.reviewedAt) };
  if (row.signedAt) return { label: 'Ký HĐ', value: formatOnboardingDateTime(row.signedAt) };
  if (row.submittedAt) return { label: 'Nộp HS', value: formatOnboardingDateTime(row.submittedAt) };
  return { label: '', value: '—' };
};

export const AssessorOnboardingsTab: React.FC<AssessorOnboardingsTabProps> = ({
  reloadKey = 0,
  onOpenInvite,
}) => {
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();

  const initialKeyword = searchParams.get('obKeyword') ?? '';
  const initialStatus = searchParams.get('obStatus') ?? 'all';
  const initialPage = Math.max(1, Number(searchParams.get('obPage')) || 1);
  const initialPageSizeRaw = Number(searchParams.get('obPageSize')) || 20;
  const initialPageSize = [10, 20, 50, 100].includes(initialPageSizeRaw) ? initialPageSizeRaw : 20;

  const [keywordInput, setKeywordInput] = useState(initialKeyword);
  const [keyword, setKeyword] = useState(initialKeyword.trim());
  const [statusFilter, setStatusFilter] = useState(initialStatus);
  const [page, setPage] = useState(initialPage);
  const [pageSize, setPageSize] = useState(initialPageSize);

  const [listData, setListData] = useState<AssessorOnboardingsListResponse | null>(null);
  const [isLoadingList, setIsLoadingList] = useState(true);
  const [listError, setListError] = useState<string | null>(null);
  const [localReloadTrigger, setLocalReloadTrigger] = useState(0);

  const listAbortControllerRef = useRef<AbortController | null>(null);

  const syncUrlParams = useCallback(
    (next: { keyword: string; status: string; page: number; pageSize: number }) => {
      setSearchParams(
        (prev) => {
          const params = new URLSearchParams(prev);
          params.set('tab', 'onboardings');
          if (next.keyword) params.set('obKeyword', next.keyword);
          else params.delete('obKeyword');
          if (next.status && next.status !== 'all') params.set('obStatus', next.status);
          else params.delete('obStatus');
          if (next.page > 1) params.set('obPage', String(next.page));
          else params.delete('obPage');
          if (next.pageSize !== 20) params.set('obPageSize', String(next.pageSize));
          else params.delete('obPageSize');
          return params;
        },
        { replace: true }
      );
    },
    [setSearchParams]
  );

  // Debounce keyword input (350ms)
  useEffect(() => {
    const trimmed = keywordInput.trim();
    if (trimmed === keyword) return;
    const handler = setTimeout(() => {
      setKeyword(trimmed);
      setPage(1);
      syncUrlParams({ keyword: trimmed, status: statusFilter, page: 1, pageSize });
    }, 350);
    return () => clearTimeout(handler);
  }, [keywordInput, keyword, statusFilter, pageSize, syncUrlParams]);

  const refreshList = useCallback(() => {
    setLocalReloadTrigger((k) => k + 1);
  }, []);

  // Load onboardings list
  useEffect(() => {
    if (listAbortControllerRef.current) {
      listAbortControllerRef.current.abort();
    }
    const controller = new AbortController();
    listAbortControllerRef.current = controller;

    async function fetchList() {
      setIsLoadingList(true);
      setListError(null);
      try {
        const res = await assessorOnboardingService.list(
          {
            keyword,
            status: statusFilter,
            page,
            pageSize,
          },
          controller.signal
        );

        if (!controller.signal.aborted) {
          if (res.onboardings.length === 0 && res.totalPages > 0 && page > res.totalPages) {
            setPage(res.totalPages);
            syncUrlParams({ keyword, status: statusFilter, page: res.totalPages, pageSize });
            return;
          }
          setListData(res);
          setIsLoadingList(false);
        }
      } catch (err: unknown) {
        if (!controller.signal.aborted) {
          if (axios.isAxiosError(err)) {
            const status = err.response?.status;
            const data = err.response?.data as { code?: string; message?: string } | undefined;
            const code = data?.code || '';

            if (status === 400) {
              if (code === 'INVALID_PAGINATION') {
                setListError('Phân trang không hợp lệ.');
                setPage(1);
              } else if (code === 'INVALID_ONBOARDING_STATUS') {
                setListError('Trạng thái hồ sơ không hợp lệ.');
              } else if (code === 'INVALID_KEYWORD') {
                setListError('Từ khóa tối đa 255 ký tự.');
              } else if (code === 'INVALID_FILTER') {
                setListError('Bộ lọc hoặc phân trang không hợp lệ.');
              } else {
                setListError(data?.message || 'Bộ lọc hoặc phân trang không hợp lệ.');
              }
            } else if (status === 401 || code === 'UNAUTHORIZED') {
              setListError('Phiên đăng nhập không hợp lệ hoặc đã hết hạn.');
            } else if (status === 403 || code === 'FORBIDDEN') {
              setListError('Bạn không có quyền thực hiện thao tác này.');
            } else if (status === 503 || code === 'CONTRACTS_DISABLED') {
              setListError('Chức năng hợp đồng/tham gia nền tảng chưa được cấu hình.');
            } else {
              setListError(getApiErrorMessage(err, 'Không thể tải danh sách hồ sơ tham gia nền tảng.'));
            }
          } else {
            setListError('Không thể kết nối, vui lòng kiểm tra trạng thái hoặc thử lại.');
          }
          setIsLoadingList(false);
        }
      }
    }

    void fetchList();
    return () => controller.abort();
  }, [keyword, statusFilter, page, pageSize, reloadKey, localReloadTrigger, syncUrlParams]);

  const returnToUrl = `${location.pathname}${location.search}`;

  const handleStatusChange = (value: string) => {
    setStatusFilter(value);
    setPage(1);
    syncUrlParams({ keyword, status: value, page: 1, pageSize });
  };

  const handlePageChange = (nextPage: number) => {
    setPage(nextPage);
    syncUrlParams({ keyword, status: statusFilter, page: nextPage, pageSize });
  };

  const handlePageSizeChange = (nextSize: number) => {
    setPageSize(nextSize);
    setPage(1);
    syncUrlParams({ keyword, status: statusFilter, page: 1, pageSize: nextSize });
  };

  const handleResetFilters = () => {
    setKeywordInput('');
    setKeyword('');
    setStatusFilter('all');
    setPage(1);
    syncUrlParams({ keyword: '', status: 'all', page: 1, pageSize });
  };

  return (
    <div className="space-y-4">
      {/* Filter and Search Bar */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3 text-xs">
        <div className="flex flex-1 flex-col sm:flex-row items-stretch sm:items-center gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={keywordInput}
              onChange={(e) => setKeywordInput(e.target.value)}
              placeholder="Tìm theo họ tên hoặc email..."
              maxLength={255}
              aria-label="Tìm kiếm hồ sơ tham gia nền tảng"
              className="w-full pl-9 pr-8 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-800 placeholder-slate-400 focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 transition"
            />
            {keywordInput && (
              <button
                type="button"
                onClick={() => {
                  setKeywordInput('');
                  setKeyword('');
                  setPage(1);
                  syncUrlParams({ keyword: '', status: statusFilter, page: 1, pageSize });
                }}
                aria-label="Xóa từ khóa tìm kiếm"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5 rounded"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <span className="text-slate-500 font-medium flex items-center gap-1 shrink-0">
              <Filter className="w-3.5 h-3.5 text-slate-400" />
              Trạng thái:
            </span>
            <select
              value={statusFilter}
              onChange={(e) => handleStatusChange(e.target.value)}
              aria-label="Lọc trạng thái hồ sơ tham gia nền tảng"
              className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-700 focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 transition"
            >
              <option value="all">Tất cả trạng thái</option>
              <option value={AssessorOnboardingStatus.Invited}>Đã gửi lời mời</option>
              <option value={AssessorOnboardingStatus.ProfileSubmitted}>Đã nộp hồ sơ</option>
              <option value={AssessorOnboardingStatus.AwaitingSignature}>Chờ ký hợp đồng</option>
              <option value={AssessorOnboardingStatus.AwaitingApproval}>Chờ phê duyệt</option>
              <option value={AssessorOnboardingStatus.AwaitingPassword}>Chờ thiết lập mật khẩu</option>
              <option value={AssessorOnboardingStatus.Activated}>Đã kích hoạt</option>
              <option value={AssessorOnboardingStatus.Rejected}>Đã từ chối</option>
              <option value={AssessorOnboardingStatus.Revoked}>Đã thu hồi</option>
              <option value={AssessorOnboardingStatus.Expired}>Đã hết hạn</option>
              <option value={AssessorOnboardingStatus.ApprovalConflict}>Xung đột khi phê duyệt</option>
            </select>
          </div>
        </div>

        <div className="flex items-center gap-2 self-end md:self-auto">
          {(keywordInput || statusFilter !== 'all') && (
            <button
              type="button"
              onClick={handleResetFilters}
              className="px-3 py-2 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition flex items-center gap-1.5"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Đặt lại</span>
            </button>
          )}

          <button
            type="button"
            onClick={refreshList}
            disabled={isLoadingList}
            className="px-3 py-2 text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-lg shadow-xs transition flex items-center gap-1.5 disabled:opacity-50"
          >
            <RotateCcw className={`w-3.5 h-3.5 ${isLoadingList ? 'animate-spin' : ''}`} />
            <span>Làm mới</span>
          </button>
        </div>
      </div>

      {/* Main Table Card */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        {listError ? (
          <div className="p-8 text-center space-y-3">
            <div className="p-3 bg-red-50 text-red-600 rounded-full w-12 h-12 mx-auto flex items-center justify-center">
              <AlertCircle className="w-6 h-6" />
            </div>
            <p className="text-xs text-slate-700 font-medium">{listError}</p>
            <button
              type="button"
              onClick={refreshList}
              className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition"
            >
              Thử lại
            </button>
          </div>
        ) : isLoadingList ? (
          <div className="p-6 space-y-3">
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="h-12 bg-slate-100 animate-pulse rounded-lg" />
            ))}
          </div>
        ) : !listData || listData.onboardings.length === 0 ? (
          <div className="py-16 text-center text-slate-500">
            <UserCheck className="w-12 h-12 mx-auto text-slate-300 mb-2" />
            <p className="text-sm font-semibold text-slate-700">
              {keyword || statusFilter !== 'all'
                ? 'Không có hồ sơ phù hợp bộ lọc'
                : 'Chưa có hồ sơ tham gia nền tảng'}
            </p>
            <p className="text-xs text-slate-400 mt-1">
              {keyword || statusFilter !== 'all'
                ? 'Hãy thử điều chỉnh lại từ khóa tìm kiếm hoặc chọn tất cả trạng thái.'
                : 'Nhấn "Tạo hồ sơ thẩm định viên" để gửi lời mời tham gia nền tảng.'}
            </p>
            {!keyword && statusFilter === 'all' && onOpenInvite && (
              <button
                type="button"
                onClick={onOpenInvite}
                className="mt-4 inline-flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-xl transition"
              >
                <Plus className="w-4 h-4" />
                <span>Tạo hồ sơ thẩm định viên</span>
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50/80 text-slate-600 border-b border-slate-200 font-semibold">
                  <th className="py-3.5 px-4">Họ và tên</th>
                  <th className="py-3.5 px-4">Email</th>
                  <th className="py-3.5 px-3">Trạng thái</th>
                  <th className="py-3.5 px-4">Ngày tạo</th>
                  <th className="py-3.5 px-4">Ngày xử lý</th>
                  <th className="py-3.5 px-4 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {listData.onboardings.map((row) => {
                  const statusCfg = getAssessorOnboardingStatusConfig(row.status);
                  const milestone = getImportantMilestoneDate(row);

                  return (
                    <tr key={row.id} className="hover:bg-slate-50/80 transition">
                      <td className="py-3.5 px-4 font-semibold text-slate-900 whitespace-nowrap">
                        {row.fullName || <span className="text-slate-400 font-normal">Chưa cập nhật</span>}
                      </td>
                      <td className="py-3.5 px-4 font-medium text-slate-700 whitespace-nowrap">
                        {row.emailNormalized}
                      </td>
                      <td className="py-3.5 px-3 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${statusCfg.bg} ${statusCfg.text} ${statusCfg.border}`}
                        >
                          {statusCfg.label}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-slate-500 whitespace-nowrap">
                        {formatOnboardingDateTime(row.createdAt)}
                      </td>
                      <td className="py-3.5 px-4 text-slate-500 whitespace-nowrap">
                        {milestone.value !== '—' ? (
                          <span>
                            <span className="text-slate-400">{milestone.label}: </span>
                            {milestone.value}
                          </span>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <Link
                          to={`/admin/assessors/onboardings/${encodeURIComponent(row.id)}`}
                          state={{
                            onboardingId: row.id,
                            createdAt: row.createdAt,
                            submittedAt: row.submittedAt,
                            returnTo: returnToUrl,
                          }}
                          aria-label={`Xem chi tiết ${row.fullName || row.emailNormalized}`}
                          title="Xem chi tiết"
                          className="px-3 py-1.5 text-xs font-semibold text-blue-600 bg-blue-50 hover:bg-blue-100 rounded-lg transition inline-flex items-center gap-1.5"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>Xem chi tiết</span>
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination Footer */}
        {listData && listData.totalPages > 0 && (
          <div className="px-6 py-4 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-600">
            <div>
              Tổng số hồ sơ: <span className="font-semibold text-slate-900">{listData.totalItems}</span>{' '}
              (Trang <span className="font-semibold text-slate-800">{listData.page}</span> /{' '}
              <span className="font-semibold text-slate-800">{listData.totalPages}</span>)
            </div>

            <div className="flex items-center gap-3">
              <div className="flex items-center gap-1.5">
                <span className="text-slate-400">Hiển thị:</span>
                <select
                  value={pageSize}
                  onChange={(e) => handlePageSizeChange(Number(e.target.value))}
                  aria-label="Số bản ghi mỗi trang"
                  className="px-2 py-1 bg-slate-50 border border-slate-200 rounded text-slate-700 text-xs focus:outline-hidden"
                >
                  <option value={10}>10</option>
                  <option value={20}>20</option>
                  <option value={50}>50</option>
                  <option value={100}>100</option>
                </select>
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => handlePageChange(Math.max(1, page - 1))}
                  disabled={page <= 1 || isLoadingList}
                  className="px-2.5 py-1.5 border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed transition flex items-center gap-1"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  <span>Trước</span>
                </button>
                <button
                  type="button"
                  onClick={() => handlePageChange(Math.min(listData.totalPages, page + 1))}
                  disabled={page >= listData.totalPages || isLoadingList}
                  className="px-2.5 py-1.5 border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed transition flex items-center gap-1"
                >
                  <span>Sau</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

// Standalone fallback page wrapper (not mounted directly in App routes)
export const AssessorOnboardingsPage: React.FC = () => {
  const { currentUser } = useAuth();
  const isAdmin = currentUser?.role === 'admin';
  const [isInviteOpen, setIsInviteOpen] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [toast, setToast] = useState<string | null>(null);

  if (!isAdmin) return null;

  return (
    <div className="space-y-6 p-6 max-w-7xl mx-auto">
      {toast && (
        <div className="fixed top-5 right-5 z-50 px-4 py-3 bg-emerald-50 text-emerald-800 border border-emerald-200 rounded-xl shadow-lg text-xs font-semibold">
          {toast}
        </div>
      )}
      <AssessorOnboardingsTab
        reloadKey={reloadKey}
        onOpenInvite={() => setIsInviteOpen(true)}
      />
      <AssessorInviteModal
        isOpen={isInviteOpen}
        onClose={() => setIsInviteOpen(false)}
        onCreated={() => setReloadKey((k) => k + 1)}
        onToast={(msg) => {
          setToast(msg);
          setTimeout(() => setToast(null), 4000);
        }}
      />
    </div>
  );
};

export default AssessorOnboardingsPage;
