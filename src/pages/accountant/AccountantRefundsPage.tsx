import { moneyText as money } from '../../utils/finance-money';
import { useCallback, useState, useEffect } from 'react';
import {
  Download,
  Calendar,
  ChevronDown,
  Search,
  FileText,
  Clock,
  CheckCircle2,
  XCircle,
  Eye,
  Copy,
  ArrowRight,
  ArrowLeft,
  Info,
  Check,
  Building2,
  ShieldCheck,
  X,
} from 'lucide-react';
import { advertisementsService } from '../../services/advertisements.service';
import type { RefundTransaction } from '../../types/advertisements';
import { useAdminManagement } from '../../context/admin-management-context';
import { useAdminResource } from '../../hooks/useAdminResource';
import { getApiErrorMessage } from '../../services/api';
import {
  ManagementAccess,
  ManagementError,
  ManagementPagination,
  ManagementSkeleton,
} from '../../components/management/ManagementUI';

// Mapping khớp với C# enum RefundApproval:
// 0: NotRequired, 1: Pending, 2: Approved, 3: Rejected
const refundApprovalStates: Record<number, { label: string; className: string }> = {
  0: {
    label: 'Không yêu cầu duyệt',
    className: 'bg-slate-100 text-slate-600 border border-slate-200',
  },
  1: {
    label: 'Chờ duyệt',
    className: 'bg-amber-50 text-amber-700 border border-amber-200',
  },
  2: {
    label: 'Đã hoàn tiền',
    className: 'bg-emerald-50 text-emerald-700 border border-emerald-200',
  },
  3: {
    label: 'Từ chối',
    className: 'bg-rose-50 text-rose-700 border border-rose-200',
  },
};

// Mapping khớp với C# enum PaymentStatus:
// 0: Pending, 1: Success, 2: Failed
const paymentStatusLabels: Record<number, string> = {
  0: 'Chờ thanh toán',
  1: 'Giao dịch thành công',
  2: 'Giao dịch thất bại',
};

export function AccountantRefundsPage() {
  const access = useAdminManagement();
  if (access.loading) return <ManagementSkeleton />;
  return (
    <ManagementAccess permission="finance.view">
      <AccountantRefundsContent />
    </ManagementAccess>
  );
}

function AccountantRefundsContent() {
  const [revision, setRevision] = useState(0);
  const [filterTab, setFilterTab] = useState<'all' | 'pending' | 'approved' | 'rejected'>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [page, setPage] = useState(1);
  const pageSize = 20;

  // Record đang được mở trong Modal xử lý
  const [activeRecord, setActiveRecord] = useState<RefundTransaction | null>(null);
  const [activeStep, setActiveStep] = useState<1 | 2 | 3>(1);
  const [rejectMode, setRejectMode] = useState(false);
  const [rejectReason, setRejectReason] = useState('');
  const [bankReference, setBankReference] = useState('');
  const [reviewNote, setReviewNote] = useState('');
  const [copiedMemo, setCopiedMemo] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [modalError, setModalError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [exporting, setExporting] = useState(false);


  // Tải danh sách yêu cầu hoàn tiền từ API GET /api/advertisements/admin/refunds
  const load = useCallback(
    async (signal: AbortSignal) => ({
      page,
      result: await advertisementsService.getAdminRefunds(undefined, page, pageSize, signal),
    }),
    [page]
  );

  const resource = useAdminResource(load, revision);
  const rawList = resource.data?.result.items || [];
  const totalRecords = resource.data?.result.total || 0;

  const closeModal = useCallback(() => {
    if (submitting) return;
    setActiveRecord(null);
    setRejectMode(false);
    setModalError('');
  }, [submitting]);

  // Hỗ trợ nhấn phím ESC để đóng modal
  useEffect(() => {
    if (!activeRecord) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        closeModal();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeRecord, closeModal]);

  // Mở modal chi tiết / xử lý cho một record
  const openProcessModal = (record: RefundTransaction) => {
    setActiveRecord(record);
    setActiveStep(1);
    setRejectMode(false);
    setRejectReason('');
    setBankReference(record.manualBankReference || '');
    setReviewNote(record.reviewReason || '');
    setModalError('');
  };

  // Đếm các trạng thái từ dữ liệu API
  const countAll = totalRecords;
  const countPending = rawList.filter((r) => r.approval === 1).length;
  const countApproved = rawList.filter((r) => r.approval === 2).length;
  const countRejected = rawList.filter((r) => r.approval === 3).length;

  // Lọc theo Tab và Tìm kiếm
  const filteredList = rawList.filter((item) => {
    if (filterTab === 'pending' && item.approval !== 1) return false;
    if (filterTab === 'approved' && item.approval !== 2) return false;
    if (filterTab === 'rejected' && item.approval !== 3) return false;

    if (searchTerm.trim()) {
      const q = searchTerm.toLowerCase();
      const code = `RF-${item.id.slice(-5).toUpperCase()}`;
      const txCode = `TX-${item.transactionId.slice(-6).toUpperCase()}`;
      return (
        code.toLowerCase().includes(q) ||
        txCode.toLowerCase().includes(q) ||
        item.id.toLowerCase().includes(q) ||
        item.transactionId.toLowerCase().includes(q) ||
        (item.requestedByUserId && item.requestedByUserId.toLowerCase().includes(q)) ||
        (item.paymentProvider && item.paymentProvider.toLowerCase().includes(q)) ||
        (item.manualPayingAccount && item.manualPayingAccount.toLowerCase().includes(q)) ||
        (item.reason && item.reason.toLowerCase().includes(q)) ||
        (item.manualBankReference && item.manualBankReference.toLowerCase().includes(q))
      );
    }
    return true;
  });

  const handleExport = () => {
    setExporting(true);
    setError('');
    try {
      const headers = [
        'MaHoanTien',
        'MaGiaoDichGoc',
        'NguoiYeuCau',
        'SoTien',
        'KenhThanhToan',
        'TaiKhoanNhanChi',
        'TrangThaiDuyet',
        'MaThamChieuNganHang',
        'LyDoHoanTien',
        'NgayTao',
      ];
      const rows = filteredList.map((r) => [
        `RF-${r.id.slice(-5).toUpperCase()}`,
        r.transactionId,
        r.requestedByUserId || '',
        r.amount,
        r.paymentProvider || '',
        r.manualPayingAccount || '',
        refundApprovalStates[r.approval]?.label || r.approval,
        r.manualBankReference || '',
        `"${(r.reason || '').replace(/"/g, '""')}"`,
        new Date(r.createdAt).toLocaleString('vi-VN'),
      ]);

      const csvContent =
        '\uFEFF' + [headers.join(','), ...rows.map((row) => row.join(','))].join('\n');
      const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `bao-cao-hoan-tien-${new Date().toISOString().slice(0, 10)}.csv`;
      link.click();
      URL.revokeObjectURL(url);

      setNotice('Đã xuất báo cáo yêu cầu hoàn tiền thành công.');
      setTimeout(() => setNotice(''), 4000);
    } catch (e) {
      setError(getApiErrorMessage(e));
    } finally {
      setExporting(false);
    }
  };

  const copyMemo = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedMemo(true);
    setTimeout(() => setCopiedMemo(false), 2000);
  };

  // Từ chối yêu cầu hoàn tiền qua API POST /api/advertisements/admin/refunds/{refundId}/review
  const submitReject = async () => {
    if (!activeRecord || !rejectReason.trim() || submitting) return;
    setSubmitting(true);
    setModalError('');
    try {
      const code = `RF-${activeRecord.id.slice(-5).toUpperCase()}`;
      await advertisementsService.reviewCampaignRefund(activeRecord.id, {
        isApproved: false,
        reviewReason: rejectReason.trim(),
        manualBankReference: null,
      });
      setNotice(`Đã từ chối yêu cầu hoàn tiền ${code}.`);
      setActiveRecord(null);
      setRejectMode(false);
      setRejectReason('');
      setActiveStep(1);
      setRevision((v) => v + 1);
      setTimeout(() => setNotice(''), 4000);
    } catch (e) {
      setModalError(getApiErrorMessage(e));
    } finally {
      setSubmitting(false);
    }
  };

  // Xác nhận duyệt hoàn tiền qua API POST /api/advertisements/admin/refunds/{refundId}/review
  const handleApproveRefund = async () => {
    if (!activeRecord || submitting) return;
    const ref = bankReference.trim();
    if (!ref) {
      setModalError(
        'Vui lòng nhập mã giao dịch chuyển khoản ngân hàng (FT / Trace ID) trước khi xác nhận.'
      );
      return;
    }

    setSubmitting(true);
    setModalError('');
    try {
      const code = `RF-${activeRecord.id.slice(-5).toUpperCase()}`;
      await advertisementsService.reviewCampaignRefund(activeRecord.id, {
        isApproved: true,
        manualBankReference: ref.toUpperCase(),
        reviewReason: reviewNote.trim() || null,
      });
      setNotice(`Xác nhận hoàn tiền thành công cho yêu cầu ${code}!`);
      setActiveRecord(null);
      setBankReference('');
      setReviewNote('');
      setActiveStep(1);
      setRevision((v) => v + 1);
      setTimeout(() => setNotice(''), 4000);
    } catch (e) {
      setModalError(getApiErrorMessage(e));
    } finally {
      setSubmitting(false);
    }
  };

  const isPendingRecord = activeRecord?.approval === 1;

  return (
    <div className="space-y-6">
      {/* Breadcrumb & Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-1.5 text-xs text-slate-400 mb-1">
            <span>Tài chính</span>
            <span>&gt;</span>
            <span className="text-slate-600 font-medium">Yêu cầu hoàn tiền</span>
          </div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            Yêu cầu hoàn tiền
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Quản lý và xét duyệt các yêu cầu hoàn tiền chiến dịch quảng cáo theo thời gian thực từ hệ thống.
          </p>
        </div>

        {/* Bộ lọc ngày & Nút xuất báo cáo */}
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs sm:text-sm font-medium text-slate-700 shadow-xs cursor-pointer hover:bg-slate-50">
            <Calendar size={16} className="text-slate-400" />
            <span>Toàn bộ kỳ dữ liệu hệ thống</span>
            <ChevronDown size={14} className="text-slate-400" />
          </div>

          <button
            type="button"
            onClick={handleExport}
            disabled={exporting || filteredList.length === 0}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs sm:text-sm font-semibold text-slate-700 hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-blue-500 shadow-xs transition-colors disabled:opacity-50"
          >
            <Download size={16} className="text-slate-500" />
            <span>{exporting ? 'Đang xuất…' : 'Xuất báo cáo'}</span>
          </button>
        </div>
      </div>

      {error && <ManagementError message={error} />}
      {resource.error && <ManagementError message={resource.error} retry={resource.reload} />}
      {notice && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800"
        >
          <CheckCircle2 size={18} className="text-emerald-600 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {/* 4 Thẻ chỉ số trạng thái thực tế từ API */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs flex items-center gap-3.5">
          <div className="size-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
            <FileText size={20} />
          </div>
          <div>
            <p className="text-xs text-slate-500 font-medium">Tổng yêu cầu hoàn tiền</p>
            <p className="text-xl font-bold text-slate-900 mt-0.5">{countAll}</p>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs flex items-center gap-3.5">
          <div className="size-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
            <Clock size={20} />
          </div>
          <div>
            <p className="text-xs text-slate-500 font-medium">Chờ duyệt</p>
            <p className="text-xl font-bold text-slate-900 mt-0.5">{countPending}</p>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs flex items-center gap-3.5">
          <div className="size-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
            <CheckCircle2 size={20} />
          </div>
          <div>
            <p className="text-xs text-slate-500 font-medium">Đã hoàn tiền</p>
            <p className="text-xl font-bold text-slate-900 mt-0.5">{countApproved}</p>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs flex items-center gap-3.5">
          <div className="size-10 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
            <XCircle size={20} />
          </div>
          <div>
            <p className="text-xs text-slate-500 font-medium">Từ chối</p>
            <p className="text-xl font-bold text-slate-900 mt-0.5">{countRejected}</p>
          </div>
        </div>
      </div>

      {/* Thanh tab lọc & Ô tìm kiếm */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setFilterTab('all')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all ${
              filterTab === 'all'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
            }`}
          >
            Tất cả ({countAll})
          </button>

          <button
            type="button"
            onClick={() => setFilterTab('pending')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all ${
              filterTab === 'pending'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
            }`}
          >
            Chờ duyệt ({countPending})
          </button>

          <button
            type="button"
            onClick={() => setFilterTab('approved')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all ${
              filterTab === 'approved'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
            }`}
          >
            Đã hoàn tiền ({countApproved})
          </button>

          <button
            type="button"
            onClick={() => setFilterTab('rejected')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all ${
              filterTab === 'rejected'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
            }`}
          >
            Từ chối ({countRejected})
          </button>
        </div>

        {/* Ô tìm kiếm */}
        <div className="relative min-w-[280px]">
          <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Tìm theo mã hoàn tiền, giao dịch, lý do..."
            className="w-full rounded-xl border border-slate-200 bg-white py-1.5 pl-9 pr-3 text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 shadow-xs"
          />
        </div>
      </div>

      {/* Bảng danh sách yêu cầu hoàn tiền thực tế từ API */}
      <div className="rounded-2xl border border-slate-200/90 bg-white overflow-hidden shadow-xs">
        {resource.loading ? (
          <ManagementSkeleton />
        ) : filteredList.length === 0 ? (
          <div className="p-12 text-center text-slate-400 text-xs sm:text-sm">
            Chưa có yêu cầu hoàn tiền nào từ hệ thống.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead className="bg-slate-50 text-slate-500 font-semibold uppercase text-[11px] border-b border-slate-100">
                <tr>
                  <th className="p-3.5">Mã hoàn tiền</th>
                  <th className="p-3.5">Giao dịch & Người yêu cầu</th>
                  <th className="p-3.5">Số tiền hoàn</th>
                  <th className="p-3.5">Kênh / Tài khoản chi</th>
                  <th className="p-3.5">Lý do hoàn tiền</th>
                  <th className="p-3.5">Thời gian yêu cầu</th>
                  <th className="p-3.5">Trạng thái</th>
                  {/* QUY TẮC BẮT BUỘC: Ở bên ngoài một record, không có nút nào khác ngoài nút xem chi tiết */}
                  <th className="p-3.5 text-center">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredList.map((r) => {
                  const isActive = activeRecord?.id === r.id;
                  const st = refundApprovalStates[r.approval] || {
                    label: 'Không xác định',
                    className: 'bg-slate-100 text-slate-600 border border-slate-200',
                  };
                  const code = `RF-${r.id.slice(-5).toUpperCase()}`;
                  const txCode = `TX-${r.transactionId.slice(-6).toUpperCase()}`;

                  return (
                    <tr
                      key={r.id}
                      className={`transition-colors ${
                        isActive ? 'bg-blue-50/50' : 'hover:bg-slate-50/80'
                      }`}
                    >

                      <td className="p-3.5 font-bold text-slate-800 whitespace-nowrap">
                        {code}
                      </td>

                      <td className="p-3.5">
                        <div className="flex items-center gap-2.5">
                          <div className="size-7 rounded-full bg-blue-100 text-blue-700 font-bold text-xs flex items-center justify-center shrink-0">
                            {(r.paymentProvider || 'P').slice(0, 1).toUpperCase()}
                          </div>
                          <div>
                            <p className="font-semibold text-slate-900 leading-tight font-mono text-xs">
                              {txCode}
                            </p>
                            <p
                              className="text-[11px] text-slate-400 font-mono mt-0.5 truncate max-w-[140px]"
                              title={r.requestedByUserId || 'Hệ thống'}
                            >
                              User: {r.requestedByUserId ? `${r.requestedByUserId.slice(0, 8)}…` : 'Hệ thống'}
                            </p>
                          </div>
                        </div>
                      </td>

                      <td className="p-3.5 font-extrabold text-slate-900 whitespace-nowrap">
                        {money(r.amount)}
                      </td>

                      <td className="p-3.5">
                        <div className="flex items-center gap-2">
                          <div className="size-6 rounded-md bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0 text-[10px] font-bold">
                            <Building2 size={13} />
                          </div>
                          <div>
                            <p className="font-semibold text-slate-800 text-xs leading-tight">
                              {r.paymentProvider || 'Chuyển khoản'}
                            </p>
                            <p className="text-[11px] text-slate-400 font-mono mt-0.5">
                              {r.manualPayingAccount || '—'}
                            </p>
                          </div>
                        </div>
                      </td>

                      <td className="p-3.5 max-w-[200px]">
                        <p className="text-xs text-slate-600 truncate" title={r.reason}>
                          {r.reason || '—'}
                        </p>
                      </td>

                      <td className="p-3.5 text-slate-500 whitespace-nowrap text-xs">
                        {new Date(r.requestedAt || r.createdAt).toLocaleString('vi-VN', {
                          dateStyle: 'short',
                          timeStyle: 'short',
                        })}
                      </td>

                      <td className="p-3.5">
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold ${st.className}`}
                        >
                          {r.approval === 1 && <Clock size={11} />}
                          {r.approval === 2 && <CheckCircle2 size={11} />}
                          {r.approval === 3 && <XCircle size={11} />}
                          <span>{st.label}</span>
                        </span>
                      </td>

                      {/* QUY TẮC BẮT BUỘC: Ở bên ngoài một record, không có nút nào khác ngoài nút xem chi tiết */}
                      <td className="p-3.5 text-center">
                        <button
                          type="button"
                          onClick={() => openProcessModal(r)}
                          aria-label="Xem chi tiết và xử lý yêu cầu hoàn tiền"
                          title="Xem chi tiết & xử lý"
                          className="p-1.5 rounded-lg text-slate-400 hover:text-blue-600 hover:bg-blue-50 transition-colors inline-flex items-center justify-center"
                        >
                          <Eye size={17} />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Thanh phân trang ở đáy bảng */}
        <div className="p-3.5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500">
          <span>
            Hiển thị {filteredList.length} / {totalRecords} yêu cầu từ API
          </span>

          <div className="flex items-center gap-2">
            <ManagementPagination
              page={page}
              pageSize={pageSize}
              total={totalRecords}
              disabled={resource.loading}
              onPage={setPage}
            />
          </div>
        </div>
      </div>

      {/* MODAL XỬ LÝ YÊU CẦU HOÀN TIỀN */}
      {activeRecord && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="refund-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-[1px] p-4 overflow-y-auto"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeModal();
          }}
        >
          <div className="relative w-full max-w-2xl rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden my-auto">
            {/* Modal Header */}
            <div className="flex items-center justify-between gap-4 border-b border-slate-100 px-6 py-4 bg-slate-50/60">
              <div className="flex flex-wrap items-center gap-2.5">
                <h2 id="refund-modal-title" className="text-base font-bold text-slate-900">
                  {rejectMode
                    ? 'Từ chối yêu cầu hoàn tiền'
                    : isPendingRecord
                      ? 'Quy trình xử lý yêu cầu hoàn tiền'
                      : 'Chi tiết yêu cầu hoàn tiền'}
                </h2>
                <span className="rounded-md bg-blue-50 border border-blue-200 px-2 py-0.5 text-xs font-mono font-bold text-blue-700">
                  RF-{activeRecord.id.slice(-5).toUpperCase()}
                </span>
                {(() => {
                  const st = refundApprovalStates[activeRecord.approval];
                  if (!st) return null;
                  return (
                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold ${st.className}`}
                    >
                      {st.label}
                    </span>
                  );
                })()}
              </div>

              <button
                type="button"
                onClick={closeModal}
                disabled={submitting}
                aria-label="Đóng cửa sổ"
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 transition-colors disabled:opacity-40"
              >
                <X size={18} />
              </button>
            </div>

            {/* Thanh tiến trình các bước (Hiển thị khi đang xử lý duyệt) */}
            {!rejectMode && (
              <div className="border-b border-slate-100 bg-white px-6 py-3">
                <div className="flex items-center justify-between text-xs font-semibold">
                  <button
                    type="button"
                    disabled={!isPendingRecord}
                    onClick={() => setActiveStep(1)}
                    className={`flex items-center gap-1.5 transition-colors ${
                      activeStep >= 1 ? 'text-blue-600' : 'text-slate-400'
                    }`}
                  >
                    <span
                      className={`size-5 rounded-full text-[11px] flex items-center justify-center ${
                        activeStep >= 1 ? 'bg-blue-600 text-white' : 'bg-slate-200 text-slate-600'
                      }`}
                    >
                      1
                    </span>
                    <span>Xem yêu cầu</span>
                  </button>

                  <span className="text-slate-300 flex-1 mx-2 border-t border-dashed border-slate-200" />

                  <button
                    type="button"
                    disabled={!isPendingRecord}
                    onClick={() => setActiveStep(2)}
                    className={`flex items-center gap-1.5 transition-colors ${
                      activeStep >= 2 ? 'text-blue-600' : 'text-slate-500'
                    }`}
                  >
                    <span
                      className={`size-5 rounded-full text-[11px] flex items-center justify-center ${
                        activeStep >= 2 ? 'bg-blue-600 text-white' : 'bg-slate-200 text-slate-600'
                      }`}
                    >
                      2
                    </span>
                    <span>Đối soát & chuyển hoàn</span>
                  </button>

                  <span className="text-slate-300 flex-1 mx-2 border-t border-dashed border-slate-200" />

                  <button
                    type="button"
                    disabled={!isPendingRecord}
                    onClick={() => setActiveStep(3)}
                    className={`flex items-center gap-1.5 transition-colors ${
                      activeStep >= 3 ? 'text-blue-600' : 'text-slate-500'
                    }`}
                  >
                    <span
                      className={`size-5 rounded-full text-[11px] flex items-center justify-center ${
                        activeStep >= 3 ? 'bg-blue-600 text-white' : 'bg-slate-200 text-slate-600'
                      }`}
                    >
                      3
                    </span>
                    <span>Minh chứng & xác nhận</span>
                  </button>

                  <span className="text-slate-300 flex-1 mx-2 border-t border-dashed border-slate-200" />

                  <div
                    className={`flex items-center gap-1.5 ${
                      activeRecord.approval === 2 ? 'text-emerald-600' : 'text-slate-400'
                    }`}
                  >
                    <span
                      className={`size-5 rounded-full text-[11px] flex items-center justify-center ${
                        activeRecord.approval === 2
                          ? 'bg-emerald-600 text-white'
                          : 'bg-slate-100 text-slate-400'
                      }`}
                    >
                      4
                    </span>
                    <span>Hoàn thành</span>
                  </div>
                </div>
              </div>
            )}

            {/* Modal Body */}
            <div className="p-6 max-h-[75vh] overflow-y-auto space-y-4">
              {modalError && <ManagementError message={modalError} />}

              {/* CHẾ ĐỘ TỪ CHỐI YÊU CẦU */}
              {rejectMode ? (
                <div className="space-y-4">
                  <div className="rounded-xl border border-rose-200 bg-rose-50/70 p-3.5 text-xs text-rose-900 leading-relaxed">
                    Bạn đang thực hiện từ chối yêu cầu hoàn tiền{' '}
                    <strong className="font-mono">
                      RF-{activeRecord.id.slice(-5).toUpperCase()}
                    </strong>{' '}
                    với số tiền <strong>{money(activeRecord.amount)}</strong>. Sau khi xác nhận,
                    trạng thái sẽ chuyển sang <span className="font-semibold">Từ chối</span> và
                    không thể hoàn tác.
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Lý do từ chối <span className="text-red-500">*</span>
                    </label>
                    <textarea
                      required
                      maxLength={500}
                      rows={4}
                      value={rejectReason}
                      onChange={(e) => setRejectReason(e.target.value)}
                      placeholder="Nhập lý do từ chối chi tiết (tối đa 500 ký tự)..."
                      className="w-full rounded-xl border border-slate-200 p-3 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-rose-500"
                    />
                    <p className="mt-1 text-right text-[11px] text-slate-400">
                      {rejectReason.length}/500 ký tự
                    </p>
                  </div>
                </div>
              ) : (
                <>
                  {/* BƯỚC 1: XEM CHI TIẾT YÊU CẦU HOÀN TIỀN */}
                  {activeStep === 1 && (
                    <div className="space-y-4">
                      <div className="flex items-center justify-between gap-3 p-3.5 bg-slate-50 rounded-xl border border-slate-100">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="size-10 rounded-full bg-blue-100 text-blue-700 font-bold text-sm flex items-center justify-center shrink-0">
                            {(activeRecord.paymentProvider || 'R').slice(0, 1).toUpperCase()}
                          </div>
                          <div className="min-w-0">
                            <p className="font-bold text-slate-900 text-sm truncate">
                              {activeRecord.paymentProvider || 'Yêu cầu hoàn tiền quảng cáo'}
                            </p>
                            <p
                              className="text-xs text-slate-500 font-mono truncate"
                              title={activeRecord.transactionId}
                            >
                              TX: {activeRecord.transactionId}
                            </p>
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <p className="text-[11px] text-slate-400">Số tiền hoàn trả</p>
                          <p className="text-base font-extrabold text-blue-600">
                            {money(activeRecord.amount)}
                          </p>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2.5 text-xs bg-white rounded-xl border border-slate-200/80 p-4">
                        <div className="flex items-center justify-between py-1 border-b border-slate-100">
                          <span className="text-slate-400">Mã hoàn tiền:</span>
                          <span className="font-mono font-bold text-slate-800">
                            RF-{activeRecord.id.slice(-5).toUpperCase()}
                          </span>
                        </div>

                        <div className="flex items-center justify-between py-1 border-b border-slate-100">
                          <span className="text-slate-400">Kênh thanh toán:</span>
                          <span className="font-semibold text-slate-800">
                            {activeRecord.paymentProvider || '—'}
                          </span>
                        </div>

                        <div className="flex items-center justify-between py-1 border-b border-slate-100">
                          <span className="text-slate-400">Tài khoản chi / nhận:</span>
                          <span className="font-mono font-bold text-slate-800">
                            {activeRecord.manualPayingAccount || '—'}
                          </span>
                        </div>

                        <div className="flex items-center justify-between py-1 border-b border-slate-100">
                          <span className="text-slate-400">Trạng thái thanh toán:</span>
                          <span className="font-semibold text-slate-700">
                            {paymentStatusLabels[activeRecord.status] || '—'}
                          </span>
                        </div>

                        <div className="flex items-center justify-between py-1 border-b border-slate-100">
                          <span className="text-slate-400">Người yêu cầu:</span>
                          <span
                            className="font-mono text-slate-700 truncate max-w-[160px]"
                            title={activeRecord.requestedByUserId || 'Hệ thống'}
                          >
                            {activeRecord.requestedByUserId || 'Hệ thống'}
                          </span>
                        </div>

                        <div className="flex items-center justify-between py-1 border-b border-slate-100">
                          <span className="text-slate-400">Thời gian yêu cầu:</span>
                          <span className="text-slate-700">
                            {new Date(
                              activeRecord.requestedAt || activeRecord.createdAt
                            ).toLocaleString('vi-VN')}
                          </span>
                        </div>

                        {activeRecord.reviewedAt && (
                          <div className="flex items-center justify-between py-1 border-b border-slate-100 sm:col-span-2">
                            <span className="text-slate-400">Thời gian xét duyệt:</span>
                            <span className="text-slate-700">
                              {new Date(activeRecord.reviewedAt).toLocaleString('vi-VN')}
                            </span>
                          </div>
                        )}

                        {activeRecord.manualBankReference && (
                          <div className="flex items-center justify-between py-1 border-b border-slate-100 sm:col-span-2">
                            <span className="text-slate-400">Mã giao dịch ngân hàng:</span>
                            <span className="font-mono font-bold text-emerald-700">
                              {activeRecord.manualBankReference}
                            </span>
                          </div>
                        )}
                      </div>

                      <div className="space-y-2 text-xs">
                        <span className="block font-semibold text-slate-600">
                          Lý do yêu cầu hoàn tiền:
                        </span>
                        <p className="text-slate-700 bg-slate-50 border border-slate-200/80 rounded-xl p-3 leading-relaxed">
                          {activeRecord.reason || 'Không có mô tả chi tiết'}
                        </p>
                      </div>

                      {activeRecord.reviewReason && (
                        <div className="space-y-2 text-xs">
                          <span className="block font-semibold text-slate-600">
                            Ghi chú / Lý do xét duyệt:
                          </span>
                          <p className="text-slate-700 bg-slate-50 border border-slate-200/80 rounded-xl p-3 leading-relaxed">
                            {activeRecord.reviewReason}
                          </p>
                        </div>
                      )}

                      {!isPendingRecord && (
                        <div className="flex items-center gap-2 rounded-xl bg-slate-50 border border-slate-200 px-3.5 py-2.5 text-xs text-slate-600">
                          <ShieldCheck size={16} className="text-slate-500 shrink-0" />
                          <span>
                            Yêu cầu này đã được xử lý (
                            <strong>{refundApprovalStates[activeRecord.approval]?.label}</strong>).
                          </span>
                        </div>
                      )}
                    </div>
                  )}

                  {/* BƯỚC 2: ĐỐI SOÁT & CHUYỂN KHOẢN HOÀN TIỀN */}
                  {activeStep === 2 && (
                    <div className="space-y-4">
                      <div className="flex flex-col sm:flex-row items-start gap-4 p-4 rounded-xl border border-slate-200/80 bg-slate-50/40">
                        <div className="size-28 rounded-xl border-2 border-slate-200 bg-white p-1.5 flex items-center justify-center shrink-0 relative shadow-xs">
                          <svg className="w-full h-full" viewBox="0 0 100 100">
                            <rect width="100" height="100" fill="white" />
                            <rect x="6" y="6" width="28" height="28" fill="#1e293b" />
                            <rect x="12" y="12" width="16" height="16" fill="white" />
                            <rect x="16" y="16" width="8" height="8" fill="#1e293b" />
                            <rect x="66" y="6" width="28" height="28" fill="#1e293b" />
                            <rect x="72" y="12" width="16" height="16" fill="white" />
                            <rect x="76" y="16" width="8" height="8" fill="#1e293b" />
                            <rect x="6" y="66" width="28" height="28" fill="#1e293b" />
                            <rect x="12" y="72" width="16" height="16" fill="white" />
                            <rect x="16" y="76" width="8" height="8" fill="#1e293b" />
                            <rect x="42" y="10" width="8" height="8" fill="#1e293b" />
                            <rect x="52" y="24" width="8" height="8" fill="#1e293b" />
                            <rect x="42" y="44" width="16" height="16" fill="#2563eb" rx="2" />
                            <rect x="66" y="44" width="8" height="8" fill="#1e293b" />
                            <rect x="78" y="56" width="8" height="8" fill="#1e293b" />
                            <rect x="44" y="76" width="8" height="8" fill="#1e293b" />
                            <rect x="58" y="70" width="8" height="8" fill="#1e293b" />
                            <rect x="74" y="76" width="14" height="14" fill="#1e293b" />
                          </svg>
                          <div className="absolute inset-0 flex items-center justify-center">
                            <div className="size-6 rounded-md bg-white border border-red-500 flex items-center justify-center shadow-xs">
                              <span className="text-[10px] font-bold text-red-600">QR</span>
                            </div>
                          </div>
                        </div>

                        <div className="space-y-1.5 text-xs flex-1">
                          <p className="font-bold text-slate-900 text-sm">
                            Đối soát giao dịch gốc & thực hiện chuyển khoản hoàn tiền
                          </p>
                          <p className="text-slate-500">
                            Kênh thanh toán gốc:{' '}
                            <span className="font-semibold text-slate-800">
                              {activeRecord.paymentProvider || '—'}
                            </span>
                          </p>
                          <p className="text-slate-500 font-mono">
                            Tài khoản chi / nhận:{' '}
                            <span className="font-bold text-slate-800">
                              {activeRecord.manualPayingAccount || '—'}
                            </span>
                          </p>
                          <p className="text-slate-500 font-mono">
                            Mã giao dịch gốc:{' '}
                            <span className="font-semibold text-slate-800">
                              TX-{activeRecord.transactionId.slice(-6).toUpperCase()}
                            </span>
                          </p>
                          <p className="text-blue-600 font-extrabold text-base pt-1">
                            {money(activeRecord.amount)}
                          </p>
                        </div>
                      </div>

                      <div className="rounded-xl bg-blue-50/80 border border-blue-100 p-3 text-xs text-blue-800 flex items-center gap-2">
                        <Info size={16} className="text-blue-600 shrink-0" />
                        <span>
                          Vui lòng chuyển đúng số tiền hoàn trả và ghi chính xác nội dung chuyển
                          khoản bên dưới để phục vụ đối soát.
                        </span>
                      </div>

                      <div>
                        <span className="block text-xs font-semibold text-slate-600 mb-1.5">
                          Nội dung chuyển khoản hoàn tiền (bắt buộc)
                        </span>
                        <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs font-mono font-bold text-slate-900">
                          <span>UNINET RF-{activeRecord.id.slice(-5).toUpperCase()}</span>
                          <button
                            type="button"
                            onClick={() =>
                              copyMemo(`UNINET RF-${activeRecord.id.slice(-5).toUpperCase()}`)
                            }
                            className="text-slate-500 hover:text-blue-600 inline-flex items-center gap-1.5 text-xs font-sans font-semibold"
                            title="Sao chép nội dung"
                          >
                            <Copy size={14} />
                            <span>{copiedMemo ? 'Đã sao chép' : 'Sao chép'}</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* BƯỚC 3: GỬI MINH CHỨNG & XÁC NHẬN HOÀN TIỀN */}
                  {activeStep === 3 && (
                    <div className="space-y-4">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                        <div>
                          <label className="block font-semibold text-slate-700 mb-1">
                            Mã giao dịch ngân hàng (FT / Trace ID){' '}
                            <span className="text-red-500">*</span>
                          </label>
                          <input
                            type="text"
                            maxLength={255}
                            disabled={!isPendingRecord}
                            value={bankReference}
                            onChange={(e) => setBankReference(e.target.value)}
                            placeholder="VD: FT260102001"
                            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-mono uppercase font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:bg-slate-50"
                          />
                        </div>

                        <div>
                          <label className="block font-semibold text-slate-700 mb-1">
                            Tài khoản ngân hàng chi (hệ thống ghi nhận)
                          </label>
                          <input
                            type="text"
                            readOnly
                            value={
                              activeRecord.manualPayingAccount ||
                              activeRecord.paymentProvider ||
                              '—'
                            }
                            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-600"
                          />
                        </div>
                      </div>

                      <div className="text-xs">
                        <label className="block font-semibold text-slate-700 mb-1">
                          Ghi chú duyệt hoàn tiền (không bắt buộc)
                        </label>
                        <textarea
                          rows={2}
                          maxLength={500}
                          disabled={!isPendingRecord}
                          value={reviewNote}
                          onChange={(e) => setReviewNote(e.target.value)}
                          placeholder="Nhập ghi chú đối soát..."
                          className="w-full rounded-xl border border-slate-200 p-2.5 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:bg-slate-50"
                        />
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>

            {/* Modal Footer */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 bg-slate-50/60 px-6 py-4">
              {rejectMode ? (
                <>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => {
                      setRejectMode(false);
                      setModalError('');
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
                  >
                    <ArrowLeft size={14} />
                    <span>Quay lại</span>
                  </button>
                  <button
                    type="button"
                    disabled={!rejectReason.trim() || submitting}
                    onClick={submitReject}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700 transition-colors shadow-xs disabled:opacity-40"
                  >
                    <XCircle size={14} />
                    <span>{submitting ? 'Đang xử lý…' : 'Xác nhận từ chối'}</span>
                  </button>
                </>
              ) : !isPendingRecord ? (
                <div className="w-full flex justify-end">
                  <button
                    type="button"
                    onClick={closeModal}
                    className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
                  >
                    Đóng
                  </button>
                </div>
              ) : activeStep === 1 ? (
                <>
                  <button
                    type="button"
                    onClick={closeModal}
                    className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
                  >
                    Đóng
                  </button>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setRejectMode(true);
                        setModalError('');
                      }}
                      className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100 transition-colors"
                    >
                      Từ chối
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveStep(2)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 transition-colors shadow-xs"
                    >
                      <span>Tiếp tục hoàn tiền</span>
                      <ArrowRight size={14} />
                    </button>
                  </div>
                </>
              ) : activeStep === 2 ? (
                <>
                  <button
                    type="button"
                    onClick={() => setActiveStep(1)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
                  >
                    <ArrowLeft size={14} />
                    <span>Quay lại</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveStep(3)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 transition-colors shadow-xs"
                  >
                    <span>Tiếp tục xác nhận</span>
                    <ArrowRight size={14} />
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => setActiveStep(2)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
                  >
                    <ArrowLeft size={14} />
                    <span>Quay lại</span>
                  </button>
                  <button
                    type="button"
                    disabled={!bankReference.trim() || submitting}
                    onClick={handleApproveRefund}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 transition-colors shadow-xs disabled:opacity-40"
                  >
                    <Check size={14} />
                    <span>{submitting ? 'Đang xử lý…' : 'Xác nhận hoàn tiền'}</span>
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}