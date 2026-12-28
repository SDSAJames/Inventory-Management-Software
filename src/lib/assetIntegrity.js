import { indexAssetCustody } from '../../shared/assetReturns.js';
import { DEFAULT_OWNER } from '../../shared/referenceData.js';
import { getAssetLocationAfterReturn, getAssetLocation, getAssetStatusAfterReturn, normalizeAvailableAsset } from "../../shared/assetRules.js";
import { readableLoanDate } from './utils.js';
import { custodyStatusForBorrower } from '../../shared/loanRules.js';

export function isItDepartment(name) {
  if (!name) return false;
  const s = String(name).trim().toLowerCase();
  return (
    s === 'it department' ||
    s === 'it dept' ||
    s === 'it' ||
    s === 'returned to pool / available' ||
    s === 'pool / available' ||
    s === 'returned to pool' ||
    s === 'pool'
  );
}

/**
 * Normalizes holder name: legacy pool/return texts become 'IT Department'
 */
export function normalizeHolder(name) {
  if (!name) return '';
  if (isItDepartment(name)) return DEFAULT_OWNER;
  return String(name).trim();
}

/**
 * Returns true if the asset can be assigned or loaned to someone else.
 * Assets held by IT Department, in pool, unassigned, or marked 'Available' are all assignable.
 */
export function isAssetAssignable(asset) {
  if (!asset) return false;
  const status = String(asset.status || '').trim();
  if (['Damaged', 'Under repair', 'Disposed'].includes(status)) {
    return false;
  }
  // If marked Available, it is assignable
  if (status === 'Available') return true;
  // If holder is IT Department (or empty), it is in IT custody and assignable to someone else
  if (!asset.owner || isItDepartment(asset.owner)) return true;
  return false;
}

/** Older browser caches may lack the initial ownership entry. Keep unknown dates blank. */
export function normalizeCachedAsset(asset) {
  const owner = normalizeHolder(asset.owner);
  const department = owner === DEFAULT_OWNER ? '' : asset.department;
  const normalized = { ...asset, owner, department };
  if (!owner || asset.ownershipHistory?.length) return normalized;
  normalized.ownershipHistory = [createOwnershipEntry({
    previousOwner: 'None',
    newOwner: owner,
    date: asset.issuedDate || asset.updated || '',
    preserveUnknownDate: true,
    reason: owner === DEFAULT_OWNER ? 'IT custody recorded' : 'Initial assignment',
    notes: department ? 'Department: ' + department : asset.notes || '',
  })];
  return normalized;
}

export function reconcileAssetWithLoans(asset, loans = []) {
  return reconcileAsset(asset, indexAssetCustody(loans));
}

function reconcileAsset(asset, custody) {
  if (!asset || !asset.code) return asset;
  if (asset.status === 'Under repair') return normalizeAvailableAsset(asset);

  const location = getAssetLocation(asset.status, asset.location);
  if (location !== asset.location) asset = { ...asset, location };
  const activeLoan = custody.outstanding(asset);

  if (activeLoan) {
    const activeStatus = custodyStatusForBorrower(activeLoan.assigneeType);
    const needsUpdate =
      asset.status !== activeStatus ||
      asset.owner !== (activeLoan.assignee || '') ||
      (!asset.location && Boolean(activeLoan.department || activeLoan.location));

    if (needsUpdate) {
      return {
        ...asset,
        status: activeStatus,
        owner: activeLoan.assignee || asset.owner || '',
        location: asset.location || activeLoan.department || activeLoan.location,
        department: String(activeLoan.assigneeType || '').toLowerCase() === 'employee' ? activeLoan.department || asset.department : '',
      };
    }
    return asset;
  }

  // If no active loan, but asset status is currently 'On loan'
  if (asset.status === 'On loan') {
    const hasOtherHolder = Boolean(asset.owner && String(asset.owner).trim() !== '' && !isItDepartment(asset.owner));
    return {
      ...asset,
      status: hasOtherHolder ? 'Assigned' : 'Available',
      owner: hasOtherHolder ? asset.owner : DEFAULT_OWNER,
      department: hasOtherHolder ? asset.department : '',
    };
  }

  if (custody.hasReturn(asset)) {
    // If asset has no holder, or holder was pool/legacy text, normalize to IT Department
    if (!asset.owner || isItDepartment(asset.owner)) {
      return {
        ...asset,
        owner: DEFAULT_OWNER,
        department: '',
        status: getAssetStatusAfterReturn(asset.status),
        location: asset.location || getAssetLocationAfterReturn(asset.status),
        updated: asset.updated || '',
      };
    }
  }

  // VALIDATION RULE: If there is an employee holder (other than IT Department), it must be 'Assigned', NOT 'Available'!
  const hasHolder = Boolean(asset.owner && String(asset.owner).trim() !== '' && !isItDepartment(asset.owner));
  if (hasHolder && asset.status === 'Available') {
    return {
      ...asset,
      status: 'Assigned',
      updated: asset.updated || '',
    };
  }

  // If status is 'Assigned' but has no employee holder, reconcile to 'Available'
  if (!hasHolder && asset.status === 'Assigned') {
    return {
      ...asset,
      status: 'Available',
      owner: isItDepartment(asset.owner) ? DEFAULT_OWNER : '',
      department: isItDepartment(asset.owner) ? '' : asset.department,
      updated: asset.updated || '',
    };
  }

  return asset;
}

/**
 * Validates and enforces consistency between asset holder and status:
 * - If holder is IT Department: status is Available (ready for deployment) or damage state.
 * - If there is an employee holder, status cannot be 'Available'; it must be 'Assigned'.
 * - If status is 'Available' without holder, holder remains empty or IT Department.
 */
export function validateAssetStatus(asset) {
  if (!asset) return asset;
  asset = normalizeAvailableAsset(asset);
  const location = getAssetLocation(asset.status, asset.location);
  if (location !== asset.location) asset = { ...asset, location };
  const isItDept = isItDepartment(asset.owner);
  const hasHolder = Boolean(asset.owner && String(asset.owner).trim() !== '' && !isItDept);

  if (isItDept) {
    return {
      ...asset,
      owner: DEFAULT_OWNER,
      department: '',
      status: asset.status === 'Assigned' ? 'Available' : asset.status,
    };
  }

  if (hasHolder && asset.status === 'Available') {
    return {
      ...asset,
      status: 'Assigned',
    };
  }
  if (!hasHolder && asset.status === 'Assigned') {
    return {
      ...asset,
      status: 'Available',
    };
  }
  return asset;
}

/**
 * Reconciles an entire list of assets against all loans.
 */
export function reconcileAllAssets(assets = [], loans = []) {
  const custody = indexAssetCustody(loans);
  return assets.map((asset) => reconcileAsset(asset, custody));
}

/**
 * Retrieves all loan history for a specific asset code, sorted latest first.
 */
export function getAssetLoanHistory(assetCode, loans = []) {
  if (!assetCode) return [];
  const code = String(assetCode).trim().toLowerCase();
  return loans
    .filter((l) => String(l.assetCode || '').trim().toLowerCase() === code)
    .sort((a, b) => {
      const dateA = a.pickupDate || a.startDate || a.loanDate || '';
      const dateB = b.pickupDate || b.startDate || b.loanDate || '';
      return String(dateB).localeCompare(String(dateA));
    });
}

/**
 * Creates an ownership history entry.
 */
export function createOwnershipEntry({
  previousOwner = '',
  newOwner = '',
  date = '',
  reason = 'Reassigned',
  notes = '',
  location = '',
  department = '',
  preserveUnknownDate = false,
}) {
  return {
    id: crypto.randomUUID(),
    date: date || (preserveUnknownDate ? '' : new Date().toISOString()),
    previousOwner: normalizeHolder(previousOwner) || 'None',
    newOwner: normalizeHolder(newOwner) || 'None',
    location: location || '',
    department: department || '',
    reason: reason || 'Reassigned',
    notes: notes || '',
  };
}

/**
 * Returns the effective ownership history for an asset, including
 * permanent transfers, initial assignments, and all loan checkouts and returns.
 */
export function getAssetEffectiveOwnershipHistory(asset, loans = []) {
  if (!asset) return [];
  asset = normalizeAvailableAsset(asset);

  const entries = [];
  const seen = new Set();
  const dates = new Map();
  let latest;

  const addEntry = (item) => {
    if (!item) return;
    const key = `${item.date || ''}|${item.newOwner || ''}|${item.reason || ''}`.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    const date = readableLoanDate(item.date);
    dates.set(item, date);
    if (!latest || date.localeCompare(dates.get(latest)) > 0) latest = item;
    entries.push(item);
  };

  // 1. Explicit ownership transfers recorded on the asset
  const explicit = asset.ownershipHistory || [];
  explicit.forEach((entry) => {
    addEntry({
      ...entry,
      previousOwner: normalizeHolder(entry.previousOwner) || entry.previousOwner || 'None',
      newOwner: normalizeHolder(entry.newOwner) || entry.newOwner || 'None',
      isLoan: false,
    });
  });

  // 2. Loan history records for this asset code
  if (asset.code && Array.isArray(loans)) {
    const code = String(asset.code).trim().toLowerCase();
    const assetLoans = loans.filter((l) => String(l.assetCode || '').trim().toLowerCase() === code);

    assetLoans.forEach((l) => {
      // Loan checkout / pickup event
      const startDate = readableLoanDate(l.pickupDate || l.startDate || l.loanDate);
      if (startDate) {
        addEntry({
          id: `loan-out-${l.id}`,
          date: startDate,
          previousOwner: normalizeHolder(l.previousOwner) || DEFAULT_OWNER,
          newOwner: l.assignee || l.borrower || 'Borrower',
          department: l.department || '',
          location: l.location || asset.location || '',
          reason: l.purpose ? `Loan: ${l.purpose}` : 'Loan Handover',
          notes: [
            l.knoxId ? `Knox: ${l.knoxId}` : '',
            l.dueDate ? `Due: ${readableLoanDate(l.dueDate)}` : '',
            l.status ? `Status: ${l.status}` : '',
          ].filter(Boolean).join(' • '),
          isLoan: true,
          loanStatus: l.status || (l.returnDate ? 'Returned' : 'Active'),
        });
      }

      // Loan return event: when returned, holder name will be 'IT Department'
      const returnDate = readableLoanDate(l.returnDate || l.returnedDate);
      if (returnDate || l.status === 'Returned') {
        const retDate = returnDate || l.updated || l.createdAt || startDate || '';
        addEntry({
          id: `loan-in-${l.id}`,
          date: retDate,
          previousOwner: l.assignee || l.borrower || 'Borrower',
          newOwner: DEFAULT_OWNER,
          department: 'IT',
          location: l.location || asset.location || 'IT Store',
          reason: 'Loan Returned',
          notes: `Returned to IT Department (was borrowed by ${l.assignee || l.borrower || 'borrower'})`,
          isLoan: true,
          loanStatus: 'Returned',
        });
      }
    });
  }

  // 3. Ensure the current holder is represented in the timeline
  if (asset.owner && asset.owner.trim() !== '') {
    const normCurrentOwner = normalizeHolder(asset.owner);
    const hasCurrentOwnerEntry = latest && normalizeHolder(latest.newOwner).toLowerCase() === normCurrentOwner.toLowerCase();

    if (!hasCurrentOwnerEntry) {
      addEntry({
        id: `current-owner-${asset.id || asset.code}`,
        date: asset.updated || asset.issuedDate || latest?.date || '',
        isCurrentCustody: true,
        previousOwner: latest?.newOwner || 'None',
        newOwner: normCurrentOwner,
        location: asset.location || '',
        department: asset.department || '',
        reason: isItDepartment(normCurrentOwner) ? 'IT custody recorded' : 'Assigned',
        notes: isItDepartment(normCurrentOwner) ? 'Current IT custody confirmed from Available status; earlier return date was not recorded.' : asset.notes || '',
        isLoan: false,
      });
    }
  }

  // 4. Sort ascending (oldest first) to chain and repair continuity
  const compare = (a, b) => dates.get(a).localeCompare(dates.get(b))
    || Number(Boolean(a.isCurrentCustody)) - Number(Boolean(b.isCurrentCustody));
  const sortedAsc = entries.sort(compare);

  for (let i = 0; i < sortedAsc.length; i++) {
    const current = sortedAsc[i];
    current.previousOwner = normalizeHolder(current.previousOwner);
    current.newOwner = normalizeHolder(current.newOwner);

    if (i === 0) {
      // The very first event in the life of this asset
      if (!current.previousOwner || current.previousOwner === 'Unassigned') {
        current.previousOwner = current.isLoan ? DEFAULT_OWNER : 'None';
      }
    } else {
      const priorEvent = sortedAsc[i - 1];
      const priorHolder = priorEvent.newOwner || DEFAULT_OWNER;

      // If previous holder is 'None', empty, or unassigned, but someone (e.g. IT Department)
      // held the laptop immediately before, chain it!
      if (!current.previousOwner || current.previousOwner === 'None' || current.previousOwner === 'Unassigned') {
        current.previousOwner = priorHolder;
      }

      // If reason was 'Initial assignment' but this event occurred after earlier loans/assignments:
      if (current.reason === 'Initial assignment') {
        current.reason = 'Assigned';
      }
    }
  }

  // 5. Sort chronologically descending (latest first) for display
  return sortedAsc.sort((a, b) => compare(b, a));
}
