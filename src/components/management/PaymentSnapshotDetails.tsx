import {
  FinanceTransactionType,
  type Payment,
} from '../../services/finance.service';
import {
  calculateUninetSnapshotAmount,
  moneyText,
} from '../../utils/finance-money';

function isProjectVerificationPayment(
  payment: Pick<Payment, 'type'>
): boolean {
  return payment.type === FinanceTransactionType.ProjectVerification;
}

function getPaymentSnapshotDisplay(
  payment: Pick<
    Payment,
    'type' | 'amount' | 'appliedCommissionRate' | 'verificationAssessorAmount'
  >
): {
  show: boolean;
  rateLabel: string | null;
  assessorLabel: string;
  uninetLabel: string | null;
} {
  if (!isProjectVerificationPayment(payment)) {
    return {
      show: false,
      rateLabel: null,
      assessorLabel: '',
      uninetLabel: null,
    };
  }

  const hasRate =
    typeof payment.appliedCommissionRate === 'number' &&
    Number.isFinite(payment.appliedCommissionRate);
  const hasAmount =
    payment.verificationAssessorAmount !== undefined &&
    payment.verificationAssessorAmount !== null &&
    String(payment.verificationAssessorAmount).trim() !== '';

  let rateLabel: string;
  if (hasRate) {
    const assessorRate = payment.appliedCommissionRate as number;
    const uninetRate = 100 - assessorRate;
    rateLabel = `${assessorRate}% / ${uninetRate}%`;
  } else if (hasAmount) {
    rateLabel = 'Không có dữ liệu lịch sử';
  } else {
    rateLabel = 'Chưa có dữ liệu lịch sử';
  }

  const assessorLabel = hasAmount
    ? moneyText(payment.verificationAssessorAmount as string)
    : 'Chưa chốt số tiền';

  const uninetRaw = hasAmount
    ? calculateUninetSnapshotAmount(
        payment.amount,
        payment.verificationAssessorAmount
      )
    : null;
  const uninetLabel = uninetRaw !== null ? moneyText(uninetRaw) : null;

  return {
    show: true,
    rateLabel,
    assessorLabel,
    uninetLabel,
  };
}

export function PaymentSnapshotInline({ payment }: { payment: Payment }) {
  const snapshot = getPaymentSnapshotDisplay(payment);
  if (!snapshot.show) return null;

  return (
    <div className="mt-1 space-y-0.5 text-[11px] text-slate-500">
      <p>
        Tỷ lệ áp dụng:{' '}
        <span className="font-medium text-slate-700">{snapshot.rateLabel}</span>
      </p>
      <p>
        Hoa hồng dự kiến:{' '}
        <span className="font-medium text-slate-700">
          {snapshot.assessorLabel}
        </span>
      </p>
      {snapshot.uninetLabel !== null && (
        <p>
          Phần UniNet dự kiến:{' '}
          <span className="font-medium text-slate-700">
            {snapshot.uninetLabel}
          </span>
        </p>
      )}
    </div>
  );
}

export function PaymentSnapshotSection({ payment }: { payment: Payment }) {
  const snapshot = getPaymentSnapshotDisplay(payment);
  if (!snapshot.show) return null;

  return (
    <div className="rounded-xl border border-sky-200 bg-sky-50/60 p-4 space-y-2 text-xs sm:text-sm">
      <p className="font-semibold text-sky-900">
        Thông tin hoa hồng thẩm định (tại thời điểm giao dịch)
      </p>
      <div className="flex items-center justify-between gap-4">
        <span className="text-slate-600">Tỷ lệ áp dụng (Assessor / UniNet):</span>
        <span className="font-semibold text-slate-900 text-right">
          {snapshot.rateLabel}
        </span>
      </div>
      <div className="flex items-center justify-between gap-4">
        <span className="text-slate-600">Hoa hồng dự kiến theo giao dịch:</span>
        <span className="font-semibold text-emerald-700 text-right">
          {snapshot.assessorLabel}
        </span>
      </div>
      {snapshot.uninetLabel !== null && (
        <div className="flex items-center justify-between gap-4">
          <span className="text-slate-600">Phần UniNet dự kiến:</span>
          <span className="font-semibold text-slate-900 text-right">
            {snapshot.uninetLabel}
          </span>
        </div>
      )}
      <p className="pt-1 text-[11px] text-slate-500">
        Lưu ý: Đây là số tiền dự kiến theo giao dịch; hoa hồng chỉ được ghi nhận vào ví và doanh thu nền tảng khi báo cáo thẩm định hoàn tất hợp lệ.
      </p>
    </div>
  );
}
