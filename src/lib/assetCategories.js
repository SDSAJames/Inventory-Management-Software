export const PC_CATEGORIES = ['Laptop', 'MES PC', 'PC'];
export const MONITOR_CATEGORIES = ['Monitor', 'Monitors', 'MES Monitor'];

export { matchesAssetCategory } from '../../shared/assetCategories.js';

export function findAssetByCode(assets = [], code = '') {
  const normalized = String(code).trim().toLowerCase();
  return assets.find((asset) => String(asset.code || '').trim().toLowerCase() === normalized);
}
