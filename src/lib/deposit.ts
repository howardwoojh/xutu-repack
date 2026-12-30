import { DAY, POINTS, type ReturnRecord } from './rules'

export type DepositMode = 'credit_free' | 'paid'
export type DepositStatus = 'waived' | 'frozen' | 'refund_pending' | 'refunded' | 'exception'
export type AccountStatus = 'normal' | 'review'

/** 续途只有循环袋，M、L 两个尺码；押金按尺码收（模拟金额）。 */
export type BagSize = 'M' | 'L'
export const BAG_SIZES: { id: BagSize; name: string; hint: string }[] = [
  { id: 'M', name: 'M 号', hint: '中号袋' },
  { id: 'L', name: 'L 号', hint: '大号袋' },
]
export const BAG_DEPOSIT: Record<BagSize, number> = { M: 39, L: 49 }
export const GRACE_DAYS = 3

export interface CreditSnapshot {
  eligible: boolean
  totalReturns: number
  onTimeReturns: number
  overdueReturns: number
  onTimeRate: number
  unresolvedAppeals: number
  accountStatus: AccountStatus
  reasons: string[]
}

export function creditSnapshot(
  returns: ReturnRecord[],
  unresolvedAppeals: number,
  accountStatus: AccountStatus,
): CreditSnapshot {
  const totalReturns = returns.length
  const onTimeReturns = returns.filter((record) => record.onTime).length
  const overdueReturns = totalReturns - onTimeReturns
  const onTimeRate = totalReturns === 0 ? 0 : onTimeReturns / totalReturns
  const reasons: string[] = []

  if (accountStatus !== 'normal') reasons.push('账户正在人工核实')
  if (totalReturns < 3) reasons.push('完成至少 3 次归还后可申请')
  if (onTimeRate < 0.8) reasons.push('近期待按时归还率达到 80%')
  if (overdueReturns > 1) reasons.push('近期逾期记录超过 1 次')
  if (unresolvedAppeals > 0) reasons.push('仍有待处理的异常订单')

  return {
    eligible: reasons.length === 0,
    totalReturns,
    onTimeReturns,
    overdueReturns,
    onTimeRate,
    unresolvedAppeals,
    accountStatus,
    reasons,
  }
}

export type DeadlineStage = 'not_started' | 'active' | 'due_soon' | 'due_today' | 'grace' | 'manual_review' | 'completed'

export function returnDeadline(deliveredAt: number | null) {
  return deliveredAt == null ? null : deliveredAt + POINTS.onTimeDays * DAY
}

export function graceDeadline(dueAt: number | null) {
  return dueAt == null ? null : dueAt + GRACE_DAYS * DAY
}

export function deadlineStage(
  pkg: { status: string; returnDueAt: number | null; graceUntil: number | null },
  now = Date.now(),
): { stage: DeadlineStage; label: string; detail: string; days: number | null } {
  if (['returned', 'cleaning', 'ready'].includes(pkg.status)) return { stage: 'completed', label: '已完成归还', detail: '本轮期限已关闭', days: null }
  if (pkg.returnDueAt == null) return { stage: 'not_started', label: '签收后开始计时', detail: '签收后有 7 天归还期', days: null }

  const diff = pkg.returnDueAt - now
  const days = Math.ceil(Math.abs(diff) / DAY)
  if (diff > 2 * DAY) return { stage: 'active', label: `剩余 ${Math.ceil(diff / DAY)} 天`, detail: '按期归还可保持免押资格并获得奖励', days: Math.ceil(diff / DAY) }
  if (diff > DAY) return { stage: 'due_soon', label: '归还期限临近', detail: '建议现在选择附近回收网点', days: 2 }
  if (diff >= 0) return { stage: 'due_today', label: '今天到期', detail: '今天完成网点交付仍属于按期归还', days: 0 }
  if (pkg.graceUntil != null && now <= pkg.graceUntil) return { stage: 'grace', label: `宽限期第 ${days} 天`, detail: '仍可正常归还；普通逾期不会直接认定为失信', days }
  return { stage: 'manual_review', label: '等待人工核实', detail: '请归还包装或提交遗失、损坏、网点拒收申诉', days }
}

export const depositModeLabel = (mode: DepositMode) => (mode === 'credit_free' ? '续途信用免押' : '已支付押金')

export const depositStatusLabel: Record<DepositStatus, string> = {
  waived: '免押生效',
  frozen: '押金冻结中',
  refund_pending: '退款处理中',
  refunded: '已原路退回',
  exception: '异常核实中',
}

export function effectiveDepositStatus(
  pkg: { depositMode: DepositMode; depositStatus: DepositStatus; status: string; returnDueAt: number | null; graceUntil: number | null },
  now = Date.now(),
): DepositStatus {
  if (pkg.depositMode === 'paid' && pkg.depositStatus === 'frozen' && deadlineStage(pkg, now).stage === 'manual_review') return 'exception'
  return pkg.depositStatus
}
