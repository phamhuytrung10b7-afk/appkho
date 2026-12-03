import * as XLSX from 'xlsx';
import { Part, FifoLot } from './types';
import { storageService } from './storage';

export interface StockInExcelItem {
  id: string;
  stt: number | string;
  partCode: string;
  partName: string;
  unit: string;
  quantity: number; // SL đề nghị (nhập kho)
  location: string; // Vị trí nhập kho (Cột 8)
  matchedPart?: Part;
  isNewPart: boolean;
  isValid: boolean;
  errorMessage?: string;
  selected: boolean;
}

export interface ParsedStockInResult {
  fileName: string;
  items: StockInExcelItem[];
  totalRows: number;
  validRows: number;
  invalidRows: number;
  newPartsCount: number;
  matchedPartsCount: number;
  totalQuantity: number;
}

export interface FifoLotAllocation {
  lotId: string;
  contNumber: string;
  locationName: string;
  importDate: string;
  availableQty: number;
  allocatedQty: number;
}

export interface StockOutExcelItem {
  id: string;
  stt: number | string;
  partCode: string;
  partName: string;
  unit: string;
  quantity: number; // SL đề nghị (tổng cần xuất)
  exportQtyThisRound: number; // SL thực xuất đợt này (<= currentStock)
  remainingQty: number; // SL còn thiếu chờ xuất bù (= quantity - exportQtyThisRound)
  matchedPart?: Part;
  currentStock: number;
  hasEnoughStock: boolean;
  shortageQty: number;
  fifoAllocations: FifoLotAllocation[];
  isValid: boolean;
  errorMessage?: string;
  selected: boolean;
}

export interface ParsedStockOutResult {
  fileName: string;
  items: StockOutExcelItem[];
  totalRows: number;
  validRows: number;
  invalidRows: number;
  enoughStockCount: number;
  outOfStockCount: number;
  totalRequestedQty: number;
  totalAllocatedQty: number;
}

/**
 * Robust Vietnamese & International number parser
 * Handles strings like "3,90", "2,84", "1.000,00", "2.000,00", "100", 22.22
 */
export function parseVietnameseNumber(val: any): number {
  if (val === null || val === undefined || val === '') return 0;
  if (typeof val === 'number') {
    return isNaN(val) ? 0 : Math.round(val * 100) / 100;
  }
  let str = String(val).trim();
  if (!str) return 0;

  // Remove currency / unit text if present
  str = str.replace(/[^\d.,+-]/g, '');
  if (!str) return 0;

  // If contains both '.' and ','
  if (str.includes('.') && str.includes(',')) {
    const dotIdx = str.lastIndexOf('.');
    const commaIdx = str.lastIndexOf(',');
    if (dotIdx < commaIdx) {
      // European / Vietnamese format: 1.000,00 -> '.' is thousand separator, ',' is decimal
      str = str.replace(/\./g, '').replace(',', '.');
    } else {
      // US format: 1,000.00 -> ',' is thousand separator, '.' is decimal
      str = str.replace(/,/g, '');
    }
  } else if (str.includes(',')) {
    // Only commas
    const parts = str.split(',');
    if (parts.length === 2 && parts[1].length === 3 && parseInt(parts[0], 10) > 0) {
      // Thousands separator: e.g. "1,000"
      str = str.replace(/,/g, '');
    } else {
      // Decimal separator: e.g. "3,90" -> "3.90"
      str = str.replace(',', '.');
    }
  } else if (str.includes('.')) {
    // Only dots: check if thousands or decimal
    const parts = str.split('.');
    if (parts.length > 1 && parts[parts.length - 1].length === 3) {
      // e.g. "1.000" or "10.000" -> thousands separator
      str = str.replace(/\./g, '');
    }
  }

  const parsed = parseFloat(str);
  return isNaN(parsed) ? 0 : Math.round(parsed * 100) / 100;
}

/**
 * Parse an Excel file for Stock In (Nhập kho)
 * Expected columns (Matching Image 3):
 * Col 1 (A): STT
 * Col 2 (B): Mã VT (Mã linh kiện)
 * Col 3 (C): Tên VT (Tên linh kiện)
 * Col 4 (D): ĐVT (Đơn vị tính)
 * Col 5 (E): SL đề nghị (Số lượng nhập kho)
 * Col 6 (F): SL thực xuất (Bỏ qua)
 * Col 7 (G): Ghi chú (Bỏ qua)
 * Col 8 (H): Vị trí nhập kho (Nhận thông tin vị trí nhập kho)
 */
export async function parseStockInExcel(
  file: File,
  systemParts: Part[]
): Promise<ParsedStockInResult> {
  const data = await file.arrayBuffer();
  const workbook = XLSX.read(data, { type: 'array', cellDates: true });
  const sheetName = workbook.SheetNames[0];
  const worksheet = workbook.Sheets[sheetName];

  if (!worksheet) {
    throw new Error('File Excel không có dữ liệu bảng tính!');
  }

  const rawRows: any[][] = XLSX.utils.sheet_to_json(worksheet, {
    header: 1,
    defval: '',
    blankrows: false,
  });

  if (!rawRows || rawRows.length === 0) {
    throw new Error('File Excel rỗng!');
  }

  // Find header row or default to row index 0
  let headerRowIndex = 0;
  let colIndexMap = {
    stt: 0,
    partCode: 1,
    partName: 2,
    unit: 3,
    quantity: 4, // SL đề nghị
    location: 7, // Cột 8: Vị trí nhập kho
  };

  for (let r = 0; r < Math.min(10, rawRows.length); r++) {
    const row = rawRows[r];
    if (!row || !Array.isArray(row)) continue;

    const rowStr = row.map((c) => String(c).toLowerCase().trim());
    const hasCodeHeader = rowStr.some((c) => c.includes('mã vt') || c.includes('ma vt') || c.includes('mã linh kiện') || c.includes('mã hàng'));
    const hasQtyHeader = rowStr.some((c) => c.includes('sl đề nghị') || c.includes('đề nghị') || c.includes('số lượng') || c.includes('sl'));

    if (hasCodeHeader || hasQtyHeader) {
      headerRowIndex = r;
      // Dynamically locate columns by header names if found
      rowStr.forEach((cellText, idx) => {
        if (cellText === 'stt' || cellText.includes('số tt')) colIndexMap.stt = idx;
        else if (cellText.includes('mã vt') || cellText.includes('mã linh kiện') || cellText.includes('mã sp') || cellText === 'mã') colIndexMap.partCode = idx;
        else if (cellText.includes('tên vt') || cellText.includes('tên linh kiện') || cellText.includes('tên hàng') || cellText === 'tên') colIndexMap.partName = idx;
        else if (cellText.includes('đvt') || cellText.includes('đơn vị') || cellText === 'dvt') colIndexMap.unit = idx;
        else if (cellText.includes('sl đề nghị') || cellText.includes('đề nghị') || cellText.includes('sl nhập')) colIndexMap.quantity = idx;
        else if (cellText.includes('vị trí') || cellText.includes('vi tri') || cellText.includes('kệ') || cellText.includes('khoang')) colIndexMap.location = idx;
      });
      break;
    }
  }

  const items: StockInExcelItem[] = [];

  for (let r = headerRowIndex + 1; r < rawRows.length; r++) {
    const row = rawRows[r];
    if (!row || !Array.isArray(row) || row.length === 0) continue;

    const rawCode = row[colIndexMap.partCode] !== undefined ? String(row[colIndexMap.partCode]).trim() : '';
    const rawName = row[colIndexMap.partName] !== undefined ? String(row[colIndexMap.partName]).trim() : '';
    const rawUnit = row[colIndexMap.unit] !== undefined ? String(row[colIndexMap.unit]).trim() : 'Cái';
    const rawQty = row[colIndexMap.quantity];
    const rawLoc = row[colIndexMap.location] !== undefined ? String(row[colIndexMap.location]).trim() : '';
    const rawStt = row[colIndexMap.stt] !== undefined ? String(row[colIndexMap.stt]).trim() : String(items.length + 1);

    // Skip empty rows or footer rows (e.g. "Tổng cộng", "Người lập")
    if (!rawCode && !rawName) continue;
    if (rawCode.toLowerCase().includes('tổng') || rawName.toLowerCase().includes('tổng cộng') || rawCode.toLowerCase().includes('ký tên')) {
      continue;
    }

    const qty = parseVietnameseNumber(rawQty);

    // Match with system parts
    const matchedPart = systemParts.find(
      (p) => p.code.toLowerCase().trim() === rawCode.toLowerCase()
    );

    const isNewPart = !matchedPart;
    let isValid = true;
    let errorMessage = '';

    if (!rawCode) {
      isValid = false;
      errorMessage = 'Thiếu mã linh kiện';
    } else if (qty <= 0) {
      isValid = false;
      errorMessage = 'Số lượng nhập phải lớn hơn 0';
    }

    // Default location if empty: use matched part active location or default warehouse
    let resolvedLoc = rawLoc;
    if (!resolvedLoc && matchedPart) {
      const activeLocs = storageService.getPartLocations(matchedPart);
      resolvedLoc = activeLocs[0]?.locationName || 'Kho chính';
    }
    if (!resolvedLoc) resolvedLoc = 'Kho chính';

    items.push({
      id: `in-${r}-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      stt: rawStt || items.length + 1,
      partCode: rawCode,
      partName: rawName || (matchedPart ? matchedPart.name : rawCode),
      unit: rawUnit || (matchedPart ? matchedPart.unit : 'Cái'),
      quantity: qty,
      location: resolvedLoc,
      matchedPart,
      isNewPart,
      isValid,
      errorMessage,
      selected: isValid,
    });
  }

  const validRows = items.filter((i) => i.isValid).length;
  const invalidRows = items.length - validRows;
  const newPartsCount = items.filter((i) => i.isNewPart && i.isValid).length;
  const matchedPartsCount = items.filter((i) => !i.isNewPart && i.isValid).length;
  const totalQuantity = items
    .filter((i) => i.isValid)
    .reduce((sum, i) => sum + i.quantity, 0);

  return {
    fileName: file.name,
    items,
    totalRows: items.length,
    validRows,
    invalidRows,
    newPartsCount,
    matchedPartsCount,
    totalQuantity: Math.round(totalQuantity * 100) / 100,
  };
}

/**
 * Calculate FIFO allocation for a specific part and requested quantity.
 * Allocates up to `Math.min(currentStock, requestedQty)` across FIFO lots & shelf locations
 * so both full and partial (backorder) exports resolve all shelf locations accurately.
 */
export function calculatePartFifoAllocation(
  part: Part,
  requestedQty: number
): { allocations: FifoLotAllocation[]; totalAllocated: number; hasEnough: boolean } {
  const safeStock = Math.max(0, Number(part.currentStock) || 0);
  const safeReq = Math.max(0, Number(requestedQty) || 0);
  const exportableTarget = Math.min(safeStock, safeReq);

  const fifoLots = storageService.getPartFifoLots(part.id);
  const activeLots = fifoLots.filter((lot) => lot.remainingQty > 0);
  const activeLocs = storageService.getPartLocations(part);

  const allocations: FifoLotAllocation[] = [];
  let remainingNeed = exportableTarget;

  // 1. Allocate from active FIFO lots chronologically
  for (const lot of activeLots) {
    if (remainingNeed <= 0) break;
    const allocQty = Math.round(Math.min(lot.remainingQty, remainingNeed) * 1000) / 1000;
    if (allocQty <= 0) continue;
    allocations.push({
      lotId: lot.id,
      contNumber: lot.contNumber,
      locationName: lot.locationName || activeLocs[0]?.locationName || 'Kho chính',
      importDate: lot.importDate,
      availableQty: lot.remainingQty,
      allocatedQty: allocQty,
    });
    remainingNeed = Math.max(0, Math.round((remainingNeed - allocQty) * 1000) / 1000);
  }

  // 2. If part still has exportable stock across shelf locations not covered by FIFO lots
  if (remainingNeed > 0) {
    for (const loc of activeLocs) {
      if (remainingNeed <= 0) break;
      if (loc.quantity > 0) {
        const alreadyAlloc = allocations
          .filter((a) => a.locationName.toLowerCase() === loc.locationName.toLowerCase())
          .reduce((sum, a) => sum + a.allocatedQty, 0);
        const freeInLoc = Math.max(0, Math.round((loc.quantity - alreadyAlloc) * 1000) / 1000);
        if (freeInLoc > 0) {
          const allocQty = Math.round(Math.min(freeInLoc, remainingNeed) * 1000) / 1000;
          if (allocQty <= 0) continue;
          allocations.push({
            lotId: `loc-${loc.locationName}`,
            contNumber: 'Tồn Kho Vị Trí',
            locationName: loc.locationName,
            importDate: part.createdAt || new Date().toISOString(),
            availableQty: loc.quantity,
            allocatedQty: allocQty,
          });
          remainingNeed = Math.max(0, Math.round((remainingNeed - allocQty) * 1000) / 1000);
        }
      }
    }
  }

  // 3. Fallback if still remaining within available currentStock
  if (remainingNeed > 0 && exportableTarget > 0) {
    allocations.push({
      lotId: `fallback-${part.id}`,
      contNumber: 'Kho Chính',
      locationName: activeLocs[0]?.locationName || 'Kho chính',
      importDate: part.createdAt || new Date().toISOString(),
      availableQty: safeStock,
      allocatedQty: remainingNeed,
    });
    remainingNeed = 0;
  }

  const totalAllocated = allocations.reduce((sum, a) => sum + a.allocatedQty, 0);
  const hasEnough = safeReq > 0 && safeStock >= safeReq;

  return {
    allocations,
    totalAllocated: Math.round(totalAllocated * 1000) / 1000,
    hasEnough,
  };
}

/**
 * Parse an Excel file for Stock Out (Xuất kho - FIFO)
 * - Tự động gộp các dòng trùng Mã VT trong cùng file thành 1 dòng duy nhất
 * - Cho phép xuất cả linh kiện thiếu tồn (xuất theo tồn thực tế, phần thiếu tự động lưu vết Chờ xuất bù giống BOM)
 */
export async function parseStockOutExcel(
  file: File,
  systemParts: Part[]
): Promise<ParsedStockOutResult> {
  const data = await file.arrayBuffer();
  const workbook = XLSX.read(data, { type: 'array', cellDates: true });
  const sheetName = workbook.SheetNames[0];
  const worksheet = workbook.Sheets[sheetName];

  if (!worksheet) {
    throw new Error('File Excel không có dữ liệu bảng tính!');
  }

  const rawRows: any[][] = XLSX.utils.sheet_to_json(worksheet, {
    header: 1,
    defval: '',
    blankrows: false,
  });

  if (!rawRows || rawRows.length === 0) {
    throw new Error('File Excel rỗng!');
  }

  // Header detection
  let headerRowIndex = 0;
  let colIndexMap = {
    stt: 0,
    partCode: 1,
    partName: 2,
    unit: 3,
    quantity: 4, // Mặc định Cột 5 (index 4): SL đề nghị (hiểu là số lượng cần xuất kho)
    altQuantity: 5, // Cột 6: nếu file chỉ có cột thực xuất ở cột 6
  };

  for (let r = 0; r < Math.min(10, rawRows.length); r++) {
    const row = rawRows[r];
    if (!row || !Array.isArray(row)) continue;

    const rowStr = row.map((c) => String(c).toLowerCase().trim());
    const hasCodeHeader = rowStr.some((c) => c.includes('mã vt') || c.includes('ma vt') || c.includes('mã linh kiện') || c.includes('mã hàng'));
    const hasQtyHeader = rowStr.some((c) => c.includes('sl đề nghị') || c.includes('đề nghị') || c.includes('sl xuất') || c.includes('sl thực xuất'));

    if (hasCodeHeader || hasQtyHeader) {
      headerRowIndex = r;
      rowStr.forEach((cellText, idx) => {
        if (cellText === 'stt' || cellText.includes('số tt')) {
          colIndexMap.stt = idx;
        } else if (cellText.includes('mã vt') || cellText.includes('mã linh kiện') || cellText.includes('mã sp') || cellText === 'mã') {
          colIndexMap.partCode = idx;
        } else if (cellText.includes('tên vt') || cellText.includes('tên linh kiện') || cellText.includes('tên hàng') || cellText === 'tên') {
          colIndexMap.partName = idx;
        } else if (cellText.includes('đvt') || cellText.includes('đơn vị') || cellText === 'dvt') {
          colIndexMap.unit = idx;
        } else if (cellText.includes('sl đề nghị') || cellText.includes('đề nghị') || cellText.includes('yêu cầu')) {
          colIndexMap.quantity = idx;
        } else if (cellText.includes('sl xuất') || cellText.includes('thực xuất')) {
          if (colIndexMap.quantity === 4 && !rowStr.some((c) => c.includes('sl đề nghị') || c.includes('đề nghị'))) {
            colIndexMap.quantity = idx;
          } else {
            colIndexMap.altQuantity = idx;
          }
        }
      });
      break;
    }
  }

  // First pass: merge duplicate part codes in Excel into 1 single entry
  interface RawMergedRow {
    rowIndex: number;
    stt: string;
    partCode: string;
    partName: string;
    unit: string;
    quantity: number;
  }
  const mergedRows: RawMergedRow[] = [];
  const rowByCodeMap = new Map<string, RawMergedRow>();

  for (let r = headerRowIndex + 1; r < rawRows.length; r++) {
    const row = rawRows[r];
    if (!row || !Array.isArray(row) || row.length === 0) continue;

    const rawCode = row[colIndexMap.partCode] !== undefined ? String(row[colIndexMap.partCode]).trim() : '';
    const rawName = row[colIndexMap.partName] !== undefined ? String(row[colIndexMap.partName]).trim() : '';
    const rawUnit = row[colIndexMap.unit] !== undefined ? String(row[colIndexMap.unit]).trim() : '';

    let rawQty = row[colIndexMap.quantity];
    if ((rawQty === undefined || rawQty === '' || rawQty === 0) && row[colIndexMap.altQuantity] !== undefined && row[colIndexMap.altQuantity] !== '') {
      rawQty = row[colIndexMap.altQuantity];
    }

    const rawStt = row[colIndexMap.stt] !== undefined ? String(row[colIndexMap.stt]).trim() : String(mergedRows.length + 1);

    if (!rawCode && !rawName) continue;
    if (rawCode.toLowerCase().includes('tổng') || rawName.toLowerCase().includes('tổng cộng') || rawCode.toLowerCase().includes('ký tên')) {
      continue;
    }

    const qty = parseVietnameseNumber(rawQty);
    const codeKey = rawCode.toLowerCase();

    if (codeKey && rowByCodeMap.has(codeKey)) {
      const existing = rowByCodeMap.get(codeKey)!;
      existing.quantity = Math.round((existing.quantity + qty) * 1000) / 1000;
      if (!existing.partName && rawName) existing.partName = rawName;
      if (!existing.unit && rawUnit) existing.unit = rawUnit;
    } else {
      const entry: RawMergedRow = {
        rowIndex: r,
        stt: rawStt || String(mergedRows.length + 1),
        partCode: rawCode,
        partName: rawName,
        unit: rawUnit,
        quantity: qty,
      };
      mergedRows.push(entry);
      if (codeKey) rowByCodeMap.set(codeKey, entry);
    }
  }

  const items: StockOutExcelItem[] = mergedRows.map((entry, idx) => {
    const matchedPart = systemParts.find(
      (p) => p.code.toLowerCase().trim() === entry.partCode.toLowerCase()
    );

    const currentStock = matchedPart ? Math.max(0, matchedPart.currentStock) : 0;
    const qty = entry.quantity;
    const hasEnoughStock = Boolean(matchedPart && currentStock >= qty && qty > 0);
    const exportQtyThisRound = matchedPart && qty > 0 ? Math.min(currentStock, qty) : 0;
    const remainingQty = Math.max(0, Math.round((qty - exportQtyThisRound) * 1000) / 1000);
    const resolvedUnit = matchedPart?.unit || entry.unit || 'Cái';

    let isValid = true;
    let errorMessage = '';

    if (!entry.partCode) {
      isValid = false;
      errorMessage = 'Thiếu mã linh kiện';
    } else if (!matchedPart) {
      isValid = false;
      errorMessage = 'Mã không tồn tại trong kho';
    } else if (qty <= 0) {
      isValid = false;
      errorMessage = 'Số lượng xuất phải lớn hơn 0';
    } else if (!hasEnoughStock) {
      // Vẫn hợp lệ để đưa lên phiếu & theo dõi xuất bù giống xuất BOM
      errorMessage = `Thiếu ${remainingQty.toLocaleString('vi-VN')} ${resolvedUnit} (Chờ xuất bù)`;
    }

    const fifoResult = matchedPart && exportQtyThisRound > 0
      ? calculatePartFifoAllocation(matchedPart, exportQtyThisRound)
      : { allocations: [], totalAllocated: 0, hasEnough: false };

    return {
      id: `out-${entry.rowIndex}-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      stt: entry.stt || idx + 1,
      partCode: entry.partCode,
      partName: entry.partName || (matchedPart ? matchedPart.name : entry.partCode),
      unit: resolvedUnit,
      quantity: qty,
      exportQtyThisRound,
      remainingQty,
      matchedPart,
      currentStock,
      hasEnoughStock,
      shortageQty: remainingQty,
      fifoAllocations: fifoResult.allocations,
      isValid,
      errorMessage,
      selected: isValid,
    };
  });

  const validRows = items.filter((i) => i.isValid).length;
  const invalidRows = items.length - validRows;
  const enoughStockCount = items.filter((i) => i.hasEnoughStock && i.matchedPart).length;
  const outOfStockCount = items.filter((i) => i.isValid && !i.hasEnoughStock && i.matchedPart).length;
  const totalRequestedQty = items.reduce((sum, i) => sum + i.quantity, 0);
  const totalAllocatedQty = items
    .filter((i) => i.isValid && i.selected)
    .reduce((sum, i) => sum + i.exportQtyThisRound, 0);

  return {
    fileName: file.name,
    items,
    totalRows: items.length,
    validRows,
    invalidRows,
    enoughStockCount,
    outOfStockCount,
    totalRequestedQty: Math.round(totalRequestedQty * 1000) / 1000,
    totalAllocatedQty: Math.round(totalAllocatedQty * 1000) / 1000,
  };
}

/**
 * Generate and trigger download for Sample Excel File (Nhập kho)
 * Perfectly matches Image 3
 */
export function downloadSampleStockInExcel() {
  const headers = [
    'STT',
    'Mã VT',
    'Tên VT',
    'ĐVT',
    'SL đề nghị',
    'SL thực xuất',
    'Ghi chú',
    'Vị trí nhập kho',
  ];

  const sampleData = [
    [1, 'VLP-TNL-120X400', 'Túi nilon 120x500', 'kg', '3,90', '', '', 'A01'],
    [2, 'VLP-TNL-100X160', 'Túi nilon ZIPPER 100x160 mm', 'kg', '3,00', '', '', 'A02'],
    [3, 'VLP-QHD-BD', 'Que hàn đồng (BD)', 'kg', '2,84', '', '', 'A03'],
    [4, 'VLP-QHD-10%BAC', 'Que hàn đồng (chứa 10% bạc)', 'kg', '1,67', '', '', 'A04'],
    [5, 'VLP-MXPE-FOAM-12', 'Mút xốp PE Foam 12mm', 'met', '100,00', '', '', 'A05'],
    [6, 'VLP-KTN-MT', 'Keo tản nhiệt màu trắng', 'kg', '1,67', '', '', 'A06'],
    [7, 'VLP-KEO-SILI-A300', 'Keo SILICON A300', 'lọ', '22,22', '', '', 'A07'],
    [8, 'VLP-DT-500', 'Dây thít 500', 'Cái', '1.000,00', '', '', 'A08'],
    [9, 'VLP-DD-14MM-10KG', 'Dây đai 14mm (theo mẫu), cuộn 10kg', 'kg', '58,82', '', '', 'A09'],
    [10, 'VLP-BDX-XANH', 'Băng dính xốp xanh', 'Cuộn', '21,67', '', '', 'A10'],
    [11, 'VLP-BDTT-4.8', 'Băng dính trong to 4.8 cm', 'Cuộn', '21,11', '', '', 'A11'],
    [12, 'VLP-BDDHX-K19X50', 'Băng dính định hình màu xanh K19x50', 'Cuộn', '14,00', '', '', 'A12'],
    [13, '04-29-09-SHA76688SH-0000', 'Vít bulong M4 D6.5 + đệm vênh, phẳng (trắng)', 'Cái', '2.000,00', '', '', 'A13'],
    [14, '04-29-09-SHA76258LA-0000', 'Vít bulong M4 D6.5 + đệm vênh, mũ phẳng (trắng)', 'Cái', '4.000,00', '', '', 'A14'],
    [15, '04-29-09-SHA76213CK-0004', 'Bulong M4x16 inox, mũ Ø7.5', 'Cái', '4.000,00', '', '', 'A15'],
  ];

  const ws = XLSX.utils.aoa_to_sheet([headers, ...sampleData]);

  // Set column widths
  ws['!cols'] = [
    { wch: 6 },  // STT
    { wch: 28 }, // Mã VT
    { wch: 45 }, // Tên VT
    { wch: 8 },  // ĐVT
    { wch: 14 }, // SL đề nghị
    { wch: 14 }, // SL thực xuất
    { wch: 15 }, // Ghi chú
    { wch: 18 }, // Vị trí nhập kho
  ];

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Mau_Nhap_Kho');
  XLSX.writeFile(wb, 'Mau_Nhap_Kho_Linh_Kien.xlsx');
}

/**
 * Generate and trigger download for Sample Excel File (Xuất kho - FIFO)
 * Cột 1: STT | Cột 2: Mã VT | Cột 3: Tên VT | Cột 4: ĐVT | Cột 5: SL đề nghị | Cột 6: SL thực xuất (bỏ qua) | Cột 7: Ghi chú | Cột 8: Vị trí (bỏ qua)
 */
export function downloadSampleStockOutExcel() {
  const headers = [
    'STT',
    'Mã VT',
    'Tên VT',
    'ĐVT',
    'SL đề nghị',
    'SL thực xuất',
    'Ghi chú',
    'Vị trí',
  ];

  const sampleData = [
    [1, 'VLP-TNL-120X400', 'Túi nilon 120x500', 'kg', '3,90', '', 'Xuất lắp ráp', ''],
    [2, 'VLP-TNL-100X160', 'Túi nilon ZIPPER 100x160 mm', 'kg', '3,00', '', 'Xuất đóng gói', ''],
    [3, 'VLP-QHD-BD', 'Que hàn đồng (BD)', 'kg', '2,84', '', 'Xưởng hàn', ''],
    [4, 'VLP-DT-500', 'Dây thít 500', 'Cái', '500,00', '', 'Line 1', ''],
    [5, '04-29-09-SHA76688SH-0000', 'Vít bulong M4 D6.5 + đệm vênh, phẳng (trắng)', 'Cái', '1.000,00', '', 'Bổ sung đơn hàng', ''],
  ];

  const ws = XLSX.utils.aoa_to_sheet([headers, ...sampleData]);

  ws['!cols'] = [
    { wch: 6 },  // STT
    { wch: 28 }, // Mã VT
    { wch: 45 }, // Tên VT
    { wch: 8 },  // ĐVT
    { wch: 16 }, // SL đề nghị
    { wch: 14 }, // SL thực xuất
    { wch: 20 }, // Ghi chú
    { wch: 14 }, // Vị trí
  ];

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Mau_Xuat_Kho');
  XLSX.writeFile(wb, 'Mau_Xuat_Kho_FIFO_Linh_Kien.xlsx');
}
