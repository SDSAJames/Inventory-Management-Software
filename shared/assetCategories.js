const normalize = (value) => String(value || '').trim().toLowerCase().replace(/[^a-z0-9]/g, '');

export function matchesAssetCategory(assetCategory, categoryFilter) {
  if (!categoryFilter) return true;
  const allowed = Array.isArray(categoryFilter) ? categoryFilter : [categoryFilter];
  const actual = normalize(assetCategory);
  return allowed.some((category) => {
    const key = normalize(category);
    return key === actual || (key === 'laptop' && actual.startsWith('laptop'));
  });
}

export const CABINET_LOCATION = 'IT Cabinet';

export function isCabinetLaptop(asset) {
  return String(asset.location || '').trim().toLowerCase() === CABINET_LOCATION.toLowerCase()
    && matchesAssetCategory(asset.category, 'Laptop');
}
