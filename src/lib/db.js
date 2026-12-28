import { STORAGE_KEY, IMPORT_BACKUP_KEY } from './constants.js';
import { DEFAULT_LOCATION } from '../../shared/referenceData.js';

const emptyDatabase = () => ({ assets: [], loans: [], employees: [], departments: [], locations: [DEFAULT_LOCATION], categories: [], statuses: [] });

function loadStoredValue(key) {
  try {
    return JSON.parse(localStorage.getItem(key));
  } catch {
    return null;
  }
}

export function loadDb() {
  return loadStoredValue(STORAGE_KEY) || emptyDatabase();
}

export function saveDb(db) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
}

export function hasImportBackup() {
  return Boolean(localStorage.getItem(IMPORT_BACKUP_KEY));
}

export function saveImportBackup(db) {
  localStorage.setItem(IMPORT_BACKUP_KEY, JSON.stringify(db));
}

export function loadImportBackup() {
  return loadStoredValue(IMPORT_BACKUP_KEY);
}

export function clearImportBackup() {
  localStorage.removeItem(IMPORT_BACKUP_KEY);
}

export function loadTransferReasons() {
  return loadStoredValue('starplusenergy-transfer-reasons-v1');
}

export function saveTransferReasons(reasons) {
  localStorage.setItem('starplusenergy-transfer-reasons-v1', JSON.stringify(reasons));
}

export const ASSET_HEADERS_KEY = 'starplusenergy-asset-headers-v1';

export function loadAssetExportHeaders() {
  return loadStoredValue(ASSET_HEADERS_KEY);
}

export function saveAssetExportHeaders(headers) {
  if (Array.isArray(headers) && headers.length > 0) {
    localStorage.setItem(ASSET_HEADERS_KEY, JSON.stringify(headers));
  }
}

