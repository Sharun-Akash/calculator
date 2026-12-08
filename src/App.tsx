import { useState, useEffect, useRef } from 'react';
import {
  FaTrash, FaPlus, FaMinus, FaCopy, FaCog, FaTimes,
  FaClipboardList, FaArchive, FaSave, FaCheck, FaCalendarAlt,
  FaWhatsapp, FaLayerGroup, FaBoxOpen, FaTags, FaUserPlus,
  FaUsers, FaEye, FaEyeSlash
} from 'react-icons/fa';

type Mode = 'Normal' | 'ALL' | 'BOX (3)' | 'BOX (6)' | 'BOX (4)' | 'BOX (12)' | 'BOX (24)';
type BillType = 'Bill 1' | 'Bill 2';

interface EntryItem {
  id: number;
  category: string;
  billType: BillType;
  rate: number;
  ticketRate: number;
  mode: Mode;
  originalQty: number;
  multiplier: number;
  effectiveQty: number;
  itemBillAmount: number;
  itemTicket: number;
  itemCommission: number;
}

interface CustomerBill {
  id: string;
  name: string;
  entries: EntryItem[];
  adjustments: Record<BillType, number>;
}

interface RateTier {
  bill1: number;
  bill2: number;
  ticket: number;
}

interface SavedSummary {
  id: string;
  name: string;
  date: string;
  summaryText: string;
  entries?: EntryItem[];
  isGrandTotal?: boolean;
}

const DEFAULT_RATES: Record<string, RateTier[]> = {
  '1D': [{ bill1: 11.00, bill2: 11.00, ticket: 10.50 }],
  '2D': [{ bill1: 11.50, bill2: 11.50, ticket: 10.50 }],
  '3D': [
    { bill1: 10.00, bill2: 10.00, ticket: 8.50 },
    { bill1: 22.00, bill2: 22.00, ticket: 20.00 },
    { bill1: 28.00, bill2: 28.00, ticket: 25.00 },
    { bill1: 55.00, bill2: 55.00, ticket: 50.00 },
  ],
  '4D': [
    { bill1: 18.00, bill2: 18.00, ticket: 15.00 },
    { bill1: 49.00, bill2: 49.00, ticket: 45.00 },
    { bill1: 98.00, bill2: 98.00, ticket: 90.00 },
  ]
};

const MULTIPLIERS: Record<string, number> = {
  'Normal': 1,
  'ALL': 3,
  'BOX (3)': 3,
  'BOX (4)': 4,
  'BOX (6)': 6,
  'BOX (12)': 12,
  'BOX (24)': 24,
};

const getTodayDateString = () => {
  const today = new Date();
  return `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
};

const normalizeRates = (raw: unknown): Record<string, RateTier[]> => {
  if (!raw || typeof raw !== 'object') return DEFAULT_RATES;
  const result: Record<string, RateTier[]> = {};
  for (const [cat, tiers] of Object.entries(raw as Record<string, unknown[]>)) {
    if (Array.isArray(tiers)) {
      result[cat] = tiers.map((t) => {
        const tier = t as Record<string, number>;
        const bill1 = tier.bill1 ?? tier.coll ?? 0;
        const bill2 = tier.bill2 ?? tier.coll ?? bill1;
        const ticket = tier.ticket ?? tier.base ?? 0;
        return { bill1, bill2, ticket };
      });
    }
  }
  return Object.keys(result).length > 0 ? result : DEFAULT_RATES;
};

const normalizeEntry = (raw: unknown): EntryItem => {
  const e = raw as Record<string, unknown>;
  return {
    id: Number(e.id) || Date.now(),
    category: String(e.category || '3D'),
    billType: (e.billType === 'Bill 2' ? 'Bill 2' : 'Bill 1') as BillType,
    rate: Number(e.rate) || 0,
    ticketRate: Number(e.ticketRate ?? e.baseRate) || 0,
    mode: (e.mode as Mode) || 'Normal',
    originalQty: Number(e.originalQty) || 0,
    multiplier: Number(e.multiplier) || 1,
    effectiveQty: Number(e.effectiveQty) || 0,
    itemBillAmount: Number(e.itemBillAmount ?? e.itemCollection) || 0,
    itemTicket: Number(e.itemTicket ?? e.itemBase) || 0,
    itemCommission: Number(e.itemCommission) || 0,
  };
};

const normalizeCustomers = (raw: unknown): CustomerBill[] => {
  if (!Array.isArray(raw) || raw.length === 0) {
    return [{ id: '1', name: 'Customer 1', entries: [], adjustments: { 'Bill 1': 0, 'Bill 2': 0 } }];
  }
  return raw.map((c) => {
    const cust = c as Record<string, unknown>;
    const rawAdj = (cust.adjustments as Record<string, unknown>) || {};
    return {
      id: String(cust.id || Date.now()),
      name: String(cust.name || 'Customer'),
      entries: Array.isArray(cust.entries) ? cust.entries.map(normalizeEntry) : [],
      adjustments: {
        'Bill 1': Number(rawAdj['Bill 1']) || 0,
        'Bill 2': Number(rawAdj['Bill 2']) || 0,
      },
    };
  });
};

const normalizeArchives = (raw: unknown): SavedSummary[] => {
  if (!Array.isArray(raw)) return [];
  return raw.map((a) => {
    const arc = a as SavedSummary;
    return {
      ...arc,
      entries: Array.isArray(arc.entries) ? arc.entries.map(normalizeEntry) : undefined,
    };
  });
};

export default function App() {
  const [ratesConfig, setRatesConfig] = useState<Record<string, RateTier[]>>(() => {
    const savedRates = localStorage.getItem('customRates');
    if (savedRates) {
      try { return normalizeRates(JSON.parse(savedRates)); } catch { /* fallback */ }
    }
    return DEFAULT_RATES;
  });

  const [customers, setCustomers] = useState<CustomerBill[]>(() => {
    const saved = localStorage.getItem('multiCustomerBills');
    if (saved) {
      try { return normalizeCustomers(JSON.parse(saved)); } catch { /* fallback */ }
    }
    return [{ id: '1', name: 'Customer 1', entries: [], adjustments: { 'Bill 1': 0, 'Bill 2': 0 } }];
  });

  const [activeCustomerId, setActiveCustomerId] = useState<string>(() => {
    return customers[0]?.id || '1';
  });

  const [archives, setArchives] = useState<SavedSummary[]>(() => {
    const saved = localStorage.getItem('archives');
    if (saved) {
      try { return normalizeArchives(JSON.parse(saved)); } catch { /* fallback */ }
    }
    return [];
  });

  const [currentQty, setCurrentQty] = useState<number>(0);
  const [adjustmentInput, setAdjustmentInput] = useState<string>('');
  const [category, setCategory] = useState('3D');
  const [tierIndex, setTierIndex] = useState<number>(1);
  const [billType, setBillType] = useState<BillType>('Bill 1');
  const [mode, setMode] = useState<Mode>('Normal');
  const [hideCommission, setHideCommission] = useState<boolean>(false);

  const [showSummary, setShowSummary] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [tempRates, setTempRates] = useState<Record<string, RateTier[]>>(DEFAULT_RATES);
  const [showArchives, setShowArchives] = useState(false);

  const [showSavePrompt, setShowSavePrompt] = useState(false);
  const [saveMode, setSaveMode] = useState<'single' | 'combined'>('single');
  const [summaryName, setSummaryName] = useState('');
  const [clearAfterSave, setClearAfterSave] = useState(true);
  const [archiveDateFilter, setArchiveDateFilter] = useState<string>('');
  const [archiveTab, setArchiveTab] = useState<'Normal' | 'Grand'>('Normal');

  // Grand Total State
  const [selectedArchives, setSelectedArchives] = useState<Set<string>>(new Set());
  const [showGrandTotalModal, setShowGrandTotalModal] = useState(false);
  const [grandTotalText, setGrandTotalText] = useState('');
  const [grandTotalEntries, setGrandTotalEntries] = useState<EntryItem[]>([]);

  // Custom Alerts & Confirms State
  const [toastMessage, setToastMessage] = useState('');
  const [confirmDialog, setConfirmDialog] = useState<{ message: string; onConfirm: () => void } | null>(null);

  const inputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Active customer helper
  const activeCustomer = customers.find(c => c.id === activeCustomerId) || customers[0];
  const allCustomerEntries = activeCustomer ? activeCustomer.entries : [];
  const visibleEntries = allCustomerEntries.filter(e => e.billType === billType);
  const currentAdjustment = activeCustomer?.adjustments?.[billType] || 0;

  useEffect(() => {
    localStorage.setItem('multiCustomerBills', JSON.stringify(customers));
  }, [customers]);

  useEffect(() => {
    localStorage.setItem('archives', JSON.stringify(archives));
  }, [archives]);

  const allOrderedRates = Object.entries(ratesConfig).flatMap(([cat, rates]) =>
    rates.map((r, idx) => ({
      cat,
      idx,
      rate: billType === 'Bill 1' ? r.bill1 : r.bill2,
      tier: r,
    }))
  );

  const firstRowRates = allOrderedRates.slice(0, 5);
  const secondRowRates = allOrderedRates.slice(5);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(''), 3000);
  };

  // Inline Customer Rename State
  const [editingCustId, setEditingCustId] = useState<string | null>(null);
  const [customerNameInput, setCustomerNameInput] = useState('');

  const handleAddCustomer = () => {
    const newId = Date.now().toString();
    const newName = `Customer ${customers.length + 1}`;
    setCustomerNameInput(newName);
    setEditingCustId(newId);
    setCustomers([
      ...customers,
      { id: newId, name: newName, entries: [], adjustments: { 'Bill 1': 0, 'Bill 2': 0 } }
    ]);
    setActiveCustomerId(newId);
    showToast(`Added ${newName}`);
  };

  const handleSaveCustomerName = (id: string) => {
    if (!customerNameInput.trim()) return;
    setCustomers(customers.map(c => c.id === id ? { ...c, name: customerNameInput.trim() } : c));
    setEditingCustId(null);
  };

  const handleRemoveCustomer = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (customers.length <= 1) {
      showToast("You must keep at least one active bill.");
      return;
    }
    setConfirmDialog({
      message: "Close this customer bill?",
      onConfirm: () => {
        const remaining = customers.filter(c => c.id !== id);
        setCustomers(remaining);
        if (activeCustomerId === id) {
          setActiveCustomerId(remaining[0].id);
        }
        setConfirmDialog(null);
        showToast("Customer bill closed");
      }
    });
  };

  const updateActiveEntries = (newEntries: EntryItem[]) => {
    setCustomers(customers.map(c => c.id === activeCustomerId ? { ...c, entries: newEntries } : c));
  };

  const handleApplyAdjustment = (sign: 1 | -1) => {
    const val = parseFloat(adjustmentInput);
    if (isNaN(val) || val <= 0) return;

    const delta = Math.round(val * 100) / 100 * sign;
    setCustomers(prev =>
      prev.map(c => {
        if (c.id !== activeCustomerId) return c;
        const prevAdj = c.adjustments?.[billType] || 0;
        const nextAdj = Math.round((prevAdj + delta) * 100) / 100;
        return {
          ...c,
          adjustments: {
            ...c.adjustments,
            [billType]: nextAdj,
          },
        };
      })
    );
    setAdjustmentInput('');
    showToast(sign === 1 ? `Added ₹${val.toFixed(2)} to ${billType}` : `Lessed ₹${val.toFixed(2)} from ${billType}`);
  };

  const handleResetAdjustment = () => {
    setAdjustmentInput('');
    if (currentAdjustment !== 0) {
      setCustomers(prev =>
        prev.map(c =>
          c.id === activeCustomerId
            ? { ...c, adjustments: { ...c.adjustments, [billType]: 0 } }
            : c
        )
      );
      showToast("Add/Less cleared");
    }
  };

  const handleAdd = (e?: React.FormEvent) => {
    if (e) e.preventDefault();

    if (currentQty > 0) {
      const catTiers = ratesConfig[category] || [];
      const currentRateObj = catTiers[tierIndex] || catTiers[0];
      if (!currentRateObj) return;

      const selectedRate = billType === 'Bill 1' ? currentRateObj.bill1 : currentRateObj.bill2;
      const ticketRate = currentRateObj.ticket;
      const multiplier = MULTIPLIERS[mode] || 1;

      const effectiveQty = currentQty * multiplier;
      const itemBillAmount = Math.round((effectiveQty * selectedRate) * 100) / 100;
      const itemTicket = Math.round((effectiveQty * ticketRate) * 100) / 100;
      const itemCommission = Math.round((itemBillAmount - itemTicket) * 100) / 100;

      const newEntry: EntryItem = {
        id: Date.now(),
        category,
        billType,
        rate: selectedRate,
        ticketRate,
        mode,
        originalQty: currentQty,
        multiplier,
        effectiveQty,
        itemBillAmount,
        itemTicket,
        itemCommission,
      };

      updateActiveEntries([newEntry, ...allCustomerEntries]);
      setCurrentQty(0);
      setMode('Normal');
      if (navigator.vibrate) navigator.vibrate(50);
    }
  };

  const handleUpdateQty = (id: number, newQty: number) => {
    if (isNaN(newQty) || newQty < 0) return;

    const updated = allCustomerEntries.map(entry => {
      if (entry.id === id) {
        const effectiveQty = newQty * entry.multiplier;
        const itemBillAmount = Math.round((effectiveQty * entry.rate) * 100) / 100;
        const itemTicket = Math.round((effectiveQty * entry.ticketRate) * 100) / 100;
        const itemCommission = Math.round((itemBillAmount - itemTicket) * 100) / 100;
        return { ...entry, originalQty: newQty, effectiveQty, itemBillAmount, itemTicket, itemCommission };
      }
      return entry;
    });
    updateActiveEntries(updated);
  };

  const handleDelete = (id: number) => {
    updateActiveEntries(allCustomerEntries.filter(entry => entry.id !== id));
  };

  const handleClearBillEntries = () => {
    setConfirmDialog({
      message: `Clear all ${billType} entries & adjustment for ${activeCustomer.name}?`,
      onConfirm: () => {
        setCustomers(prev =>
          prev.map(c =>
            c.id === activeCustomerId
              ? {
                  ...c,
                  entries: c.entries.filter(e => e.billType !== billType),
                  adjustments: { ...c.adjustments, [billType]: 0 },
                }
              : c
          )
        );
        setConfirmDialog(null);
        showToast(`${billType} entries cleared`);
      }
    });
  };

  const generateSummaryText = (
    sourceEntries: EntryItem[] = visibleEntries,
    isGrandTotal = false,
    customTitle = '',
    adjustmentAmount: number = currentAdjustment
  ) => {
    const now = new Date();
    let text = customTitle
      ? `${customTitle}\n`
      : isGrandTotal
      ? `GRAND TOTAL REPORT (${billType})\nGenerated: ${now.toLocaleDateString()} ${now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}\n\n`
      : `${activeCustomer.name.toUpperCase()} (${billType}) REPORT\nGenerated: ${now.toLocaleDateString()} ${now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}\n\n`;

    let grandBill = 0;
    let grandTicket = 0;
    let grandComm = 0;

    ['1D', '2D', '3D', '4D'].forEach(cat => {
      const catEntries = sourceEntries.filter(e => e.category === cat);
      if (catEntries.length === 0) return;

      text += `${cat}\n`;
      const uniqueRates = [...new Set(catEntries.map(e => e.rate))].sort((a, b) => a - b);

      uniqueRates.forEach(rate => {
        const group = catEntries.filter(e => e.rate === rate);
        const totalQty = group.reduce((sum, e) => sum + e.effectiveQty, 0);
        const totalBill = group.reduce((sum, e) => sum + e.itemBillAmount, 0);
        const totalTicket = group.reduce((sum, e) => sum + e.itemTicket, 0);
        const totalComm = group.reduce((sum, e) => sum + e.itemCommission, 0);

        grandBill += totalBill;
        grandTicket += totalTicket;
        grandComm += totalComm;

        if (hideCommission) {
          text += `Rs.${rate} x ${totalQty} Qty : ${totalBill.toFixed(2)}\n`;
        } else {
          text += `Rs.${rate} x ${totalQty} Qty : ${totalBill.toFixed(2)} - ${totalTicket.toFixed(2)} = ${totalComm.toFixed(2)}\n`;
        }
      });
      text += '\n';
    });

    if (sourceEntries.length > 0 || adjustmentAmount !== 0) {
      const finalBill = Math.round((grandBill + adjustmentAmount) * 100) / 100;
      text += `------------------------\n`;
      text += `TOTALS\n`;
      if (adjustmentAmount !== 0) {
        text += `Subtotal:   Rs.${grandBill.toFixed(2)}\n`;
        text += `Add/Less:   ${adjustmentAmount > 0 ? '+' : '-'}Rs.${Math.abs(adjustmentAmount).toFixed(2)}\n`;
      }
      text += `${billType}:     Rs.${finalBill.toFixed(2)}\n`;
      if (!hideCommission) {
        text += `Ticket:     Rs.${grandTicket.toFixed(2)}\n`;
        text += `Commission: Rs.${grandComm.toFixed(2)}\n`;
      }
    }

    return text.trim();
  };

  const getAllCombinedVisibleEntries = () =>
    customers.flatMap(c => c.entries.filter(e => e.billType === billType));

  const generateAllCustomersCombinedText = () => {
    const allEntries = getAllCombinedVisibleEntries();
    const totalAdjustments = customers.reduce((sum, c) => sum + (c.adjustments?.[billType] || 0), 0);
    const now = new Date();
    let text = `ALL CUSTOMERS COMBINED (${billType})\nGenerated: ${now.toLocaleDateString()} ${now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}\n\n`;

    customers.forEach(cust => {
      const custBillEntries = cust.entries.filter(e => e.billType === billType);
      const custAdj = cust.adjustments?.[billType] || 0;
      if (custBillEntries.length > 0 || custAdj !== 0) {
        text += `=== ${cust.name.toUpperCase()} ===\n`;
        text += generateSummaryText(custBillEntries, false, '', custAdj) + `\n\n`;
      }
    });

    const grandBill = allEntries.reduce((s, e) => s + e.itemBillAmount, 0);
    const finalGrandBill = Math.round((grandBill + totalAdjustments) * 100) / 100;
    const grandTicket = allEntries.reduce((s, e) => s + e.itemTicket, 0);
    const grandComm = allEntries.reduce((s, e) => s + e.itemCommission, 0);

    if (allEntries.length > 0 || totalAdjustments !== 0) {
      text += `========================\n`;
      text += `GRAND OVERALL TOTALS (${customers.length} Customers)\n`;
      if (totalAdjustments !== 0) {
        text += `Subtotal:   Rs.${grandBill.toFixed(2)}\n`;
        text += `Add/Less:   ${totalAdjustments > 0 ? '+' : '-'}Rs.${Math.abs(totalAdjustments).toFixed(2)}\n`;
      }
      text += `${billType}:     Rs.${finalGrandBill.toFixed(2)}\n`;
      if (!hideCommission) {
        text += `Ticket:     Rs.${grandTicket.toFixed(2)}\n`;
        text += `Commission: Rs.${grandComm.toFixed(2)}\n`;
      }
    }
    return text.trim();
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    showToast("Copied to clipboard!");
  };

  const shareToWhatsApp = (text: string) => {
    const encodedText = encodeURIComponent(text);
    window.open(`https://wa.me/?text=${encodedText}`, '_blank');
  };

  const initiateSaveArchive = (modeToSave: 'single' | 'combined') => {
    if (modeToSave === 'single') {
      if (visibleEntries.length === 0 && currentAdjustment === 0) {
        return showToast(`No ${billType} entries to save.`);
      }
      setSaveMode('single');
      setSummaryName(`${activeCustomer.name} (${billType})`);
    } else {
      const combined = getAllCombinedVisibleEntries();
      const totalAdj = customers.reduce((s, c) => s + (c.adjustments?.[billType] || 0), 0);
      if (combined.length === 0 && totalAdj === 0) {
        return showToast(`No ${billType} entries across bills to save.`);
      }
      setSaveMode('combined');
      setSummaryName(`Combined ${billType} (${customers.length} Bills)`);
    }
    setShowSavePrompt(true);
  };

  const confirmSaveArchive = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!summaryName || summaryName.trim() === "") {
      showToast("Please enter a valid name.");
      return;
    }

    const isCombined = saveMode === 'combined';
    const entriesToSave = isCombined ? getAllCombinedVisibleEntries() : [...visibleEntries];
    const textToSave = isCombined
      ? generateAllCustomersCombinedText()
      : generateSummaryText(visibleEntries, false, '', currentAdjustment);

    const newArchive: SavedSummary = {
      id: Date.now().toString(),
      name: summaryName.trim(),
      date: new Date().toLocaleString([], {
        year: 'numeric', month: 'short', day: 'numeric',
        hour: '2-digit', minute: '2-digit'
      }),
      summaryText: textToSave,
      entries: entriesToSave,
      isGrandTotal: isCombined,
    };

    setArchives(prev => [newArchive, ...prev]);

    if (clearAfterSave) {
      if (isCombined) {
        setCustomers(prev =>
          prev.map(c => ({
            ...c,
            entries: c.entries.filter(entry => entry.billType !== billType),
            adjustments: { ...c.adjustments, [billType]: 0 },
          }))
        );
      } else {
        setCustomers(prev =>
          prev.map(c =>
            c.id === activeCustomerId
              ? {
                  ...c,
                  entries: c.entries.filter(entry => entry.billType !== billType),
                  adjustments: { ...c.adjustments, [billType]: 0 },
                }
              : c
          )
        );
      }
    }

    setShowSavePrompt(false);
    setShowSummary(false);
    setArchiveDateFilter(getTodayDateString());
    setArchiveTab(isCombined ? 'Grand' : 'Normal');
    setShowArchives(true);
    showToast(isCombined ? "Combined bill saved!" : "Summary saved!");
  };

  const toggleArchiveSelection = (id: string) => {
    const newSet = new Set(selectedArchives);
    if (newSet.has(id)) newSet.delete(id);
    else newSet.add(id);
    setSelectedArchives(newSet);
  };

  const selectAllFiltered = () => {
    if (selectedArchives.size === filteredArchives.length) {
      setSelectedArchives(new Set());
    } else {
      const newSet = new Set<string>();
      filteredArchives.forEach(arc => newSet.add(arc.id));
      setSelectedArchives(newSet);
    }
  };

  const handleGenerateGrandTotal = () => {
    const selected = archives.filter(arc => selectedArchives.has(arc.id));
    let combinedEntries: EntryItem[] = [];
    selected.forEach(arc => {
      if (arc.entries && arc.entries.length > 0) {
        combinedEntries = [...combinedEntries, ...arc.entries];
      }
    });

    if (combinedEntries.length === 0) {
      showToast("Selected summaries have no item data to combine.");
      return;
    }

    setGrandTotalEntries(combinedEntries);
    setGrandTotalText(generateSummaryText(combinedEntries, true, '', 0));
    setShowGrandTotalModal(true);
  };

  const handleSaveGrandTotalFromModal = () => {
    const newGrand: SavedSummary = {
      id: Date.now().toString(),
      name: `Combined Total (${selectedArchives.size} files)`,
      date: new Date().toLocaleString([], {
        year: 'numeric', month: 'short', day: 'numeric',
        hour: '2-digit', minute: '2-digit'
      }),
      summaryText: grandTotalText,
      entries: [...grandTotalEntries],
      isGrandTotal: true,
    };
    setArchives(prev => [newGrand, ...prev]);
    setShowGrandTotalModal(false);
    setSelectedArchives(new Set());
    setArchiveDateFilter(getTodayDateString());
    setArchiveTab('Grand');
    setShowArchives(true);
    showToast("Grand Total saved!");
  };

  const openSettings = () => {
    setTempRates(JSON.parse(JSON.stringify(ratesConfig)));
    setShowSettings(true);
  };

  const handleSaveSettings = () => {
    setRatesConfig(tempRates);
    localStorage.setItem('customRates', JSON.stringify(tempRates));
    setShowSettings(false);
    showToast("Settings saved!");
  };

  const handleResetSettings = () => {
    setConfirmDialog({
      message: "Reset all rates to default?",
      onConfirm: () => {
        setRatesConfig(DEFAULT_RATES);
        localStorage.setItem('customRates', JSON.stringify(DEFAULT_RATES));
        setShowSettings(false);
        setConfirmDialog(null);
        showToast("Rates reset to default");
      }
    });
  };

  const updateTempRate = (cat: string, index: number, field: 'bill1' | 'bill2' | 'ticket', value: number) => {
    const newRates = { ...tempRates };
    newRates[cat][index][field] = value;
    setTempRates(newRates);
  };

  const handleExportData = () => {
    const dataToExport = { ratesConfig, customers, archives };
    const blob = new Blob([JSON.stringify(dataToExport, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `MultiBill_Backup_${new Date().toISOString().split('T')[0]}.json`;
    link.click();
    URL.revokeObjectURL(url);
    showToast("Backup exported successfully!");
  };

  const handleImportData = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const importedData = JSON.parse(event.target?.result as string);
        if (importedData.ratesConfig) {
          const normalized = normalizeRates(importedData.ratesConfig);
          setRatesConfig(normalized);
          localStorage.setItem('customRates', JSON.stringify(normalized));
        }
        if (importedData.customers) {
          const normalizedCust = normalizeCustomers(importedData.customers);
          setCustomers(normalizedCust);
          setActiveCustomerId(normalizedCust[0]?.id || '1');
        }
        if (importedData.archives) {
          setArchives(normalizeArchives(importedData.archives));
        }
        showToast("Backup restored successfully!");
        setShowSettings(false);
      } catch {
        showToast("Error reading backup file.");
      }
    };
    reader.readAsText(file);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const getAvailableModes = (cat: string = category) => {
    const modes: Mode[] = ['Normal'];
    if (cat === '1D' || cat === '2D') modes.push('ALL');
    if (cat === '3D') modes.push('BOX (3)', 'BOX (6)');
    if (cat === '4D') modes.push('BOX (4)', 'BOX (6)', 'BOX (12)', 'BOX (24)');
    return modes;
  };

  const getCatStyles = (cat: string, isSelected: boolean) => {
    switch (cat) {
      case '1D': return isSelected ? 'bg-rose-600 border-rose-400 text-white shadow-md' : 'border-rose-900/60 text-rose-400 bg-slate-900 hover:bg-rose-900/30';
      case '2D': return isSelected ? 'bg-emerald-600 border-emerald-400 text-white shadow-md' : 'border-emerald-900/60 text-emerald-400 bg-slate-900 hover:bg-emerald-900/30';
      case '3D': return isSelected ? 'bg-blue-600 border-blue-400 text-white shadow-md' : 'border-blue-900/60 text-blue-400 bg-slate-900 hover:bg-blue-900/30';
      case '4D': return isSelected ? 'bg-purple-600 border-purple-400 text-white shadow-md' : 'border-purple-900/60 text-purple-400 bg-slate-900 hover:bg-purple-900/30';
      default: return isSelected ? 'bg-slate-600 border-slate-400 text-white shadow-md' : 'border-slate-700 text-slate-400 hover:bg-slate-800';
    }
  };

  const filteredArchives = archives.filter(arc => {
    if (archiveDateFilter) {
      const arcDate = new Date(parseInt(arc.id));
      const arcDateString = `${arcDate.getFullYear()}-${String(arcDate.getMonth() + 1).padStart(2, '0')}-${String(arcDate.getDate()).padStart(2, '0')}`;
      if (arcDateString !== archiveDateFilter) return false;
    }
    if (archiveTab === 'Normal' && arc.isGrandTotal) return false;
    if (archiveTab === 'Grand' && !arc.isGrandTotal) return false;
    return true;
  });

  // Totals for the currently selected Bill (Bill 1 or Bill 2)
  const entriesBillTotal = visibleEntries.reduce((sum, item) => sum + item.itemBillAmount, 0);
  const totalBill = Math.round((entriesBillTotal + currentAdjustment) * 100) / 100;
  const totalTicket = visibleEntries.reduce((sum, item) => sum + item.itemTicket, 0);
  const totalCommission = visibleEntries.reduce((sum, item) => sum + item.itemCommission, 0);

  return (
    <div className="h-[100dvh] bg-slate-900 flex flex-col font-sans w-full max-w-md mx-auto shadow-2xl relative overflow-hidden text-slate-100">

      {/* COMPACT HEADER (Split-Screen Friendly) */}
      <header className="bg-slate-950 text-slate-100 px-2.5 py-2 shadow-lg z-10 flex justify-between items-center shrink-0 border-b border-slate-800 gap-2">
        {/* BILL 1 / BILL 2 QUICK SWITCH IN HEADER */}
        <div className="flex bg-slate-900 p-0.5 rounded-lg border border-slate-700">
          {(['Bill 1', 'Bill 2'] as BillType[]).map(bType => (
            <button
              key={bType}
              type="button"
              onClick={() => setBillType(bType)}
              className={`px-2.5 py-1 rounded-md text-[11px] font-bold uppercase tracking-wider transition-all ${
                billType === bType
                  ? bType === 'Bill 1'
                    ? 'bg-blue-600 text-white shadow'
                    : 'bg-cyan-600 text-white shadow'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {bType}
            </button>
          ))}
        </div>

        <div className="flex gap-1.5 shrink-0">
          <button
            onClick={() => setHideCommission(!hideCommission)}
            title={hideCommission ? "Show Ticket & Commission" : "Hide Ticket & Commission"}
            className={`border px-2 py-1 rounded text-xs font-bold shadow-sm transition flex items-center ${
              hideCommission
                ? 'bg-amber-600/20 border-amber-500 text-amber-400'
                : 'bg-slate-800 border-slate-700 hover:bg-slate-700 text-slate-300'
            }`}
          >
            {hideCommission ? <FaEyeSlash /> : <FaEye />}
          </button>
          <button onClick={() => { setShowArchives(true); setSelectedArchives(new Set()); }} className="bg-slate-800 border border-slate-700 hover:bg-slate-700 px-2 py-1 flex items-center rounded text-xs font-bold shadow-sm transition">
            <FaArchive className="mr-1 text-amber-400" /> SAVED
          </button>
          <button onClick={() => setShowSummary(true)} className="bg-slate-800 border border-slate-700 hover:bg-slate-700 px-2 py-1 flex items-center rounded text-xs font-bold shadow-sm transition">
            <FaClipboardList className="mr-1 text-blue-400" /> SUM
          </button>
          <button onClick={openSettings} className="bg-slate-800 border border-slate-700 hover:bg-slate-700 px-2 py-1 rounded text-xs shadow-sm transition">
            <FaCog className="text-slate-300" />
          </button>
        </div>
      </header>

      {/* SCROLLABLE MAIN BODY FOR SPLIT SCREEN */}
      <div className="flex-1 overflow-y-auto flex flex-col">
        {/* MULTI-CUSTOMER TABS BAR */}
        <div className="bg-slate-950 px-2.5 py-1.5 shrink-0 border-b border-slate-800 flex items-center gap-1.5 overflow-x-auto custom-scrollbar">
          <span className="text-[10px] text-slate-400 font-bold flex items-center gap-1 shrink-0 uppercase">
            <FaUsers className="text-blue-400" />
          </span>
          {customers.map(cust => {
            const isActive = cust.id === activeCustomerId;
            const hasEntries = cust.entries.some(e => e.billType === billType) || (cust.adjustments?.[billType] || 0) !== 0;
            return (
              <div key={cust.id} className="flex items-center shrink-0">
                {editingCustId === cust.id ? (
                  <div className="flex items-center bg-slate-800 border border-blue-500 rounded px-1.5 py-0.5">
                    <input
                      type="text"
                      value={customerNameInput}
                      onChange={(e) => setCustomerNameInput(e.target.value)}
                      className="bg-transparent text-xs text-slate-100 outline-none w-20 font-bold"
                      autoFocus
                      onKeyDown={(e) => e.key === 'Enter' && handleSaveCustomerName(cust.id)}
                    />
                    <button onClick={() => handleSaveCustomerName(cust.id)} className="text-blue-400 text-xs ml-1"><FaCheck /></button>
                  </div>
                ) : (
                  <button
                    onClick={() => setActiveCustomerId(cust.id)}
                    onDoubleClick={() => { setEditingCustId(cust.id); setCustomerNameInput(cust.name); }}
                    className={`px-2.5 py-1 rounded-md text-xs font-bold flex items-center gap-1 transition border ${
                      isActive
                        ? 'bg-blue-600 text-white border-blue-400 shadow-sm'
                        : 'bg-slate-900 text-slate-300 border-slate-700 hover:bg-slate-800'
                    }`}
                  >
                    <span>{cust.name}</span>
                    {hasEntries && <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 inline-block" title="Has active entries"></span>}
                    {customers.length > 1 && (
                      <span
                        onClick={(e) => handleRemoveCustomer(cust.id, e)}
                        className="ml-0.5 opacity-70 hover:opacity-100 hover:text-red-400"
                      >
                        <FaTimes size={9} />
                      </span>
                    )}
                  </button>
                )}
              </div>
            );
          })}
          <button
            onClick={handleAddCustomer}
            className="bg-slate-900 border border-dashed border-slate-600 hover:border-blue-400 text-slate-400 hover:text-blue-400 px-2 py-1 rounded-md text-xs font-bold flex items-center gap-1 shrink-0 transition"
          >
            <FaUserPlus size={11} /> New
          </button>
        </div>

        {/* TOUCHBOX PRICES (5 + 4 MUSCLE-MEMORY) + ADD/SUB PULLED UP TO FILL GAP BESIDE ₹98 */}
        <div className="bg-slate-800 p-2.5 shrink-0 border-b border-slate-700 shadow-md flex flex-col gap-2">
          <label className="text-[10px] text-slate-400 font-bold flex items-center gap-1 uppercase tracking-wider">
            <FaTags /> {billType} PRICE & CATEGORY
          </label>

          {/* ROW 1: FIRST 5 PRICES (11, 11.5, 10, 22, 28) */}
          <div className="flex gap-1.5 sm:gap-2">
            {firstRowRates.map((item, i) => {
              const isSelected = (category === item.cat && tierIndex === item.idx);
              return (
                <button
                  key={i}
                  type="button"
                  onClick={() => {
                    setCategory(item.cat);
                    setTierIndex(item.idx);
                    if (!getAvailableModes(item.cat).includes(mode)) {
                      setMode('Normal');
                    }
                  }}
                  className={`px-2 py-1.5 rounded-lg font-bold text-sm border-2 transition-all flex flex-col items-center justify-center w-[62px] sm:w-[64px] shrink-0 ${getCatStyles(item.cat, isSelected)}`}
                >
                  ₹{item.rate.toFixed(1)}
                  <span className={`block text-[9px] ${isSelected ? 'opacity-100 font-black' : 'opacity-60'}`}>{item.cat}</span>
                </button>
              );
            })}
          </div>

          {/* ROW 2 + SELECT MODE (LEFT) | ADD/SUB PULLED UP NEXT TO ₹98 (RIGHT) */}
          <div className="flex gap-1.5 sm:gap-2 items-stretch">
            {/* LEFT COLUMN: 55, 18, 49, 98 + SELECT MODE BELOW */}
            <div className="flex flex-col gap-2 shrink-0">
              <div className="flex gap-1.5 sm:gap-2">
                {secondRowRates.map((item, i) => {
                  const isSelected = (category === item.cat && tierIndex === item.idx);
                  return (
                    <button
                      key={i}
                      type="button"
                      onClick={() => {
                        setCategory(item.cat);
                        setTierIndex(item.idx);
                        if (!getAvailableModes(item.cat).includes(mode)) {
                          setMode('Normal');
                        }
                      }}
                      className={`px-2 py-1.5 rounded-lg font-bold text-sm border-2 transition-all flex flex-col items-center justify-center w-[62px] sm:w-[64px] shrink-0 ${getCatStyles(item.cat, isSelected)}`}
                    >
                      ₹{item.rate.toFixed(1)}
                      <span className={`block text-[9px] ${isSelected ? 'opacity-100 font-black' : 'opacity-60'}`}>{item.cat}</span>
                    </button>
                  );
                })}
              </div>

              {/* SELECT MODE BOX DIRECTLY BELOW 55 TO 98 */}
              <div className="flex-1 bg-slate-900/60 border border-slate-700 rounded-lg p-2 flex flex-col">
                <label className="text-[10px] text-slate-400 font-bold mb-1.5 flex items-center gap-1 uppercase tracking-wider">
                  <FaBoxOpen /> SELECT MODE
                </label>
                <div className="flex flex-wrap gap-1.5 content-start">
                  {getAvailableModes().map(m => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setMode(m)}
                      className={`px-2.5 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition-all border shadow-sm ${
                        mode === m
                          ? 'bg-blue-600 text-white border-blue-400'
                          : 'bg-slate-900 text-slate-400 border-slate-700 hover:bg-slate-700 hover:text-slate-200'
                      }`}
                    >
                      {m}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* RIGHT COLUMN: STACKED ADD / SUB BOX FILLING GAP NEXT TO ₹98 */}
            <div className="flex-1 min-w-[100px] bg-slate-900 border border-slate-700 rounded-lg p-1.5 flex flex-col gap-1.5">
              <div className="flex gap-1">
                <input
                  type="number"
                  step="any"
                  placeholder="₹"
                  value={adjustmentInput}
                  onChange={(e) => setAdjustmentInput(e.target.value)}
                  className="flex-1 min-w-0 bg-slate-800 border border-slate-600 rounded px-1 py-1 text-sm font-bold text-slate-100 outline-none focus:border-blue-500 text-center"
                />
                <button
                  type="button"
                  onClick={handleResetAdjustment}
                  disabled={!adjustmentInput && currentAdjustment === 0}
                  title="Clear Add/Sub"
                  className="bg-slate-700 hover:bg-slate-600 disabled:opacity-40 text-slate-200 px-1.5 py-1 rounded text-[10px] font-bold transition shrink-0"
                >
                  CLR
                </button>
              </div>

              <button
                type="button"
                onClick={() => handleApplyAdjustment(1)}
                disabled={!adjustmentInput || parseFloat(adjustmentInput) <= 0}
                className="flex-1 w-full bg-emerald-600 hover:bg-emerald-500 disabled:bg-slate-700 disabled:text-slate-500 text-white py-2 rounded text-xs font-bold flex items-center justify-center gap-1 transition"
              >
                <FaPlus size={12} /> ADD
              </button>

              <button
                type="button"
                onClick={() => handleApplyAdjustment(-1)}
                disabled={!adjustmentInput || parseFloat(adjustmentInput) <= 0}
                className="flex-1 w-full bg-rose-600 hover:bg-rose-500 disabled:bg-slate-700 disabled:text-slate-500 text-white py-2 rounded text-xs font-bold flex items-center justify-center gap-1 transition"
              >
                <FaMinus size={12} /> SUB
              </button>
            </div>
          </div>
        </div>

        {/* INPUT AREA (LONGER ADD BUTTON) */}
        <div className="bg-slate-800 px-2.5 py-2 shrink-0 shadow-md border-b border-slate-700">
          <form onSubmit={handleAdd} className="flex gap-2 items-stretch h-11">
            <div className="flex-1 flex items-stretch bg-slate-900 border border-slate-600 rounded-lg shadow-inner overflow-hidden focus-within:border-blue-500 focus-within:ring-1 focus-within:ring-blue-500 transition-all">
              <button
                type="button"
                onClick={() => setCurrentQty(Math.max(0, currentQty - 1))}
                className="w-11 bg-slate-700/80 hover:bg-slate-600 flex items-center justify-center text-slate-200 transition border-r border-slate-700"
              >
                <FaMinus size={12} />
              </button>

              <input
                ref={inputRef}
                type="number"
                className="flex-1 w-full min-w-0 text-lg bg-transparent text-center font-bold text-slate-100 outline-none"
                placeholder="0"
                value={currentQty === 0 ? '' : currentQty}
                onChange={(e) => setCurrentQty(parseInt(e.target.value) || 0)}
              />

              <button
                type="button"
                onClick={() => setCurrentQty(currentQty + 1)}
                className="w-11 bg-slate-700/80 hover:bg-slate-600 flex items-center justify-center text-slate-200 transition border-l border-slate-700"
              >
                <FaPlus size={12} />
              </button>
            </div>

            <button
              type="submit"
              disabled={currentQty === 0}
              className={`min-w-[140px] sm:min-w-[155px] px-6 rounded-lg text-base font-bold shadow-md transition flex items-center justify-center shrink-0 ${
                currentQty > 0 ? 'bg-blue-600 hover:bg-blue-500 text-white' : 'bg-slate-700 text-slate-400 opacity-70'
              }`}
            >
              <FaPlus className="mr-1.5" size={13} /> ADD
            </button>
          </form>
        </div>

        {/* DASHBOARD (Only active Bill's values; hides Ticket & Comm boxes when eye is toggled) */}
        <div className="bg-slate-900 p-2 shrink-0">
          <div className={`grid ${hideCommission ? 'grid-cols-1' : 'grid-cols-3'} gap-1.5 text-center`}>
            <div className="bg-slate-800 p-1.5 rounded-lg border border-slate-700 shadow-sm">
              <div className="text-[9px] text-slate-400 font-bold tracking-wider uppercase">{billType}</div>
              <div className={`text-xs sm:text-sm font-bold ${billType === 'Bill 1' ? 'text-blue-400' : 'text-cyan-400'}`}>
                ₹{totalBill.toFixed(2)}
              </div>
              {currentAdjustment !== 0 && (
                <div className={`text-[9px] font-bold mt-0.5 ${currentAdjustment > 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                  ({currentAdjustment > 0 ? '+' : '-'}₹{Math.abs(currentAdjustment).toFixed(2)})
                </div>
              )}
            </div>
            {!hideCommission && (
              <>
                <div className="bg-slate-800 p-1.5 rounded-lg border border-slate-700 shadow-sm">
                  <div className="text-[9px] text-slate-400 font-bold tracking-wider">TICKET</div>
                  <div className="text-xs sm:text-sm font-bold text-amber-500">₹{totalTicket.toFixed(2)}</div>
                </div>
                <div className="bg-slate-800 p-1.5 rounded-lg border border-slate-700 shadow-sm">
                  <div className="text-[9px] text-slate-400 font-bold tracking-wider">COMM</div>
                  <div className="text-xs sm:text-sm font-black text-emerald-400">₹{totalCommission.toFixed(2)}</div>
                </div>
              </>
            )}
          </div>
        </div>

        {/* TABLE */}
        <div className="flex-1 bg-slate-900 px-2 pb-10">
          <div className="flex justify-between items-center mb-1.5 px-1">
            <span className="text-[11px] font-bold text-blue-400 uppercase tracking-wider">
              {activeCustomer.name} • {billType}
            </span>
            {(visibleEntries.length > 0 || currentAdjustment !== 0) && (
              <button onClick={handleClearBillEntries} className="text-[10px] text-red-400 hover:text-red-300 font-bold flex items-center bg-slate-800 border border-red-900/50 hover:bg-slate-700 px-2 py-0.5 rounded transition">
                <FaTrash className="mr-1" size={9} /> CLEAR
              </button>
            )}
          </div>

          <div className="bg-slate-800 rounded-lg shadow-xl border border-slate-700 overflow-hidden">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-950 text-slate-400 font-bold text-[10px] uppercase tracking-wider">
                <tr>
                  <th className="px-2 py-2">Type</th>
                  <th className="px-2 py-2 text-center">Qty</th>
                  <th className="px-2 py-2 text-right">Details</th>
                  <th className="px-2 py-2 text-center">Del</th>
                </tr>
              </thead>
              <tbody>
                {visibleEntries.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="text-center py-6 text-slate-500 font-medium italic">
                      No {billType} entries for {activeCustomer.name}.
                    </td>
                  </tr>
                ) : (
                  visibleEntries.map((entry) => (
                    <tr key={entry.id} className="border-b border-slate-700/50 hover:bg-slate-700/20 transition">
                      <td className="px-2 py-2">
                        <div className={`font-bold ${entry.category === '1D' ? 'text-rose-400' : entry.category === '2D' ? 'text-emerald-400' : entry.category === '3D' ? 'text-blue-400' : 'text-purple-400'}`}>
                          {entry.category}
                        </div>
                        <div className="text-[10px] text-slate-400">₹{entry.rate}</div>
                        {entry.mode !== 'Normal' && <div className="text-[9px] text-slate-300 font-bold mt-0.5">{entry.mode}</div>}
                      </td>
                      <td className="px-2 py-2 text-center">
                        <input
                          type="number"
                          value={entry.originalQty || ''}
                          onChange={(e) => handleUpdateQty(entry.id, parseInt(e.target.value) || 0)}
                          className="w-12 text-center font-bold text-base border-b-2 border-slate-600 outline-none bg-transparent text-slate-100 focus:border-blue-400 transition"
                        />
                        {entry.mode !== 'Normal' && <div className="text-[9px] text-slate-400 mt-0.5">(x{entry.multiplier}={entry.effectiveQty})</div>}
                      </td>
                      <td className="px-2 py-2 text-right">
                        <div className={`font-bold text-xs ${entry.billType === 'Bill 1' ? 'text-blue-300' : 'text-cyan-300'}`}>
                          {entry.billType === 'Bill 1' ? 'B1' : 'B2'}: ₹{entry.itemBillAmount}
                        </div>
                        {!hideCommission && (
                          <>
                            <div className="text-[10px] text-amber-500/90 mt-0.5">T: ₹{entry.itemTicket}</div>
                            <div className="text-[10px] text-emerald-400 font-bold mt-0.5">P: ₹{entry.itemCommission}</div>
                          </>
                        )}
                      </td>
                      <td className="px-2 py-2 text-center">
                        <button onClick={() => handleDelete(entry.id)} className="text-red-400/80 hover:text-red-400 p-1.5 transition">
                          <FaTrash />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* SUMMARY MODAL */}
      {showSummary && (
        <div className="absolute inset-0 bg-black/80 z-50 flex items-center justify-center p-3 backdrop-blur-sm">
          <div className="bg-slate-800 rounded-xl w-full max-w-sm flex flex-col max-h-[88vh] shadow-2xl border border-slate-700">
            <div className="flex justify-between items-center p-3 border-b border-slate-700">
              <h2 className="font-bold text-base text-slate-100">Report Summary ({billType})</h2>
              <button onClick={() => setShowSummary(false)} className="text-slate-400 hover:text-slate-200 text-lg transition"><FaTimes /></button>
            </div>
            <div className="p-3 overflow-y-auto flex-1 space-y-3">
              <div>
                <div className="text-xs font-bold text-blue-400 mb-1">{activeCustomer.name} Only:</div>
                <pre className="text-xs bg-slate-900 p-2.5 border border-slate-700 rounded-lg text-slate-300 whitespace-pre-wrap font-mono shadow-inner">
                  {generateSummaryText() || "No entries."}
                </pre>
              </div>

              {customers.length > 1 && (
                <div>
                  <div className="text-xs font-bold text-emerald-400 mb-1">All {customers.length} Customers Combined:</div>
                  <pre className="text-xs bg-slate-900 p-2.5 border border-slate-700 rounded-lg text-slate-300 whitespace-pre-wrap font-mono shadow-inner">
                    {generateAllCustomersCombinedText()}
                  </pre>
                </div>
              )}
            </div>
            <div className="p-3 border-t border-slate-700 bg-slate-800/50 space-y-2 rounded-b-xl">
              <div className="flex gap-2">
                <button onClick={() => initiateSaveArchive('single')} className="flex-1 bg-blue-600 hover:bg-blue-500 text-white font-bold py-2 rounded-lg flex items-center justify-center shadow transition text-[11px]">
                  <FaSave className="mr-1.5" /> SAVE CURRENT
                </button>
                {customers.length > 1 && (
                  <button onClick={() => initiateSaveArchive('combined')} className="flex-1 bg-indigo-600 hover:bg-indigo-500 text-white font-bold py-2 rounded-lg flex items-center justify-center shadow transition text-[11px]">
                    <FaLayerGroup className="mr-1.5" /> SAVE COMBINED
                  </button>
                )}
              </div>
              <div className="flex gap-2">
                <button onClick={() => copyToClipboard(generateSummaryText())} className="flex-1 bg-slate-700 hover:bg-slate-600 text-slate-100 font-bold py-2 rounded-lg flex items-center justify-center shadow transition text-[11px] border border-slate-600">
                  <FaCopy className="mr-1.5" /> COPY CURRENT
                </button>
                {customers.length > 1 && (
                  <button onClick={() => copyToClipboard(generateAllCustomersCombinedText())} className="flex-1 bg-slate-700 hover:bg-slate-600 text-indigo-300 font-bold py-2 rounded-lg flex items-center justify-center shadow transition text-[11px] border border-indigo-500/50">
                    <FaCopy className="mr-1.5" /> COPY ALL
                  </button>
                )}
              </div>
              <button onClick={() => shareToWhatsApp(customers.length > 1 ? generateAllCustomersCombinedText() : generateSummaryText())} className="w-full bg-emerald-600 hover:bg-emerald-500 text-white font-bold py-2 rounded-lg flex items-center justify-center shadow transition text-xs">
                <FaWhatsapp className="mr-2 text-base" /> SHARE TO WHATSAPP
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CUSTOM SAVE PROMPT MODAL */}
      {showSavePrompt && (
        <div className="absolute inset-0 bg-black/80 z-[60] flex items-center justify-center p-4 backdrop-blur-sm">
          <div className="bg-slate-800 rounded-xl w-full max-w-xs flex flex-col shadow-2xl border border-slate-700">
            <div className="p-3.5 border-b border-slate-700">
              <h2 className="font-bold text-base text-slate-100">
                {saveMode === 'combined' ? 'Save Combined Bill' : 'Save Summary'}
              </h2>
            </div>
            <form onSubmit={confirmSaveArchive} className="p-4 space-y-4">
              <div>
                <label className="text-xs font-bold text-slate-400 block mb-1.5">Summary Name:</label>
                <input
                  type="text"
                  value={summaryName}
                  onChange={(e) => setSummaryName(e.target.value)}
                  className="w-full bg-slate-900 border border-slate-600 p-2 rounded-lg outline-none focus:border-blue-500 font-bold text-slate-100 placeholder-slate-600 transition text-sm"
                  autoFocus
                />
              </div>

              <div className="flex items-center gap-2 bg-slate-700/50 p-2.5 rounded-lg border border-slate-600">
                <input
                  type="checkbox"
                  id="clearAfterSave"
                  checked={clearAfterSave}
                  onChange={(e) => setClearAfterSave(e.target.checked)}
                  className="w-4 h-4 rounded border-slate-500 text-blue-600 focus:ring-blue-500 bg-slate-900 cursor-pointer"
                />
                <label htmlFor="clearAfterSave" className="text-xs font-bold text-slate-300 cursor-pointer select-none">
                  {saveMode === 'combined'
                    ? `Clear ${billType} entries from all bills after save`
                    : `Clear ${billType} entries for ${activeCustomer.name} after save`}
                </label>
              </div>

              <div className="flex gap-2.5 pt-1">
                <button type="button" onClick={() => setShowSavePrompt(false)} className="flex-1 bg-slate-700 hover:bg-slate-600 text-slate-200 font-bold py-2 rounded-lg transition border border-slate-600 text-xs">Cancel</button>
                <button type="submit" className="flex-1 bg-blue-600 hover:bg-blue-500 text-white font-bold py-2 rounded-lg shadow-lg transition text-xs">Save</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ARCHIVES MODAL */}
      {showArchives && (
        <div className="absolute inset-0 bg-black/80 z-50 flex items-center justify-center p-3 backdrop-blur-sm">
          <div className="bg-slate-800 rounded-xl w-full max-w-sm flex flex-col h-[88vh] shadow-2xl border border-slate-700 overflow-hidden">
            <div className="flex justify-between items-center p-3 border-b border-slate-700">
              <h2 className="font-bold text-base text-slate-100">Saved Summaries</h2>
              <button onClick={() => setShowArchives(false)} className="text-slate-400 hover:text-slate-200 text-lg transition"><FaTimes /></button>
            </div>

            <div className="flex border-b border-slate-700 bg-slate-900 shrink-0">
              <button
                className={`flex-1 py-2.5 text-xs font-bold transition-all ${archiveTab === 'Normal' ? 'text-blue-400 border-b-2 border-blue-400 bg-slate-800/50' : 'text-slate-500 hover:text-slate-300'}`}
                onClick={() => { setArchiveTab('Normal'); setSelectedArchives(new Set()); }}
              >
                NORMAL
              </button>
              <button
                className={`flex-1 py-2.5 text-xs font-bold transition-all ${archiveTab === 'Grand' ? 'text-indigo-400 border-b-2 border-indigo-400 bg-slate-800/50' : 'text-slate-500 hover:text-slate-300'}`}
                onClick={() => { setArchiveTab('Grand'); setSelectedArchives(new Set()); }}
              >
                GRAND TOTALS
              </button>
            </div>

            <div className="p-3 bg-slate-900 border-b border-slate-700 flex flex-col gap-2 shrink-0">
              <label className="text-[11px] font-bold text-amber-500 flex items-center gap-1.5"><FaCalendarAlt /> FILTER BY DATE</label>
              <div className="flex gap-2">
                <input
                  type="date"
                  value={archiveDateFilter}
                  onChange={(e) => { setArchiveDateFilter(e.target.value); setSelectedArchives(new Set()); }}
                  className="flex-1 p-1.5 bg-slate-800 border border-slate-600 rounded-lg outline-none font-bold text-slate-200 text-xs"
                  style={{ colorScheme: 'dark' }}
                />
                {archiveDateFilter && (
                  <button onClick={() => setArchiveDateFilter('')} className="bg-slate-700 px-2.5 rounded-lg text-xs font-bold text-slate-200">CLEAR</button>
                )}
              </div>
              {filteredArchives.length > 0 && archiveTab === 'Normal' && (
                <div className="flex justify-between items-center pt-1.5 border-t border-slate-800 text-xs">
                  <span className="text-slate-400">Selected: {selectedArchives.size}</span>
                  <button onClick={selectAllFiltered} className="font-bold text-blue-400">
                    {selectedArchives.size === filteredArchives.length ? 'Deselect All' : 'Select All'}
                  </button>
                </div>
              )}
            </div>

            <div className="p-3 overflow-y-auto flex-1 space-y-3 bg-slate-900/50">
              {filteredArchives.length === 0 ? (
                <p className="text-center text-slate-500 py-8 italic text-xs">No summaries found.</p>
              ) : (
                filteredArchives.map(arc => (
                  <div key={arc.id} className={`bg-slate-800 border ${selectedArchives.has(arc.id) ? 'border-blue-500 ring-1 ring-blue-500' : 'border-slate-700'} rounded-xl p-3 shadow-sm`}>
                    <div className="flex justify-between items-start mb-2">
                      <div className="flex items-start gap-2.5 flex-1 cursor-pointer" onClick={() => archiveTab === 'Normal' && toggleArchiveSelection(arc.id)}>
                        {archiveTab === 'Normal' && (
                          <input type="checkbox" checked={selectedArchives.has(arc.id)} onChange={() => {}} className="mt-1 w-4 h-4 rounded text-blue-600 bg-slate-900 pointer-events-none" />
                        )}
                        <div>
                          <h3 className="font-bold text-slate-200 text-xs">{arc.name}</h3>
                          <p className="text-[10px] text-slate-400">{arc.date}</p>
                        </div>
                      </div>
                      <button onClick={() => setArchives(archives.filter(a => a.id !== arc.id))} className="text-red-400 p-1"><FaTrash size={12} /></button>
                    </div>
                    <pre className="text-[11px] bg-slate-900 p-2.5 border border-slate-700 rounded-lg text-slate-300 font-mono mb-2.5 whitespace-pre-wrap">{arc.summaryText}</pre>
                    <div className="flex gap-2">
                      <button onClick={() => copyToClipboard(arc.summaryText)} className="flex-1 bg-slate-700 hover:bg-slate-600 text-slate-200 font-bold py-1.5 rounded text-xs">COPY</button>
                      <button onClick={() => shareToWhatsApp(arc.summaryText)} className="flex-1 bg-emerald-900/40 hover:bg-emerald-800/60 text-emerald-400 font-bold py-1.5 rounded text-xs">SHARE</button>
                    </div>
                  </div>
                ))
              )}
            </div>

            {archiveTab === 'Normal' && selectedArchives.size >= 2 && (
              <div className="p-2.5 border-t border-slate-700 bg-slate-800 shrink-0">
                <button onClick={handleGenerateGrandTotal} className="w-full bg-indigo-600 hover:bg-indigo-500 text-white font-bold py-2 rounded-lg text-xs uppercase tracking-wide flex items-center justify-center">
                  <FaLayerGroup className="mr-2" /> Combine {selectedArchives.size} Files
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* GRAND TOTAL PREVIEW MODAL */}
      {showGrandTotalModal && (
        <div className="absolute inset-0 bg-black/80 z-[60] flex items-center justify-center p-3 backdrop-blur-sm">
          <div className="bg-slate-800 rounded-xl w-full max-w-sm flex flex-col max-h-[82vh] shadow-2xl border border-indigo-500">
            <div className="flex justify-between items-center p-3 border-b border-slate-700 bg-indigo-900/20">
              <h2 className="font-bold text-sm text-indigo-400 flex items-center"><FaLayerGroup className="mr-2" /> Grand Total</h2>
              <button onClick={() => setShowGrandTotalModal(false)} className="text-slate-400"><FaTimes /></button>
            </div>
            <div className="p-3 overflow-y-auto flex-1">
              <pre className="text-xs bg-slate-900 p-3 border border-slate-700 rounded-lg text-slate-300 whitespace-pre-wrap font-mono">{grandTotalText}</pre>
            </div>
            <div className="p-3 border-t border-slate-700 bg-slate-800 space-y-2">
              <button onClick={handleSaveGrandTotalFromModal} className="w-full bg-indigo-600 hover:bg-indigo-500 text-white font-bold py-2 rounded-lg text-xs">SAVE GRAND TOTAL</button>
              <div className="flex gap-2">
                <button onClick={() => copyToClipboard(grandTotalText)} className="flex-1 bg-slate-700 text-slate-100 font-bold py-2 rounded text-xs">COPY</button>
                <button onClick={() => shareToWhatsApp(grandTotalText)} className="flex-1 bg-emerald-600 text-white font-bold py-2 rounded text-xs">SHARE</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SETTINGS MODAL */}
      {showSettings && (
        <div className="absolute inset-0 bg-black/80 z-50 flex items-center justify-center p-3 backdrop-blur-sm">
          <div className="bg-slate-800 rounded-xl w-full max-w-sm flex flex-col max-h-[90vh] shadow-2xl border border-slate-700">
            <div className="flex justify-between items-center p-3 border-b border-slate-700">
              <h2 className="font-bold text-base text-slate-100">Settings & Backup</h2>
              <button onClick={() => setShowSettings(false)} className="text-slate-400"><FaTimes /></button>
            </div>
            <div className="p-3 overflow-y-auto flex-1 space-y-3">
              <div className="bg-slate-900 p-3 rounded-xl border border-slate-700">
                <h3 className="font-bold text-blue-400 text-xs mb-2 uppercase">Backup / Restore</h3>
                <div className="flex gap-2">
                  <button onClick={handleExportData} className="flex-1 bg-blue-600 hover:bg-blue-500 text-white font-bold py-2 rounded text-xs">EXPORT JSON</button>
                  <button onClick={() => fileInputRef.current?.click()} className="flex-1 bg-slate-800 border border-blue-500 text-blue-400 font-bold py-2 rounded text-xs">IMPORT JSON</button>
                  <input type="file" accept=".json" ref={fileInputRef} className="hidden" onChange={handleImportData} />
                </div>
              </div>

              {Object.keys(tempRates).map(cat => (
                <div key={cat} className="bg-slate-800 border border-slate-700 p-3 rounded-xl">
                  <h3 className="font-bold text-slate-300 mb-2 text-xs">{cat} Tiers</h3>
                  {tempRates[cat].map((rate, i) => (
                    <div key={i} className="flex gap-2 mb-2 items-center">
                      <div className="flex-1">
                        <label className="text-[9px] text-blue-400 block">BILL 1</label>
                        <input
                          type="number"
                          step="0.1"
                          value={rate.bill1}
                          onChange={(e) => updateTempRate(cat, i, 'bill1', Number(e.target.value))}
                          className="w-full bg-slate-900 border border-slate-600 p-1 rounded text-xs font-bold text-slate-200"
                        />
                      </div>
                      <div className="flex-1">
                        <label className="text-[9px] text-cyan-400 block">BILL 2</label>
                        <input
                          type="number"
                          step="0.1"
                          value={rate.bill2}
                          onChange={(e) => updateTempRate(cat, i, 'bill2', Number(e.target.value))}
                          className="w-full bg-slate-900 border border-slate-600 p-1 rounded text-xs font-bold text-slate-200"
                        />
                      </div>
                      <div className="flex-1">
                        <label className="text-[9px] text-amber-500 block">TICKET</label>
                        <input
                          type="number"
                          step="0.1"
                          value={rate.ticket}
                          onChange={(e) => updateTempRate(cat, i, 'ticket', Number(e.target.value))}
                          className="w-full bg-slate-900 border border-slate-600 p-1 rounded text-xs font-bold text-slate-200"
                        />
                      </div>
                    </div>
                  ))}
                </div>
              ))}
            </div>
            <div className="p-3 border-t border-slate-700 bg-slate-800 space-y-2">
              <button onClick={handleResetSettings} className="w-full bg-red-900/20 text-red-400 border border-red-900/50 font-bold py-2 rounded text-xs">RESET RATES</button>
              <button onClick={handleSaveSettings} className="w-full bg-blue-600 text-white font-bold py-2 rounded text-xs">SAVE SETTINGS</button>
            </div>
          </div>
        </div>
      )}

      {/* CONFIRM DIALOG */}
      {confirmDialog && (
        <div className="absolute inset-0 bg-black/80 z-[70] flex items-center justify-center p-4 backdrop-blur-sm">
          <div className="bg-slate-800 rounded-xl w-full max-w-xs shadow-2xl overflow-hidden text-center border border-slate-700">
            <div className="p-4">
              <h3 className="font-bold text-slate-100 text-sm mb-1">Confirm</h3>
              <p className="text-xs text-slate-400">{confirmDialog.message}</p>
            </div>
            <div className="flex border-t border-slate-700 text-xs">
              <button onClick={() => setConfirmDialog(null)} className="flex-1 py-2.5 text-slate-400 font-bold hover:bg-slate-700 border-r border-slate-700">Cancel</button>
              <button onClick={confirmDialog.onConfirm} className="flex-1 py-2.5 text-red-400 font-bold hover:bg-red-900/20">Confirm</button>
            </div>
          </div>
        </div>
      )}

      {/* TOAST */}
      {toastMessage && (
        <div className="absolute bottom-6 left-1/2 transform -translate-x-1/2 bg-blue-600 text-white px-4 py-2 rounded-full shadow-lg z-[80] font-bold text-xs tracking-wide flex items-center border border-blue-400 whitespace-nowrap">
          <FaCheck className="mr-1.5" /> {toastMessage}
        </div>
      )}
    </div>
  );
}
