/** Fields shared by embedded ownership history and exchange exports. */
export function exportOwnershipRow(row) {
  return {
    previousOwner: row.previous_owner,
    newOwner: row.new_owner,
    date: row.date,
    reason: row.reason,
    notes: row.notes,
  };
}

export function formatOwnershipRow(row) {
  return { id: row.id, ...exportOwnershipRow(row) };
}

export function formatOwnershipAuditRow(row) {
  return {
    ...formatOwnershipRow(row),
    assetCode: row.asset_code,
    createdAt: row.created_at,
  };
}

export function formatAssetRow(asset, history, formatHistory = formatOwnershipRow) {
  return {
    ...asset,
    changedAt: asset.changed_at || '',
    changedBy: asset.changed_by || '',
    latestChange: asset.latest_change || '',
    issuedName: asset.issued_name || '',
    issuedDate: asset.issued_date || '',
    purchaseDate: asset.purchase_date || '',
    warrantyExpirationDate: asset.warranty_expiration_date || '',
    ownershipHistory: history.map(formatHistory),
  };
}

/** Fetch ownership rows in one query, retaining input order and the snapshot's raw columns. */
export function assetsWithHistory(database, assets, { snapshot = false, formatHistory } = {}) {
  if (!assets.length) return [];
  const history = new Map(assets.map((asset) => [asset.code, []]));
  const rows = snapshot
    ? database.prepare('SELECT * FROM ownership_history').iterate()
    : database.prepare(`
        SELECT * FROM ownership_history
        WHERE asset_code IN (SELECT value FROM json_each(?))
        ORDER BY asset_code, date DESC, created_at DESC
      `).iterate(JSON.stringify([...history.keys()]));
  for (const row of rows) history.get(row.asset_code)?.push(row);
  return assets.map((asset) => {
    const entries = history.get(asset.code);
    return snapshot ? { ...asset, ownershipHistory: entries } : formatAssetRow(asset, entries, formatHistory);
  });
}

export function assetWithHistory(database, asset) {
  const entries = database.prepare(
    'SELECT * FROM ownership_history WHERE asset_code = ? ORDER BY date DESC, created_at DESC'
  ).all(asset.code);
  return formatAssetRow(asset, entries);
}

/** Read all affected devices after a loan change, including their saved ownership history. */
export function assetsForCodes(database, codes) {
  const values = [...codes].filter(Boolean);
  if (!values.length) return [];
  const rows = database.prepare(`
    SELECT * FROM assets WHERE code COLLATE NOCASE IN (SELECT value FROM json_each(?))
  `).all(JSON.stringify(values));
  const byCode = new Map(rows.map((asset) => [asset.code.toLowerCase(), asset]));
  const ordered = new Set(values.map((code) => byCode.get(String(code).toLowerCase())).filter(Boolean));
  return assetsWithHistory(database, [...ordered]);
}
