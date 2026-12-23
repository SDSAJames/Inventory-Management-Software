import AssetAutocomplete from './AssetAutocomplete';
import LoanEquipmentFields from './LoanEquipmentFields';
import { PC_CATEGORIES } from '../lib/assetCategories';
import EquipmentRequestFields from './EquipmentRequestFields';

export default function LoanEquipmentSection({ form, onChange, errors = {}, locations = [], idPrefix = '', showRequests = true }) {
  const assetId = `${idPrefix}assetCode`;
  return <div className="field full loan-equipment-section">
    <div className="equipment-header-row">
      {showRequests && <EquipmentRequestFields form={form} onChange={onChange} />}
      <span className="equipment-header-hint">Asset numbers can be assigned later.</span>
    </div>
    <div className="equipment-grid loan-equipment-grid" data-secondee={form.assigneeType === 'Secondee' || undefined}>
      <div className="equipment-field asset-autocomplete-wrapper">
        <label htmlFor={assetId}>PC asset number <span className="field-hint">(Optional)</span></label>
        <AssetAutocomplete id={assetId} categoryFilter={PC_CATEGORIES} allowCustom value={form.assetCode}
          hasError={Boolean(errors.assetCode)} onChange={(value) => onChange('assetCode', value)}
          onSelectAsset={(asset) => {
            if (!form.location && locations.includes(asset.location)) onChange('location', asset.location);
          }}
          placeholder="Search laptop or MES PC asset number..." />
        {errors.assetCode && <span className="field-error-msg">⚠️ {errors.assetCode}</span>}
      </div>
      <LoanEquipmentFields form={form} errors={errors} idPrefix={idPrefix} onChange={onChange} />
    </div>
  </div>;
}
