import { DEVICE_KEYS, EQUIPMENT_KEYS } from '../../shared/equipment.js';
import EquipmentQuantityInput from './EquipmentQuantityInput';

/** A transfer selects one set of items. A swap uses one independent set per borrower. */
export default function EquipmentSelection({ equipment, selection, setSelection, borrower }) {
  const items = EQUIPMENT_KEYS.filter((key) => equipment[key] && String(equipment[key]) !== '0');
  const update = (key, value) => setSelection((previous) => ({ ...previous, [key]: value }));
  const selectAll = () => setSelection(Object.fromEntries(items.map((key) => [key, String(equipment[key])])));

  if (borrower && !items.length) return <p className="field-hint">No equipment is recorded on this custody record.</p>;
  return <>
    {!borrower && <>
      <button type="button" className="button ghost" onClick={selectAll}>Select all</button>
      <button type="button" className="button ghost" onClick={() => setSelection({})}>Clear all</button>
    </>}
    <div className="equipment-grid">
      {items.map((key) => (
        <div className="field" key={key}>
          <label>
            <input type="checkbox" checked={Boolean(selection[key])}
              onChange={(event) => update(key, event.target.checked ? String(equipment[key]) : '')} />
            {' '}{key === 'Dongle' ? 'USB Dongle' : key} ({equipment[key]})
          </label>
          {selection[key] && !DEVICE_KEYS.includes(key) && Number.isFinite(Number(equipment[key])) && (
            <EquipmentQuantityInput min="1" max={Number(equipment[key])} value={selection[key]}
              aria-label={borrower ? `${borrower} ${key} quantity` : `${key} quantity to transfer`}
              onChange={(event) => update(key, event.target.value)} />
          )}
        </div>
      ))}
    </div>
  </>;
}
