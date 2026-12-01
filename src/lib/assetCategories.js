export const PC_CATEGORIES = ['Laptop', 'MES PC', 'PC'];
export const MONITOR_CATEGORIES = ['Monitor', 'Monitors', 'MES Monitor'];

export function matchesAssetCategory(assetCategory, categoryFilter) {
  if (!categoryFilter) return true;
  const normalize = (value) => String(value || '').trim().toLowerCase().replace(/[^a-z0-9]/g, '');
  const allowed = Array.isArray(categoryFilter) ? categoryFilter : [categoryFilter];
  const normalizedAssetCategory = normalize(assetCategory);
  return allowed.some((category) => {
    const normalizedAllowed = normalize(category);
    if (normalizedAllowed === normalizedAssetCategory) return true;
    // Inventory uses specific Laptop subtypes (for example, Laptop (Other));
    // keep them selectable anywhere a general Laptop is requested.
    return normalizedAllowed === 'laptop' && normalizedAssetCategory.startsWith('laptop');
  });
}

export function findAssetByCode(assets = [], code = '') {
  const normalized = String(code).trim().toLowerCase();
  return assets.find((asset) => String(asset.code || '').trim().toLowerCase() === normalized);
}
