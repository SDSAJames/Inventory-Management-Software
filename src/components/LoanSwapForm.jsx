import { useState } from 'react';
import { api } from '../lib/api';
import { useDb } from '../hooks/useDb';
import { issuedEquipmentFor } from '../../shared/equipment.js';
import { isLoanReturned } from '../../shared/loanRules.js';
import EquipmentSelection from './EquipmentSelection';
import { nowLocalIso } from '../lib/utils';

export default function LoanSwapForm({ loan, onClose }) {
  const { db, setDb } = useDb();
  const [secondId, setSecondId] = useState('');
  const [userSearch, setUserSearch] = useState('');
  const [firstSelection, setFirstSelection] = useState({});
  const [secondSelection, setSecondSelection] = useState({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const otherLoans = db.loans.filter((item) => item.id !== loan.id && item.pickupDate && !isLoanReturned(item));
  const other = otherLoans.find((item) => item.id === secondId);
  const query = userSearch.trim().toLowerCase();
  const matchingOtherLoans = otherLoans.filter((item) => `${item.assignee || ''} ${item.knoxId || ''} ${item.assigneeType || ''}`.toLowerCase().includes(query));
  const submit = async (event) => {
    event.preventDefault(); setError('');
    if (!other) return setError('Choose the other active user.');
    if (!Object.values(firstSelection).some(Boolean) || !Object.values(secondSelection).some(Boolean)) return setError('Select at least one item from each user.');
    setBusy(true);
    try {
      await api.loans.swap(loan.id, { secondId, firstSelection, secondSelection, swapDate: new Date(nowLocalIso()).toISOString() });
      const result = await api.exchange.exportData();
      setDb((previous) => ({ ...previous, ...result.db })); onClose();
    } catch (err) { setError(err.message || 'Could not swap equipment.'); }
    finally { setBusy(false); }
  };
  const label = (item) => `${item.assignee || 'Unnamed'} — ${item.knoxId || 'No Knox ID'} (${item.assigneeType || 'Employee'})`;
  return <form onSubmit={submit}>
    <h2>Swap equipment between users</h2>
    <p className="modal-intro">Select the equipment each user is giving to the other.</p>
    <div className="field swap-user-picker"><label htmlFor="swap-user-search">Find other active user</label><input id="swap-user-search" type="search" value={userSearch} onChange={(event) => setUserSearch(event.target.value)} placeholder="Search name, Knox ID, or user type" autoComplete="off" />
      <div className="swap-user-results" role="listbox" aria-label="Active users">
        {matchingOtherLoans.map((item) => <button type="button" role="option" aria-selected={secondId === item.id} className={`swap-user-option ${secondId === item.id ? 'selected' : ''}`} key={item.id} onClick={() => { setSecondId(item.id); setSecondSelection({}); }}>{label(item)}</button>)}
        {!matchingOtherLoans.length && <span className="swap-user-empty">No matching active users.</span>}
      </div>
    </div>
    <div className="form-grid swap-equipment-pickers">
      {[loan, other].map((item, index) => item && (
        <fieldset className="field" disabled={busy} key={item.id}>
          <legend><strong>{label(item)} gives</strong></legend>
          <EquipmentSelection equipment={issuedEquipmentFor(item)} borrower={label(item)}
            selection={index ? secondSelection : firstSelection}
            setSelection={index ? setSecondSelection : setFirstSelection} />
        </fieldset>
      ))}
    </div>
    {error && <p role="alert" className="field-error-msg">{error}</p>}
    <div className="form-actions"><button type="button" className="button ghost" onClick={onClose} disabled={busy}>Cancel</button><button className="button" disabled={busy}>{busy ? 'Swapping…' : 'Swap selected equipment'}</button></div>
  </form>;
}
