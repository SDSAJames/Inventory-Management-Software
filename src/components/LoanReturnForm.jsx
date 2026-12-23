import { QUANTITY_FIELDS } from '../../shared/equipment.js';
import ReturnedEquipmentFields from './ReturnedEquipmentFields';
import TimestampField from './TimestampField';
import LoanSummary from './LoanSummary';

export default function LoanReturnForm({ loan, form, onChange, onConfirm, onClose }) {
  const anySelected = [form.returnedLaptopCode, form.monitor, form.monitor2, form.others]
    .some((value) => value && String(value).trim() && value !== '0')
    || QUANTITY_FIELDS.some(({ key }) => Number(form[key]) > 0);
  return (
          <div className="return-dialog">
            <div className="modal-header-section">
              <h2>Record return &amp; verify accessories</h2>
              <p className="modal-intro">
                Confirm return of device and verify all accessories (keyboard, mouse, adapter, etc.). Actual return date and checked-in items can be adjusted below.
              </p>
            </div>

            {/* Device & Assignee Summary Card */}
            <LoanSummary loan={loan} returning />

            <div className="pickup-modal-sections">
              {/* Return Timing Column */}
              <div className="pickup-modal-panel">
                <div className="panel-title-row">
                  <h4>📦 Return Timing</h4>
                  <span className="panel-badge-info">Actual Check-in</span>
                </div>
                <p className="field-hint" style={{ marginTop: '2px', marginBottom: '10px' }}>
                  Timestamp defaults to current time. Adjust if the equipment was returned earlier or later.
                </p>

                <TimestampField id="modal-returnDate" label="Actual return timestamp" value={form.returnDate} onChange={(value) => onChange('returnDate', value)} required />

                <div className="return-status-callout">
                  <span className="callout-icon">ℹ️</span>
                  <div>
                    <strong>Device Check-in to IT Department</strong>
                    <p style={{ margin: '3px 0 0', lineHeight: 1.35 }}>
                      Selected items return to IT. The borrower keeps the remaining items on a linked record with the original due date.
                    </p>
                  </div>
                </div>
                <div className="field handover-note">
                  <label htmlFor="modal-returnNote">Return notes</label>
                  <textarea id="modal-returnNote" rows={2} value={form.note}
                    onChange={(e) => onChange('note', e.target.value)} placeholder="Equipment condition or missing items" />
                </div>
              </div>

              {/* Equipment Return Verification Column */}
              <div className="pickup-modal-panel">
                <div className="panel-title-row">
                  <h4>Equipment returned</h4>
                  <span className="panel-badge-info">Verify Check-in</span>
                </div>
                <p className="field-hint" style={{ marginTop: '2px', marginBottom: '10px' }}>
                  Verify that keyboard, mouse, and cables were returned. Adjust quantities if any item is retained or missing.
                </p>
                <ReturnedEquipmentFields loan={loan} form={form} onChange={onChange} />
              </div>
            </div>

            <div className="form-actions">
              <button
                type="button"
                className="button ghost"
                onClick={onClose}
              >
                Cancel
              </button>
              <button
                type="button"
                className="button btn-return"
                style={{ padding: '9px 18px', fontWeight: 700 }}
                disabled={!anySelected}
                onClick={onConfirm}
              >
                ↙ Confirm return &amp; archive
              </button>
            </div>
          </div>
  );
}
