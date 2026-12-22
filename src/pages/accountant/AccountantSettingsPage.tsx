import { useCallback, useEffect, useState } from 'react';
import {
  Percent,
  RotateCcw,
  Save,
  Info,
  User,
  Layers,
  Calculator,
  CheckCircle2,
  AlertCircle,
  Lock,
} from 'lucide-react';
import { financeService } from '../../services/finance.service';
import { useAdminManagement } from '../../context/admin-management-context';
import {
  ManagementAccess,
  ManagementError,
  ManagementSkeleton,
} from '../../components/management/ManagementUI';
import { getVerificationCommissionErrorMessage } from '../../utils/finance-errors';
import {
  calculateCommissionPreview,
  moneyText,
  parseCommissionRateInput,
} from '../../utils/finance-money';

const PREVIEW_BASE_FEE = 100000n;
const DEFAULT_ASSESSOR_RATE = 80;
const DEFAULT_UNINET_RATE = 20;

export function AccountantSettingsPage() {
  const access = useAdminManagement();
  if (access.loading) return <ManagementSkeleton />;
  return (
    <ManagementAccess permission="finance.view">
      <AccountantSettingsContent />
    </ManagementAccess>
  );
}

function AccountantSettingsContent() {
  const access = useAdminManagement();
  const canUpdate = access.has('finance.wallet.credit');

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [saveError, setSaveError] = useState('');
  const [validationError, setValidationError] = useState('');
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');

  const [savedRates, setSavedRates] = useState<{
    assessorRate: number;
    uninetRate: number;
  } | null>(null);
  const [assessorInput, setAssessorInput] = useState('');
  const [uninetInput, setUninetInput] = useState('');

  const [reloadKey, setReloadKey] = useState(0);

  const retryLoad = useCallback(() => {
    setLoading(true);
    setLoadError('');
    setReloadKey((k) => k + 1);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    financeService
      .getVerificationCommission(controller.signal)
      .then((data) => {
        if (controller.signal.aborted) return;
        setSavedRates({
          assessorRate: data.assessorRate,
          uninetRate: data.uninetRate,
        });
        setAssessorInput(String(data.assessorRate));
        setUninetInput(String(data.uninetRate));
        setValidationError('');
        setSaveError('');
        setLoadError('');
        setLoading(false);
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        setLoadError(getVerificationCommissionErrorMessage(err, 'load'));
        setLoading(false);
      });
    return () => controller.abort();
  }, [reloadKey]);

  const parsedAssessor = parseCommissionRateInput(assessorInput);
  const parsedUninet = parseCommissionRateInput(uninetInput);
  const isRatePairValid =
    parsedAssessor !== null &&
    parsedUninet !== null &&
    parsedAssessor + parsedUninet === 100;

  const handleAssessorChange = (raw: string) => {
    setAssessorInput(raw);
    setNotice('');
    setSaveError('');

    const parsed = parseCommissionRateInput(raw);
    if (parsed === null) {
      setValidationError('Tỷ lệ hoa hồng phải là số nguyên từ 0 đến 100.');
      return;
    }

    setUninetInput(String(100 - parsed));
    setValidationError('');
  };

  const handleUninetChange = (raw: string) => {
    setUninetInput(raw);
    setNotice('');
    setSaveError('');

    const parsed = parseCommissionRateInput(raw);
    if (parsed === null) {
      setValidationError('Tỷ lệ hoa hồng phải là số nguyên từ 0 đến 100.');
      return;
    }

    setAssessorInput(String(100 - parsed));
    setValidationError('');
  };

  const handleResetToDefaultForm = () => {
    if (!canUpdate || saving) return;
    setAssessorInput(String(DEFAULT_ASSESSOR_RATE));
    setUninetInput(String(DEFAULT_UNINET_RATE));
    setValidationError('');
    setSaveError('');
    setNotice(
      'Đã điền tỷ lệ mặc định 80% / 20% vào biểu mẫu. Vui lòng nhấn "Lưu thay đổi" để áp dụng.'
    );
  };

  const handleSave = async () => {
    if (!canUpdate || saving) return;

    const rate = parseCommissionRateInput(assessorInput);
    const uninetCheck = parseCommissionRateInput(uninetInput);
    if (rate === null || uninetCheck === null || rate + uninetCheck !== 100) {
      setValidationError('Tỷ lệ hoa hồng phải là số nguyên từ 0 đến 100 và tổng bằng 100%.');
      return;
    }

    setSaving(true);
    setSaveError('');
    setValidationError('');
    setNotice('');
    try {
      const updated = await financeService.setVerificationCommission(rate);
      setSavedRates({
        assessorRate: updated.assessorRate,
        uninetRate: updated.uninetRate,
      });
      setAssessorInput(String(updated.assessorRate));
      setUninetInput(String(updated.uninetRate));
      setNotice(
        `Đã lưu tỷ lệ hoa hồng mới: Assessor ${updated.assessorRate}% / UniNet ${updated.uninetRate}%.`
      );
    } catch (err) {
      setSaveError(getVerificationCommissionErrorMessage(err, 'save'));
    } finally {
      setSaving(false);
    }
  };

  const hasUnsavedChanges =
    savedRates !== null &&
    isRatePairValid &&
    (parsedAssessor !== savedRates.assessorRate ||
      parsedUninet !== savedRates.uninetRate);

  const preview =
    isRatePairValid && parsedAssessor !== null
      ? calculateCommissionPreview(PREVIEW_BASE_FEE, parsedAssessor)
      : null;

  return (
    <div className="space-y-6" data-testid="financial-settings-page">
      <div>
        <div className="flex items-center gap-1.5 text-xs text-slate-400 mb-1">
          <span>Tài chính</span>
          <span>&gt;</span>
          <span className="text-slate-600 font-medium">Cài đặt tài chính</span>
        </div>
        <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
          Cài đặt tài chính
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Thiết lập tỷ lệ hoa hồng cho dịch vụ thẩm định được lưu trực tiếp trên hệ thống.
        </p>
      </div>

      {loading ? (
        <ManagementSkeleton />
      ) : loadError ? (
        <ManagementError
          message={loadError}
          retry={retryLoad}
        />
      ) : (
        <>
          {!canUpdate && (
            <div
              role="note"
              className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-700"
            >
              <Lock size={16} className="text-slate-500 shrink-0" />
              <span>
                Bạn đang ở chế độ chỉ xem. Cần quyền cập nhật tài chính để thay đổi tỷ lệ hoa hồng.
              </span>
            </div>
          )}

          {notice && (
            <div
              role="status"
              className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800"
            >
              <CheckCircle2 size={18} className="text-emerald-600 shrink-0" />
              <span>{notice}</span>
            </div>
          )}

          {saveError && <ManagementError message={saveError} />}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-7 rounded-2xl border border-slate-200/90 bg-white p-6 shadow-xs">
              <div className="flex items-start justify-between gap-4 mb-6">
                <div className="flex items-start gap-4">
                  <div className="size-11 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0 font-bold">
                    <Percent size={20} />
                  </div>
                  <div>
                    <h2 className="text-base font-bold text-slate-900">
                      Tỷ lệ hoa hồng thẩm định
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Thiết lập tỷ lệ chia doanh thu giữa UniNet và Assessor khi thẩm định hồ sơ/dự án.
                    </p>
                  </div>
                </div>

                {savedRates !== null && (
                  <span className="shrink-0 rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-700">
                    Đang áp dụng: {savedRates.assessorRate}% / {savedRates.uninetRate}%
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-4">
                <div>
                  <label
                    htmlFor="commission-assessor-rate"
                    className="block text-xs font-semibold text-slate-700 mb-1.5"
                  >
                    Assessor nhận <span className="text-red-500">*</span>
                  </label>
                  <div className="relative flex items-center">
                    <input
                      id="commission-assessor-rate"
                      type="text"
                      inputMode="numeric"
                      value={assessorInput}
                      disabled={!canUpdate || saving}
                      onChange={(e) => handleAssessorChange(e.target.value)}
                      placeholder="0–100"
                      className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:bg-slate-50 disabled:text-slate-500 pr-10"
                    />
                    <span className="absolute right-3.5 text-sm font-medium text-slate-400">
                      %
                    </span>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="commission-uninet-rate"
                    className="block text-xs font-semibold text-slate-700 mb-1.5"
                  >
                    UniNet (hoa hồng nền tảng) <span className="text-red-500">*</span>
                  </label>
                  <div className="relative flex items-center">
                    <input
                      id="commission-uninet-rate"
                      type="text"
                      inputMode="numeric"
                      value={uninetInput}
                      disabled={!canUpdate || saving}
                      onChange={(e) => handleUninetChange(e.target.value)}
                      placeholder="0–100"
                      className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:bg-slate-50 disabled:text-slate-500 pr-10"
                    />
                    <span className="absolute right-3.5 text-sm font-medium text-slate-400">
                      %
                    </span>
                  </div>
                </div>
              </div>

              {validationError && (
                <div
                  role="alert"
                  className="mb-4 flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700"
                >
                  <AlertCircle size={15} className="shrink-0" />
                  <span>{validationError}</span>
                </div>
              )}

              <div className="space-y-2.5">
                <div className="rounded-xl bg-blue-50/80 border border-blue-100 p-3 flex items-center gap-2 text-xs font-medium text-blue-700">
                  <Info size={16} className="text-blue-500 shrink-0" />
                  <span>Tổng tỷ lệ phải bằng 100% (mỗi tỷ lệ là số nguyên từ 0 đến 100).</span>
                </div>

                <div className="rounded-xl bg-amber-50/80 border border-amber-200/80 p-3 flex items-start gap-2 text-xs font-medium text-amber-900">
                  <Info size={16} className="text-amber-600 shrink-0 mt-0.5" />
                  <span>
                    Tỷ lệ mới chỉ áp dụng cho các giao dịch thẩm định tạo mới sau khi cập nhật. Giao dịch đã tạo giữ nguyên tỷ lệ đã ghi nhận.
                  </span>
                </div>
              </div>
            </div>

            <div className="lg:col-span-5 rounded-2xl border border-blue-100 bg-blue-50/50 p-6 shadow-xs">
              <div className="flex items-start gap-3.5 mb-5">
                <div className="size-10 rounded-xl bg-blue-100 text-blue-600 flex items-center justify-center shrink-0">
                  <Calculator size={19} />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    Ví dụ minh họa phân chia doanh thu
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Giả sử phí thẩm định là 100.000 ₫ (làm tròn VND theo quy tắc hệ thống, UniNet nhận phần còn lại):
                  </p>
                </div>
              </div>

              <div className="space-y-3.5 text-xs sm:text-sm">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-slate-600 font-medium">
                    <User size={16} className="text-slate-400" />
                    <span>
                      Assessor nhận ({isRatePairValid ? `${parsedAssessor}%` : '—'})
                    </span>
                  </div>
                  <span className="font-bold text-emerald-600 text-sm">
                    {preview ? moneyText(preview.assessorAmount) : '—'}
                  </span>
                </div>

                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-slate-600 font-medium">
                    <Layers size={16} className="text-slate-400" />
                    <span>
                      UniNet ({isRatePairValid ? `${parsedUninet}%` : '—'})
                    </span>
                  </div>
                  <span className="font-bold text-slate-900 text-sm">
                    {preview ? moneyText(preview.uninetAmount) : '—'}
                  </span>
                </div>

                <div className="border-t border-slate-200/90 pt-3 flex items-center justify-between">
                  <span className="font-bold text-slate-900 text-sm">
                    Tổng phí thẩm định
                  </span>
                  <span className="font-extrabold text-slate-900 text-base">
                    {moneyText(PREVIEW_BASE_FEE.toString())}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {canUpdate && (
            <div className="flex flex-wrap justify-end items-center gap-3 pt-2">
              {hasUnsavedChanges && (
                <span className="text-xs font-medium text-amber-700 mr-auto">
                  Bạn có thay đổi chưa lưu.
                </span>
              )}

              <button
                type="button"
                onClick={handleResetToDefaultForm}
                disabled={saving}
                className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-slate-300 disabled:opacity-60 transition-colors shadow-xs"
              >
                <RotateCcw size={16} />
                <span>Khôi phục mặc định 80/20</span>
              </button>

              <button
                type="button"
                onClick={() => void handleSave()}
                disabled={saving || !isRatePairValid}
                className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-60 disabled:cursor-not-allowed shadow-sm transition-colors"
              >
                <Save size={16} />
                <span>{saving ? 'Đang lưu…' : 'Lưu thay đổi'}</span>
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
