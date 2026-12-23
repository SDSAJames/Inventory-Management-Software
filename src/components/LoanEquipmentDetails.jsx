import { Fragment } from 'react';
import { EQUIPMENT_FIELDS } from '../../shared/equipment.js';

export default function LoanEquipmentDetails({ equipment, others }) {
  return <>
    {EQUIPMENT_FIELDS.filter(({ storageKey }) => storageKey !== 'Monitor2' || equipment.Monitor2).map(({ storageKey, label, kind }) => <Fragment key={storageKey}>
      <dt>{kind === 'asset' ? (storageKey === 'Monitor2' ? 'Second monitor' : 'Monitor') : label}:</dt><dd>{equipment[storageKey] || '0'}</dd>
    </Fragment>)}
    {others && <><dt>Others:</dt><dd>{others}</dd></>}
  </>;
}
