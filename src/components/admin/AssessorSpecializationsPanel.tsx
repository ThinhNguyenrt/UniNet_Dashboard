import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  BookOpen,
  Check,
  ChevronDown,
  Loader2,
  RefreshCw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { adminSpecializationService } from '../../services/admin-specialization.service';
import type { Specialization } from '../../types/specialization';
import {
  MAX_ASSESSOR_SPECIALIZATIONS,
  mergeSpecializationIdsForAdd,
  parseAssessorSpecializationError,
  SPECIALIZATION_ERROR_MESSAGES,
} from '../../utils/admin-verification-helpers';

interface AssessorSpecializationsPanelProps {
  userId?: string | null;
  initialSpecializations?: Specialization[];
  canManage?: boolean;
  onUpdated?: (specializations: Specialization[]) => void;
}

export const AssessorSpecializationsPanel: React.FC<AssessorSpecializationsPanelProps> = ({
  userId,
  initialSpecializations,
  canManage = true,
  onUpdated,
}) => {
  const [assigned, setAssigned] = useState<Specialization[]>(initialSpecializations ?? []);
  const [catalog, setCatalog] = useState<Specialization[]>([]);

  const [isInitialLoading, setIsInitialLoading] = useState<boolean>(
    Boolean(userId) && initialSpecializations === undefined
  );
  const [initialError, setInitialError] = useState<string | null>(null);
  const [initialReloadKey, setInitialReloadKey] = useState<number>(0);

  const [isDropdownOpen, setIsDropdownOpen] = useState<boolean>(false);
  const [isDropdownLoading, setIsDropdownLoading] = useState<boolean>(false);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [dropdownError, setDropdownError] = useState<string | null>(null);
  const [dropdownNeedsReload, setDropdownNeedsReload] = useState<boolean>(false);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState<string>('');

  const containerRef = useRef<HTMLDivElement | null>(null);
  const dropdownAbortRef = useRef<AbortController | null>(null);

  // Load initially assigned specializations for the assessor profile (skip if initialSpecializations provided)
  useEffect(() => {
    if (!userId) return;
    if (initialSpecializations !== undefined && initialReloadKey === 0) {
      return;
    }
    let ignore = false;
    const controller = new AbortController();

    async function fetchInitial() {
      try {
        const items = await adminSpecializationService.getAssessorSpecializations(
          userId!,
          controller.signal
        );
        if (!ignore) {
          setAssigned(Array.isArray(items) ? items : []);
          setInitialError(null);
          setIsInitialLoading(false);
        }
      } catch (err) {
        if (!ignore && !controller.signal.aborted) {
          const parsed = parseAssessorSpecializationError(err);
          setInitialError(parsed.message);
          setIsInitialLoading(false);
        }
      }
    }

    void fetchInitial();
    return () => {
      ignore = true;
      controller.abort();
    };
  }, [userId, initialReloadKey, initialSpecializations]);

  const handleRetryInitial = () => {
    setIsInitialLoading(true);
    setInitialError(null);
    setInitialReloadKey((k) => k + 1);
  };

  // Close dropdown on outside click (unless busy loading or saving)
  useEffect(() => {
    if (!isDropdownOpen) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (isDropdownLoading || isSaving) return;
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    return () => document.removeEventListener('mousedown', handlePointerDown);
  }, [isDropdownOpen, isDropdownLoading, isSaving]);

  useEffect(() => {
    return () => {
      dropdownAbortRef.current?.abort();
    };
  }, []);

  // Load both active catalog and current assigned list when opening/reloading dropdown
  const loadDropdownData = useCallback(async () => {
    if (!userId) return;
    dropdownAbortRef.current?.abort();
    const controller = new AbortController();
    dropdownAbortRef.current = controller;

    setIsDropdownLoading(true);
    setDropdownError(null);
    setDropdownNeedsReload(false);

    try {
      const [activeCatalog, currentAssigned] = await Promise.all([
        adminSpecializationService.listActive(controller.signal),
        adminSpecializationService.getAssessorSpecializations(userId, controller.signal),
      ]);
      if (!controller.signal.aborted) {
        setCatalog(Array.isArray(activeCatalog) ? activeCatalog : []);
        setAssigned(Array.isArray(currentAssigned) ? currentAssigned : []);
      }
    } catch (err) {
      if (!controller.signal.aborted) {
        const parsed = parseAssessorSpecializationError(err);
        setDropdownError(parsed.message);
        setDropdownNeedsReload(parsed.isConflict || parsed.isUncertain);
      }
    } finally {
      if (!controller.signal.aborted) {
        setIsDropdownLoading(false);
      }
    }
  }, [userId]);

  const handleToggleDropdown = () => {
    if (!userId || isSaving || isDropdownLoading) return;
    if (isDropdownOpen) {
      setIsDropdownOpen(false);
      return;
    }
    setSearchTerm('');
    setStatusNotice(null);
    setIsDropdownOpen(true);
    void loadDropdownData();
  };

  const assignedIdSet = useMemo(() => new Set(assigned.map((item) => item.id)), [assigned]);
  const inactiveAssigned = useMemo(() => assigned.filter((item) => !item.isActive), [assigned]);
  const activeAssignedCount = useMemo(
    () => assigned.filter((item) => item.isActive).length,
    [assigned]
  );

  const hasInactiveAssigned = inactiveAssigned.length > 0;
  const reachedMaxLimit = activeAssignedCount >= MAX_ASSESSOR_SPECIALIZATIONS;
  const isBusy = isDropdownLoading || isSaving;

  const filteredCatalog = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return catalog;
    return catalog.filter((item) => item.name.toLowerCase().includes(q));
  }, [catalog, searchTerm]);

  const saveSpecializations = async (nextIds: string[], successMessage: string) => {
    if (!userId || isBusy) return;
    setIsSaving(true);
    setDropdownError(null);
    setDropdownNeedsReload(false);
    setStatusNotice(null);

    try {
      const updated = await adminSpecializationService.setAssessorSpecializations(userId, nextIds);
      const normalized = Array.isArray(updated) ? updated : [];
      setAssigned(normalized);
      setStatusNotice(successMessage);
      onUpdated?.(normalized);
    } catch (err) {
      const parsed = parseAssessorSpecializationError(err);
      setDropdownError(parsed.message);
      setDropdownNeedsReload(parsed.isConflict || parsed.isUncertain);
      if (parsed.isConflict) {
        try {
          const [activeCatalog, currentAssigned] = await Promise.all([
            adminSpecializationService.listActive(),
            adminSpecializationService.getAssessorSpecializations(userId),
          ]);
          setCatalog(Array.isArray(activeCatalog) ? activeCatalog : []);
          setAssigned(Array.isArray(currentAssigned) ? currentAssigned : []);
        } catch {
          // Keep conflict error message and manual reload button
        }
      }
    } finally {
      setIsSaving(false);
    }
  };

  const handleSelectSpecialization = async (item: Specialization) => {
    if (isBusy) return;
    if (assignedIdSet.has(item.id)) return;
    if (hasInactiveAssigned) {
      setDropdownError(
        'Vui lòng gỡ chuyên ngành đã ngừng hoạt động trước khi thêm chuyên ngành mới.'
      );
      return;
    }
    if (reachedMaxLimit) {
      setDropdownError(SPECIALIZATION_ERROR_MESSAGES.INVALID_SPECIALIZATION_ASSESSOR);
      return;
    }

    const nextIds = mergeSpecializationIdsForAdd(assigned, item.id);
    await saveSpecializations(nextIds, `Đã gán chuyên ngành "${item.name}".`);
  };

  const handleRemoveSpecialization = async (item: Specialization) => {
    if (isBusy) return;
    const nextIds = assigned
      .filter((existing) => existing.id !== item.id)
      .map((existing) => existing.id);
    await saveSpecializations(nextIds, `Đã gỡ chuyên ngành "${item.name}".`);
  };

  const handleRemoveAllInactive = async () => {
    if (isBusy || !hasInactiveAssigned) return;
    const nextIds = assigned.filter((item) => item.isActive).map((item) => item.id);
    await saveSpecializations(
      nextIds,
      'Đã gỡ các chuyên ngành ngừng hoạt động khỏi thẩm định viên.'
    );
  };

  const handleClearAll = async () => {
    if (isBusy || assigned.length === 0) return;
    await saveSpecializations([], 'Đã xóa toàn bộ chuyên ngành đã gán.');
  };

  if (!userId) {
    return (
      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <div className="flex items-center gap-2 text-slate-900">
          <BookOpen className="h-4 w-4 text-blue-600" />
          <h2 className="font-bold">Chuyên ngành thẩm định</h2>
        </div>
        <p className="mt-2 text-xs text-slate-500">
          Tài khoản thẩm định viên chưa hoàn tất hồ sơ cá nhân để gán chuyên ngành.
        </p>
      </section>
    );
  }

  return (
    <section
      ref={containerRef}
      className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 font-bold text-slate-900">
            <BookOpen className="h-4 w-4 text-blue-600" />
            <span>Chuyên ngành thẩm định</span>
            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-600">
              {assigned.length}/{MAX_ASSESSOR_SPECIALIZATIONS}
            </span>
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Quản lý các chuyên ngành chuyên môn mà thẩm định viên phụ trách.
          </p>
        </div>

        {canManage && (
        <div className="relative">
          <button
            type="button"
            onClick={handleToggleDropdown}
            disabled={isSaving || isDropdownLoading}
            aria-expanded={isDropdownOpen}
            className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-blue-200 bg-blue-50 px-3.5 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-100 transition disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isSaving || isDropdownLoading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <BookOpen className="h-3.5 w-3.5" />
            )}
            <span>Gán chuyên ngành</span>
            <ChevronDown
              className={`h-3.5 w-3.5 transition-transform ${
                isDropdownOpen ? 'rotate-180' : ''
              }`}
            />
          </button>

          {isDropdownOpen && (
            <div
              role="region"
              aria-label="Chọn chuyên ngành cho thẩm định viên"
              className="absolute right-0 z-30 mt-2 w-80 sm:w-96 rounded-2xl border border-slate-200 bg-white shadow-xl overflow-hidden"
            >
              {/* Dropdown Header */}
              <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/70 px-4 py-2.5">
                <span className="text-xs font-bold text-slate-800">
                  Danh mục chuyên ngành
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => void loadDropdownData()}
                    disabled={isBusy}
                    title="Tải lại danh sách"
                    className="rounded-lg p-1 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700 disabled:opacity-40"
                  >
                    <RefreshCw
                      className={`h-3.5 w-3.5 ${isDropdownLoading ? 'animate-spin' : ''}`}
                    />
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsDropdownOpen(false)}
                    disabled={isBusy}
                    aria-label="Đóng danh sách chuyên ngành"
                    className="rounded-lg p-1 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700 disabled:opacity-40"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {/* Search by name */}
              <div className="border-b border-slate-100 p-2.5">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    disabled={isBusy}
                    placeholder="Tìm chuyên ngành theo tên..."
                    className="w-full rounded-lg border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-3 text-xs text-slate-800 focus:bg-white focus:border-blue-500 focus:outline-none disabled:opacity-50"
                  />
                </div>
              </div>

              {/* Error inside dropdown */}
              {dropdownError && (
                <div
                  role="alert"
                  className="mx-3 mt-2.5 rounded-xl border border-red-200 bg-red-50 p-2.5 text-xs text-red-700 space-y-1.5"
                >
                  <div className="flex items-start gap-2">
                    <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-600" />
                    <span className="leading-relaxed">{dropdownError}</span>
                  </div>
                  {dropdownNeedsReload && (
                    <button
                      type="button"
                      onClick={() => void loadDropdownData()}
                      disabled={isBusy}
                      className="inline-flex items-center gap-1 rounded-lg border border-red-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-red-700 hover:bg-red-100 disabled:opacity-50"
                    >
                      <RefreshCw className="h-3 w-3" />
                      <span>Tải lại danh sách</span>
                    </button>
                  )}
                </div>
              )}

              {/* Inactive Warning inside dropdown */}
              {hasInactiveAssigned && (
                <div className="mx-3 mt-2.5 rounded-xl border border-amber-200 bg-amber-50 p-2.5 text-xs text-amber-900 space-y-2">
                  <div className="flex items-start gap-2">
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
                    <div className="space-y-1 leading-relaxed">
                      <p className="font-semibold">
                        Đang có chuyên ngành ngừng hoạt động trong danh sách đã gán:
                      </p>
                      <p className="text-[11px] text-amber-800">
                        {inactiveAssigned.map((item) => item.name).join(', ')}
                      </p>
                      <p className="text-[11px] text-amber-800">
                        Cần gỡ các mục ngừng hoạt động trước khi thêm chuyên ngành mới.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleRemoveAllInactive()}
                    disabled={isBusy}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-amber-900 hover:bg-amber-100 disabled:opacity-50"
                  >
                    <Trash2 className="h-3 w-3" />
                    <span>Gỡ mục ngừng hoạt động</span>
                  </button>
                </div>
              )}

              {/* Max 30 limit notice */}
              {!hasInactiveAssigned && reachedMaxLimit && (
                <div className="mx-3 mt-2.5 rounded-xl border border-amber-200 bg-amber-50 p-2.5 text-[11px] text-amber-800">
                  Đã đạt giới hạn tối đa {MAX_ASSESSOR_SPECIALIZATIONS} chuyên ngành đang hoạt động.
                </div>
              )}

              {/* Catalog list */}
              <div className="max-h-64 overflow-y-auto p-2 space-y-1">
                {isDropdownLoading ? (
                  <div className="flex items-center justify-center gap-2 py-8 text-xs text-slate-500">
                    <Loader2 className="h-4 w-4 animate-spin text-blue-600" />
                    <span>Đang tải chuyên ngành...</span>
                  </div>
                ) : filteredCatalog.length === 0 ? (
                  <p className="py-6 text-center text-xs text-slate-400">
                    {catalog.length === 0
                      ? 'Không có chuyên ngành đang hoạt động.'
                      : 'Không tìm thấy chuyên ngành phù hợp.'}
                  </p>
                ) : (
                  filteredCatalog.map((item) => {
                    const isAssigned = assignedIdSet.has(item.id);
                    const isAddBlocked = !isAssigned && (hasInactiveAssigned || reachedMaxLimit);
                    return (
                      <div
                        key={item.id}
                        className={`flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-xs transition ${
                          isAssigned
                            ? 'bg-blue-50/70 text-blue-900 font-semibold'
                            : isAddBlocked || isBusy
                            ? 'text-slate-400 bg-slate-50/60'
                            : 'hover:bg-slate-50 text-slate-800'
                        }`}
                      >
                        <button
                          type="button"
                          disabled={isBusy || isAssigned || isAddBlocked}
                          onClick={() => void handleSelectSpecialization(item)}
                          className="flex flex-1 items-center gap-2 text-left disabled:cursor-not-allowed"
                        >
                          <span
                            className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                              isAssigned
                                ? 'border-blue-600 bg-blue-600 text-white'
                                : 'border-slate-300 bg-white'
                            }`}
                          >
                            {isAssigned && <Check className="h-3 w-3" />}
                          </span>
                          <span className="truncate">{item.name}</span>
                        </button>

                        {isAssigned && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleRemoveSpecialization(item)}
                            title={`Gỡ ${item.name}`}
                            aria-label={`Gỡ ${item.name}`}
                            className="shrink-0 rounded-md px-2 py-0.5 text-[11px] font-medium text-slate-500 hover:bg-red-50 hover:text-red-600 disabled:opacity-40"
                          >
                            Gỡ
                          </button>
                        )}
                      </div>
                    );
                  })
                )}
              </div>

              {/* Footer in dropdown */}
              <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50/70 px-3 py-2 text-[11px] text-slate-500">
                <span>
                  {isSaving
                    ? 'Đang lưu thay đổi...'
                    : `Đã gán ${assigned.length}/${MAX_ASSESSOR_SPECIALIZATIONS}`}
                </span>
                {assigned.length > 0 && (
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void handleClearAll()}
                    className="font-semibold text-red-600 hover:text-red-700 disabled:opacity-40"
                  >
                    Xóa tất cả
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
        )}
      </div>

      {/* Feedback Banner */}
      {statusNotice && (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs text-emerald-800">
          <span className="font-medium">{statusNotice}</span>
          <button
            type="button"
            onClick={() => setStatusNotice(null)}
            className="text-emerald-600 hover:text-emerald-800"
            aria-label="Đóng thông báo"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {initialError && (
        <div
          role="alert"
          className="flex items-center justify-between gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700"
        >
          <span>{initialError}</span>
          <button
            type="button"
            onClick={handleRetryInitial}
            className="font-semibold underline hover:text-red-900"
          >
            Thử lại
          </button>
        </div>
      )}

      {/* Inactive Warning outside dropdown too so it is immediately visible */}
      {canManage && hasInactiveAssigned && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
          <div className="flex items-start gap-2">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
            <span>
              Thẩm định viên đang có chuyên ngành ngừng hoạt động:{' '}
              <strong>{inactiveAssigned.map((item) => item.name).join(', ')}</strong>. Vui lòng gỡ
              trước khi thêm chuyên ngành mới.
            </span>
          </div>
          <button
            type="button"
            disabled={isBusy}
            onClick={() => void handleRemoveAllInactive()}
            className="rounded-lg border border-amber-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-amber-900 hover:bg-amber-100 disabled:opacity-50"
          >
            Gỡ mục ngừng hoạt động
          </button>
        </div>
      )}

      {/* Assigned Specializations List */}
      {isInitialLoading ? (
        <div className="flex items-center gap-2 text-xs text-slate-500">
          <Loader2 className="h-3.5 w-3.5 animate-spin text-blue-600" />
          <span>Đang tải chuyên ngành đã gán...</span>
        </div>
      ) : assigned.length === 0 ? (
        <p className="text-xs italic text-slate-500">
          Chưa gán chuyên ngành nào cho thẩm định viên này.
        </p>
      ) : (
        <div className="flex flex-wrap gap-2">
          {assigned.map((item) => (
            <span
              key={item.id}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium ${
                item.isActive
                  ? 'border-blue-200 bg-blue-50 text-blue-800'
                  : 'border-amber-300 bg-amber-50 text-amber-900'
              }`}
            >
              <span>{item.name}</span>
              {!item.isActive && (
                <span className="rounded bg-amber-200/80 px-1.5 py-0.5 text-[10px] font-semibold text-amber-900">
                  Ngừng hoạt động
                </span>
              )}
              {canManage && (
              <button
                type="button"
                disabled={isBusy}
                onClick={() => void handleRemoveSpecialization(item)}
                aria-label={`Gỡ chuyên ngành ${item.name}`}
                title={`Gỡ ${item.name}`}
                className="ml-0.5 rounded-full p-0.5 hover:bg-black/10 disabled:opacity-40"
              >
                <X className="h-3 w-3" />
              </button>
              )}
            </span>
          ))}
        </div>
      )}
    </section>
  );
};

export default AssessorSpecializationsPanel;
