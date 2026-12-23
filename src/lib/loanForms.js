import { trimDirectoryFields, trimDirectoryValue } from '../../shared/directoryFields.js';
import { requiresKnoxId } from '../../shared/loanRules.js';
import { getLoanLocation } from '../../shared/loanLocations.js';
import { normalizePcRecord, pcAssetCode } from '../../shared/pcReferences.js';
import { buildIpAddress, ipAddressToForm, isIpAddressInvalid } from './ipAddress.js';
import { buildLoanEquipment, buildReturnedEquipment, equipmentToForm, equipmentQuantitiesToForm, newLoanEquipmentForm, tracksEndDate, getMissingReturnItems } from './loanEquipment.js';
import { findAssetByCode, matchesAssetCategory, PC_CATEGORIES, MONITOR_CATEGORIES } from './assetCategories.js';
import { readableTransferNote } from './transferNotes.js';
import { todayIso } from './utils.js';

export function createLoanForm(record, assigneeType = 'Business traveler') {
  const loan = trimDirectoryFields(normalizePcRecord(record));
  const equipment = loan?.equipment || {};
  return {
    assetCode: loan?.assetCode || '',
    requestPc: Boolean(equipment.RequestedPC || loan?.assetCode),
    requestMonitor: Boolean(equipment.RequestedMonitor || equipment.Monitor || equipment.Monitor2),
    assigneeType: loan?.assigneeType || assigneeType,
    assignee: loan?.assignee || loan?.borrower || '', knoxId: loan?.knoxId || '',
    ...ipAddressToForm(loan?.ip),
    startDate: loan ? (loan.startDate || loan.loanDate || '').slice(0, 10) : todayIso(),
    pickupDate: loan?.pickupDate || '', pickedUp: Boolean(loan?.pickupDate),
    endDate: loan && tracksEndDate(loan.assigneeType) ? (loan.endDate || loan.dueDate || '').slice(0, 10) : '',
    returnDate: loan?.returnDate || loan?.returnedDate || '',
    location: loan?.location || '', department: loan?.department || '',
    ...(loan ? equipmentToForm(equipment) : newLoanEquipmentForm()),
    others: loan?.others || '', note: readableTransferNote(loan?.note || loan?.purpose || ''),
  };
}

export function loanFormErrors(form, { assets = [], validateDevices = false, confirmPickup = false } = {}) {
  const errors = {};
  if (requiresKnoxId(form.assigneeType) && !form.knoxId.trim()) errors.knoxId = 'Knox ID is required';
  if (confirmPickup && form.pickedUp && !form.pickupDate) errors.pickupDate = 'Enter the pickup date or uncheck Picked up';
  if (form.monitor2 && form.monitor2 !== '0') {
    if (form.assigneeType !== 'Secondee') errors.monitor2 = 'Only secondees can borrow two monitors';
    else if (form.monitor2.trim().toLowerCase() === form.monitor?.trim().toLowerCase()) errors.monitor2 = 'Choose two different monitors';
    else if (validateDevices && !matchesAssetCategory(findAssetByCode(assets, form.monitor2)?.category, MONITOR_CATEGORIES)) errors.monitor2 = 'Select a registered second monitor';
  }
  if (validateDevices) {
    const pc = findAssetByCode(assets, pcAssetCode(form.assetCode));
    if (pc && !matchesAssetCategory(pc.category, PC_CATEGORIES)) errors.assetCode = 'Select a Laptop or MES PC asset';
    const monitor = String(form.monitor || '').trim();
    if (monitor && !matchesAssetCategory(findAssetByCode(assets, monitor)?.category, MONITOR_CATEGORIES)) errors.monitor = 'Select a monitor from the matching asset list';
  }
  if (tracksEndDate(form.assigneeType) && form.startDate && form.endDate && form.endDate < form.startDate) errors.endDate = 'Due date cannot be earlier than start date';
  if (isIpAddressInvalid(form)) errors.ip = 'IP subnet and number must each be between 0 and 255';
  return errors;
}

export function buildLoanFormData(form, { equipment = {}, includeReturn = false } = {}) {
  const assetCode = pcAssetCode(form.assetCode);
  const endDate = tracksEndDate(form.assigneeType) ? form.endDate : '';
  return {
    assetCode, assignee: form.assignee.trim(), assigneeType: form.assigneeType, knoxId: form.knoxId.trim(),
    ip: buildIpAddress(form), startDate: form.startDate, loanDate: form.startDate, endDate, dueDate: endDate,
    pickupDate: form.pickupDate, returnDate: includeReturn ? form.returnDate : '',
    ...(includeReturn ? { returnedDate: form.returnDate } : {}),
    location: getLoanLocation(form), department: trimDirectoryValue(form.department), others: form.others, note: form.note,
    equipment: { ...equipment, ...buildLoanEquipment(form, assetCode), ...(equipment.Monitor2 && !form.monitor2 ? { Monitor2: '' } : {}), RequestedPC: form.requestPc || Boolean(assetCode), RequestedMonitor: form.requestMonitor || Boolean(form.monitor || form.monitor2) },
  };
}

export function createLoanReturnForm(loan, timestamp) {
  const equipment = loan.equipment || {};
  const hasSavedReturn = loan.returnedEquipment != null || (loan.returnStatus === 'Partial' && !loan.returnParentId);
  const returned = loan.returnedEquipment || (hasSavedReturn ? {} : equipment);
  const fallback = hasSavedReturn ? {} : equipment;
  return {
    returnDate: timestamp, returnedLaptopCode: returned.Laptop ?? (hasSavedReturn ? '' : loan.assetCode ?? equipment.Laptop ?? ''),
    ...equipmentQuantitiesToForm(returned, fallback),
    monitor2: returned.Monitor2 ?? (hasSavedReturn ? '' : equipment.Monitor2 || ''),
    monitor: returned.Monitor ?? (hasSavedReturn ? '' : equipment.Monitor || ''),
    others: returned.Others ?? (hasSavedReturn ? '' : loan.others ?? ''),
    note: readableTransferNote(loan.note || ''),
  };
}

export function buildLoanReturnDetails(loan, form) {
  const returnedEquipment = buildReturnedEquipment(form);
  const issued = { ...loan.equipment, Laptop: loan.assetCode || loan.equipment?.Laptop || '', Others: loan.others || loan.equipment?.Others || '' };
  const missingItems = getMissingReturnItems(issued, returnedEquipment);
  return {
    missingItems,
    details: { returnedEquipment, returnedAssetCode: returnedEquipment.Laptop, returnStatus: missingItems.length ? 'Partial' : 'Complete', others: form.others, note: form.note },
  };
}
