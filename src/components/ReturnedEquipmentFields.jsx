import { QUANTITY_FIELDS } from '../../shared/equipment.js';
import EquipmentAccessoryList from './EquipmentAccessoryList';
import { buildLoanReturnDetails } from '../lib/loanForms';

/** Reuse the same received-item controls and outstanding summary in return and edit windows. */
export default function ReturnedEquipmentFields({ loan, form, onChange, idPrefix = 'return-accessory-' }) {
  const { missingItems } = buildLoanReturnDetails(loan, form);
  const issuedEquipment = {
    ...(loan.equipment || {}),
    Laptop: loan.assetCode || loan.equipment?.Laptop || '',
    Others: loan.others || loan.equipment?.Others || '',
  };
  const selectItems = (selected) => {
    for (const [field, key] of [['returnedLaptopCode', 'Laptop'], ['monitor', 'Monitor'], ['monitor2', 'Monitor2'], ['others', 'Others']]) {
      const value = issuedEquipment[key];
      onChange(field, selected && value && value !== '0' ? String(value) : '');
    }
    for (const { key, storageKey } of QUANTITY_FIELDS) {
      onChange(key, selected ? String(issuedEquipment[storageKey] || '0') : '0');
    }
  };
  return <>
    <div className="panel-title-row">
      <button type="button" className="button ghost" onClick={() => selectItems(true)}>Select all</button>
      <button type="button" className="button ghost" onClick={() => selectItems(false)}>Unselect all</button>
    </div>
    {missingItems.length ? <div className="partial-return-warning"><strong>Partial return</strong><span>Still outstanding: {missingItems.join(', ')}</span></div> : <div className="complete-return-note">All issued items are marked returned.</div>}
    <EquipmentAccessoryList pcField="returnedLaptopCode" form={form} onChange={onChange} idPrefix={idPrefix} returning issuedEquipment={issuedEquipment} />
  </>;
}
