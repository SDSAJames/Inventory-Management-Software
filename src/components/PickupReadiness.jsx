import { isLoanReturned } from '../../shared/loanRules.js';

export default function PickupReadiness({ loan, onToggleReady, compact = false }) {
  if (loan.pickupDate || loan.pickup_date || loan.status === 'Active' || isLoanReturned(loan)) {
    return <span className="text-muted-badge" title="Readiness applies to equipment awaiting pickup">—</span>;
  }
  const ready = Boolean(loan.readyForPickup);
  const stateLabel = ready ? 'Ready for pickup' : 'Not ready for pickup';
  return <button type="button" role="switch" aria-checked={ready} aria-label="Ready for pickup" title={compact ? stateLabel : undefined} disabled={!onToggleReady}
    className={`pickup-readiness-toggle ${ready ? 'is-ready' : ''}`}
    onClick={(event) => { event.stopPropagation(); onToggleReady?.(loan); }}>
    <span className="pickup-readiness-track" aria-hidden="true"><span /></span>
    {!compact && (ready ? 'Ready' : 'Not ready')}
  </button>;
}
