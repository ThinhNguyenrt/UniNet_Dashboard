import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import axios from 'axios';
import {
  ShieldCheck,
  Plus,
  Search,
  Filter,
  RotateCcw,
  ChevronLeft,
  ChevronRight,
  Eye,
  X,
  AlertCircle,
  CheckCircle2,
  Users,
  FileSignature,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { adminAssessorsService } from '../../services/admin-assessors.service';
import { adminSpecializationService } from '../../services/admin-specialization.service';
import { getApiErrorMessage } from '../../services/api';
import {
  accountStatusLabels,
  accountStatusStyles,
  formatAssessorDate,
  type AdminAssessorsResponse,
  type AccountStatus,
} from '../../types/admin-assessors';
import type { Specialization } from '../../types/specialization';
import { AccountAvatar } from '../../components/management/ManagementUI';
import { AssessorInviteModal, AssessorOnboardingsTab } from './AssessorOnboardingsPage';

type AssessorsTabKey = 'assessors' | 'onboardings';

export const AssessorsPage: React.FC = () => {
  const { currentUser } = useAuth();
  const isAdmin = currentUser?.role === 'admin';
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();

  const rawTab = searchParams.get('tab');
  const activeTab: AssessorsTabKey = rawTab === 'onboardings' ? 'onboardings' : 'assessors';
  const actionParam = searchParams.get('action');

  // Toast
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToastMessage(null), 4000);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  // Invite modal state derived directly from URL params (action=invite)
  const isInviteOpen = activeTab === 'onboardings' && actionParam === 'invite';
  const [onboardingReloadKey, setOnboardingReloadKey] = useState(0);

  const handleOpenInvite = useCallback(() => {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.set('tab', 'onboardings');
        next.set('action', 'invite');
        return next;
      },
      { replace: true }
    );
  }, [setSearchParams]);

  const handleCloseInvite = useCallback(() => {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.delete('action');
        return next;
      },
      { replace: true }
    );
  }, [setSearchParams]);

  const handleTabChange = (tab: AssessorsTabKey) => {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.set('tab', tab);
        next.delete('action');
        return next;
      },
      { replace: true }
    );
  };

  // Assessor list tab state
  const initialKeyword = searchParams.get('aKeyword') ?? '';
  const initialStatus = searchParams.get('aStatus') ?? '';
  const initialSpec = searchParams.get('aSpec') ?? '';
  const initialPage = Math.max(1, Number(searchParams.get('aPage')) || 1);
  const initialPageSizeRaw = Number(searchParams.get('aPageSize')) || 20;
  const initialPageSize = [10, 20, 50, 100].includes(initialPageSizeRaw) ? initialPageSizeRaw : 20;

  const [keywordInput, setKeywordInput] = useState(initialKeyword);
  const [keyword, setKeyword] = useState(initialKeyword.trim());
  const [statusFilter, setStatusFilter] = useState(initialStatus);
  const [specializationId, setSpecializationId] = useState(initialSpec);
  const [page, setPage] = useState(initialPage);
  const [pageSize, setPageSize] = useState(initialPageSize);

  const [listData, setListData] = useState<AdminAssessorsResponse | null>(null);
  const [isLoadingList, setIsLoadingList] = useState(true);
  const [listError, setListError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  // Cached active specializations catalog
  const [specializations, setSpecializations] = useState<Specialization[]>([]);
  const specsLoadedRef = useRef(false);

  const syncAssessorUrlParams = useCallback(
    (next: { keyword: string; status: string; spec: string; page: number; pageSize: number }) => {
      setSearchParams(
        (prev) => {
          const params = new URLSearchParams(prev);
          params.set('tab', 'assessors');
          if (next.keyword) params.set('aKeyword', next.keyword);
          else params.delete('aKeyword');
          if (next.status !== '') params.set('aStatus', next.status);
          else params.delete('aStatus');
          if (next.spec) params.set('aSpec', next.spec);
          else params.delete('aSpec');
          if (next.page > 1) params.set('aPage', String(next.page));
          else params.delete('aPage');
          if (next.pageSize !== 20) params.set('aPageSize', String(next.pageSize));
          else params.delete('aPageSize');
          return params;
        },
        { replace: true }
      );
    },
    [setSearchParams]
  );

  // Debounce keyword input (350ms)
  useEffect(() => {
    if (activeTab !== 'assessors') return;
    const trimmed = keywordInput.trim();
    if (trimmed === keyword) return;
    const handler = setTimeout(() => {
      setKeyword(trimmed);
      setPage(1);
      syncAssessorUrlParams({
        keyword: trimmed,
        status: statusFilter,
        spec: specializationId,
        page: 1,
        pageSize,
      });
    }, 350);
    return () => clearTimeout(handler);
  }, [activeTab, keywordInput, keyword, statusFilter, specializationId, pageSize, syncAssessorUrlParams]);

  // Load active specializations catalog once when assessors tab is active
  useEffect(() => {
    if (!isAdmin || activeTab !== 'assessors' || specsLoadedRef.current) return;
    const controller = new AbortController();
    void adminSpecializationService
      .listActive(controller.signal)
      .then((items) => {
        if (!controller.signal.aborted) {
          setSpecializations(Array.isArray(items) ? items : []);
          specsLoadedRef.current = true;
        }
      })
      .catch(() => {
        // Non-blocking: catalog filter simply stays empty if unavailable
      });
    return () => controller.abort();
  }, [isAdmin, activeTab]);

  // Load assessors list only when tab is active
  useEffect(() => {
    if (!isAdmin || activeTab !== 'assessors') return;
    const controller = new AbortController();

    const parsedStatus =
      statusFilter === '0' || statusFilter === '1' || statusFilter === '2'
        ? (Number(statusFilter) as 0 | 1 | 2)
        : undefined;

    async function fetchAssessors() {
      setIsLoadingList(true);
      setListError(null);
      try {
        const res = await adminAssessorsService.list(
          {
            page,
            pageSize,
            keyword,
            status: parsedStatus,
            specializationId: specializationId || undefined,
          },
          controller.signal
        );

        if (!controller.signal.aborted) {
          if (res.items.length === 0 && res.totalPages > 0 && page > res.totalPages) {
            setPage(res.totalPages);
            syncAssessorUrlParams({
              keyword,
              status: statusFilter,
              spec: specializationId,
              page: res.totalPages,
              pageSize,
            });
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
            } else {
              setListError(getApiErrorMessage(err, 'Không thể tải danh sách thẩm định viên.'));
            }
          } else {
            setListError('Không thể kết nối, vui lòng kiểm tra trạng thái hoặc thử lại.');
          }
          setIsLoadingList(false);
        }
      }
    }

    void fetchAssessors();
    return () => controller.abort();
  }, [isAdmin, activeTab, page, pageSize, keyword, statusFilter, specializationId, reloadKey, syncAssessorUrlParams]);

  if (!isAdmin) {
    return (
      <div className="p-6 max-w-2xl mx-auto text-center py-20 space-y-3">
        <AlertCircle className="w-8 h-8 text-red-500 mx-auto" />
        <h2 className="text-base font-bold text-slate-900">Không có quyền truy cập</h2>
        <p className="text-xs text-slate-600">Chỉ Quản trị viên mới có thể truy cập module quản lý thẩm định viên.</p>
      </div>
    );
  }

  const returnToUrl = `${location.pathname}${location.search}`;

  const handleStatusChange = (value: string) => {
    setStatusFilter(value);
    setPage(1);
    syncAssessorUrlParams({ keyword, status: value, spec: specializationId, page: 1, pageSize });
  };

  const handleSpecChange = (value: string) => {
    setSpecializationId(value);
    setPage(1);
    syncAssessorUrlParams({ keyword, status: statusFilter, spec: value, page: 1, pageSize });
  };

  const handlePageChange = (nextPage: number) => {
    setPage(nextPage);
    syncAssessorUrlParams({ keyword, status: statusFilter, spec: specializationId, page: nextPage, pageSize });
  };

  const handlePageSizeChange = (nextSize: number) => {
    setPageSize(nextSize);
    setPage(1);
    syncAssessorUrlParams({ keyword, status: statusFilter, spec: specializationId, page: 1, pageSize: nextSize });
  };

  const handleResetFilters = () => {
    setKeywordInput('');
    setKeyword('');
    setStatusFilter('');
    setSpecializationId('');
    setPage(1);
    syncAssessorUrlParams({ keyword: '', status: '', spec: '', page: 1, pageSize });
  };

  return (
    <div className="space-y-5 animate-fade-in max-w-7xl mx-auto">
      {/* Toast Alert */}
      {toastMessage && (
        <div className="fixed top-5 right-5 z-50 flex items-center gap-2.5 px-4 py-3 bg-emerald-50 text-emerald-800 border border-emerald-200 rounded-xl shadow-lg animate-in fade-in slide-in-from-top-3">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span className="text-xs font-semibold">{toastMessage}</span>
          <button
            type="button"
            onClick={() => setToastMessage(null)}
            className="ml-2 text-emerald-600 hover:text-emerald-800"
            aria-label="Đóng thông báo"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-center gap-2.5">
          <span className="p-2.5 bg-blue-100 text-blue-700 rounded-xl">
            <ShieldCheck className="w-6 h-6" />
          </span>
          <div>
            <h1 className="text-xl font-bold text-slate-900 tracking-tight">
              Quản lý thẩm định viên
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Quản lý danh sách chuyên gia thẩm định và hồ sơ tham gia nền tảng UniNet
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleOpenInvite}
          className="inline-flex items-center gap-2 px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-xl shadow-xs transition shrink-0 self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>Tạo hồ sơ thẩm định viên</span>
        </button>
      </div>

      {/* Tabs */}
      <div className="border-b border-slate-200">
        <nav className="flex gap-2" aria-label="Tab quản lý thẩm định viên">
          <button
            type="button"
            onClick={() => handleTabChange('assessors')}
            aria-selected={activeTab === 'assessors'}
            className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold border-b-2 transition-colors ${
              activeTab === 'assessors'
                ? 'border-blue-600 text-blue-600'
                : 'border-transparent text-slate-500 hover:text-slate-800 hover:border-slate-300'
            }`}
          >
            <Users className="w-4 h-4" />
            <span>Danh sách thẩm định viên</span>
          </button>

          <button
            type="button"
            onClick={() => handleTabChange('onboardings')}
            aria-selected={activeTab === 'onboardings'}
            className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold border-b-2 transition-colors ${
              activeTab === 'onboardings'
                ? 'border-blue-600 text-blue-600'
                : 'border-transparent text-slate-500 hover:text-slate-800 hover:border-slate-300'
            }`}
          >
            <FileSignature className="w-4 h-4" />
            <span>Hồ sơ tham gia nền tảng</span>
          </button>
        </nav>
      </div>

      {/* Tab Content */}
      {activeTab === 'assessors' ? (
        <div className="space-y-4">
          {/* Filters */}
          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3 text-xs">
            <div className="flex flex-1 flex-col sm:flex-row items-stretch sm:items-center gap-3">
              <div className="relative flex-1 max-w-md">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={keywordInput}
                  onChange={(e) => setKeywordInput(e.target.value)}
                  placeholder="Tìm theo tên, nickname, email hoặc mã..."
                  maxLength={255}
                  aria-label="Tìm kiếm thẩm định viên"
                  className="w-full pl-9 pr-8 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-800 placeholder-slate-400 focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 transition"
                />
                {keywordInput && (
                  <button
                    type="button"
                    onClick={() => {
                      setKeywordInput('');
                      setKeyword('');
                      setPage(1);
                      syncAssessorUrlParams({
                        keyword: '',
                        status: statusFilter,
                        spec: specializationId,
                        page: 1,
                        pageSize,
                      });
                    }}
                    aria-label="Xóa từ khóa tìm kiếm"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5 rounded"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2">
                <Filter className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <select
                  value={specializationId}
                  onChange={(e) => handleSpecChange(e.target.value)}
                  aria-label="Lọc theo chuyên ngành"
                  className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-700 focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 transition"
                >
                  <option value="">Tất cả chuyên ngành</option>
                  {specializations.map((spec) => (
                    <option key={spec.id} value={spec.id}>
                      {spec.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center gap-2">
                <select
                  value={statusFilter}
                  onChange={(e) => handleStatusChange(e.target.value)}
                  aria-label="Lọc theo trạng thái tài khoản"
                  className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-700 focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 transition"
                >
                  <option value="">Đang hoạt động và đã khóa</option>
                  <option value="1">Đang hoạt động</option>
                  <option value="2">Đã khóa</option>
                  <option value="0">Chờ kích hoạt</option>
                </select>
              </div>
            </div>

            <div className="flex items-center gap-2 self-end lg:self-auto">
              {(keywordInput || statusFilter !== '' || specializationId) && (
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
                onClick={() => setReloadKey((k) => k + 1)}
                disabled={isLoadingList}
                className="px-3 py-2 text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-lg shadow-xs transition flex items-center gap-1.5 disabled:opacity-50"
              >
                <RotateCcw className={`w-3.5 h-3.5 ${isLoadingList ? 'animate-spin' : ''}`} />
                <span>Làm mới</span>
              </button>
            </div>
          </div>

          {/* Table */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
            {listError ? (
              <div className="p-8 text-center space-y-3">
                <div className="p-3 bg-red-50 text-red-600 rounded-full w-12 h-12 mx-auto flex items-center justify-center">
                  <AlertCircle className="w-6 h-6" />
                </div>
                <p className="text-xs text-slate-700 font-medium">{listError}</p>
                <button
                  type="button"
                  onClick={() => setReloadKey((k) => k + 1)}
                  className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition"
                >
                  Thử lại
                </button>
              </div>
            ) : isLoadingList ? (
              <div className="p-6 space-y-3">
                {Array.from({ length: 5 }).map((_, i) => (
                  <div key={i} className="h-14 bg-slate-100 animate-pulse rounded-lg" />
                ))}
              </div>
            ) : !listData || listData.items.length === 0 ? (
              <div className="py-16 text-center text-slate-500">
                <Users className="w-12 h-12 mx-auto text-slate-300 mb-2" />
                <p className="text-sm font-semibold text-slate-700">
                  {keyword || statusFilter !== '' || specializationId
                    ? 'Không có thẩm định viên phù hợp bộ lọc'
                    : 'Chưa có thẩm định viên nào'}
                </p>
                <p className="text-xs text-slate-400 mt-1">
                  {keyword || statusFilter !== '' || specializationId
                    ? 'Hãy thử điều chỉnh từ khóa hoặc bộ lọc tìm kiếm.'
                    : 'Nhấn "Tạo hồ sơ thẩm định viên" để gửi lời mời tham gia nền tảng.'}
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-slate-50/80 text-slate-600 border-b border-slate-200 font-semibold">
                      <th className="py-3.5 px-4">Thẩm định viên</th>
                      <th className="py-3.5 px-4 hidden md:table-cell">Chức danh</th>
                      <th className="py-3.5 px-4 hidden lg:table-cell">Chuyên ngành</th>
                      <th className="py-3.5 px-4 hidden xl:table-cell whitespace-nowrap">Kinh nghiệm</th>
                      <th className="py-3.5 px-4 hidden lg:table-cell whitespace-nowrap">Ngày tham gia</th>
                      <th className="py-3.5 px-3 whitespace-nowrap">Trạng thái</th>
                      <th className="py-3.5 px-4 text-right whitespace-nowrap">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {listData.items.map((row) => {
                      const statusStyle =
                        accountStatusStyles[row.status as AccountStatus] || accountStatusStyles[0];
                      const statusLabel =
                        accountStatusLabels[row.status as AccountStatus] || 'Không xác định';

                      return (
                        <tr key={row.profileId} className="hover:bg-slate-50/80 transition">
                          <td className="py-3.5 px-4 max-w-64">
                            <div className="flex items-center gap-3">
                              <AccountAvatar name={row.fullName} url={row.avatarUrl} />
                              <div className="min-w-0">
                                <p className="truncate font-semibold text-slate-900">
                                  {row.fullName}
                                </p>
                                <p className="truncate text-[11px] text-slate-500">{row.email}</p>
                              </div>
                            </div>
                          </td>
                          <td className="py-3.5 px-4 hidden md:table-cell text-slate-700">
                            {row.jobTitle || <span className="text-slate-400">—</span>}
                          </td>
                          <td className="py-3.5 px-4 hidden lg:table-cell">
                            {row.specializations && row.specializations.length > 0 ? (
                              <div className="flex flex-wrap gap-1 max-w-xs">
                                {row.specializations.slice(0, 3).map((spec) => (
                                  <span
                                    key={spec.id}
                                    className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-medium bg-blue-50 text-blue-700 border border-blue-200"
                                  >
                                    {spec.name}
                                  </span>
                                ))}
                                {row.specializations.length > 3 && (
                                  <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-medium bg-slate-100 text-slate-600">
                                    +{row.specializations.length - 3}
                                  </span>
                                )}
                              </div>
                            ) : (
                              <span className="text-slate-400">—</span>
                            )}
                          </td>
                          <td className="py-3.5 px-4 hidden xl:table-cell text-slate-700 whitespace-nowrap">
                            {row.yearsOfExperience !== null && row.yearsOfExperience !== undefined
                              ? `${row.yearsOfExperience} năm`
                              : '—'}
                          </td>
                          <td className="py-3.5 px-4 hidden lg:table-cell text-slate-500 whitespace-nowrap">
                            {formatAssessorDate(row.activatedAt)}
                          </td>
                          <td className="py-3.5 px-3 whitespace-nowrap">
                            <span
                              className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${statusStyle.bg} ${statusStyle.text} ${statusStyle.border}`}
                            >
                              {statusLabel}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 text-right whitespace-nowrap">
                            <Link
                              to={`/admin/assessors/${encodeURIComponent(row.profileId)}`}
                              state={{ returnTo: returnToUrl }}
                              aria-label={`Xem chi tiết ${row.fullName}`}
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
                  Tổng số thẩm định viên:{' '}
                  <span className="font-semibold text-slate-900">{listData.totalItems}</span> (Trang{' '}
                  <span className="font-semibold text-slate-800">{listData.page}</span> /{' '}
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
      ) : (
        <AssessorOnboardingsTab
          reloadKey={onboardingReloadKey}
          onOpenInvite={handleOpenInvite}
        />
      )}

      {/* Invite Modal */}
      <AssessorInviteModal
        isOpen={isInviteOpen}
        onClose={handleCloseInvite}
        onCreated={() => setOnboardingReloadKey((k) => k + 1)}
        onToast={showToast}
      />
    </div>
  );
};

export default AssessorsPage;

