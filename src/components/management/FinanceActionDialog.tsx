import {
  moneyText as money,
  parseVndInteger,
  refundableVnd,
  vndStringToInteger,
} from '../../utils/finance-money';
import {
  getDiagnosticLabel,
  getFinanceErrorMessage,
  isMultipleSourceDiagnostic,
  isSourceMismatchDiagnostic,
  isValidPayingAccountAlias,
  isValidSourceEvidenceReference,
} from '../../utils/finance-errors';
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { AlertTriangle, CheckCircle2, Info, Loader2, ShieldAlert } from 'lucide-react';
import {
  financeService,
  type Payment,
  type Refund,
  type RefundPaymentSourceResponse,
  type Withdrawal,
} from '../../services/finance.service';
import { useAdminResource, useDebouncedSearch } from '../../hooks/useAdminResource';
import { ManagementDialog, ManagementError } from './ManagementUI';
import { managementButton, managementInput } from '../../utils/management';

export type FinanceAction =
  | { kind: 'credit' }
  | { kind: 'refund-create'; row: Payment }
  | { kind: 'withdrawal-review'; row: Withdrawal; approve: boolean }
  | { kind: 'refund-review'; row: Refund; approve: boolean }
  | { kind: 'order'; row: Withdrawal }
  | { kind: 'withdrawal-confirm'; row: Withdrawal }
  | { kind: 'refund-confirm'; row: Refund };

export function FinanceActionDialog({
  action,
  onClose,
  onDone,
}: {
  action: FinanceAction;
  onClose: () => void;
  onDone: () => void;
}) {
  if (action.kind === 'refund-confirm') {
    return (
      <RefundConfirmDialog
        refund={action.row}
        onClose={onClose}
        onDone={onDone}
      />
    );
  }

  return (
    <StandardFinanceActionDialog
      action={action}
      onClose={onClose}
      onDone={onDone}
    />
  );
}

function StandardFinanceActionDialog({
  action,
  onClose,
  onDone,
}: {
  action: Exclude<FinanceAction, { kind: 'refund-confirm' }>;
  onClose: () => void;
  onDone: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');
  const [reference, setReference] = useState('');
  const [paying, setPaying] = useState('');
  const [accountId, setAccountId] = useState('');

  // Giữ requestKey ổn định cho lần gửi và khi retry
  const [key] = useState(() => crypto.randomUUID());
  const [submittedPayload, setSubmittedPayload] = useState<object | null>(null);
  const inFlightRef = useRef(false);

  const confirming = action.kind === 'withdrawal-confirm';
  const review = action.kind === 'withdrawal-review' || action.kind === 'refund-review';

  const title =
    action.kind === 'credit'
      ? 'Ghi nhận thu nhập vào ví'
      : action.kind === 'refund-create'
      ? 'Tạo yêu cầu hoàn tiền'
      : action.kind === 'order'
      ? 'Lập lệnh chi rút tiền'
      : confirming
      ? 'Xác nhận kết quả chuyển khoản'
      : review && action.approve
      ? action.kind === 'refund-review'
        ? 'Duyệt yêu cầu hoàn tiền'
        : 'Duyệt yêu cầu'
      : action.kind === 'refund-review'
      ? 'Từ chối yêu cầu hoàn tiền'
      : 'Từ chối yêu cầu';

  const maxRefundableText =
    action.kind === 'refund-create'
      ? refundableVnd(action.row.amount, action.row.reservedRefund)
      : '0';

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy || inFlightRef.current) return;
    setError('');

    if (action.kind === 'credit') {
      const normRef = reference.trim().toUpperCase();
      if (!normRef) {
        setError('Vui lòng nhập mã chứng từ thu nhập.');
        return;
      }
      if (normRef.startsWith('WITHDRAWAL:')) {
        setError('Mã chứng từ thu nhập không được bắt đầu bằng "WITHDRAWAL:".');
        return;
      }
      if (!accountId) {
        setError('Vui lòng chọn tài khoản nhận thu nhập.');
        return;
      }
    }

    if (review && !reason.trim()) {
      setError(
        action.approve
          ? 'Vui lòng nhập ghi chú kiểm tra khi duyệt yêu cầu.'
          : 'Lý do từ chối là bắt buộc.'
      );
      return;
    }

    if (confirming) {
      if (!paying.trim() || !reference.trim()) {
        setError('Vui lòng điền đầy đủ tài khoản chi và mã giao dịch ngân hàng.');
        return;
      }
    }

    if (action.kind === 'refund-create' && !submittedPayload) {
      const parsedAmount = parseVndInteger(amount);
      if (parsedAmount === null) {
        setError('Số tiền hoàn phải là số nguyên dương VND (không dùng số thập phân).');
        return;
      }
      if (BigInt(parsedAmount) > BigInt(maxRefundableText)) {
        setError(
          `Số tiền hoàn vượt quá mức tối đa có thể hoàn (${money(maxRefundableText)}).`
        );
        return;
      }
      if (!reason.trim()) {
        setError('Vui lòng nhập lý do hoàn tiền.');
        return;
      }
    }

    inFlightRef.current = true;
    setBusy(true);
    try {
      if (action.kind === 'credit') {
        const payload = submittedPayload || {
          accountId,
          amount: amount.trim(),
          reason: reason.trim(),
          sourceReference: reference.trim().toUpperCase(),
        };
        if (!submittedPayload) setSubmittedPayload(payload);
        await financeService.mutate('wallet/credits', payload);
      } else if (action.kind === 'refund-create') {
        const parsedAmount = parseVndInteger(amount);
        const payload =
          (submittedPayload as {
            requestKey: string;
            transactionId: string;
            amount: number;
            reason: string;
          } | null) || {
            requestKey: key,
            transactionId: action.row.id,
            amount: parsedAmount!,
            reason: reason.trim(),
          };
        if (!submittedPayload) setSubmittedPayload(payload);
        await financeService.createRefund(payload);
      } else if (action.kind === 'order') {
        await financeService.mutate(`withdrawals/${action.row.id}/order`, {});
      } else if (action.kind === 'withdrawal-review') {
        const payload = { approve: action.approve, reason: reason.trim() };
        await financeService.mutate(`withdrawals/${action.row.id}/review`, payload);
      } else if (action.kind === 'refund-review') {
        await financeService.reviewRefund(action.row.id, {
          approve: action.approve,
          reason: reason.trim(),
        });
      } else {
        await financeService.mutate(`withdrawals/${action.row.id}/confirm`, {
          payingAccount: paying.trim().toUpperCase(),
          bankReference: reference.trim().toUpperCase(),
        });
      }

      onDone();
    } catch (e) {
      setError(getFinanceErrorMessage(e));
    } finally {
      inFlightRef.current = false;
      setBusy(false);
    }
  };

  const locked = busy || submittedPayload !== null;

  return (
    <ManagementDialog
      title={title}
      onClose={() => {
        if (!busy) onClose();
      }}
    >
      <form onSubmit={(event) => void submit(event)} className="space-y-4">
        {'row' in action && (
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm">
            <div className="flex items-center justify-between">
              <span className="text-slate-500">Số tiền:</span>
              <span className="text-base font-bold text-slate-900">
                {money(action.row.amount)}
              </span>
            </div>
            {'bankAccountNumber' in action.row && (
              <div className="mt-2 pt-2 border-t border-slate-200/60 text-xs text-slate-600 space-y-0.5">
                <p>
                  <span className="text-slate-500">Chủ tài khoản: </span>
                  <span className="font-semibold text-slate-800">
                    {action.row.bankAccountHolder}
                  </span>
                </p>
                <p>
                  <span className="text-slate-500">Ngân hàng: </span>
                  {action.row.bankName} -{' '}
                  <span className="font-mono">{action.row.bankAccountNumber}</span>
                </p>
              </div>
            )}
            {'reason' in action.row && action.kind === 'refund-review' && (
              <p className="mt-2 pt-2 border-t border-slate-200/60 text-xs text-slate-600">
                <span className="text-slate-500">Lý do yêu cầu: </span>
                <span className="font-medium text-slate-800">
                  {action.row.reason || '—'}
                </span>
              </p>
            )}
          </div>
        )}

        {error && <ManagementError message={error} />}

        {action.kind === 'refund-review' && action.approve && (
          <div className="rounded-xl border border-blue-200 bg-blue-50 p-3.5 text-xs text-blue-900 flex items-start gap-2">
            <Info size={16} className="shrink-0 mt-0.5 text-blue-600" />
            <span>
              <strong>Lưu ý:</strong> Duyệt yêu cầu <strong>không đồng nghĩa đã hoàn tiền</strong>.
              Sau khi duyệt, kế toán có quyền xác nhận chi cần lấy thông tin tài khoản nguồn,
              chuyển khoản ngoài hệ thống và xác nhận giao dịch đi.
            </span>
          </div>
        )}

        {action.kind === 'refund-review' && !action.approve && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900 flex items-start gap-2">
            <AlertTriangle size={16} className="shrink-0 mt-0.5 text-amber-600" />
            <span>
              Nếu đây là hoàn tiền bắt buộc do assessor hủy hồ sơ, hệ thống sẽ không cho từ chối
              và cần tiếp tục quy trình đối soát.
            </span>
          </div>
        )}

        {action.kind === 'credit' && (
          <>
            <RecipientSelect disabled={locked} value={accountId} onChange={setAccountId} />
            <p className="text-xs text-slate-500">
              Chỉ ghi nhận khoản thu nhập đã có chứng từ thẩm định. Khoản thanh toán mua dịch vụ không phải thu nhập ví.
            </p>
          </>
        )}

        {(action.kind === 'credit' || action.kind === 'refund-create') && (
          <label className="block space-y-1 text-sm">
            <span className="font-medium text-slate-700">Số tiền (VND)</span>
            <input
              className={managementInput}
              type="text"
              inputMode="numeric"
              required
              pattern="\d+"
              value={amount}
              disabled={locked}
              placeholder="VD: 200000"
              onChange={(e) => setAmount(e.target.value.replace(/[^\d]/g, ''))}
            />
            {action.kind === 'refund-create' && (
              <span className="text-xs text-slate-500">
                Tối đa có thể hoàn: {money(maxRefundableText)} (chỉ nhập số nguyên VND)
              </span>
            )}
          </label>
        )}

        {(review || action.kind === 'credit' || action.kind === 'refund-create') && (
          <label className="block space-y-1 text-sm">
            <span className="font-medium text-slate-700">
              {review ? 'Lý do xem xét yêu cầu' : 'Lý do / nội dung chứng từ'}
            </span>
            <textarea
              className={managementInput + ' min-h-[80px]'}
              required
              maxLength={2000}
              value={reason}
              disabled={locked}
              placeholder={
                review
                  ? action.approve
                    ? 'VD: Đã kiểm tra yêu cầu hoàn tiền...'
                    : 'Nhập lý do từ chối (bắt buộc)...'
                  : 'Nhập nội dung chứng từ chi tiết...'
              }
              onChange={(e) => setReason(e.target.value)}
            />
          </label>
        )}

        {confirming && (
          <>
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900 leading-relaxed">
              <strong>Lưu ý quan trọng:</strong> Chỉ xác nhận sau khi kế toán đã thực hiện chuyển khoản ngoài ngân hàng thành công.
            </div>
            <label className="block space-y-1 text-sm">
              <span className="font-medium text-slate-700">Ngân hàng và số tài khoản chi</span>
              <input
                className={managementInput}
                required
                maxLength={150}
                value={paying}
                disabled={locked}
                placeholder="VD: VCB 0123456789"
                onChange={(e) => setPaying(e.target.value)}
              />
            </label>
          </>
        )}

        {(confirming || action.kind === 'credit') && (
          <label className="block space-y-1 text-sm">
            <span className="font-medium text-slate-700">
              {confirming
                ? 'Mã giao dịch ngân hàng (FT/Trace ID)'
                : 'Mã chứng từ thu nhập (duy nhất)'}
            </span>
            <input
              className={managementInput}
              required
              maxLength={150}
              value={reference}
              disabled={locked}
              placeholder={confirming ? 'VD: FT260102001' : 'VD: INCOME-2026-001'}
              onChange={(e) => setReference(e.target.value)}
            />
          </label>
        )}

        {action.kind === 'order' && (
          <div className="rounded-xl border border-blue-200 bg-blue-50 p-3.5 text-xs text-blue-900 leading-relaxed">
            Hệ thống sẽ tạo lệnh chi cho yêu cầu rút tiền này. Tiền vẫn tiếp tục được giữ (reserved) trong ví cho đến khi kế toán xác nhận kết quả chuyển khoản thành công.
          </div>
        )}

        {action.kind === 'refund-create' && (
          <p className="text-xs text-slate-500">
            Yêu cầu hoàn tiền sau khi tạo sẽ ở trạng thái chờ duyệt. Cần một nhân viên khác có thẩm quyền duyệt trước khi xác nhận hoàn tiền.
            {submittedPayload && ' Mã gửi (requestKey) được giữ nguyên khi thử lại để tránh tạo trùng.'}
          </p>
        )}

        <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
          <button
            type="button"
            className={managementButton}
            disabled={busy}
            onClick={onClose}
          >
            Đóng
          </button>
          <button
            type="submit"
            className={
              managementButton +
              (review && !action.approve
                ? ' !bg-rose-600 !text-white hover:!bg-rose-700'
                : ' !bg-blue-600 !text-white hover:!bg-blue-700')
            }
            disabled={busy || (action.kind === 'credit' && !accountId)}
          >
            {busy ? 'Đang ghi nhận…' : submittedPayload ? 'Thử lại cùng yêu cầu' : title}
          </button>
        </div>
      </form>
    </ManagementDialog>
  );
}

/**
 * Hộp thoại xác nhận hoàn tiền thủ công bảo mật:
 * - Không lưu thông tin tài khoản ngân hàng vào localStorage/sessionStorage/console/CSV/cache.
 * - Xóa toàn bộ state nhạy cảm khi đóng hoặc unmount.
 */
function RefundConfirmDialog({
  refund,
  onClose,
  onDone,
}: {
  refund: Refund;
  onClose: () => void;
  onDone: () => void;
}) {
  const [sourceLoading, setSourceLoading] = useState(false);
  const [sourceError, setSourceError] = useState('');
  const [sourceData, setSourceData] = useState<RefundPaymentSourceResponse | null>(null);

  const [payingAccount, setPayingAccount] = useState('');
  const [bankReference, setBankReference] = useState('');
  const [destinationBankId, setDestinationBankId] = useState('');
  const [destinationAccountNumber, setDestinationAccountNumber] = useState('');
  const [transferredAmount, setTransferredAmount] = useState('');
  const [sourceEvidenceReference, setSourceEvidenceReference] = useState('');
  const [dualVerifiedAck, setDualVerifiedAck] = useState(false);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const abortRef = useRef<AbortController | null>(null);
  const inFlightRef = useRef(false);

  const clearSensitiveState = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    setSourceData(null);
    setPayingAccount('');
    setBankReference('');
    setDestinationBankId('');
    setDestinationAccountNumber('');
    setTransferredAmount('');
    setSourceEvidenceReference('');
    setDualVerifiedAck(false);
    setSourceError('');
    setError('');
  }, []);

  useEffect(() => {
    return () => {
      clearSensitiveState();
    };
  }, [clearSensitiveState]);

  const handleClose = () => {
    if (busy) return;
    clearSensitiveState();
    onClose();
  };

  const fetchPaymentSource = async () => {
    if (sourceLoading) return;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setSourceLoading(true);
    setSourceError('');
    setError('');
    setSourceData(null);
    setDualVerifiedAck(false);

    try {
      const result = await financeService.getRefundPaymentSource(refund.id, controller.signal);
      if (!controller.signal.aborted) {
        setSourceData(result);
      }
    } catch (e) {
      if (!controller.signal.aborted) {
        setSourceError(getFinanceErrorMessage(e, 'Không thể lấy thông tin thanh toán nguồn.'));
      }
    } finally {
      if (!controller.signal.aborted) {
        setSourceLoading(false);
      }
    }
  };

  const diagnosticCode = sourceData?.diagnosticCode?.trim().toUpperCase() || null;
  const isMismatch = isSourceMismatchDiagnostic(diagnosticCode);
  const isMultiple = isMultipleSourceDiagnostic(diagnosticCode);
  const isHardBlocked = isMismatch || isMultiple;

  const hasSourceAccount = Boolean(
    sourceData?.paymentSource?.bankId && sourceData?.paymentSource?.accountNumber
  );
  const needsManualVerification = Boolean(
    sourceData &&
      !isHardBlocked &&
      (sourceData.requiresManualVerification || !hasSourceAccount || Boolean(diagnosticCode))
  );

  const expectedAmountInt = vndStringToInteger(refund.amount);

  const handleConfirm = async (event: FormEvent) => {
    event.preventDefault();
    if (busy || inFlightRef.current || !sourceData || isHardBlocked) return;
    setError('');

    const cleanPaying = payingAccount.trim().toUpperCase();
    const cleanBankRef = bankReference.trim().toUpperCase();
    const cleanDestBankId = destinationBankId.trim();
    const cleanDestAccount = destinationAccountNumber.trim();
    const cleanSourceEvidence = sourceEvidenceReference.trim().toUpperCase();

    if (!isValidPayingAccountAlias(cleanPaying)) {
      setError(
        'Tài khoản chi (payingAccount) chỉ nhập tên định danh/alias như UNINET-MB, không ghi số tài khoản ngân hàng.'
      );
      return;
    }
    if (!cleanBankRef) {
      setError('Vui lòng nhập mã tham chiếu giao dịch chuyển tiền đi thực tế.');
      return;
    }
    if (!cleanDestBankId || !cleanDestAccount) {
      setError('Vui lòng nhập mã ngân hàng nhận (BIN/Bank ID) và số tài khoản nhận đã đối chiếu.');
      return;
    }
    const parsedTransferred = parseVndInteger(transferredAmount);
    if (parsedTransferred === null) {
      setError('Số tiền đã chuyển phải là số nguyên VND hợp lệ.');
      return;
    }
    if (expectedAmountInt !== null && parsedTransferred !== expectedAmountInt) {
      setError(
        `Số tiền chuyển khoản thực tế (${money(parsedTransferred)}) không khớp với số tiền yêu cầu hoàn (${money(refund.amount)}).`
      );
      return;
    }

    if (needsManualVerification) {
      if (!isValidSourceEvidenceReference(cleanSourceEvidence)) {
        setError(
          'Vui lòng nhập mã tham chiếu sao kê nguồn (sourceEvidenceReference) đã đối chiếu độc lập (không chứa số tài khoản).'
        );
        return;
      }
      if (!dualVerifiedAck) {
        setError(
          'Cần xác nhận đã có hai nhân viên độc lập đối chiếu sao kê nguồn và sao kê đi.'
        );
        return;
      }
    } else if (sourceData.paymentSource) {
      if (
        sourceData.paymentSource.bankId &&
        cleanDestBankId !== sourceData.paymentSource.bankId.trim()
      ) {
        setError('Mã ngân hàng nhận không khớp với ngân hàng nguồn từ cổng thanh toán.');
        return;
      }
      if (
        sourceData.paymentSource.accountNumber &&
        cleanDestAccount !== sourceData.paymentSource.accountNumber.trim()
      ) {
        setError('Số tài khoản nhận không khớp với tài khoản nguồn từ cổng thanh toán.');
        return;
      }
    }

    inFlightRef.current = true;
    setBusy(true);
    try {
      await financeService.confirmRefund(refund.id, {
        payingAccount: cleanPaying,
        bankReference: cleanBankRef,
        destinationBankId: cleanDestBankId,
        destinationAccountNumber: cleanDestAccount,
        transferredAmount: parsedTransferred,
        ...(needsManualVerification && cleanSourceEvidence
          ? { sourceEvidenceReference: cleanSourceEvidence }
          : {}),
      });
      clearSensitiveState();
      onDone();
    } catch (e) {
      setError(getFinanceErrorMessage(e));
    } finally {
      inFlightRef.current = false;
      setBusy(false);
    }
  };

  return (
    <ManagementDialog title="Xác nhận hoàn tiền thủ công" onClose={handleClose}>
      <div className="space-y-4">
        {/* Thông tin yêu cầu */}
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-slate-500">Số tiền cần hoàn:</span>
            <span className="text-base font-bold text-slate-900">{money(refund.amount)}</span>
          </div>
          <p className="text-xs text-slate-600">
            <span className="text-slate-500">Lý do: </span>
            {refund.reason || '—'}
          </p>
        </div>

        {/* Cảnh báo quy trình */}
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900 leading-relaxed">
          <strong>Lưu ý bắt buộc:</strong> Hệ thống <strong>không tự động chuyển tiền</strong>.
          Kế toán phải thực hiện chuyển tiền ngoài UniNet bằng ngân hàng, kiểm tra sao kê giao dịch đi,
          sau đó mới xác nhận kết quả tại đây. Không dùng tài khoản nhận tiền của UniNet hoặc số tài khoản
          do sinh viên/partner tự cung cấp.
        </div>

        {/* Bước 1: Lấy thông tin thanh toán nguồn */}
        <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-sm font-semibold text-slate-800">
                Bước 1: Đối chiếu tài khoản nguồn thanh toán
              </p>
              <p className="text-xs text-slate-500">
                Dữ liệu nguồn chỉ hiển thị tạm thời trong hộp thoại này và bị xóa ngay khi đóng.
              </p>
            </div>
            <button
              type="button"
              className={managementButton}
              disabled={sourceLoading || busy}
              onClick={() => void fetchPaymentSource()}
            >
              {sourceLoading ? (
                <>
                  <Loader2 size={15} className="animate-spin" />
                  Đang lấy…
                </>
              ) : sourceData ? (
                'Tải lại thông tin nguồn'
              ) : (
                'Lấy thông tin thanh toán'
              )}
            </button>
          </div>

          {sourceError && <ManagementError message={sourceError} />}

          {sourceData && isHardBlocked && (
            <div
              role="alert"
              className="rounded-xl border border-rose-300 bg-rose-50 p-3.5 text-xs text-rose-900 flex items-start gap-2.5"
            >
              <ShieldAlert size={18} className="shrink-0 mt-0.5 text-rose-600" />
              <div className="space-y-1">
                <p className="font-bold">
                  {isMismatch
                    ? 'Không thể xác nhận thủ công (PAYMENT_SOURCE_MISMATCH)'
                    : 'Chuyển xử lý ngoại lệ (PAYMENT_SOURCE_MULTIPLE)'}
                </p>
                <p>{getDiagnosticLabel(diagnosticCode)}</p>
                <p className="font-medium">
                  Giữ nguyên trạng thái Chờ hoàn tiền (Pending) để đối soát nguồn độc lập.
                </p>
              </div>
            </div>
          )}

          {sourceData && !isHardBlocked && needsManualVerification && (
            <div className="rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-950 flex items-start gap-2.5">
              <AlertTriangle size={18} className="shrink-0 mt-0.5 text-amber-600" />
              <div className="space-y-1">
                <p className="font-bold">Trạng thái: Chờ đối soát</p>
                <p>
                  {getDiagnosticLabel(diagnosticCode) ||
                    'Thông tin tài khoản nguồn từ cổng thanh toán bị thiếu hoặc cần xác minh thủ công.'}
                </p>
                <p>
                  Không tự chọn tài khoản. Hai nhân viên độc lập phải đối chiếu sao kê ngân hàng gốc và
                  sao kê giao dịch đi (người duyệt khác người xác nhận), sau đó cung cấp mã tham chiếu sao kê nguồn.
                </p>
              </div>
            </div>
          )}

          {sourceData && !isHardBlocked && sourceData.paymentSource && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3.5 text-xs text-slate-800 space-y-1.5">
              <div className="flex items-center gap-1.5 font-semibold text-emerald-800">
                <CheckCircle2 size={15} />
                <span>Thông tin nguồn từ giao dịch gốc (chỉ dùng để đối chiếu)</span>
              </div>
              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1.5 pt-1">
                <div>
                  <dt className="text-slate-500">Ngân hàng / Mã BIN</dt>
                  <dd className="font-semibold">
                    {sourceData.paymentSource.bankName || '—'} ({sourceData.paymentSource.bankId || '—'})
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Số tài khoản nguồn</dt>
                  <dd className="font-mono font-semibold">
                    {sourceData.paymentSource.accountNumber || '—'}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Chủ tài khoản nguồn</dt>
                  <dd className="font-semibold">
                    {sourceData.paymentSource.accountName || '—'}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Số tiền gốc / Mã tham chiếu</dt>
                  <dd className="font-medium">
                    {sourceData.paymentSource.amount ? money(sourceData.paymentSource.amount) : '—'}
                    {sourceData.paymentSource.reference ? ` · ${sourceData.paymentSource.reference}` : ''}
                  </dd>
                </div>
              </dl>
            </div>
          )}
        </div>

        {/* Bước 2: Form xác nhận sao kê đi */}
        {sourceData && !isHardBlocked && (
          <form onSubmit={(event) => void handleConfirm(event)} className="space-y-3.5">
            {error && <ManagementError message={error} />}

            <p className="text-sm font-semibold text-slate-800">
              Bước 2: Nhập thông tin xác nhận giao dịch chuyển tiền đi
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block space-y-1 text-xs">
                <span className="font-medium text-slate-700">
                  Tên định danh tài khoản chi (Alias) *
                </span>
                <input
                  className={managementInput}
                  required
                  maxLength={64}
                  value={payingAccount}
                  disabled={busy}
                  autoComplete="off"
                  placeholder="VD: UNINET-MB"
                  onChange={(e) => setPayingAccount(e.target.value)}
                />
                <span className="text-[11px] text-slate-500">
                  Không ghi số tài khoản ngân hàng vào trường này.
                </span>
              </label>

              <label className="block space-y-1 text-xs">
                <span className="font-medium text-slate-700">
                  Mã tham chiếu giao dịch đi (FT / Trace) *
                </span>
                <input
                  className={managementInput}
                  required
                  maxLength={150}
                  value={bankReference}
                  disabled={busy}
                  autoComplete="off"
                  placeholder="VD: FT2612200001"
                  onChange={(e) => setBankReference(e.target.value)}
                />
              </label>

              <label className="block space-y-1 text-xs">
                <span className="font-medium text-slate-700">
                  Mã ngân hàng nhận (Bank ID / BIN) *
                </span>
                <input
                  className={managementInput}
                  required
                  maxLength={32}
                  value={destinationBankId}
                  disabled={busy}
                  autoComplete="off"
                  placeholder="VD: 970422"
                  onChange={(e) => setDestinationBankId(e.target.value)}
                />
              </label>

              <label className="block space-y-1 text-xs">
                <span className="font-medium text-slate-700">
                  Số tài khoản nhận (đã đối chiếu nguồn) *
                </span>
                <input
                  className={managementInput}
                  required
                  maxLength={64}
                  value={destinationAccountNumber}
                  disabled={busy}
                  autoComplete="off"
                  placeholder="Nhập đúng số tài khoản nguồn"
                  onChange={(e) => setDestinationAccountNumber(e.target.value)}
                />
              </label>

              <label className="block space-y-1 text-xs sm:col-span-2">
                <span className="font-medium text-slate-700">
                  Số tiền đã chuyển thực tế (VND nguyên) *
                </span>
                <input
                  className={managementInput}
                  type="text"
                  inputMode="numeric"
                  required
                  pattern="\d+"
                  value={transferredAmount}
                  disabled={busy}
                  autoComplete="off"
                  placeholder={expectedAmountInt ? String(expectedAmountInt) : 'VD: 200000'}
                  onChange={(e) => setTransferredAmount(e.target.value.replace(/[^\d]/g, ''))}
                />
              </label>
            </div>

            {needsManualVerification && (
              <div className="space-y-3 rounded-xl border border-amber-200 bg-amber-50/60 p-3.5">
                <label className="block space-y-1 text-xs">
                  <span className="font-medium text-amber-950">
                    Mã tham chiếu sao kê nguồn (sourceEvidenceReference) *
                  </span>
                  <input
                    className={managementInput}
                    required
                    maxLength={150}
                    value={sourceEvidenceReference}
                    disabled={busy}
                    autoComplete="off"
                    placeholder="VD: STMT-IN-20261220-01 (không chứa số tài khoản)"
                    onChange={(e) => setSourceEvidenceReference(e.target.value)}
                  />
                </label>

                <label className="flex items-start gap-2 text-xs text-amber-950 cursor-pointer">
                  <input
                    type="checkbox"
                    className="mt-0.5 rounded border-amber-400"
                    checked={dualVerifiedAck}
                    disabled={busy}
                    onChange={(e) => setDualVerifiedAck(e.target.checked)}
                  />
                  <span>
                    Tôi xác nhận đã có hai nhân viên độc lập đối chiếu sao kê ngân hàng gốc và
                    sao kê giao dịch đi (người duyệt khác người xác nhận), và tài khoản nhận là
                    đúng tài khoản nguồn.
                  </span>
                </label>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                className={managementButton}
                disabled={busy}
                onClick={handleClose}
              >
                Đóng
              </button>
              <button
                type="submit"
                className={managementButton + ' !bg-blue-600 !text-white hover:!bg-blue-700'}
                disabled={busy}
              >
                {busy ? 'Đang xác nhận…' : 'Xác nhận đã hoàn tiền'}
              </button>
            </div>
          </form>
        )}

        {(!sourceData || isHardBlocked) && (
          <div className="flex justify-end pt-2 border-t border-slate-100">
            <button
              type="button"
              className={managementButton}
              disabled={busy}
              onClick={handleClose}
            >
              Đóng
            </button>
          </div>
        )}
      </div>
    </ManagementDialog>
  );
}

function RecipientSelect({
  disabled,
  value,
  onChange,
}: {
  disabled: boolean;
  value: string;
  onChange: (value: string) => void;
}) {
  const [search, setSearch] = useState('');
  const debounced = useDebouncedSearch(search);
  const load = useCallback(
    (signal: AbortSignal) => financeService.recipients(debounced, signal),
    [debounced]
  );
  const resource = useAdminResource(load);

  return (
    <div className="space-y-2 text-sm">
      <label className="block space-y-1">
        <span className="font-medium text-slate-700">Tìm tài khoản nhận thu nhập (Assessor)</span>
        <input
          className={managementInput}
          placeholder="Email hoặc tên, ít nhất 3 ký tự"
          value={search}
          disabled={disabled}
          maxLength={255}
          onChange={(e) => {
            setSearch(e.target.value);
            onChange('');
          }}
        />
      </label>
      {resource.error && <ManagementError message={resource.error} />}
      <label className="block space-y-1">
        <span className="font-medium text-slate-700">Tài khoản được ghi có</span>
        <select
          className={managementInput}
          value={value}
          required
          disabled={disabled || resource.loading}
          onChange={(e) => onChange(e.target.value)}
        >
          <option value="">-- Chọn tài khoản Assessor --</option>
          {resource.data?.map((r) => (
            <option key={r.accountId} value={r.accountId}>
              {r.fullName} ({r.email})
            </option>
          ))}
        </select>
      </label>
      {debounced.length >= 3 && !resource.loading && resource.data?.length === 0 && (
        <p className="text-xs text-slate-500">Không tìm thấy tài khoản Assessor phù hợp.</p>
      )}
    </div>
  );
}
