import { LOAN_EQUIPMENT_FIELDS } from '../lib/loanEquipment';
import { MONITOR_CATEGORIES } from '../lib/assetCategories';
import AssetAutocomplete from './AssetAutocomplete';
import EquipmentQuantityInput from './EquipmentQuantityInput';

// Keep both asset searches together in the tab order when quantities wrap below.
const deviceFirstFields = [
  ...LOAN_EQUIPMENT_FIELDS.filter(([, key]) => key.startsWith('monitor')),
  ...LOAN_EQUIPMENT_FIELDS.filter(([, key]) => !key.startsWith('monitor')),
];

export default function LoanEquipmentFields({ form, onChange, errors = {}, idPrefix = '', searchableMonitor = true, quantities = true }) {
  return deviceFirstFields.map(([label, key, placeholder]) => {
    if (key === 'monitor2' && form.assigneeType !== 'Secondee' && !form.monitor2) return null;
    const id = `${idPrefix}${searchableMonitor && key.startsWith('monitor') ? key + 'AssetCode' : key}`;
    const isQuantity = quantities && !key.startsWith('monitor');
    return (
      <div className={isQuantity ? 'equipment-field equipment-quantity-field' : 'equipment-field'} key={key}>
        <label htmlFor={id}>{label}</label>
        {searchableMonitor && key.startsWith('monitor') ? (
          <AssetAutocomplete
            id={id}
            value={form[key]}
            categoryFilter={MONITOR_CATEGORIES}
            hasError={Boolean(errors[key])}
            onChange={(value) => onChange(key, value)}
            placeholder="Search monitor asset number..."
          />
        ) : isQuantity ? (
          <EquipmentQuantityInput id={id} aria-label={`${label} quantity`} value={form[key]} placeholder="0" onChange={(event) => onChange(key, event.target.value)} />
        ) : (
          <input id={id} placeholder={placeholder} value={form[key]} onChange={(event) => onChange(key, event.target.value)} />
        )}
        {errors[key] && <span className="field-error-msg">⚠️ {errors[key]}</span>}
      </div>
    );
  });
}
