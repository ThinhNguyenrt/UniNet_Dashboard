import { moneyText as money, refundableVnd } from '../../utils/finance-money';
import { useCallback, useState } from 'react';
import { ArrowDownToLine, Plus, RefreshCw, Wallet } from 'lucide-react';
import { financeService, type FinanceSummary, type Payment, type Refund, type Withdrawal, type LedgerEntry } from '../../services/finance.service';
import { useAdminManagement } from '../../context/admin-management-context';
import { useAuth } from '../../context/AuthContext';
import { useAdminResource } from '../../hooks/useAdminResource';
import { getApiErrorMessage } from '../../services/api';
import { ManagementAccess, ManagementDialog, ManagementError, ManagementPagination, ManagementSkeleton } from '../../components/management/ManagementUI';
import { managementButton } from '../../utils/management';
import { FinanceActionDialog, type FinanceAction } from '../../components/management/FinanceActionDialog';


const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const formatLedgerSourceReference = (value?: string | null) => {
  if (!value) return '—';
  if (value.startsWith('WITHDRAWAL:')) return 'Lệnh chi rút tiền';
  if (uuidPattern.test(value.trim())) return 'Chứng từ hệ thống';
  return value;
};
const date = (value: string | null) => value ? new Date(value).toLocaleString('vi-VN') : '—';
const withdrawalStates = ['Chờ duyệt', 'Đã duyệt', 'Đã lập lệnh chi', 'Đã chuyển tiền', 'Từ chối', 'Đã hủy'];
const paymentStates = ['Đang xử lý', 'Thành công', 'Thất bại'];
const approvalStates = ['Theo quy trình cũ/tự động', 'Chờ người khác duyệt', 'Đã duyệt', 'Từ chối'];
type Tab = 'payments' | 'withdrawals' | 'refunds' | 'ledger';
type Row = Payment | Withdrawal | Refund | LedgerEntry;

export function FinancePage() {
  const access = useAdminManagement();
  if (access.loading) return <ManagementSkeleton />;
  return <ManagementAccess permission="finance.view"><FinanceContent /></ManagementAccess>;
}
function FinanceContent() {
  const access = useAdminManagement(); const { currentUser } = useAuth();
  const [tab, setTab] = useState<Tab>('withdrawals'), [page, setPage] = useState(1), [revision, setRevision] = useState(0);
  const [action, setAction] = useState<FinanceAction | null>(null), [detail, setDetail] = useState<Withdrawal | null>(null), [error, setError] = useState(''), [exporting, setExporting] = useState(false), [notice, setNotice] = useState('');
  const loadSummary = useCallback((signal: AbortSignal) => financeService.summary(signal), []);
  const summary = useAdminResource(loadSummary, revision);
  const load = useCallback(async (signal: AbortSignal) => ({ tab, page, result: await financeService.list<Row>(tab, page, signal) }), [tab, page]);
  const resource = useAdminResource(load, revision);
  const list = resource.data?.tab === tab && resource.data.page === page ? resource.data.result : null;
  const done = () => { setAction(null); setNotice('Đã ghi nhận thao tác.'); setRevision(v => v + 1); };
  const report = async () => { setExporting(true); setError(''); try { await financeService.report(); } catch (e) { setError(getApiErrorMessage(e)); } finally { setExporting(false); } };
  const cards: [string, keyof FinanceSummary][] = [['Thanh toán đã thu', 'paymentsReceived'], ['Hoàn tiền đã trả', 'refundsPaid'], ['Rút tiền đã trả', 'withdrawalsPaid'], ['Thu nhập đã ghi nhận', 'walletIncome'], ['Rút tiền đang giữ', 'pendingWithdrawals']];
  return <div className="space-y-6" data-testid="finance-page">
    <div className="flex flex-wrap items-start justify-between gap-4"><div><p className="mb-1 text-xs font-semibold uppercase tracking-wider text-blue-600">Quản trị tài chính</p><h1 className="text-2xl font-bold text-slate-900">Giao dịch & dòng tiền</h1><p className="mt-2 text-sm text-slate-500">Quản lý thanh toán, hoàn tiền và ví thu nhập.</p></div><div className="flex flex-wrap gap-2"><button className={managementButton} aria-label="Tải lại tài chính" onClick={() => setRevision(v => v + 1)}><RefreshCw size={16} /></button>{access.has('finance.report.export') && <button className={managementButton} disabled={exporting} onClick={() => void report()}><ArrowDownToLine size={16} />Xuất báo cáo</button>}{access.has('finance.wallet.credit') && <button className={managementButton} onClick={() => setAction({ kind: 'credit' })}><Plus size={16} />Ghi nhận thu nhập</button>}</div></div>
    {error && <ManagementError message={error} />}{notice && <p role="status" className="text-sm text-emerald-700">{notice}</p>}
    {summary.error ? <ManagementError message={summary.error} retry={summary.reload} /> : <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 2xl:grid-cols-5">{cards.map(([label, key]) => <div key={key} className="rounded-2xl border border-slate-200 bg-white p-4"><p className="text-xs text-slate-500">{label}</p><p className="mt-3 overflow-x-auto whitespace-nowrap text-xl font-bold text-slate-900">{summary.data ? money(summary.data[key]) : '—'}</p></div>)}</div>}
    <p className="rounded-xl bg-blue-50 px-4 py-3 text-sm text-blue-900"><Wallet className="mr-2 inline" size={17} />Kế toán chuyển khoản qua ngân hàng rồi xác nhận kết quả tại đây. Lập lệnh chi chưa đồng nghĩa đã chuyển tiền.</p>
    <div role="tablist" aria-label="Nghiệp vụ tài chính" className="flex flex-wrap gap-2">{([['withdrawals', 'Yêu cầu rút tiền'], ['refunds', 'Hoàn tiền'], ['payments', 'Thanh toán'], ['ledger', 'Sổ ví thu nhập']] as [Tab, string][]).map(([value, label]) => <button key={value} role="tab" aria-selected={tab === value} className={managementButton + (tab === value ? ' !bg-blue-600 !text-white' : '')} onClick={() => { setTab(value); setPage(1); }}>{label}{value === 'refunds' && !!summary.data?.refundsAwaitingReview && ` (${summary.data.refundsAwaitingReview})`}</button>)}</div>
    {resource.loading || !list && !resource.error ? <ManagementSkeleton /> : resource.error ? <ManagementError message={resource.error} retry={resource.reload} /> : <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white"><table className="w-full min-w-[760px] text-left text-sm"><thead className="bg-slate-50 text-xs text-slate-500"><tr><th className="p-4">Giao dịch / tài khoản</th><th className="p-4">Số tiền</th><th className="p-4">Trạng thái / nội dung</th><th className="p-4">Thao tác</th></tr></thead><tbody className="divide-y divide-slate-100">{list?.items.map(item => {
      if (tab === 'withdrawals') { const w = item as Withdrawal; return <tr key={w.id}><td className="p-4"><button className="font-medium text-blue-700 underline" onClick={() => setDetail(w)}>{w.bankAccountHolder}</button><p className="mt-1 text-xs text-slate-500">{w.bankName} · {w.bankAccountNumber}</p><p className="mt-1 text-xs text-slate-400">{date(w.createdAt)}</p></td><td className="whitespace-nowrap p-4 font-semibold">{money(w.amount)}</td><td className="p-4">{withdrawalStates[w.state]}<p className="mt-1 max-w-xs text-xs text-slate-500">{w.rejectionReason || w.reviewReason}</p>{w.bankReference && <p className="text-xs text-slate-500">Mã: {w.bankReference}</p>}</td><td className="p-4"><div className="flex flex-wrap gap-2">{w.state === 0 && access.has('finance.withdrawal.review') && <button className={managementButton} onClick={() => setAction({ kind: 'withdrawal-review', row: w, approve: true })}>Duyệt</button>}{[0, 1].includes(w.state) && access.has('finance.withdrawal.review') && <button className={managementButton} onClick={() => setAction({ kind: 'withdrawal-review', row: w, approve: false })}>Từ chối</button>}{w.state === 1 && access.has('finance.payout.create') && <button className={managementButton} onClick={() => setAction({ kind: 'order', row: w })}>Lập lệnh chi</button>}{w.state === 2 && access.has('finance.payout.confirm') && <button className={managementButton} onClick={() => setAction({ kind: 'withdrawal-confirm', row: w })}>Xác nhận đã chuyển</button>}</div></td></tr>; }
      if (tab === 'payments') { const p = item as Payment; return <tr key={p.id}><td className="p-4"><p className="font-medium">{p.fullName || p.email}</p><p className="text-xs text-slate-500">{p.email}</p><p className="mt-1 text-xs text-slate-400">{p.packageName} · {date(p.createdAt)}</p></td><td className="p-4"><p className="font-semibold">{money(p.amount)}</p><p className="mt-1 text-xs text-slate-500">Đã giữ hoàn: {money(p.reservedRefund)}</p></td><td className="p-4">{paymentStates[p.status]}<p className="text-xs text-slate-500">{p.paymentRef || p.paymentMethod}</p></td><td className="p-4">{p.status === 1 && BigInt(refundableVnd(p.amount, p.reservedRefund)) > 0n && access.has('finance.refund.create') && <button className={managementButton} onClick={() => setAction({ kind: 'refund-create', row: p })}>Tạo hoàn tiền</button>}</td></tr>; }
      if (tab === 'refunds') { const r = item as Refund; const self = currentUser?.profile?.id === r.requestedByUserId; return <tr key={r.id}><td className="p-4"><p className="max-w-64 break-words text-sm font-medium text-slate-700">{r.reason || 'Yêu cầu hoàn tiền'}</p></td><td className="p-4 font-semibold">{money(r.amount)}</td><td className="p-4"><p>{approvalStates[r.approval]}</p><p className="mt-1 text-xs text-slate-500">{paymentStates[r.status]}{r.refundRef && ' · ' + r.refundRef}</p></td><td className="p-4"><div className="flex flex-wrap gap-2">{r.approval === 1 && access.has('finance.refund.review') && (self ? <span className="text-xs text-slate-500">Cần nhân viên khác duyệt</span> : <><button className={managementButton} onClick={() => setAction({ kind: 'refund-review', row: r, approve: true })}>Duyệt</button><button className={managementButton} onClick={() => setAction({ kind: 'refund-review', row: r, approve: false })}>Từ chối</button></>)}{[0, 2].includes(r.approval) && r.status === 0 && access.has('finance.payout.confirm') && <button className={managementButton} onClick={() => setAction({ kind: 'refund-confirm', row: r })}>Xác nhận đã hoàn</button>}</div></td></tr>; }
      const e = item as LedgerEntry; return <tr key={e.id}><td className="p-4"><p className="font-medium text-slate-800">Ví thu nhập</p><p className="mt-1 text-xs text-slate-400">{date(e.createdAt)}</p></td><td className={'p-4 font-semibold ' + (BigInt(e.amount) > 0n ? 'text-emerald-700' : 'text-slate-700')}>{BigInt(e.amount) > 0n && '+'}{money(e.amount)}</td><td className="p-4"><p>{e.reason}</p><p className="text-xs text-slate-500">{formatLedgerSourceReference(e.sourceReference)}</p></td><td className="p-4 text-xs text-slate-400">Đã ghi sổ</td></tr>;
    })}{list?.items.length === 0 && <tr><td colSpan={4} className="p-10 text-center text-slate-500">Chưa có giao dịch.</td></tr>}</tbody></table></div>}
    {list && <ManagementPagination page={page} pageSize={30} total={list.total} onPage={setPage} disabled={resource.loading} />}
    {action && <FinanceActionDialog action={action} onClose={() => setAction(null)} onDone={done} />}
    {detail && <ManagementDialog title="Chi tiết lệnh rút tiền" onClose={() => setDetail(null)}><dl className="space-y-3 text-sm">{[['Số tiền', money(detail.amount)], ['Ngân hàng', detail.bankName], ['Số tài khoản', detail.bankAccountNumber], ['Người nhận', detail.bankAccountHolder], ['Trạng thái', withdrawalStates[detail.state]], ['Duyệt lúc', date(detail.reviewedAt)], ['Lập lệnh lúc', date(detail.orderedAt)], ['Xác nhận lúc', date(detail.confirmedAt)], ['Tài khoản chi', detail.payingAccount], ['Mã ngân hàng', detail.bankReference]].map(([label, value]) => <div key={label}><dt className="text-slate-500">{label}</dt><dd className="break-words font-medium">{value || '—'}</dd></div>)}</dl></ManagementDialog>}
  </div>;
}
