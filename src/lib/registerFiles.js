import { DEFAULT_ASSET_HEADERS, assetsToRows } from './assetExcel.js';
import { LOAN_HEADERS, XLSX_MIME } from './constants.js';
import { MES_ASSET_HEADERS } from './equipmentSchema.js';
import { loansToRows } from './loanExcel.js';
import { detectFileType, parseDelimitedText, parseEquipmentsText, parseLoansText } from './txtImport.js';
import { todayIso } from './utils.js';

export const REGISTER_FILE_TYPES = `.txt,.tsv,.csv,.xlsx,${XLSX_MIME}`;

export async function readRegisterRows(file) {
  if (!/\.xlsx$/i.test(file.name)) return parseDelimitedText(await file.text());
  const { readXlsx } = await import('./xlsx.js');
  return readXlsx(file);
}

function exchangeFileType(rows) {
  const type = detectFileType(rows);
  if (type !== 'unknown') return type;
  // Some older exports use longer header labels.
  const headers = rows[0] || [];
  if (headers.some((header) => /laptop|pickup/i.test(header))) return 'loans';
  if (headers.some((header) => /host|serial/i.test(header))) return 'equipments';
  return 'unknown';
}

/** Resolve equipment before loans so the order of dropped files does not affect the preview. */
export async function previewRegisterFiles(files, db) {
  const records = new Map();
  const headers = new Set();
  let loanSourceRows = null;
  for (const file of files) {
    const rows = await readRegisterRows(file);
    const type = exchangeFileType(rows);
    if (type === 'loans') {
      loanSourceRows = rows;
    } else if (type === 'equipments') {
      for (const header of rows[0]) headers.add(header);
      const existing = records.size ? [...db.assets, ...records.values()] : db.assets;
      const parsed = parseEquipmentsText(rows, existing);
      for (const asset of parsed.assets) records.set(asset.code.toLowerCase(), asset);
    } else {
      throw new Error(`Unrecognized file structure in "${file.name}". Expected equipment, MES equipment, or IT equipment loan-list columns.`);
    }
  }

  let equipments = null;
  if (headers.size) {
    const assets = [...records.values()];
    const known = new Set(db.assets.map((asset) => asset.code.toLowerCase()));
    const updatedCount = assets.filter((asset) => known.has(asset.code.toLowerCase())).length;
    equipments = { assets, totalParsed: assets.length, updatedCount, addedCount: assets.length - updatedCount };
  }
  const referenceAssets = equipments ? [...equipments.assets, ...db.assets] : db.assets;
  return {
    fileNames: files.map((file) => file.name),
    equipments,
    equipmentSourceHeaders: [...headers],
    loans: loanSourceRows ? parseLoansText(loanSourceRows, referenceAssets, db.loans) : null,
    loanSourceRows,
  };
}

async function downloadWorkbook(rows, name) {
  const { makeXlsx, downloadBlob } = await import('./xlsx.js');
  const workbook = await makeXlsx(rows);
  downloadBlob(new Blob([workbook], { type: XLSX_MIME }), `${name}_${todayIso()}.xlsx`);
}

export function exportLoans({ loans, assets }) {
  return downloadWorkbook([LOAN_HEADERS, ...loansToRows(loans, assets)], 'SPE_IT_Equipment_Loan_List');
}

export function exportAssets(assets, mes, headers = DEFAULT_ASSET_HEADERS) {
  const rows = assetsToRows(assets, mes ? MES_ASSET_HEADERS : headers, { appendOptionalColumns: !mes });
  return downloadWorkbook(rows, mes ? 'SPE_MES_Equipments' : 'SPE_Equipments');
}
