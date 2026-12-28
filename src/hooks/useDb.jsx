import { renameLoanAssetReferences } from '../../shared/assetReferences.js';
import { importRegisterAssets, mergeInventory } from '../lib/inventoryImports.js';
import { handoverAssets, mergeSavedRows } from '../lib/inventoryUpdates.js';
import { custodyStatusForBorrower } from '../../shared/loanRules.js';
import { applyAssetActivity } from '../lib/overviewAssets';
import { departmentDirectoryNames } from '../../shared/departmentDirectory.js';
import { DEFAULT_OWNER } from '../../shared/referenceData.js';
import { getAssetLocationAfterReturn, normalizeLocation, getAssetStatusAfterReturn } from "../../shared/assetRules.js";
import { createContext, useContext, useState, useCallback, useEffect, useMemo, useRef } from 'react';
import {
  loadDb,
  saveDb as persistDb,
  saveImportBackup,
  loadImportBackup,
  clearImportBackup,
  hasImportBackup as checkBackup,
  loadTransferReasons,
  saveTransferReasons,
} from '../lib/db';
import { todayIso, isLoanOverdue } from '../lib/utils';
import { reconcileAllAssets, createOwnershipEntry, validateAssetStatus, normalizeCachedAsset } from '../lib/assetIntegrity';
import { DEFAULT_TRANSFER_REASONS } from '../lib/constants';
import { normalizeLoanEndDate } from '../lib/loanEquipment';
import { api } from '../lib/api';
import { normalizeDatabaseLocations, remapDatabaseLocation } from '../lib/databaseLocations';
import { issuedEquipmentFor, hasEquipment } from '../../shared/equipment.js';
import { getReturnStatus, linkedReturnParts, returnedDeviceCodes, splitReturnedEquipment } from '../../shared/returnedEquipment.js';


const DbContext = createContext(null);

export function DbProvider({ children }) {
  const [db, setDbState] = useState(() => {
    const raw = normalizeDatabaseLocations(loadDb());
    if (!raw) return raw;
    const loans = (raw.loans || []).map(normalizeLoanEndDate);
    const categories = raw.categories || [...new Set((raw.assets || []).map((asset) => asset.category).filter(Boolean))]
      .map((name, index) => ({ id: 'local-cat-' + index, name }));
    const initial = { ...raw, loans, categories, departments: departmentDirectoryNames(raw) };
    if (!raw.assets || !raw.loans) return initial;
    return { ...initial, assets: reconcileAllAssets(raw.assets.map(normalizeCachedAsset), loans) };
  });

  const dbRevision = useRef(0);
  const setDb = useCallback((update) => {
    dbRevision.current += 1;
    setDbState((previous) => {
      const updated = typeof update === 'function' ? update(previous) : update;
      if (updated === previous) return previous;
      const next = normalizeDatabaseLocations(updated);
      return next ? { ...next, departments: departmentDirectoryNames(next) } : next;
    });
  }, []);

  const [transferReasons, setTransferReasons] = useState(() => {
    return loadTransferReasons() || DEFAULT_TRANSFER_REASONS;
  });

  const addTransferReason = useCallback((newReason) => {
    const trimmed = String(newReason || '').trim();
    if (!trimmed) return;
    setTransferReasons((prev) => {
      if (prev.some((r) => r.toLowerCase() === trimmed.toLowerCase())) return prev;
      const next = [...prev, trimmed];
      saveTransferReasons(next);
      return next;
    });
  }, []);

  const removeTransferReason = useCallback((reasonToRemove) => {
    setTransferReasons((prev) => {
      const next = prev.filter((r) => r !== reasonToRemove);
      saveTransferReasons(next);
      return next;
    });
  }, []);

  // Auto-persist every change to localStorage (local cache)
  useEffect(() => {
    persistDb(db);
  }, [db]);

  // Synchronize with central corporate intranet SQLite server database
  useEffect(() => {
    let active = true;

    const fetchLatestFromServer = async () => {
      // Only sync if user is signed in
      const token = typeof window !== 'undefined' ? localStorage.getItem('starplusenergy-token') : null;
      const authUser = typeof window !== 'undefined' ? localStorage.getItem('starplusenergy-auth-user') : null;
      if (!token && !authUser) return;

      const requestedRevision = dbRevision.current;
      try {
        const [res, categoryRes, statusRes] = await Promise.all([
          api.exchange.exportData(),
          api.directory.getCategories().catch(() => null),
          api.directory.getStatuses().catch(() => null),
        ]);
        if (!active || requestedRevision !== dbRevision.current || !res?.success || !res?.db) return;
        const serverDb = res.db;

        // Server snapshots, including empty collections, are authoritative.
        // Refreshes never import browser cache or bundled sample data.
        setDb((prev) => ({
          ...prev,
          assets: reconcileAllAssets(serverDb.assets || [], serverDb.loans || []),
          loans: serverDb.loans || [],
          employees: serverDb.employees || [],
          departments: serverDb.departments || [],
          locations: serverDb.locations || [],
          categories: categoryRes?.categories ?? prev.categories,
          statuses: statusRes?.statuses ?? prev.statuses,
        }));
      } catch (err) {
        // Operates smoothly offline/from local cache if server is offline
      }
    };

    fetchLatestFromServer();

    // Re-synchronize when user returns to this tab so edits from other intranet hosts appear immediately
    window.addEventListener('focus', fetchLatestFromServer);

    // Periodic sync every 15s across corporate intranet hosts
    const interval = setInterval(fetchLatestFromServer, 15000);

    return () => {
      active = false;
      window.removeEventListener('focus', fetchLatestFromServer);
      clearInterval(interval);
    };
  }, []);

  /* ── Asset operations ───────────────────────────── */

  const addAsset = useCallback(async (asset) => {
    const validated = validateAssetStatus(asset);
    const initialHistory = validated.owner
      ? [createOwnershipEntry({ previousOwner: 'None', newOwner: validated.owner, reason: validated.owner === DEFAULT_OWNER ? 'IT custody recorded' : 'Initial assignment' })]
      : [];
    const newAsset = {
      id: asset.id || crypto.randomUUID(),
      ...validated,
      ownershipHistory: validated.ownershipHistory || initialHistory,
      updated: todayIso(),
    };
    const { asset: savedAsset } = await api.assets.create(newAsset);
    setDb((previous) => ({
      ...previous,
      assets: [{ ...newAsset, ...savedAsset }, ...previous.assets.filter((item) => item.id !== newAsset.id)],
    }));
  }, [setDb]);

  const updateAsset = useCallback(async (id, changes) => {
    const result = await api.assets.update(id, changes);
    setDb((prev) => {
      const previousAsset = prev.assets.find((asset) => asset.id === id);
      const savedChanges = { ...changes, ...result.asset };
      const loans = previousAsset && savedChanges.code && previousAsset.code !== savedChanges.code
        ? prev.loans.map((loan) => renameLoanAssetReferences(loan, previousAsset.code, savedChanges.code))
        : prev.loans;
      return {
        ...prev,
        loans: mergeSavedRows(loans, result.loans, { replace: true }),
        assets: prev.assets.map((a) => {
          if (a.id !== id) return a;
          let ownershipHistory = result.asset.ownershipHistory || a.ownershipHistory || [];
          if (!result.asset.ownershipHistory && savedChanges.owner !== undefined && savedChanges.owner !== a.owner) {
            ownershipHistory = [
              createOwnershipEntry({
                previousOwner: a.owner || 'None',
                newOwner: savedChanges.owner || 'None',
                reason: savedChanges.owner ? (a.owner ? 'Transferred' : 'Assigned') : 'Unassigned',
              }),
              ...ownershipHistory,
            ];
          }
          return validateAssetStatus({
            ...a,
            ...savedChanges,
            ownershipHistory,
            updated: todayIso(),
          });
        }),
      };
    });
    return result.asset;
  }, []);

  /**
   * Explicitly change the ownership of an asset and record it in the asset's ownership history.
   */
  const changeAssetOwner = useCallback(async (assetId, transfer) => {
    const result = await api.assets.transfer(assetId, transfer);
    setDb((previous) => {
      const loans = mergeSavedRows(previous.loans, result.loans, { replace: true });
      const location = result.asset.location;
      return {
        ...previous,
        assets: previous.assets.map((asset) => asset.id === assetId ? { ...asset, ...result.asset } : asset),
        loans,
        locations: location && !previous.locations.includes(location) ? [...previous.locations, location] : previous.locations,
        employees: result.asset.owner && result.asset.owner !== DEFAULT_OWNER && !previous.employees.some((employee) => employee.name.toLowerCase() === result.asset.owner.toLowerCase())
          ? [...previous.employees, { name: result.asset.owner, department: result.asset.department || '', position: 'Staff' }] : previous.employees,
      };
    });
    return result.asset;
  }, []);

  const deleteAsset = useCallback(async (id) => {
    await api.assets.delete(id);
    setDb((previous) => ({ ...previous, assets: previous.assets.filter((asset) => asset.id !== id) }));
  }, []);

  const deleteAssets = useCallback(async (ids) => {
    await api.assets.batchDelete(ids);
    const removed = new Set(ids);
    setDb((previous) => ({ ...previous, assets: previous.assets.filter((asset) => !removed.has(asset.id)) }));
  }, []);

  const batchUpdateAssets = useCallback((ids, changes) => {
    const idSet = ids instanceof Set ? ids : new Set(ids);
    setDb((prev) => ({
      ...prev,
      assets: prev.assets.map((a) =>
        idSet.has(a.id) ? validateAssetStatus({ ...a, ...changes, updated: todayIso() }) : a,
      ),
    }));
    api.assets.batchUpdate([...idSet], changes).then((result) => setDb((previous) => {
      const loans = mergeSavedRows(previous.loans, result.loans, { replace: true });
      return { ...previous, assets: applyAssetActivity(previous.assets, result.assetActivity), loans };
    })).catch((err) => console.warn('Could not sync batch asset update to server:', err.message));
  }, []);

  /** Append assets or update existing ones if overwriteAssets is true. Saves a restore point. */
  const importAssets = useCallback((newAssets, overwriteAssets = false) => {
    setDb((prev) => {
      saveImportBackup(prev);
      return importRegisterAssets(prev, newAssets, overwriteAssets);
    });

    return api.exchange.importData({ assets: newAssets, overwrite: overwriteAssets })
      .catch((err) => {
        console.warn('Could not sync imported assets to server:', err.message);
        return { success: false, error: err.message };
      });
  }, []);

  /* ── Loan operations ────────────────────────────── */

  const addLoan = useCallback((loanData, assetUpdates, newEmployee) => {
    const loanId = loanData.id || crypto.randomUUID();
    const effectiveLoan = normalizeLoanEndDate({
      id: loanId,
      ...loanData,
      status: loanData.status || (isLoanOverdue(loanData) ? 'Overdue' : (loanData.pickupDate ? 'Active' : 'Scheduled')),
      isArchived: Boolean(loanData.returnDate || loanData.returnedDate),
    });

    setDb((prev) => {
      const nextAssets = handoverAssets(prev.assets, effectiveLoan, assetUpdates);
      const nextEmployees = [...prev.employees];
      if (newEmployee?.name && !prev.employees.some((e) => e.name.toLowerCase() === newEmployee.name.toLowerCase())) {
        nextEmployees.push(newEmployee);
      }
      return {
        ...prev,
        assets: nextAssets,
        loans: [effectiveLoan, ...prev.loans],
        employees: nextEmployees,
        locations: effectiveLoan.location ? [...new Set([...(prev.locations || []), effectiveLoan.location])] : prev.locations,
      };
    });

    api.loans.create(effectiveLoan).then((result) => setDb((previous) => ({
      ...previous,
      assets: applyAssetActivity(previous.assets, result.assetActivity),
      loans: previous.loans.map((loan) => loan.id === effectiveLoan.id ? { ...loan, ...result.loan } : loan),
    }))).catch((err) => console.warn('Could not sync loan creation to server:', err.message));
  }, []);

  const addLoans = useCallback(async (drafts) => {
    const { loans, assets, employees } = await api.loans.batchCreate(drafts);
    const merge = (current, saved) => mergeSavedRows(current, saved, { prepend: true });
    setDb((previous) => ({
      ...previous,
      loans: merge(previous.loans, loans),
      assets: merge(previous.assets, assets),
      employees: merge(previous.employees, employees),
      locations: [...new Set([...previous.locations, ...loans.map((loan) => loan.location), ...assets.map((asset) => asset.location)].filter(Boolean))],
    }));
    return loans;
  }, [setDb]);

  const applyLoanUpdate = useCallback(({ loan, assets }) => {
    setDb((previous) => ({
      ...previous,
      loans: mergeSavedRows(previous.loans, [loan]),
      assets: mergeSavedRows(previous.assets, assets),
    }));
    return loan;
  }, [setDb]);

  const updateLoan = useCallback(async (id, changes) => {
    return applyLoanUpdate(await api.loans.update(id, changes));
  }, [applyLoanUpdate]);

  const pickupLoan = useCallback(async (id, pickupDate, details = {}) => {
    const timestamp = pickupDate || todayIso();
    const result = await api.loans.pickup(id, { pickupDate: timestamp, ...details });
    setDb((prev) => {
      const loan = prev.loans.find((l) => l.id === id);
      if (!loan) return prev;
      const merged = {
        ...loan,
        ...details,
        pickupDate: timestamp,
      };
      if (details.equipment) {
        merged.equipment = {
          ...(loan.equipment || {}),
          ...details.equipment,
        };
      }
      const nextLoans = prev.loans.map((l) =>
        l.id === id
          ? {
              ...merged,
              ...result.loan,
              readyForPickup: false,
              status: isLoanOverdue({ ...merged, pickupDate: timestamp, returnDate: '', returnedDate: '' }) ? 'Overdue' : 'Active',
            }
          : l,
      );
      const nextAssets = handoverAssets(prev.assets, merged);
      return { ...prev, loans: nextLoans, assets: applyAssetActivity(nextAssets, result.assetActivity) };
    });
  }, []);

  const setLoanReadyForPickup = useCallback(async (id, ready) => {
    const { loan, cabinetAsset } = await api.loans.setReadyForPickup(id, ready);
    setDb((prev) => ({
      ...prev,
      loans: prev.loans.map((item) => item.id === id ? { ...item, ...loan } : item),
      assets: cabinetAsset ? prev.assets.map((asset) => asset.id === cabinetAsset.id ? { ...asset, ...cabinetAsset } : asset) : prev.assets,
    }));
  }, [setDb]);

  const revertPickup = useCallback(async (id) => {
    return applyLoanUpdate(await api.loans.revertPickup(id));
  }, [applyLoanUpdate]);

  const returnLoan = useCallback((id, returnDate, details = {}) => {
    const timestamp = returnDate || todayIso();
    const sourceLoan = db?.loans?.find((loan) => loan.id === id);
    const issuedEquipment = sourceLoan ? issuedEquipmentFor(sourceLoan) : {};
    const receivedEquipment = details.returnedEquipment;
    const returnStatus = receivedEquipment ? getReturnStatus(issuedEquipment, receivedEquipment) : details.returnStatus;
    const partialSplit = sourceLoan && receivedEquipment && returnStatus === 'Partial'
      ? splitReturnedEquipment(issuedEquipment, receivedEquipment)
      : null;
    const hasReceivedItems = partialSplit && hasEquipment(partialSplit.returned);
    const optimisticRemainingId = partialSplit?.hasRemaining && hasReceivedItems
      ? `local-return-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`
      : '';
    const returnGroupId = optimisticRemainingId ? `return-local-${optimisticRemainingId}` : '';
    setDb((prev) => {
      const loan = prev.loans.find((l) => l.id === id);
      if (!loan) return prev;
      const merged = {
        ...loan,
        ...details,
        returnDate: timestamp,
        returnedDate: timestamp,
        status: 'Returned',
        isArchived: true,
      };
      if (returnStatus) merged.returnStatus = returnStatus;
      if (details.equipment) {
        merged.equipment = {
          ...(loan.equipment || {}),
          ...details.equipment,
        };
      }
      let nextLoans;
      if (optimisticRemainingId && partialSplit) {
        const parts = linkedReturnParts(partialSplit, loan, optimisticRemainingId, details.note ?? loan.note);
        const completed = {
          ...merged,
          ...parts.completed,
          returnedEquipment: parts.completed.equipment,
          returnStatus: 'Complete',
          returnGroupId,
          returnRemainingId: optimisticRemainingId,
        };
        const remaining = {
          ...loan,
          id: optimisticRemainingId,
          ...parts.remaining,
          returnDate: '',
          returnedDate: '',
          status: isLoanOverdue(loan) ? 'Overdue' : 'Active',
          returnedEquipment: null,
          returnStatus: 'Partial',
          isArchived: false,
          readyForPickup: false,
          returnGroupId,
          returnParentId: loan.id,
          returnRemainingId: '',
        };
        nextLoans = prev.loans.flatMap((record) => record.id === id ? [completed, remaining] : [record]);
      } else {
        nextLoans = prev.loans.map((record) => record.id === id ? merged : record);
      }
      const expectedAssetCode = loan.assetCode || loan.equipment?.Laptop || '';
      const returnedCodes = returnedDeviceCodes(partialSplit?.returned || receivedEquipment, details.returnedAssetCode, expectedAssetCode);
      const returnedAssetCodes = new Set([...returnedCodes].map((code) => code.toLowerCase()));
      const isReturnedAsset = (code) => returnedAssetCodes.has(String(code || '').trim().toLowerCase());
      const nextAssets = prev.assets.map((a) => {
        if (isReturnedAsset(a.code)) {
          const returnEntry = createOwnershipEntry({
            previousOwner: a.owner || details.assignee || loan.assignee || 'Borrower',
            newOwner: DEFAULT_OWNER,
            department: 'IT',
            location: getAssetLocationAfterReturn(a.status),
            reason: 'Device Returned',
            notes: details.note || `Returned to IT Department by ${details.assignee || loan.assignee || 'borrower'}`,
            date: timestamp.replace('T', ' '),
          });
          return {
            ...a,
            status: getAssetStatusAfterReturn(a.status),
            location: getAssetLocationAfterReturn(a.status),
            owner: DEFAULT_OWNER,
            department: '',
            ownershipHistory: [returnEntry, ...(a.ownershipHistory || [])],
            updated: todayIso(),
          };
        }
        if (isReturnedAsset(expectedAssetCode) === false && expectedAssetCode && String(a.code || '').trim().toLowerCase() === String(expectedAssetCode).trim().toLowerCase()) {
          return {
            ...a,
            status: custodyStatusForBorrower(loan.assigneeType),
            owner: loan.assignee || a.owner,
            updated: todayIso(),
          };
        }
        return a;
      });
      return { ...prev, loans: nextLoans, assets: nextAssets };
    });

    api.loans.returnLoan(id, { returnDate: timestamp, ...details }).then((result) => setDb((previous) => {
      const current = optimisticRemainingId
        ? previous.loans.filter((loan) => loan.id !== optimisticRemainingId)
        : previous.loans;
      const loans = mergeSavedRows(current, [result.loan, result.remainingLoan].filter(Boolean));
      return { ...previous, assets: applyAssetActivity(previous.assets, result.assetActivity), loans };
    })).catch((err) => console.warn('Could not sync loan return to server:', err.message));
  }, [db]);

  const unarchiveLoan = useCallback((id) => {
    setDb((prev) => {
      const loan = prev.loans.find((l) => l.id === id);
      if (!loan) return prev;
      const nextLoans = prev.loans.map((l) =>
        l.id === id
          ? {
              ...l,
              returnDate: '',
              returnedDate: '',
              returnedEquipment: null,
              returnStatus: '',
              readyForPickup: false,
              status: isLoanOverdue({ ...l, returnDate: '', returnedDate: '' })
                ? 'Overdue'
                : l.pickupDate ? 'Active' : 'Scheduled',
              isArchived: false,
            }
          : l,
      );
      const nextAssets = prev.assets.map((a) =>
        a.code === loan.assetCode
          ? {
              ...a,
              status: loan.pickupDate ? custodyStatusForBorrower(loan.assigneeType) : 'Available',
              owner: loan.pickupDate ? loan.assignee : '',
              updated: todayIso(),
            }
          : a,
      );
      return { ...prev, loans: nextLoans, assets: nextAssets };
    });

    api.loans.unarchive(id).catch((err) => console.warn('Could not sync loan unarchive to server:', err.message));
  }, []);

  const deleteLoan = useCallback((id) => {
    setDb((prev) => {
      const loan = prev.loans.find((l) => l.id === id);
      if (!loan) return prev;
      const nextLoans = prev.loans.filter((l) => l.id !== id);

      // If no other active loan uses this asset, restore asset to Available
      let nextAssets = prev.assets;
      const hasOtherActiveLoan = nextLoans.some(
        (l) =>
          l.assetCode === loan.assetCode &&
          (l.status === 'Active' || l.pickupDate) &&
          !l.returnDate &&
          !l.returnedDate,
      );
      if (!hasOtherActiveLoan) {
        nextAssets = prev.assets.map((a) =>
          a.code === loan.assetCode
            ? { ...a, status: getAssetStatusAfterReturn(a.status), owner: '', updated: todayIso() }
            : a,
        );
      }
      return { ...prev, loans: nextLoans, assets: nextAssets };
    });

    api.loans.delete(id).catch((err) => console.warn('Could not sync loan deletion to server:', err.message));
  }, []);

  /* ── Import / Revert ────────────────────────────── */

  const importDb = useCallback(async (newDb) => {
    const incomingLoans = (newDb.loans || []).map(normalizeLoanEndDate);
    setDb((prev) => {
      saveImportBackup(prev);
      const reconciledAssets = reconcileAllAssets(newDb.assets || [], incomingLoans);
      return {
        ...newDb,
        loans: incomingLoans,
        assets: reconciledAssets,
      };
    });

    try {
      return await api.exchange.importData({
        assets: newDb.assets || [],
        loans: incomingLoans,
        overwrite: true,
      });
    } catch (err) {
      console.warn('Could not sync imported database to server:', err.message);
      return { success: false, error: err.message };
    }
  }, []);

  const mergeImportData = useCallback(({ assets: incomingAssets = [], loans: incomingLoans = [] }) => {
    const normalizedLoans = incomingLoans.map(normalizeLoanEndDate);
    setDb((prev) => {
      saveImportBackup(prev);
      return mergeInventory(prev, incomingAssets, normalizedLoans);
    });

    return api.exchange.importData({ assets: incomingAssets, loans: normalizedLoans, overwrite: true })
      .catch((err) => {
        console.warn('Could not sync merge import to server:', err.message);
        return { success: false, error: err.message };
      });
  }, []);

  const revertImport = useCallback(() => {
    const backup = loadImportBackup();
    if (!backup) return false;
    setDb(backup);
    clearImportBackup();
    api.exchange.revert().catch((err) => console.warn('Could not sync revert import to server:', err.message));
    return true;
  }, []);

  /**
   * Manual verification and synchronization: reconciles all assets against latest loan states
   */
  const verifyAndSyncAssets = useCallback(() => {
    setDb((prev) => {
      const reconciled = reconcileAllAssets(prev.assets, prev.loans);
      return { ...prev, assets: reconciled };
    });
  }, []);

  const addCategory = useCallback(async (name) => {
    const result = await api.directory.addCategory(String(name || '').trim());
    setDb((prev) => ({ ...prev, categories: [...(prev.categories || []), result.category] }));
    return result.category;
  }, []);

  const addStatus = useCallback(async (name) => {
    const result = await api.directory.addStatus(String(name || '').trim());
    setDb((prev) => ({ ...prev, statuses: [...(prev.statuses || []), result.status] }));
    return result.status;
  }, []);

  const renameCategory = useCallback(async (id, name) => {
    const result = await api.directory.renameCategory(id, String(name || '').trim());
    setDb((prev) => {
      const oldName = prev.categories?.find((category) => category.id === id)?.name;
      return {
        ...prev,
        categories: (prev.categories || []).map((category) => category.id === id ? result.category : category),
        assets: prev.assets.map((asset) => asset.category === oldName ? { ...asset, category: result.category.name } : asset),
      };
    });
  }, []);

  const deleteCategory = useCallback(async (id) => {
    await api.directory.deleteCategory(id);
    setDb((prev) => ({ ...prev, categories: (prev.categories || []).filter((category) => category.id !== id) }));
  }, []);

  const addLocation = useCallback(async (name) => {
    const result = await api.directory.addLocation(String(name || '').trim());
    setDb((prev) => ({ ...prev, locations: [...new Set([...(prev.locations || []), result.location.name])] }));
    return result.location.name;
  }, []);

  const addDepartment = useCallback(async (name) => {
    const result = await api.directory.addDepartment(String(name || '').trim());
    setDb((prev) => ({ ...prev, departments: [...new Set([...(prev.departments || []), result.department.name])] }));
    return result.department.name;
  }, []);

  const renameDepartment = useCallback(async (currentName, name) => {
    const result = await api.directory.renameDepartment(currentName, String(name || '').trim());
    setDb((prev) => ({ ...prev, departments: (prev.departments || []).map((item) => item === currentName ? result.department.name : item) }));
  }, []);

  const deleteDepartment = useCallback(async (name) => {
    await api.directory.deleteDepartment(name);
    setDb((prev) => ({ ...prev, departments: (prev.departments || []).filter((item) => item !== name) }));
  }, []);

  const renameLocation = useCallback(async (currentName, name) => {
    const result = await api.directory.renameLocation(currentName, String(name || '').trim());
    setDb((prev) => remapDatabaseLocation(prev, result.previousName || currentName, result.location.name));
    return result;
  }, []);

  const deleteLocation = useCallback(async (name) => {
    await api.directory.deleteLocation(name);
    setDb((prev) => ({ ...prev, locations: (prev.locations || []).filter((item) => normalizeLocation(item, '').toLowerCase() !== normalizeLocation(name, '').toLowerCase()) }));
  }, []);

  const value = useMemo(() => ({
    db,
    setDb,
    addCategory,
    addStatus,
    renameCategory,
    deleteCategory,
    addLocation,
    addDepartment,
    renameDepartment,
    deleteDepartment,
    renameLocation,
    deleteLocation,
    addAsset,
    updateAsset,
    changeAssetOwner,
    deleteAsset,
    deleteAssets,
    batchUpdateAssets,
    importAssets,
    verifyAndSyncAssets,
    transferReasons,
    addTransferReason,
    removeTransferReason,
    addLoan,
    addLoans,
    updateLoan,
    pickupLoan,
    setLoanReadyForPickup,
    revertPickup,
    returnLoan,
    unarchiveLoan,
    deleteLoan,
    importDb,
    mergeImportData,
    revertImport,
    hasBackup: checkBackup,
  }), [
    db,
    addCategory,
    addStatus,
    renameCategory,
    deleteCategory,
    addLocation,
    addDepartment,
    renameDepartment,
    deleteDepartment,
    renameLocation,
    deleteLocation,
    addAsset,
    updateAsset,
    changeAssetOwner,
    deleteAsset,
    deleteAssets,
    batchUpdateAssets,
    importAssets,
    verifyAndSyncAssets,
    transferReasons,
    addTransferReason,
    removeTransferReason,
    addLoan,
    addLoans,
    updateLoan,
    pickupLoan,
    setLoanReadyForPickup,
    revertPickup,
    returnLoan,
    unarchiveLoan,
    deleteLoan,
    importDb,
    mergeImportData,
    revertImport,
  ]);

  return <DbContext.Provider value={value}>{children}</DbContext.Provider>;
}

export function useDb() {
  const ctx = useContext(DbContext);
  if (!ctx) throw new Error('useDb must be used within <DbProvider>');
  return ctx;
}
