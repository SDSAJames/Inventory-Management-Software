import LoanReturnModal from '../components/LoanReturnModal';
import { useState } from 'react';
import { useDb } from '../hooks/useDb';
import { useToast } from '../hooks/useToast';
import Modal from '../components/Modal';
import LoanForm from '../components/LoanForm';
import EditLoanForm from '../components/EditLoanForm';
import InOutCalendar from '../components/InOutCalendar';

export default function CalendarPage() {
  const { db, pickupLoan } = useDb();
  const toast = useToast();

  const [createStartDate, setCreateStartDate] = useState(null);
  const [editLoanId, setEditLoanId] = useState(null);
  const [returnConfirmTarget, setReturnConfirmTarget] = useState(null);

  const closeCreate = () => setCreateStartDate(null);

  return (
    <div className="calendar-page-container">
      {/* ── Master In & Out Calendar Component ─────────────────── */}
      <InOutCalendar
        loans={db.loans}
        assets={db.assets}
        locations={db.locations}
        editingLoanId={editLoanId}
        onRecordLoan={(date = '') => setCreateStartDate(date)}
        onEditLoan={setEditLoanId}
        onReturnLoan={setReturnConfirmTarget}
        onPickupLoan={(id, date) => {
          pickupLoan(id, date);
          toast('Equipment pickup confirmed');
        }}
      />

      {/* ── Modal: Record New In/Out Schedule ─────────────────── */}
      <Modal open={createStartDate !== null} size="wide" onClose={closeCreate}>
        <LoanForm
          defaultAssigneeType="Business traveler"
          initialStartDate={createStartDate}
          onClose={closeCreate}
          onSuccess={() => toast('New in/out equipment schedule recorded')}
        />
      </Modal>

      {/* ── Modal: Edit Loan Schedule ─────────────────────────── */}
      {editLoanId && (
        <Modal open={Boolean(editLoanId)} size="loan-edit" onClose={() => setEditLoanId(null)}>
          <EditLoanForm
            loanId={editLoanId}
            onClose={() => setEditLoanId(null)}
          />
        </Modal>
      )}

      {/* ── Modal: Confirm Return to IT Department ─────────────── */}
      <LoanReturnModal loan={returnConfirmTarget} onClose={() => setReturnConfirmTarget(null)} />
    </div>
  );
}
