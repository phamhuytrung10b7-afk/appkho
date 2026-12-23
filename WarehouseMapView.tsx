import React, { useState, useRef, useMemo, useCallback, useEffect } from 'react';
import { Part, AppSettings, WarehouseLocation } from './types';
import { storageService, normalizeShelfKey, getShelfKeyVariants, cleanWarehousePrefix, isRealShelfLocation } from './storage';
import { ChristmasLightsGarland } from './ChristmasDecor';
import {
  MapPin,
  Plus,
  Trash2,
  Package,
  Layers,
  CheckCircle2,
  AlertCircle,
  Search,
  FileSpreadsheet,
  Boxes,
  ArrowRight,
  ArrowRightLeft,
  Info,
  Download,
  Upload,
  Printer,
  QrCode,
  Eye,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
} from 'lucide-react';
import * as XLSX from 'xlsx';
import { LocationQrPrintModal } from './LocationQrPrintModal';
import { LocationDetailModal } from './LocationDetailModal';
import { LocationTransferModal } from './LocationTransferModal';

interface ShelfCardProps {
  loc: WarehouseLocation;
  isSelected: boolean;
  partCount: number;
  totalStockInLoc: number;
  isAdmin: boolean;
  onSelect: (loc: WarehouseLocation) => void;
  onOpenDetails: (loc: WarehouseLocation) => void;
  onOpenPrint: (locId: string) => void;
  onDelete: (id: string, name: string) => void;
}

// Sub-component ShelfCard wrapped with React.memo to prevent unnecessary re-renders
const ShelfCard = React.memo<ShelfCardProps>(({
  loc,
  isSelected,
  partCount,
  totalStockInLoc,
  isAdmin,
  onSelect,
  onOpenDetails,
  onOpenPrint,
  onDelete,
}) => {
  const isOccupied = partCount > 0;

  return (
    <div
      onClick={() => onSelect(loc)}
      className={`relative p-3.5 rounded-2xl border-2 cursor-pointer transition-all flex flex-col justify-between group active:scale-98 ${
        isSelected
          ? 'border-blue-600 bg-blue-50/80 shadow-md ring-2 ring-blue-500/20'
          : isOccupied
          ? 'border-emerald-300 bg-emerald-50/40 hover:border-emerald-500 hover:bg-emerald-50/80 shadow-2xs'
          : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50'
      }`}
    >
      {/* Top Header & Actions */}
      <div className="flex items-start justify-between">
        <span
          className={`px-2 py-0.5 rounded-md text-[10px] font-black uppercase tracking-wider ${
            isOccupied ? 'bg-emerald-600 text-white' : 'bg-slate-200 text-slate-600'
          }`}
        >
          {isOccupied ? `${partCount} LK` : 'Trống'}
        </span>

        <div className="flex items-center space-x-1 opacity-80 group-hover:opacity-100 transition-opacity">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onOpenDetails(loc);
            }}
            className="p-1 text-blue-600 hover:bg-blue-100 rounded-lg transition-all cursor-pointer"
            title="Mở bảng chi tiết linh kiện"
          >
            <Eye className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onOpenPrint(loc.id);
            }}
            className="p-1 text-slate-400 hover:text-emerald-700 hover:bg-emerald-100 rounded-lg transition-all cursor-pointer"
            title="In tem QR Kệ 35x22mm"
          >
            <QrCode className="w-3.5 h-3.5 text-emerald-600" />
          </button>
          {isAdmin && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onDelete(loc.id, loc.name);
              }}
              className="p-1 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-all cursor-pointer"
              title="Xóa vị trí (Chỉ Quản trị viên)"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Title & Description */}
      <div className="my-2.5 text-center">
        <div className="text-base font-black text-slate-900 group-hover:text-blue-600 transition-colors font-mono">
          {loc.name}
        </div>
        {loc.description && (
          <div className="text-[10px] text-slate-500 truncate mt-0.5" title={loc.description}>
            {loc.description}
          </div>
        )}
      </div>

      {/* Stock summary */}
      <div className="text-[11px] font-bold text-center border-t border-slate-200/60 pt-2 flex items-center justify-between text-slate-500">
        <span className="text-[10px]">Tồn vị trí:</span>
        <span className="font-mono font-black text-emerald-700">
          {totalStockInLoc.toLocaleString('vi-VN')}
        </span>
      </div>
    </div>
  );
});

// Helper for pagination range with ellipsis
function getPaginationRange(current: number, total: number): (number | '...')[] {
  if (total <= 7) {
    return Array.from({ length: total }, (_, i) => i + 1);
  }
  if (current <= 4) {
    return [1, 2, 3, 4, 5, '...', total];
  }
  if (current >= total - 3) {
    return [1, '...', total - 4, total - 3, total - 2, total - 1, total];
  }
  return [1, '...', current - 1, current, current + 1, '...', total];
}

interface WarehouseMapViewProps {
  parts: Part[];
  settings: AppSettings;
  onUpdateSettings: (newSettings: AppSettings) => void;
  onOpenBinCard: (part: Part) => void;
  onRefreshData?: () => void;
}

export const WarehouseMapView: React.FC<WarehouseMapViewProps> = ({
  parts,
  settings,
  onUpdateSettings,
  onOpenBinCard,
  onRefreshData,
}) => {
  const [locations, setLocations] = useState<WarehouseLocation[]>(settings.locations || []);
  const [selectedLocation, setSelectedLocation] = useState<WarehouseLocation | null>(
    locations.length > 0 ? locations[0] : null
  );

  // Popup Detail Modal State
  const [isDetailModalOpen, setIsDetailModalOpen] = useState(false);
  const [detailModalLocation, setDetailModalLocation] = useState<WarehouseLocation | null>(null);

  // Transfer Modal State from Right Column
  const [transferringInfo, setTransferringInfo] = useState<{
    part: Part;
    fromLocation: string;
    availableQty: number;
  } | null>(null);
  
  // Sync locations with settings prop
  useEffect(() => {
    if (settings.locations) {
      setLocations(settings.locations);
      if (!selectedLocation && settings.locations.length > 0) {
        setSelectedLocation(settings.locations[0]);
      }
    }
  }, [settings.locations]);

  // New Location inputs
  const [newLocationName, setNewLocationName] = useState('');
  const [newLocationDesc, setNewLocationDesc] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [filterMode, setFilterMode] = useState<'all' | 'occupied' | 'empty'>('all');

  // Pagination states (24, 36, 48, 96 per page; default 36)
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(36);

  // Reset pagination to page 1 on filter or search changes
  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm, filterMode, pageSize]);

  // Message banner
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Print QR Modal State
  const [isPrintModalOpen, setIsPrintModalOpen] = useState(false);
  const [printInitialLocId, setPrintInitialLocId] = useState<string | undefined>(undefined);

  // Hidden File Input Ref for Excel Import
  const fileInputRef = useRef<HTMLInputElement>(null);

  // 1. FAST PRE-COMPUTED LOOKUP MAP: O(Parts) once instead of O(Locations * Parts)
  const locationSummaryMap = useMemo(() => {
    const map = new Map<string, { partCount: number; totalQty: number }>();

    const recordKey = (key: string, qty: number, isNewPartForKey: boolean) => {
      if (!key) return;
      const existing = map.get(key);
      if (existing) {
        if (isNewPartForKey) existing.partCount += 1;
        existing.totalQty += qty;
      } else {
        map.set(key, { partCount: 1, totalQty: qty });
      }
    };

    for (const part of parts) {
      const stock = typeof part.currentStock === 'number' ? part.currentStock : Number(part.currentStock) || 0;
      if (stock <= 0) continue;

      const locs = storageService.getPartLocations(part);
      const countedPartKeys = new Set<string>();

      for (const l of locs) {
        if (!l || typeof l.quantity !== 'number' || l.quantity <= 0) continue;

        const recordedForThisLocEntry = new Set<string>();
        const strippedName = cleanWarehousePrefix(l.locationName);
        const allVariants = [
          ...getShelfKeyVariants(l.locationName),
          ...getShelfKeyVariants(strippedName),
        ];

        for (const vKey of allVariants) {
          if (vKey && !recordedForThisLocEntry.has(vKey)) {
            const isFirstForPart = !countedPartKeys.has(vKey);
            recordKey(vKey, l.quantity, isFirstForPart);
            recordedForThisLocEntry.add(vKey);
            countedPartKeys.add(vKey);
          }
        }

        // Sub-compartment / compound segment support (e.g. "A01 - Tầng 1" or "2BVL - H02")
        const hasSub = /[-/]/.test(l.locationName);
        if (hasSub) {
          const segments = l.locationName.split(/\s*[-/]\s*/);
          for (const seg of segments) {
            const segCleaned = cleanWarehousePrefix(seg);
            if (!isRealShelfLocation(segCleaned || seg)) continue;
            const segVariants = [
              ...getShelfKeyVariants(segCleaned),
              ...getShelfKeyVariants(seg),
            ];
            for (const svKey of segVariants) {
              if (svKey && !recordedForThisLocEntry.has(svKey)) {
                const isFirstForPart = !countedPartKeys.has(svKey);
                recordKey(svKey, l.quantity, isFirstForPart);
                recordedForThisLocEntry.add(svKey);
                countedPartKeys.add(svKey);
              }
            }
          }
        }
      }
    }

    return map;
  }, [parts]);

  // Instant O(1) summary getter
  const getLocationSummary = useCallback(
    (locName: string) => {
      const strippedName = cleanWarehousePrefix(locName);
      const candidateKeys = [
        ...getShelfKeyVariants(locName),
        ...getShelfKeyVariants(strippedName),
        locName.toLowerCase().trim(),
      ];
      for (const k of candidateKeys) {
        const hit = locationSummaryMap.get(k);
        if (hit) return hit;
      }
      return { partCount: 0, totalQty: 0 };
    },
    [locationSummaryMap]
  );

  // Handlers with useCallback for zero useless re-renders
  const handleSelectLocation = useCallback((loc: WarehouseLocation) => {
    setSelectedLocation(loc);
  }, []);

  const handleOpenShelfDetails = useCallback((loc: WarehouseLocation) => {
    setSelectedLocation(loc);
    setDetailModalLocation(loc);
    setIsDetailModalOpen(true);
  }, []);

  const handleOpenPrintModal = useCallback((locId?: string) => {
    setPrintInitialLocId(locId);
    setIsPrintModalOpen(true);
  }, []);

  // Filter locations based on search and filter mode (< 0.2ms via lookup map)
  const filteredLocations = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();
    return locations.filter((loc) => {
      const matchesSearch =
        !query ||
        loc.name.toLowerCase().includes(query) ||
        (loc.description && loc.description.toLowerCase().includes(query));

      if (!matchesSearch) return false;

      const summary = getLocationSummary(loc.name);
      const isOccupied = summary.partCount > 0;

      if (filterMode === 'occupied') return isOccupied;
      if (filterMode === 'empty') return !isOccupied;
      return true;
    });
  }, [locations, searchTerm, filterMode, getLocationSummary]);

  // Add Location Handler
  const handleAddLocation = () => {
    if (!newLocationName.trim()) {
      setMessage({ type: 'error', text: 'Vui lòng nhập tên vị trí / kệ (ví dụ: Kệ A1)!' });
      return;
    }

    if (locations.some((l) => l.name.toLowerCase() === newLocationName.trim().toLowerCase())) {
      setMessage({ type: 'error', text: 'Vị trí này đã tồn tại trong danh sách!' });
      return;
    }

    const newLoc: WarehouseLocation = {
      id: 'loc-' + Date.now(),
      name: newLocationName.trim(),
      description: newLocationDesc.trim() || undefined,
    };

    const updated = [...locations, newLoc];
    setLocations(updated);

    const updatedSettings: AppSettings = {
      ...settings,
      locations: updated,
    };

    storageService.saveSettings(updatedSettings);
    onUpdateSettings(updatedSettings);

    setNewLocationName('');
    setNewLocationDesc('');
    setSelectedLocation(newLoc);
    setMessage({ type: 'success', text: `Đã thêm vị trí "${newLoc.name}" thành công!` });

    setTimeout(() => setMessage(null), 3000);
  };

  // Excel Import Handler
  const handleImportExcel = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const bstr = evt.target?.result;
        const wb = XLSX.read(bstr, { type: 'binary' });
        const wsname = wb.SheetNames[0];
        const ws = wb.Sheets[wsname];

        // Convert worksheet to array of arrays
        const data = XLSX.utils.sheet_to_json<any[]>(ws, { header: 1 });

        if (!data || data.length === 0) {
          setMessage({ type: 'error', text: 'File Excel rỗng hoặc không có dữ liệu!' });
          return;
        }

        const importedLocs: WarehouseLocation[] = [];

        data.forEach((row, index) => {
          if (!row || row.length === 0) return;

          const rawName = String(row[0] || '').trim();
          const rawDesc = String(row[1] || '').trim();

          // Skip header row if detected
          if (
            index === 0 &&
            (rawName.toLowerCase().includes('tên') ||
              rawName.toLowerCase().includes('vị trí') ||
              rawName.toLowerCase().includes('name') ||
              rawName.toLowerCase().includes('stt'))
          ) {
            return;
          }

          if (!rawName) return;

          importedLocs.push({
            id: 'loc-' + Date.now() + '-' + index,
            name: rawName,
            description: rawDesc || undefined,
          });
        });

        if (importedLocs.length === 0) {
          setMessage({
            type: 'error',
            text: 'Không tìm thấy dữ liệu tên vị trí hợp lệ trong Cột 1 của file Excel!',
          });
          return;
        }

        // Merge imported locations with existing list
        const currentMap = new Map<string, WarehouseLocation>();
        locations.forEach((l) => currentMap.set(l.name.toLowerCase(), l));

        let addedCount = 0;
        let updatedCount = 0;

        importedLocs.forEach((item) => {
          const key = item.name.toLowerCase();
          if (currentMap.has(key)) {
            const existing = currentMap.get(key)!;
            if (item.description) {
              existing.description = item.description;
            }
            updatedCount++;
          } else {
            currentMap.set(key, item);
            addedCount++;
          }
        });

        const newLocationsList = Array.from(currentMap.values());
        setLocations(newLocationsList);

        const updatedSettings: AppSettings = {
          ...settings,
          locations: newLocationsList,
        };

        storageService.saveSettings(updatedSettings);
        onUpdateSettings(updatedSettings);

        setMessage({
          type: 'success',
          text: `🎉 Đã nhập thành công từ Excel! Thêm mới ${addedCount} vị trí, cập nhật ${updatedCount} mô tả. Tổng cộng: ${newLocationsList.length} vị trí.`,
        });

        if (newLocationsList.length > 0) {
          setSelectedLocation(newLocationsList[0]);
        }
      } catch (err: any) {
        console.error('Lỗi đọc file Excel:', err);
        setMessage({
          type: 'error',
          text: 'Không thể tải file Excel. Vui lòng đảm bảo đúng định dạng file .xlsx hoặc .csv!',
        });
      }
    };

    reader.readAsBinaryString(file);
    e.target.value = ''; // Reset input
  };

  // Download Sample Excel Template
  const handleDownloadSampleExcel = () => {
    const sampleData = [
      ['Tên vị trí', 'Mô tả vị trí'],
      ['A01', 'Khoang 01 - Tầng 1 - Vị trí 1'],
      ['A02', 'Khoang 01 - Tầng 1 - Vị trí 2'],
      ['A03', 'Khoang 01 - Tầng 2 - Vị trí 1'],
      ['A04', 'Khoang 01 - Tầng 2 - Vị trí 2'],
      ['A05', 'Khoang 01 - Tầng 3 - Vị trí 1'],
      ['A06', 'Khoang 01 - Tầng 3 - Vị trí 2'],
      ['A07', 'Khoang 02 - Tầng 1 - Vị trí 1'],
      ['A08', 'Khoang 02 - Tầng 1 - Vị trí 2'],
      ['A09', 'Khoang 02 - Tầng 2 - Vị trí 1'],
      ['A10', 'Khoang 02 - Tầng 2 - Vị trí 2'],
      ['A11', 'Khoang 02 - Tầng 3 - Vị trí 1'],
      ['A12', 'Khoang 02 - Tầng 3 - Vị trí 2'],
      ['A13', 'Khoang 03 - Tầng 1 - Vị trí 1'],
      ['A14', 'Khoang 03 - Tầng 1 - Vị trí 2'],
    ];

    const ws = XLSX.utils.aoa_to_sheet(sampleData);

    // Set Column Widths
    ws['!cols'] = [{ wch: 18 }, { wch: 36 }];

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Vi_Tri_Kho');
    XLSX.writeFile(wb, 'Mau_Khai_Bao_Vi_Tri_Kho.xlsx');
  };

  const isAdmin = storageService.isAdminUser();

  // Delete Location Handler with useCallback
  const handleDeleteLocation = useCallback(
    (id: string, name: string) => {
      if (!isAdmin) {
        alert('Chỉ tài khoản Quản trị viên (ADMIN) mới có quyền xóa vị trí kho!');
        return;
      }
      const partsInLoc = storageService.getPartsAtLocation(parts, name);
      if (partsInLoc.length > 0) {
        if (
          !confirm(
            `Vị trí "${name}" đang chứa ${partsInLoc.length} linh kiện. Bạn có chắc chắn muốn xóa không?`
          )
        ) {
          return;
        }
      } else {
        if (!confirm(`Bạn có chắc muốn xóa vị trí "${name}" không?`)) return;
      }

      const updated = locations.filter((l) => l.id !== id);
      setLocations(updated);

      const updatedSettings: AppSettings = {
        ...settings,
        locations: updated,
      };

      storageService.saveSettings(updatedSettings);
      onUpdateSettings(updatedSettings);

      if (selectedLocation?.id === id) {
        setSelectedLocation(updated.length > 0 ? updated[0] : null);
      }

      setMessage({ type: 'success', text: `Đã xóa vị trí "${name}"!` });
      setTimeout(() => setMessage(null), 3000);
    },
    [isAdmin, parts, locations, settings, selectedLocation, onUpdateSettings]
  );

  // Stats (Memoized to prevent recalculation)
  const totalLocations = locations.length;
  const occupiedLocationsCount = useMemo(() => {
    let count = 0;
    for (const loc of locations) {
      if (getLocationSummary(loc.name).partCount > 0) count++;
    }
    return count;
  }, [locations, getLocationSummary]);
  const emptyLocationsCount = totalLocations - occupiedLocationsCount;

  const unassignedPartsCount = useMemo(() => {
    return parts.filter((p) => {
      const stock = typeof p.currentStock === 'number' ? p.currentStock : Number(p.currentStock) || 0;
      if (stock <= 0) return false;
      const locs = storageService.getPartLocations(p);
      return locs.length === 0;
    }).length;
  }, [parts]);

  // Pagination calculations (displays pageSize cards per page)
  const totalPages = Math.max(1, Math.ceil(filteredLocations.length / pageSize));
  const safePage = Math.min(Math.max(1, currentPage), totalPages);
  const startIndex = (safePage - 1) * pageSize;
  const endIndex = Math.min(startIndex + pageSize, filteredLocations.length);
  const displayedLocations = useMemo(() => {
    return filteredLocations.slice(startIndex, endIndex);
  }, [filteredLocations, startIndex, endIndex]);

  // Lazy load parts ONLY for the currently selected location (Right panel)
  const selectedLocationParts = useMemo(() => {
    if (!selectedLocation) return [];
    return storageService.getPartsAtLocation(parts, selectedLocation.name);
  }, [selectedLocation?.name, parts]);

  const totalUnitsOnShelf = useMemo(() => {
    return selectedLocationParts.reduce((sum, item) => sum + item.locationQty, 0);
  }, [selectedLocationParts]);

  return (
    <div className="p-4 sm:p-6 max-w-7xl mx-auto space-y-6">
      {/* Hidden File Input for Excel Import */}
      <input
        type="file"
        ref={fileInputRef}
        onChange={handleImportExcel}
        accept=".xlsx, .xls, .csv"
        className="hidden"
      />

      {/* Header Banner - Christmas Edition */}
      <div className="bg-gradient-to-r from-red-900 via-rose-800 to-emerald-900 text-white rounded-2xl shadow-md border-2 border-amber-300/40 relative overflow-hidden">
        <ChristmasLightsGarland className="opacity-90" />
        <div className="px-5 pb-5 pt-1 sm:px-6 flex flex-wrap items-center justify-between gap-4 relative z-10">
          <div className="flex items-center space-x-4">
            <div className="w-12 h-12 bg-white/15 border border-amber-200/40 rounded-2xl flex items-center justify-center shrink-0">
              <MapPin className="w-6 h-6 text-amber-200" />
            </div>
            <div>
              <h2 className="text-xl font-black tracking-tight">SƠ ĐỒ VỊ TRÍ KHO HÀNG</h2>
              <p className="text-xs text-rose-100 mt-0.5">
                Quản lý danh sách kệ, khoang lưu trữ &amp; in tem QR Code (35x22mm) quét vị trí tự động
              </p>
            </div>
          </div>

        {/* Action Buttons: Print All Labels & Excel Import */}
        <div className="flex items-center space-x-2 flex-wrap gap-2 text-xs">
          <button
            type="button"
            onClick={() => handleOpenPrintModal()}
            disabled={locations.length === 0}
            className="px-3.5 py-2 bg-emerald-500 hover:bg-emerald-600 disabled:bg-slate-700 disabled:opacity-50 text-slate-950 rounded-xl font-black transition-all shadow-md flex items-center space-x-1.5 cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            <span>In Tem QR Kệ (35x22mm)</span>
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="px-3.5 py-2 bg-white/10 hover:bg-white/20 text-white rounded-xl font-bold transition-all border border-white/20 flex items-center space-x-1.5 cursor-pointer"
            title="Tải file Excel (Cột 1: Tên vị trí, Cột 2: Mô tả vị trí)"
          >
            <Upload className="w-4 h-4 text-cyan-300" />
            <span>Nhập Excel Vị Trí</span>
          </button>

          <button
            type="button"
            onClick={handleDownloadSampleExcel}
            className="px-3 py-2 bg-white/10 hover:bg-white/20 text-white rounded-xl font-bold transition-all border border-white/20 flex items-center space-x-1.5 cursor-pointer"
            title="Tải file mẫu Excel (.xlsx)"
          >
            <Download className="w-4 h-4 text-amber-300" />
            <span>File Mẫu Excel</span>
          </button>
        </div>
        </div>
      </div>

      {/* Alert Message */}
      {message && (
        <div
          className={`p-4 rounded-xl flex items-center space-x-3 text-xs font-bold ${
            message.type === 'success'
              ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
              : 'bg-red-50 text-red-800 border border-red-200'
          }`}
        >
          {message.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
          )}
          <span>{message.text}</span>
        </div>
      )}

      {/* Main Grid Section: Top Add Form & Statistics */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Column (2/3): Create Location & Rack Layout */}
        <div className="lg:col-span-2 space-y-6">
          {/* Add Location Form & Excel Quick Action */}
          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-4">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <h3 className="text-sm font-bold text-slate-800 flex items-center space-x-2">
                <Plus className="w-4 h-4 text-emerald-600" />
                <span>Thêm Vị Trí / Kệ Mới</span>
              </h3>

              <div className="flex items-center space-x-2">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="px-2.5 py-1 bg-cyan-50 hover:bg-cyan-100 text-cyan-800 border border-cyan-200 rounded-lg text-xs font-bold transition-colors flex items-center space-x-1 cursor-pointer"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 text-cyan-600" />
                  <span>Up File Excel Hàng Loạt</span>
                </button>
                <button
                  type="button"
                  onClick={handleDownloadSampleExcel}
                  className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-medium transition-colors flex items-center space-x-1 cursor-pointer"
                  title="Tải file mẫu Excel chứa mẫu Cột 1 & Cột 2"
                >
                  <Download className="w-3.5 h-3.5 text-slate-500" />
                  <span>File Mẫu</span>
                </button>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row items-center gap-2">
              <input
                type="text"
                value={newLocationName}
                onChange={(e) => setNewLocationName(e.target.value)}
                placeholder="Tên vị trí (VD: A01, Kệ A1)*"
                className="w-full sm:w-1/3 px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-xs font-bold text-slate-800 focus:bg-white focus:ring-2 focus:ring-blue-500 outline-hidden"
                onKeyDown={(e) => e.key === 'Enter' && handleAddLocation()}
              />
              <input
                type="text"
                value={newLocationDesc}
                onChange={(e) => setNewLocationDesc(e.target.value)}
                placeholder="Mô tả vị trí (VD: Khoang 01 - Tầng 1 - Vị trí 1)"
                className="w-full sm:w-1/2 px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-xs text-slate-800 focus:bg-white focus:ring-2 focus:ring-blue-500 outline-hidden"
                onKeyDown={(e) => e.key === 'Enter' && handleAddLocation()}
              />
              <button
                type="button"
                onClick={handleAddLocation}
                className="w-full sm:w-auto px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition-colors shadow-xs flex items-center justify-center space-x-1 shrink-0 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Tạo Vị Trí</span>
              </button>
            </div>
          </div>

          {/* Locations Rack Filter & List */}
          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
              <div className="flex items-center space-x-2">
                <Boxes className="w-5 h-5 text-blue-600" />
                <h3 className="font-bold text-slate-800 text-sm">Danh Sách Kệ / Khoang Lưu Trữ</h3>
              </div>

              {/* Filter Tabs & Search */}
              <div className="flex items-center space-x-2 flex-wrap gap-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder="Tìm tên kệ..."
                    className="pl-8 pr-3 py-1.5 bg-slate-100 border-none rounded-lg text-xs font-medium focus:bg-white focus:ring-2 focus:ring-blue-500/30 outline-hidden w-36"
                  />
                </div>

                <div className="flex items-center bg-slate-100 p-0.5 rounded-lg text-[11px] font-bold">
                  <button
                    onClick={() => setFilterMode('all')}
                    className={`px-2.5 py-1 rounded-md transition-all ${
                      filterMode === 'all'
                        ? 'bg-white text-blue-700 shadow-xs'
                        : 'text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    Tất cả ({locations.length})
                  </button>
                  <button
                    onClick={() => setFilterMode('occupied')}
                    className={`px-2.5 py-1 rounded-md transition-all ${
                      filterMode === 'occupied'
                        ? 'bg-white text-emerald-700 shadow-xs'
                        : 'text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    Có hàng ({occupiedLocationsCount})
                  </button>
                  <button
                    onClick={() => setFilterMode('empty')}
                    className={`px-2.5 py-1 rounded-md transition-all ${
                      filterMode === 'empty'
                        ? 'bg-white text-amber-700 shadow-xs'
                        : 'text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    Còn trống ({emptyLocationsCount})
                  </button>
                </div>
              </div>
            </div>

            {/* Locations Rack Cards Grid */}
            {filteredLocations.length === 0 ? (
              <div className="text-center py-12 bg-slate-50/50 rounded-xl border border-dashed border-slate-200 space-y-3">
                <MapPin className="w-8 h-8 text-slate-300 mx-auto" />
                <div>
                  <p className="text-xs font-semibold text-slate-500">
                    Chưa có vị trí lưu trữ nào trong hệ thống.
                  </p>
                  <p className="text-[11px] text-slate-400 mt-1">
                    Hãy bấm nút "Up File Excel Hàng Loạt" hoặc gõ thêm ở ô phía trên.
                  </p>
                </div>
                <div className="flex items-center justify-center space-x-2">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="px-3 py-1.5 bg-cyan-600 hover:bg-cyan-700 text-white rounded-lg text-xs font-bold transition-colors cursor-pointer"
                  >
                    Up File Excel
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadSampleExcel}
                    className="px-3 py-1.5 bg-slate-200 hover:bg-slate-300 text-slate-800 rounded-lg text-xs font-bold transition-colors cursor-pointer"
                  >
                    Tải File Mẫu
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                  {displayedLocations.map((loc) => {
                    const summary = getLocationSummary(loc.name);
                    return (
                      <ShelfCard
                        key={loc.id}
                        loc={loc}
                        isSelected={selectedLocation?.id === loc.id}
                        partCount={summary.partCount}
                        totalStockInLoc={summary.totalQty}
                        isAdmin={isAdmin}
                        onSelect={handleSelectLocation}
                        onOpenDetails={handleOpenShelfDetails}
                        onOpenPrint={handleOpenPrintModal}
                        onDelete={handleDeleteLocation}
                      />
                    );
                  })}
                </div>

                {/* Pagination Controls */}
                <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-3 border-t border-slate-200 text-xs">
                  {/* Left: Summary and Page Size Selector */}
                  <div className="flex items-center space-x-3 text-slate-500 flex-wrap gap-2">
                    <span>
                      Hiển thị <strong className="text-slate-800 font-bold">{filteredLocations.length > 0 ? startIndex + 1 : 0} - {endIndex}</strong> / <strong className="text-slate-800 font-bold">{filteredLocations.length}</strong> kệ
                    </span>
                    <div className="flex items-center space-x-1 pl-2 border-l border-slate-200">
                      <span className="text-[11px] text-slate-400">Số kệ/trang:</span>
                      {[24, 36, 48, 96].map((size) => (
                        <button
                          key={size}
                          type="button"
                          onClick={() => setPageSize(size)}
                          className={`px-2 py-0.5 rounded-md text-[11px] font-bold transition-all cursor-pointer ${
                            pageSize === size
                              ? 'bg-blue-600 text-white shadow-2xs'
                              : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                          }`}
                        >
                          {size}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Right: Page Navigation Buttons */}
                  {totalPages > 1 && (
                    <div className="flex items-center space-x-1 flex-wrap gap-1">
                      <button
                        type="button"
                        disabled={safePage === 1}
                        onClick={() => setCurrentPage(1)}
                        className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer transition-colors"
                        title="Trang đầu"
                      >
                        <ChevronsLeft className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={safePage === 1}
                        onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                        className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer transition-colors"
                        title="Trang trước"
                      >
                        <ChevronLeft className="w-3.5 h-3.5" />
                      </button>

                      {getPaginationRange(safePage, totalPages).map((p, idx) =>
                        p === '...' ? (
                          <span key={`dots-${idx}`} className="px-1.5 py-1 text-slate-400 font-bold">
                            ...
                          </span>
                        ) : (
                          <button
                            key={p}
                            type="button"
                            onClick={() => setCurrentPage(Number(p))}
                            className={`min-w-7 h-7 px-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                              safePage === p
                                ? 'bg-blue-600 text-white shadow-xs'
                                : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                            }`}
                          >
                            {p}
                          </button>
                        )
                      )}

                      <button
                        type="button"
                        disabled={safePage === totalPages}
                        onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                        className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer transition-colors"
                        title="Trang sau"
                      >
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={safePage === totalPages}
                        onClick={() => setCurrentPage(totalPages)}
                        className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer transition-colors"
                        title="Trang cuối"
                      >
                        <ChevronsRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Right Column (1/3): Location Details & Parts List */}
        <div className="space-y-6">
          {/* Selected Location Detail Box */}
          {selectedLocation ? (
            <div className="bg-white p-5 rounded-2xl border border-blue-200 shadow-xs space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div>
                  <span className="text-[10px] font-bold text-blue-600 uppercase tracking-wider">
                    Chi tiết vị trí đang chọn
                  </span>
                  <h3 className="text-lg font-black text-slate-900 font-mono">{selectedLocation.name}</h3>
                  {selectedLocation.description && (
                    <p className="text-xs text-slate-500 mt-0.5">{selectedLocation.description}</p>
                  )}
                </div>

                <div className="flex items-center space-x-1.5">
                  <button
                    type="button"
                    onClick={() => handleOpenShelfDetails(selectedLocation)}
                    className="p-2 bg-blue-50 text-blue-700 hover:bg-blue-100 border border-blue-200 rounded-xl transition-all cursor-pointer flex items-center space-x-1 text-xs font-bold"
                    title="Mở popup chi tiết & điều chuyển"
                  >
                    <Eye className="w-3.5 h-3.5 text-blue-600" />
                    <span>Mở Bảng</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleOpenPrintModal(selectedLocation.id)}
                    className="p-2 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200 rounded-xl transition-all cursor-pointer flex items-center space-x-1 text-xs font-bold"
                    title="In tem QR Code cho vị trí này"
                  >
                    <QrCode className="w-3.5 h-3.5 text-emerald-600" />
                    <span className="hidden sm:inline">In Tem</span>
                  </button>
                </div>
              </div>

              {/* Parts inside selected location (Lazy loaded) */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs font-bold text-slate-700">
                  <span>Linh kiện lưu trữ ({selectedLocationParts.length}):</span>
                  <span className="text-[11px] text-emerald-800 font-extrabold bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200">
                    {totalUnitsOnShelf.toLocaleString('vi-VN')} đơn vị trên kệ
                  </span>
                </div>

                {selectedLocationParts.length === 0 ? (
                  <div className="p-6 text-center bg-slate-50 rounded-xl border border-dashed border-slate-200 text-slate-400 text-xs">
                    <Info className="w-6 h-6 mx-auto mb-1 text-slate-300" />
                    Chưa có linh kiện nào được gán ở vị trí "{selectedLocation.name}".
                  </div>
                ) : (
                  <div className="space-y-2.5 max-h-96 overflow-y-auto pr-1">
                    {selectedLocationParts.map(({ part, locationQty }) => (
                      <div
                        key={part.id}
                        className="p-3.5 bg-slate-50 hover:bg-blue-50/50 rounded-2xl border border-slate-200 transition-all space-y-2 group"
                      >
                        <div className="flex items-start justify-between">
                          <div className="space-y-0.5 min-w-0 pr-2">
                            <div className="font-mono font-bold text-blue-700 text-[11px]">
                              {part.code}
                            </div>
                            <div className="font-semibold text-slate-800 text-xs truncate" title={part.name}>
                              {part.name}
                            </div>
                            {part.currentStock !== locationQty && (
                              <div className="text-[10px] text-slate-500 font-medium">
                                Tổng tồn các kệ:{' '}
                                <span className="font-bold text-slate-700">
                                  {part.currentStock.toLocaleString('vi-VN')}
                                </span>{' '}
                                {part.unit}
                              </div>
                            )}
                          </div>

                          <div className="text-right shrink-0">
                            <div className="font-mono font-black text-emerald-600 text-sm">
                              {locationQty.toLocaleString('vi-VN')} {part.unit}
                            </div>
                          </div>
                        </div>

                        {/* Action Buttons: Move & Bin Card */}
                        <div className="pt-2 border-t border-slate-200/70 flex items-center justify-between">
                          <button
                            type="button"
                            onClick={() => onOpenBinCard(part)}
                            className="text-[11px] text-blue-600 hover:underline font-bold inline-flex items-center space-x-0.5 cursor-pointer"
                          >
                            <span>Thẻ kho</span>
                            <ArrowRight className="w-2.5 h-2.5" />
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              setTransferringInfo({
                                part,
                                fromLocation: selectedLocation.name,
                                availableQty: locationQty,
                              })
                            }
                            className="px-2.5 py-1 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-[11px] font-bold shadow-2xs flex items-center space-x-1 transition-colors cursor-pointer"
                          >
                            <ArrowRightLeft className="w-3 h-3" />
                            <span>Điều chuyển</span>
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="bg-white p-6 rounded-2xl border border-slate-200 text-center text-slate-400 text-xs">
              Vui lòng chọn một vị trí ở danh sách bên trái để xem chi tiết linh kiện.
            </div>
          )}

          {/* Quick Stat: Unassigned Parts */}
          <div className="bg-amber-50 p-5 rounded-2xl border border-amber-200 text-amber-900 space-y-2">
            <div className="flex items-center space-x-2 font-bold text-xs text-amber-800">
              <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
              <span>Linh kiện chưa gán vị trí lưu trữ</span>
            </div>
            <p className="text-xs text-amber-700 leading-relaxed">
              Hiện có <strong className="font-bold text-amber-950">{unassignedPartsCount}</strong> linh kiện trong kho chưa được gán mã kệ cụ thể.
            </p>
          </div>
        </div>
      </div>

      {/* Shelf Detail Popup Modal (Full view on mobile & desktop) */}
      <LocationDetailModal
        isOpen={isDetailModalOpen}
        onClose={() => {
          setIsDetailModalOpen(false);
          setDetailModalLocation(null);
        }}
        location={detailModalLocation}
        parts={parts}
        settings={settings}
        onOpenBinCard={(part) => {
          setIsDetailModalOpen(false);
          onOpenBinCard(part);
        }}
        onOpenPrintModal={(locId) => {
          setIsDetailModalOpen(false);
          handleOpenPrintModal(locId);
        }}
        onTransferSuccess={(updatedPart) => {
          setMessage({
            type: 'success',
            text: `🎉 Đã điều chuyển linh kiện "${updatedPart.name}" thành công!`,
          });
          setTimeout(() => setMessage(null), 4000);
          if (onRefreshData) onRefreshData();
        }}
      />

      {/* Location Transfer Modal from Right Column */}
      {transferringInfo && (
        <LocationTransferModal
          isOpen={!!transferringInfo}
          onClose={() => setTransferringInfo(null)}
          part={transferringInfo.part}
          fromLocation={transferringInfo.fromLocation}
          availableQty={transferringInfo.availableQty}
          settings={settings}
          onSuccess={(updatedPart) => {
            setMessage({
              type: 'success',
              text: `🎉 Đã điều chuyển linh kiện "${updatedPart.name}" sang vị trí mới thành công!`,
            });
            setTimeout(() => setMessage(null), 4000);
            if (onRefreshData) onRefreshData();
          }}
        />
      )}

      {/* Location QR Code Labels Print Modal */}
      <LocationQrPrintModal
        isOpen={isPrintModalOpen}
        onClose={() => setIsPrintModalOpen(false)}
        locations={locations}
        settings={settings}
        initialSelectedId={printInitialLocId}
      />
    </div>
  );
};
