import { canRecordReturn, isLoanReturned, tracksEndDate } from '../../shared/loanRules.js';
import { isPendingPickup } from '../../shared/loanLocations.js';
import { DEFAULT_LOCATION } from '../../shared/referenceData.js';
import { getLoanEndDate } from '../lib/loanEquipment';
import { readableTransferNote } from '../lib/transferNotes';
import { readableLoanDate, statusClass } from '../lib/utils';
import LoanEquipmentDetails from './LoanEquipmentDetails';
import PickupReadiness from './PickupReadiness';

export default function LoanDetailsRow({
  loan, asset, equipment: eq, columnCount, statusLabel, showPickupReadiness, showReturnDate,
  unreturned, missingReturnItems, onTransferLoan, onSwapLoan, onPickupLoan, onToggleReady,
  onReturnLoan, onRevertPickup, onRevertReturn, onEditFullLoan, onDeleteLoan,
}) {
  const isReturned = isLoanReturned(loan);
  const returnedItems = Object.entries(loan.returnedEquipment || {}).filter(([, value]) => {
    const text = String(value ?? '').trim();
    return text !== '' && (!Number.isFinite(Number(text)) || Number(text) !== 0);
  });

  return (
    <tr className="loan-detail-tr">
      <td colSpan={columnCount} className="loan-detail-td">
        <div className="loan-detail-card">
          <div className="loan-detail-header">
            <div className="loan-detail-title">
              <h4>{loan.assignee || 'Unnamed recipient'}</h4>
              <span className="assignee-badge">
                {loan.assigneeType || 'Employee'}
              </span>
              <span className={`status ${statusClass(statusLabel)}`}>
                {statusLabel}
              </span>
            </div>
            <div className="loan-detail-actions">
              {loan.pickupDate && !isReturned && onTransferLoan && <button className="button secondary small-btn" onClick={() => onTransferLoan(loan)}>Transfer equipment</button>}
              {loan.pickupDate && !isReturned && onSwapLoan && <button className="button secondary small-btn" onClick={() => onSwapLoan(loan)}>Swap equipment</button>}
              {/* Revert / Pickup / Return actions */}
              {!loan.pickupDate && !isReturned && (
                <>
                  {!showPickupReadiness && <PickupReadiness loan={loan} onToggleReady={onToggleReady} />}
                  <button className="button small-btn" onClick={() => onPickupLoan && onPickupLoan(loan)}>↗ Confirm pickup</button>
                </>
              )}
              {loan.pickupDate && !isReturned && (
                <>
                  <button
                    className="button secondary small-btn"
                    onClick={() => onReturnLoan && onReturnLoan(loan)}
                  >
                    ↙ Record return & archive
                  </button>
                  <button
                    className="button ghost small-btn warn-action-btn"
                    onClick={() => onRevertPickup && onRevertPickup(loan)}
                    title="Clear pickup date and revert to Scheduled"
                  >
                    ↶ Revert pickup to Scheduled
                  </button>
                </>
              )}
              {isReturned && (
                <button
                  className="button secondary small-btn"
                  onClick={() => onRevertReturn && onRevertReturn(loan)}
                  title="Clear return date and revert to Active"
                >
                  ↶ Revert to Active (remove return date)
                </button>
              )}

              {onEditFullLoan && (
                <button
                  className="button ghost small-btn"
                  onClick={() => onEditFullLoan(loan.id)}
                >
                  ✎ Edit full details
                </button>
              )}

              {onDeleteLoan && (
                <button
                  className="button ghost small-btn danger-action-btn"
                  onClick={() => onDeleteLoan(loan)}
                  title="Permanently delete this custody record"
                >
                  🗑 Delete record
                </button>
              )}
            </div>
          </div>

          <div className="loan-detail-grid">
            {/* Loaner Details */}
            <div className="detail-section">
              <h5>👤 Recipient information</h5>
              <dl>
                <dt>Knox ID:</dt>
                <dd><code>{loan.knoxId || '—'}</code></dd>
                {loan.department && <><dt>Department:</dt><dd>{loan.department}</dd></>}
                <dt>Rental location:</dt>
                <dd>{isPendingPickup(loan) ? loan.location || '—' : loan.location || asset?.location || DEFAULT_LOCATION}</dd>
                {loan.ip && <><dt>Assigned IP:</dt><dd><code>{loan.ip}</code></dd></>}
              </dl>
            </div>

            {/* Laptop & Equipment */}
            <div className="detail-section">
              <h5>💻 Laptop & equipment</h5>
              <dl>
                <dt>Laptop / Asset number:</dt>
                <dd>
                  <strong>{loan.assetCode || eq.Laptop || '—'}</strong>
                </dd>
                {(eq.RequestedPC || eq.RequestedMonitor) && (
                  <>
                    <dt>Equipment requested:</dt>
                    <dd>{[eq.RequestedPC && 'Laptop / PC', eq.RequestedMonitor && 'Monitor'].filter(Boolean).join(', ')}</dd>
                  </>
                )}
                <LoanEquipmentDetails equipment={eq} others={loan.others} />
              </dl>
              {unreturned && (
                <div className="partial-return-detail">
                  <strong>Items not returned</strong>
                  <span>{missingReturnItems.join(', ') || 'Some equipment is outstanding'}</span>
                </div>
              )}
              {returnedItems.length > 0 && (
                <div className="return-equipment-details">
                  <strong>Returned quantities</strong>
                  <span>{returnedItems.map(([key, value]) => `${key === 'Dongle' ? 'USB Dongle' : key}: ${value}`).join(' · ')}</span>
                </div>
              )}
            </div>

            {/* Schedule & Notes */}
            <div className="detail-section">
              <h5>📅 Schedule & notes</h5>
              <dl>
                <dt>Start date:</dt>
                <dd>{readableLoanDate(loan.startDate || loan.loanDate) || '—'}</dd>
                <dt>Pickup time:</dt>
                <dd>
                  {loan.pickupDate ? (
                    <strong className="timestamp-badge">
                      {readableLoanDate(loan.pickupDate)}
                    </strong>
                  ) : (
                    <span className="text-muted-badge">Awaiting pickup</span>
                  )}
                  {loan.pickupDate && eq.PickupMethod === 'Transfer' && <small className="loan-request-summary">Pickup by transfer</small>}
                </dd>
                {tracksEndDate(loan.assigneeType) && <>
                  <dt>Due date:</dt>
                  <dd>{readableLoanDate(getLoanEndDate(loan)) || '—'}</dd>
                </>}
                {showReturnDate && canRecordReturn(loan) && <>
                <dt>Return time:</dt>
                <dd>
                  {(loan.returnDate || loan.returnedDate) ? (
                    <strong className="timestamp-badge">
                      {readableLoanDate(loan.returnDate || loan.returnedDate)}
                    </strong>
                  ) : (
                    <span className="text-muted-badge">Not returned</span>
                  )}
                </dd>
                </>}
                {loan.note && (
                  <>
                    <dt>Note:</dt>
                    <dd className="detail-note" style={{ whiteSpace: 'pre-line' }}>{readableTransferNote(loan.note)}</dd>
                  </>
                )}
              </dl>
            </div>
          </div>
        </div>
      </td>
    </tr>
  );
}
