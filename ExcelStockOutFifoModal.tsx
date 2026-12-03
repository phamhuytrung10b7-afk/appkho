import React, { useState, useRef, useEffect } from 'react';
import { Part, AppSettings, BomExportVoucherItem } from './types';
import { storageService } from './storage';
import { soundEffects } from './soundEffects';
import {
  parseStockOutExcel,
  calculatePartFifoAllocation,
  StockOutExcelItem,
  ParsedStockOutResult,
  downloadSampleStockOutExcel,
  FifoLotAllocation,
} from './excelStockInOutParser';
import {
  X,
  FileSpreadsheet,
  Upload,
  CheckCircle2,
  AlertTriangle,
  AlertCircle,
  Zap,
  Printer,
  RefreshCw,
  Info,
  MapPin,
  Download,
  Search,
} from 'lucide-react';
import { SearchableSelect } from './SearchableSelect';
import { printHtml } from './printHelper';

interface ExcelStockOutFifoModalProps {
  isOpen: boolean;
  onClose: () => void;
  parts: Part[];
  settings: AppSettings;
  onSuccess: () => void;
  initialFile?: File | null;
}

const getNowLocalDateTime = () => {
  const now = new Date();
  const offset = now.getTimezoneOffset() * 60000;
  return new Date(now.getTime() - offset).toISOString().slice(0, 16);
};

const generateDefaultVoucherCode = () => {
  const now = new Date();
  const todayStr = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}`;
  const vouchers = storageService.getBomExportVouchers();
  const queue = storageService.getKittingQueue();
  const deletedCodes = storageService.getDeletedBomVoucherCodes();
  const txs = storageService.getTransactions();
  const used = new Set<string>();
  vouchers.forEach((v) => {
    if (v.voucherCode?.trim()) used.add(v.voucherCode.trim().toUpperCase());
  });
  queue.forEach((q) => {
    if (q.voucherCode?.trim()) used.add(q.voucherCode.trim().toUpperCase());
  });
  deletedCodes.forEach((c) => {
    if (c?.trim()) used.add(c.trim().toUpperCase());
  });
  txs.forEach((t) => {
    if (t.voucherCode?.trim()) used.add(t.voucherCode.trim().toUpperCase());
    const m = (t.notes || '').match(/\[(PXK-EXCEL-[^\]]+)\]/i);
    if (m && m[1]) used.add(m[1].trim().toUpperCase());
  });
  let seq = 1;
  while (used.has(`PXK-EXCEL-${todayStr}-${String(seq).padStart(3, '0')}`)) {
    seq++;
  }
  return `PXK-EXCEL-${todayStr}-${String(seq).padStart(3, '0')}`;
};

const formatMultiLocationSummary = (
  allocations: FifoLotAllocation[],
  matchedPart?: Part,
  exportQty: number = 0
): string => {
  if (allocations && allocations.length > 0) {
    const byLoc = new Map<string, number>();
    for (const alloc of allocations) {
      if (alloc.allocatedQty <= 0) continue;
      const locName = (alloc.locationName || 'Kho chính').trim();
      byLoc.set(locName, Math.round(((byLoc.get(locName) || 0) + alloc.allocatedQty) * 1000) / 1000);
    }
    if (byLoc.size > 0) {
      return Array.from(byLoc.entries())
        .map(([locName, qty]) => `${locName} (${qty.toLocaleString('vi-VN')})`)
        .join(', ');
    }
  }
  if (exportQty > 0 && matchedPart) {
    const activeLocs = storageService.getPartLocations(matchedPart).filter((l) => l.quantity > 0);
    if (activeLocs.length > 0) {
      return activeLocs.map((l) => l.locationName).join(', ');
    }
    return matchedPart.location || 'Kho chính';
  }
  return 'Hết tồn (Chờ xuất bù)';
};

export const ExcelStockOutFifoModal: React.FC<ExcelStockOutFifoModalProps> = ({
  isOpen,
  onClose,
  parts,
  settings,
  onSuccess,
  initialFile,
}) => {
  const [file, setFile] = useState<File | null>(initialFile || null);
  const [parsedData, setParsedData] = useState<ParsedStockOutResult | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterType, setFilterType] = useState<'all' | 'enough' | 'shortage'>('all');

  // Form states
  const currentUser = storageService.getCurrentUser();
  const currentUserName = currentUser
    ? `${currentUser.fullName}${currentUser.roleTitle ? ` (${currentUser.roleTitle})` : ''}`
    : (settings.staffList?.[0] || 'Lê Hoàng Nam (Xưởng 1)');

  const [person, setPerson] = useState(currentUserName);
  const [productionOrder, setProductionOrder] = useState(
    settings.productionOrders?.[0] || 'LSX-2026-HL288'
  );
  const [purpose, setPurpose] = useState(
    settings.stockOutPurposes?.[0] || 'Sản xuất theo đơn hàng'
  );
  const [dateTime, setDateTime] = useState(getNowLocalDateTime());

  // Customizable Voucher Code & Title
  const [customVoucherCode, setCustomVoucherCode] = useState(generateDefaultVoucherCode);
  const [isCodeManuallyEdited, setIsCodeManuallyEdited] = useState(false);
  const [customVoucherTitle, setCustomVoucherTitle] = useState('');

  // Editable items
  const [items, setItems] = useState<StockOutExcelItem[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const isSubmittingRef = useRef(false);
  const [successReport, setSuccessReport] = useState<{
    voucherCode: string;
    voucherTitle: string;
    status: 'PARTIAL' | 'COMPLETED';
    totalExportedParts: number;
    totalQtyRequired: number;
    totalQuantity: number;
    totalQtyRemaining: number;
    items: BomExportVoucherItem[];
    person: string;
    dateTime: string;
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      let cancelled = false;
      setIsCodeManuallyEdited(false);
      setCustomVoucherCode(generateDefaultVoucherCode());
      setDateTime(getNowLocalDateTime());
      setSuccessReport(null);
      storageService.syncBomVoucherCodesFromCloud().then(() => {
        if (!cancelled) {
          setCustomVoucherCode((prev) => {
            const fresh = generateDefaultVoucherCode();
            return prev === fresh ? prev : fresh;
          });
        }
      }).catch(() => {});
      return () => {
        cancelled = true;
      };
    }
  }, [isOpen]);

  useEffect(() => {
    if (initialFile) {
      handleFileSelected(initialFile);
    }
  }, [initialFile]);

  const handleFileSelected = async (selectedFile: File) => {
    setFile(selectedFile);
    setIsLoading(true);
    setSuccessReport(null);
    try {
      const result = await parseStockOutExcel(selectedFile, parts);
      setParsedData(result);
      setItems(result.items);
      const cleanName = selectedFile.name.replace(/\.[^/.]+$/, '');
      setCustomVoucherTitle(`Xuất theo file: ${cleanName}`);
      soundEffects.playSuccessTingTing();
    } catch (err: any) {
      soundEffects.playErrorBuzzer();
      alert(`Lỗi khi đọc file Excel xuất kho: ${err.message || 'Không thể đọc file'}`);
    } finally {
      setIsLoading(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      const droppedFile = e.dataTransfer.files[0];
      if (droppedFile.name.endsWith('.xlsx') || droppedFile.name.endsWith('.xls')) {
        handleFileSelected(droppedFile);
      } else {
        alert('Vui lòng chọn file Excel có đuôi .xlsx hoặc .xls');
      }
    }
  };

  // Toggle item selection
  const handleToggleSelect = (id: string) => {
    setItems((prev) =>
      prev.map((item) => (item.id === id ? { ...item, selected: !item.selected } : item))
    );
  };

  const handleToggleSelectAll = (select: boolean, onlyEnough: boolean = false) => {
    setItems((prev) =>
      prev.map((item) => {
        if (!item.isValid) return item;
        if (onlyEnough) {
          return { ...item, selected: item.hasEnoughStock };
        }
        return { ...item, selected: select };
      })
    );
  };

  // Update requested quantity ("SL Đề Nghị") & recompute exportable qty, shortage, and FIFO multi-locations
  const handleUpdateItemQty = (id: string, newQtyRaw: number) => {
    const newQty = Math.max(0, Math.round((newQtyRaw || 0) * 1000) / 1000);
    setItems((prev) =>
      prev.map((item) => {
        if (item.id !== id) return item;
        const currentStock = item.matchedPart ? Math.max(0, item.matchedPart.currentStock) : 0;
        const hasEnoughStock = Boolean(item.matchedPart && currentStock >= newQty && newQty > 0);
        const exportQtyThisRound = item.matchedPart && newQty > 0 ? Math.min(currentStock, newQty) : 0;
        const remainingQty = Math.max(0, Math.round((newQty - exportQtyThisRound) * 1000) / 1000);
        const isValid = Boolean(item.matchedPart && newQty > 0);

        const fifoResult = item.matchedPart && exportQtyThisRound > 0
          ? calculatePartFifoAllocation(item.matchedPart, exportQtyThisRound)
          : { allocations: [], totalAllocated: 0, hasEnough: false };

        return {
          ...item,
          quantity: newQty,
          exportQtyThisRound,
          remainingQty,
          hasEnoughStock,
          shortageQty: remainingQty,
          isValid,
          selected: isValid ? item.selected : false,
          fifoAllocations: fifoResult.allocations,
          errorMessage: !item.matchedPart
            ? 'Mã không tồn tại trong kho'
            : newQty <= 0
            ? 'Số lượng xuất phải lớn hơn 0'
            : !hasEnoughStock
            ? `Thiếu ${remainingQty.toLocaleString('vi-VN')} ${item.unit} (Chờ xuất bù)`
            : undefined,
        };
      })
    );
  };

  // Update actual quantity to export in this round ("SL Xuất Đợt Này")
  const handleUpdateExportQtyThisRound = (id: string, newExportRaw: number) => {
    setItems((prev) =>
      prev.map((item) => {
        if (item.id !== id || !item.matchedPart) return item;
        const currentStock = Math.max(0, item.matchedPart.currentStock);
        const maxExportable = Math.min(currentStock, item.quantity);
        const clamped = Math.max(0, Math.min(Math.round((newExportRaw || 0) * 1000) / 1000, maxExportable));
        const remainingQty = Math.max(0, Math.round((item.quantity - clamped) * 1000) / 1000);

        const fifoResult = clamped > 0
          ? calculatePartFifoAllocation(item.matchedPart, clamped)
          : { allocations: [], totalAllocated: 0, hasEnough: false };

        return {
          ...item,
          exportQtyThisRound: clamped,
          remainingQty,
          shortageQty: remainingQty,
          fifoAllocations: fifoResult.allocations,
          errorMessage: remainingQty > 0
            ? `Thiếu ${remainingQty.toLocaleString('vi-VN')} ${item.unit} (Chờ xuất bù)`
            : undefined,
        };
      })
    );
  };

  // Print voucher helper (shows Cần Xuất, Đã Thực Xuất, Chờ Xuất Bù, and multi-location shelf summary on 1 row per part)
  const handlePrintCurrentVoucher = () => {
    if (!successReport) return;
    const isPartial = successReport.status === 'PARTIAL' || successReport.totalQtyRemaining > 0;
    const html = `
      <div style="padding: 24px; font-family: 'Segoe UI', Arial, sans-serif; max-width: 900px; margin: 0 auto; color: #0f172a;">
        <div style="text-align: center; border-bottom: 3px double #1e3a8a; padding-bottom: 12px; margin-bottom: 20px;">
          <h2 style="margin: 0; font-size: 20px; font-weight: 800; text-transform: uppercase; color: #1e3a8a; letter-spacing: 0.5px;">PHIẾU XUẤT KHO & SOẠN HÀNG THEO FILE EXCEL (FIFO)</h2>
          <p style="margin: 4px 0 0 0; font-size: 14px; font-family: monospace; font-weight: bold; color: #1e40af;">[ MÃ PHIẾU: ${successReport.voucherCode} ${isPartial ? '- ĐANG XUẤT BÙ' : '- ĐÃ HOÀN THÀNH'} ]</p>
          <p style="margin: 4px 0 0 0; font-size: 13px; color: #475569; font-style: italic;">Quản Lý Kho Linh Kiện - Xuất Kho Từng Phần / Xuất Bù Nối Đuôi Chuẩn FIFO</p>
        </div>

        <table style="width: 100%; font-size: 13px; margin-bottom: 20px; border-collapse: collapse;">
          <tr>
            <td style="padding: 6px 0;"><strong>Tên Phiếu / Ghi Chú:</strong> <span style="font-size: 14px; font-weight: bold; color: #1e40af;">${successReport.voucherTitle}</span></td>
            <td style="padding: 6px 0; text-align: right;"><strong>Tổng Đã Xuất / Cần Xuất:</strong> <span style="font-size: 15px; font-weight: 900; color: #15803d;">${successReport.totalQuantity.toLocaleString('vi-VN')}</span> / <strong>${successReport.totalQtyRequired.toLocaleString('vi-VN')}</strong></td>
          </tr>
          <tr>
            <td style="padding: 6px 0;"><strong>Thời Gian Xuất:</strong> ${new Date(successReport.dateTime).toLocaleString('vi-VN')}</td>
            <td style="padding: 6px 0; text-align: right;"><strong>Người Lập / Xuất:</strong> ${successReport.person}</td>
          </tr>
          <tr>
            <td style="padding: 6px 0;"><strong>Trạng Thái Phiếu:</strong> <span style="font-weight: bold; color: ${isPartial ? '#b45309' : '#15803d'};">${isPartial ? `ĐANG XUẤT BÙ (Còn thiếu ${successReport.totalQtyRemaining.toLocaleString('vi-VN')})` : 'ĐÃ HOÀN THÀNH 100%'}</span></td>
            <td style="padding: 6px 0; text-align: right;"><strong>Số Mã Linh Kiện:</strong> ${successReport.totalExportedParts} mã</td>
          </tr>
        </table>

        <table style="width: 100%; border-collapse: collapse; font-size: 11px; border: 1px solid #cbd5e1;">
          <thead>
            <tr style="background-color: #f1f5f9; color: #0f172a; font-weight: bold; text-align: left;">
              <th style="border: 1px solid #cbd5e1; padding: 6px; text-align: center; width: 32px;">STT</th>
              <th style="border: 1px solid #cbd5e1; padding: 6px; width: 130px;">Mã Linh Kiện</th>
              <th style="border: 1px solid #cbd5e1; padding: 6px;">Tên Linh Kiện</th>
              <th style="border: 1px solid #cbd5e1; padding: 6px; text-align: center; width: 42px;">ĐVT</th>
              <th style="border: 1px solid #cbd5e1; padding: 6px; text-align: right; width: 72px;">Cần Xuất</th>
              <th style="border: 1px solid #cbd5e1; padding: 6px; text-align: right; width: 78px; color: #15803d; background-color: #f0fdf4;">Đã Thực Xuất</th>
              <th style="border: 1px solid #cbd5e1; padding: 6px; text-align: right; width: 78px; color: #be123c; background-color: #fff1f2;">Chờ Xuất Bù</th>
              <th style="border: 1px solid #cbd5e1; padding: 6px; color: #1e40af; background-color: #eff6ff;">Vị Trí Kệ Lấy Hàng (FIFO)</th>
              <th style="border: 1px solid #cbd5e1; padding: 6px; text-align: center; width: 52px;">Đã Lấy</th>
            </tr>
          </thead>
          <tbody>
            ${successReport.items
              .map((item, idx) => {
                const req = item.requiredQty ?? item.bomQtyPerSet ?? item.totalQtyOut ?? 0;
                const exp = item.exportedQty ?? item.totalQtyOut ?? 0;
                const rem = item.remainingQty ?? Math.max(0, req - exp);
                return `
                  <tr style="border-bottom: 1px solid #e2e8f0; ${idx % 2 === 1 ? 'background-color: #f8fafc;' : ''}">
                    <td style="border: 1px solid #cbd5e1; padding: 6px; text-align: center; font-weight: bold;">${idx + 1}</td>
                    <td style="border: 1px solid #cbd5e1; padding: 6px; font-family: monospace; font-weight: bold; color: #1d4ed8;">${item.partCode}</td>
                    <td style="border: 1px solid #cbd5e1; padding: 6px; font-weight: 600;">${item.partName}</td>
                    <td style="border: 1px solid #cbd5e1; padding: 6px; text-align: center;">${item.unit}</td>
                    <td style="border: 1px solid #cbd5e1; padding: 6px; text-align: right; font-weight: bold;">${req.toLocaleString('vi-VN')}</td>
                    <td style="border: 1px solid #cbd5e1; padding: 6px; text-align: right; font-weight: bold; color: #15803d; background-color: #f0fdf4;">${exp.toLocaleString('vi-VN')}</td>
                    <td style="border: 1px solid #cbd5e1; padding: 6px; text-align: right; font-weight: bold; color: ${rem > 0 ? '#be123c' : '#15803d'}; background-color: ${rem > 0 ? '#fff1f2' : '#f0fdf4'};">${rem > 0 ? `-${rem.toLocaleString('vi-VN')}` : '0 (Đủ)'}</td>
                    <td style="border: 1px solid #cbd5e1; padding: 6px; font-weight: bold; color: #1e40af; background-color: #eff6ff;">📍 ${item.fifoLocation}</td>
                    <td style="border: 1px solid #cbd5e1; padding: 6px; text-align: center; font-size: 10px; color: #94a3b8;">[ &nbsp; ]</td>
                  </tr>
                `;
              })
              .join('')}
          </tbody>
        </table>

        <div style="display: flex; justify-content: space-between; margin-top: 36px; padding: 0 20px; font-size: 13px; text-align: center; page-break-inside: avoid;">
          <div>
            <p style="margin: 0; font-weight: bold;">Người Lập Phiếu</p>
            <p style="margin: 4px 0 0 0; font-size: 11px; color: #64748b;">(Ký, ghi rõ họ tên)</p>
            <div style="height: 60px;"></div>
            <p style="margin: 0; font-weight: bold;">${successReport.person}</p>
          </div>
          <div>
            <p style="margin: 0; font-weight: bold;">Thủ Kho Xuất Hàng</p>
            <p style="margin: 4px 0 0 0; font-size: 11px; color: #64748b;">(Ký, ghi rõ họ tên)</p>
            <div style="height: 60px;"></div>
            <p style="margin: 0; font-weight: bold;">...........................</p>
          </div>
          <div>
            <p style="margin: 0; font-weight: bold;">Người Nhận / Bóc Tách</p>
            <p style="margin: 4px 0 0 0; font-size: 11px; color: #64748b;">(Ký, ghi rõ họ tên)</p>
            <div style="height: 60px;"></div>
            <p style="margin: 0; font-weight: bold;">...........................</p>
          </div>
        </div>
      </div>
    `;
    printHtml(html);
  };

  // Confirm stock out according to FIFO (supports full, partial & zero-stock backorder like BOM)
  const handleConfirmStockOut = async () => {
    if (isSubmittingRef.current) return;

    const selectedItems = items.filter((i) => i.selected && i.isValid && i.matchedPart);
    if (selectedItems.length === 0) {
      alert('Vui lòng chọn ít nhất một linh kiện hợp lệ để xuất hoặc tạo phiếu chờ xuất bù!');
      return;
    }

    if (!person.trim()) {
      alert('Vui lòng nhập tên người lấy / người thực hiện xuất kho!');
      return;
    }

    // Check aggregated export qty per part against currentStock
    for (const item of selectedItems) {
      if (!item.matchedPart) continue;
      if (item.exportQtyThisRound - item.matchedPart.currentStock > 0.001) {
        alert(
          `SL xuất đợt này cho [${item.partCode}] (${item.exportQtyThisRound.toLocaleString('vi-VN')} ${item.unit}) vượt quá tồn kho hiện tại (${item.matchedPart.currentStock.toLocaleString('vi-VN')} ${item.unit})!`
        );
        return;
      }
    }

    isSubmittingRef.current = true;
    setIsSubmitting(true);
    const nowIso = new Date(dateTime).toISOString();
    const finalVoucherTitle = customVoucherTitle.trim() || (file ? `Xuất theo file: ${file.name}` : 'Phiếu Xuất Kho Excel');

    try {
      await storageService.syncBomVoucherCodesFromCloud();
      const finalVoucherCode =
        isCodeManuallyEdited && customVoucherCode.trim()
          ? customVoucherCode.trim().toUpperCase()
          : generateDefaultVoucherCode();
      setCustomVoucherCode(finalVoucherCode);

      const batchItems: Array<{
        partId: string;
        quantity: number;
        date: string;
        person: string;
        productionOrder?: string;
        reasonOrPurpose?: string;
        notes?: string;
        locationId?: string;
        voucherCode?: string;
        voucherTitle?: string;
        sourceBin?: string;
        fifoAllocations?: Array<{
          locationName: string;
          quantity: number;
          lotId?: string;
          contNumber?: string;
        }>;
      }> = [];

      const requestedItems: Array<{
        partId: string;
        partCode: string;
        partName: string;
        unit: string;
        requiredQty: number;
        exportedQty: number;
        fifoLocation?: string;
      }> = [];

      for (const item of selectedItems) {
        if (!item.matchedPart) continue;
        const qtyToExport = Math.max(0, item.exportQtyThisRound);
        const shortage = Math.max(0, Math.round((item.quantity - qtyToExport) * 1000) / 1000);

        if (qtyToExport > 0) {
          if (item.fifoAllocations && item.fifoAllocations.length > 0) {
            let remainingToPush = qtyToExport;
            for (const alloc of item.fifoAllocations) {
              if (remainingToPush <= 0) break;
              const takeQty = Math.round(Math.min(alloc.allocatedQty, remainingToPush) * 1000) / 1000;
              if (takeQty <= 0) continue;
              batchItems.push({
                partId: item.matchedPart.id,
                quantity: takeQty,
                date: nowIso,
                person: person.trim(),
                productionOrder: productionOrder.trim() || 'LSX-XUAT-EXCEL',
                reasonOrPurpose: purpose.trim() || 'Xuất theo file Excel (FIFO)',
                notes: `[${finalVoucherCode}] Xuất FIFO từ ${alloc.locationName} (${alloc.contNumber})${shortage > 0 ? ` (Nợ bù: ${shortage} ${item.unit})` : ''}`,
                locationId: alloc.locationName,
                voucherCode: finalVoucherCode,
                voucherTitle: finalVoucherTitle,
                sourceBin: alloc.locationName,
                fifoAllocations: [{ ...alloc, allocatedQty: takeQty }],
              });
              remainingToPush = Math.max(0, Math.round((remainingToPush - takeQty) * 1000) / 1000);
            }
          } else {
            const activeLocs = storageService.getPartLocations(item.matchedPart).filter((l) => l.quantity > 0);
            const firstActive = activeLocs[0]?.locationName || 'Kho chính';
            batchItems.push({
              partId: item.matchedPart.id,
              quantity: qtyToExport,
              date: nowIso,
              person: person.trim(),
              productionOrder: productionOrder.trim() || 'LSX-XUAT-EXCEL',
              reasonOrPurpose: purpose.trim() || 'Xuất theo file Excel (FIFO)',
              notes: `[${finalVoucherCode}] Xuất kho FIFO từ file Excel${shortage > 0 ? ` (Nợ bù: ${shortage} ${item.unit})` : ''}`,
              locationId: firstActive,
              voucherCode: finalVoucherCode,
              voucherTitle: finalVoucherTitle,
              sourceBin: firstActive,
              fifoAllocations: item.fifoAllocations,
            });
          }
        }

        const fifoLocSummary = formatMultiLocationSummary(
          item.fifoAllocations,
          item.matchedPart,
          qtyToExport
        );

        requestedItems.push({
          partId: item.matchedPart.id,
          partCode: item.matchedPart.code,
          partName: item.partName || item.matchedPart.name,
          unit: item.matchedPart.unit || item.unit || 'Cái',
          requiredQty: item.quantity,
          exportedQty: qtyToExport,
          fifoLocation: fifoLocSummary,
        });
      }

      const { voucher } = await storageService.batchAddStockOutFifo(batchItems, {
        voucherCode: finalVoucherCode,
        voucherTitle: finalVoucherTitle,
        person: person.trim(),
        dateTime: nowIso,
        isAutoVoucherCode: !isCodeManuallyEdited,
        requestedItems,
      });

      soundEffects.playSuccessTingTing();
      setSuccessReport({
        voucherCode: voucher.voucherCode,
        voucherTitle: voucher.modelName,
        status: voucher.status === 'PARTIAL' ? 'PARTIAL' : 'COMPLETED',
        totalExportedParts: voucher.items.length,
        totalQtyRequired: voucher.totalQtyRequired || 0,
        totalQuantity: voucher.totalQtyOut || 0,
        totalQtyRemaining: voucher.totalQtyRemaining || 0,
        items: voucher.items,
        person: person.trim(),
        dateTime: nowIso,
      });

      onSuccess();
    } catch (err: any) {
      soundEffects.playErrorBuzzer();
      alert(`Lỗi trong quá trình xuất kho FIFO: ${err.message || 'Lỗi không xác định'}`);
    } finally {
      isSubmittingRef.current = false;
      setIsSubmitting(false);
    }
  };

  if (!isOpen) return null;

  // Filtered items
  const filteredItems = items.filter((item) => {
    const matchesSearch =
      !searchTerm ||
      item.partCode.toLowerCase().includes(searchTerm.toLowerCase()) ||
      item.partName.toLowerCase().includes(searchTerm.toLowerCase());

    if (!matchesSearch) return false;

    if (filterType === 'enough') return item.remainingQty === 0 && item.isValid;
    if (filterType === 'shortage') return item.remainingQty > 0 && item.isValid;
    return true;
  });

  const selectedValidItems = items.filter((i) => i.selected && i.isValid);
  const selectedCount = selectedValidItems.length;
  const totalSelectedExportQty = Math.round(
    selectedValidItems.reduce((sum, i) => sum + i.exportQtyThisRound, 0) * 1000
  ) / 1000;
  const totalSelectedRemainingQty = Math.round(
    selectedValidItems.reduce((sum, i) => sum + i.remainingQty, 0) * 1000
  ) / 1000;

  const staffOptions = (settings.staffList && settings.staffList.length > 0)
    ? settings.staffList
    : [currentUserName];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-900/70 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="bg-white rounded-3xl shadow-2xl border border-slate-200 w-full max-w-6xl max-h-[94vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="p-5 bg-gradient-to-r from-blue-700 via-indigo-700 to-blue-800 text-white flex items-center justify-between shadow-md shrink-0">
          <div className="flex items-center space-x-3">
            <div className="p-2.5 bg-white/15 rounded-2xl backdrop-blur-xs">
              <Zap className="w-6 h-6 text-amber-300 animate-pulse" />
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <h3 className="text-base sm:text-lg font-black tracking-tight">
                  XUẤT KHO THEO FILE EXCEL (ƯU TIÊN FIFO)
                </h3>
                <span className="px-2 py-0.5 bg-amber-400 text-slate-900 text-[10px] font-black rounded-md uppercase">
                  Hỗ trợ xuất thiếu & Xuất bù
                </span>
              </div>
              <p className="text-xs text-blue-100 mt-0.5">
                Tự động gộp mã trùng & nhiều vị trí lấy thành 1 dòng • Cho phép xuất theo tồn thực tế và lưu vết Chờ xuất bù giống BOM
              </p>
            </div>
          </div>

          <div className="flex items-center space-x-2">
            <button
              type="button"
              onClick={downloadSampleStockOutExcel}
              className="px-3 py-1.5 bg-white/20 hover:bg-white/30 text-white text-xs font-bold rounded-xl transition-all flex items-center space-x-1.5 cursor-pointer"
              title="Tải file mẫu Excel xuất kho"
            >
              <Download className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">File Mẫu Xuất Kho</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 text-white/80 hover:text-white hover:bg-white/20 rounded-xl transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5 bg-slate-50/50">
          {/* Success Banner if exported */}
          {successReport && (
            <div className={`p-5 border-2 rounded-2xl space-y-4 animate-in fade-in zoom-in-95 shadow-sm ${
              successReport.totalQtyRemaining > 0
                ? 'bg-amber-50 border-amber-400 text-amber-950'
                : 'bg-blue-50 border-blue-400 text-blue-950'
            }`}>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center space-x-3">
                  {successReport.totalQtyRemaining > 0 ? (
                    <AlertTriangle className="w-7 h-7 text-amber-600 shrink-0" />
                  ) : (
                    <CheckCircle2 className="w-7 h-7 text-emerald-600 shrink-0" />
                  )}
                  <div>
                    <h4 className="font-extrabold text-base">
                      {successReport.totalQtyRemaining > 0
                        ? '⚠️ ĐÃ XUẤT KHO ĐỢT 1 & LƯU PHIẾU XUẤT BÙ THÀNH CÔNG!'
                        : '🎉 ĐÃ XUẤT KHO FIFO & TẠO PHIẾU XUẤT THÀNH CÔNG!'}
                    </h4>
                    <div className="flex flex-wrap items-center gap-2 mt-1">
                      <span className="font-mono text-xs font-black bg-white/80 text-blue-950 px-2 py-0.5 rounded-md border border-blue-200">
                        Mã phiếu: {successReport.voucherCode}
                      </span>
                      <span className="text-xs font-semibold text-slate-700">
                        {successReport.voucherTitle}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center space-x-2">
                  <button
                    type="button"
                    onClick={handlePrintCurrentVoucher}
                    className="px-4 py-2 bg-amber-400 hover:bg-amber-500 active:scale-95 text-amber-950 text-xs font-black rounded-xl shadow-md flex items-center space-x-1.5 cursor-pointer transition-all"
                  >
                    <Printer className="w-4 h-4 text-amber-950" />
                    <span>IN PHIẾU XUẤT KHO</span>
                  </button>
                  <button
                    type="button"
                    onClick={onClose}
                    className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl cursor-pointer transition-colors"
                  >
                    Đóng
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs pt-1">
                <div className="bg-white p-3 rounded-xl border border-slate-200">
                  <span className="text-slate-500 block">Tổng mã linh kiện:</span>
                  <strong className="text-base font-black text-blue-700">
                    {successReport.totalExportedParts} mã
                  </strong>
                </div>
                <div className="bg-white p-3 rounded-xl border border-slate-200">
                  <span className="text-slate-500 block">Tổng SL đề nghị:</span>
                  <strong className="text-base font-black text-slate-800">
                    {successReport.totalQtyRequired.toLocaleString('vi-VN')}
                  </strong>
                </div>
                <div className="bg-white p-3 rounded-xl border border-slate-200">
                  <span className="text-slate-500 block">SL đã xuất đợt này:</span>
                  <strong className="text-base font-black text-emerald-700">
                    +{successReport.totalQuantity.toLocaleString('vi-VN')}
                  </strong>
                </div>
                <div className="bg-white p-3 rounded-xl border border-slate-200">
                  <span className="text-slate-500 block">Chờ xuất bù (còn thiếu):</span>
                  <strong className={`text-base font-black ${successReport.totalQtyRemaining > 0 ? 'text-rose-600' : 'text-emerald-700'}`}>
                    {successReport.totalQtyRemaining > 0
                      ? `-${successReport.totalQtyRemaining.toLocaleString('vi-VN')}`
                      : '0 (Đủ)'}
                  </strong>
                </div>
              </div>

              <div className="p-3 bg-white/80 border border-emerald-200 rounded-xl text-slate-800 text-xs font-medium flex items-center space-x-2">
                <Info className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>
                  Phiếu <strong>[{successReport.voucherCode}]</strong> đã được lưu vào <strong>Lịch Sử Phiếu Xuất Kho & Theo Dõi Xuất Bù</strong>{successReport.totalQtyRemaining > 0 ? ' (có thể bấm "Xuất Bù Đợt 2" khi hàng về thêm)' : ''}. Các linh kiện đã xuất thực tế đã tự động chuyển sang <strong>Danh Sách Chờ Bóc Tách</strong>.
                </span>
              </div>
            </div>
          )}

          {/* Upload Drop Zone if no file */}
          {!parsedData ? (
            <div
              onDragOver={(e) => e.preventDefault()}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
              className="border-2 border-dashed border-blue-300 hover:border-blue-500 bg-blue-50/40 hover:bg-blue-50/70 p-8 rounded-3xl text-center cursor-pointer transition-all space-y-3"
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".xlsx,.xls"
                className="hidden"
                onChange={(e) => {
                  if (e.target.files && e.target.files[0]) {
                    handleFileSelected(e.target.files[0]);
                  }
                }}
              />
              <div className="w-14 h-14 bg-blue-100 text-blue-700 rounded-2xl flex items-center justify-center mx-auto shadow-xs">
                <Upload className="w-7 h-7" />
              </div>
              <div>
                <h4 className="text-base font-black text-slate-800">
                  {isLoading ? 'Đang đọc & phân bổ vị trí FIFO...' : 'Kéo thả file Excel xuất kho vào đây hoặc click để chọn file'}
                </h4>
                <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
                  Cấu trúc chuẩn: Cột 1 (STT), Cột 2 (Mã VT), Cột 3 (Tên VT), Cột 4 (ĐVT), Cột 5 (SL Đề Nghị - hiểu là số lượng cần xuất kho).
                </p>
              </div>
              <div className="inline-flex items-center space-x-1.5 px-3 py-1.5 bg-white border border-blue-300 text-blue-800 rounded-xl text-xs font-bold shadow-2xs">
                <Zap className="w-3.5 h-3.5 text-amber-500" />
                <span>Tự động tra cứu nhiều vị trí kệ FIFO và lưu vết thiếu tồn chờ xuất bù</span>
              </div>
            </div>
          ) : (
            /* Parsed Review Content */
            <div className="space-y-4">
              {/* File Info & Global Stock-Out Parameters */}
              <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200 shadow-xs space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
                  <div className="flex items-center space-x-2">
                    <span className="p-2 bg-blue-100 text-blue-800 rounded-xl">
                      <FileSpreadsheet className="w-4 h-4" />
                    </span>
                    <div>
                      <h4 className="text-sm font-black text-slate-800">
                        File đang xử lý: <span className="text-blue-700">{parsedData.fileName}</span>
                      </h4>
                      <p className="text-[11px] text-slate-500">
                        Tổng mã sau gộp: <strong>{items.length}</strong> dòng • Đủ hàng xuất: <strong className="text-emerald-700">{items.filter((i) => i.remainingQty === 0 && i.isValid).length}</strong> • Thiếu tồn (xuất bù): <strong className="text-rose-600">{items.filter((i) => i.remainingQty > 0 && i.isValid).length}</strong>
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setParsedData(null);
                      setFile(null);
                      setItems([]);
                      setSuccessReport(null);
                    }}
                    className="text-xs text-slate-500 hover:text-slate-800 underline flex items-center space-x-1 cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Chọn file khác</span>
                  </button>
                </div>

                {/* Customizable Voucher Identification Block */}
                <div className="p-3.5 bg-gradient-to-r from-blue-50 via-indigo-50/60 to-blue-50 border border-blue-200 rounded-2xl grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-black text-blue-950 mb-1 text-xs flex items-center space-x-1.5">
                      <span>Mã Phiếu Xuất Kho (Đặt tên dễ nhận biết lúc bóc tách)</span>
                      <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      value={customVoucherCode}
                      onChange={(e) => {
                        setIsCodeManuallyEdited(true);
                        setCustomVoucherCode(e.target.value.toUpperCase());
                      }}
                      placeholder="Ví dụ: PXK-EXCEL-20261203-001..."
                      className="w-full px-3 py-2 bg-white border border-blue-300 rounded-xl text-xs font-mono font-black text-blue-900 focus:ring-2 focus:ring-blue-500 outline-hidden uppercase shadow-2xs"
                    />
                    <p className="text-[10px] text-blue-700 mt-1">
                      💡 Mã phiếu này sẽ hiển thị trên <strong>Danh Sách Chờ Bóc Tách</strong> & <strong>Lịch Sử Xuất Bù</strong>.
                    </p>
                  </div>

                  <div>
                    <label className="block font-bold text-slate-800 mb-1 text-xs">
                      Tên / Ghi Chú Đơn Hàng Phiếu Xuất
                    </label>
                    <input
                      type="text"
                      value={customVoucherTitle}
                      onChange={(e) => setCustomVoucherTitle(e.target.value)}
                      placeholder="Ví dụ: Xuất linh kiện ĐH A - Dây chuyền 1..."
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-semibold text-slate-900 focus:ring-2 focus:ring-blue-500 outline-hidden shadow-2xs"
                    />
                    <p className="text-[10px] text-slate-500 mt-1">
                      Tên gọi hiển thị trên tiêu đề Phiếu In và trong Thẻ Bóc Tách.
                    </p>
                  </div>
                </div>

                {/* Form fields */}
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3 text-xs">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      Người Lấy / Xuất Kho <span className="text-red-500">*</span>
                    </label>
                    <SearchableSelect
                      options={staffOptions}
                      value={person}
                      onChange={(val) => setPerson(val)}
                      placeholder="Chọn người lấy..."
                      allowCustom={true}
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      Lệnh Sản Xuất (LSX)
                    </label>
                    <input
                      type="text"
                      value={productionOrder}
                      onChange={(e) => setProductionOrder(e.target.value)}
                      placeholder="Mã LSX..."
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-900 focus:ring-2 focus:ring-blue-500 outline-hidden"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      Mục Đích Xuất
                    </label>
                    <input
                      type="text"
                      value={purpose}
                      onChange={(e) => setPurpose(e.target.value)}
                      placeholder="Mục đích xuất..."
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-900 focus:ring-2 focus:ring-blue-500 outline-hidden"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      Ngày Giờ Xuất <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="datetime-local"
                      value={dateTime}
                      onChange={(e) => setDateTime(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-900 focus:ring-2 focus:ring-blue-500 outline-hidden"
                    />
                  </div>
                </div>
              </div>

              {/* Filtering & Toolbar */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setFilterType('all')}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                      filterType === 'all'
                        ? 'bg-slate-900 text-white'
                        : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
                    }`}
                  >
                    Tất cả ({items.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setFilterType('enough')}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                      filterType === 'enough'
                        ? 'bg-emerald-700 text-white'
                        : 'bg-white text-emerald-700 hover:bg-emerald-50 border border-emerald-200'
                    }`}
                  >
                    Đủ tồn xuất ({items.filter((i) => i.remainingQty === 0 && i.isValid).length})
                  </button>
                  {items.some((i) => i.remainingQty > 0 && i.isValid) && (
                    <button
                      type="button"
                      onClick={() => setFilterType('shortage')}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                        filterType === 'shortage'
                          ? 'bg-rose-600 text-white'
                          : 'bg-white text-rose-600 hover:bg-rose-50 border border-rose-200'
                      }`}
                    >
                      Thiếu tồn / Xuất bù ({items.filter((i) => i.remainingQty > 0 && i.isValid).length})
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                    <input
                      type="text"
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                      placeholder="Tìm mã / tên..."
                      className="pl-8 pr-3 py-1.5 bg-white border border-slate-200 rounded-xl text-xs focus:ring-2 focus:ring-blue-500 w-44 sm:w-52"
                    />
                  </div>

                  <button
                    type="button"
                    onClick={() => handleToggleSelectAll(true, false)}
                    className="px-2.5 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 text-xs font-bold rounded-xl cursor-pointer"
                  >
                    Chọn tất cả
                  </button>
                  <button
                    type="button"
                    onClick={() => handleToggleSelectAll(true, true)}
                    className="px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl cursor-pointer"
                  >
                    Chỉ đủ tồn
                  </button>
                  <button
                    type="button"
                    onClick={() => handleToggleSelectAll(false, false)}
                    className="px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl cursor-pointer"
                  >
                    Bỏ chọn
                  </button>
                </div>
              </div>

              {/* Data Table */}
              <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
                <div className="overflow-x-auto max-h-[380px]">
                  <table className="w-full text-left text-xs whitespace-nowrap">
                    <thead className="bg-slate-100/90 text-slate-700 sticky top-0 shadow-2xs z-10 font-black">
                      <tr>
                        <th className="p-3 w-10 text-center">
                          <input
                            type="checkbox"
                            checked={
                              items.filter((i) => i.isValid).length > 0 &&
                              items.filter((i) => i.isValid).every((i) => i.selected)
                            }
                            onChange={(e) => handleToggleSelectAll(e.target.checked, false)}
                            className="w-4 h-4 rounded text-blue-600 focus:ring-blue-500 cursor-pointer"
                          />
                        </th>
                        <th className="p-3 w-12 text-center">STT</th>
                        <th className="p-3 font-extrabold">Mã Linh Kiện</th>
                        <th className="p-3 font-extrabold">Tên Linh Kiện</th>
                        <th className="p-3 font-extrabold text-center">ĐVT</th>
                        <th className="p-3 font-extrabold text-right">SL Đề Nghị</th>
                        <th className="p-3 font-extrabold text-right">Tồn Hiện Tại</th>
                        <th className="p-3 font-extrabold text-right bg-blue-50/80 text-blue-900">SL Xuất Đợt Này</th>
                        <th className="p-3 font-extrabold text-right bg-amber-50/80 text-amber-900">Chờ Xuất Bù</th>
                        <th className="p-3 font-extrabold">Vị Trí Lấy FIFO (Gộp 1 Dòng)</th>
                        <th className="p-3 font-extrabold text-center">Trạng Thái</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredItems.length === 0 ? (
                        <tr>
                          <td colSpan={11} className="p-8 text-center text-slate-400 italic">
                            Không tìm thấy dòng dữ liệu nào phù hợp với bộ lọc.
                          </td>
                        </tr>
                      ) : (
                        filteredItems.map((item) => {
                          const isPartial = item.isValid && item.exportQtyThisRound > 0 && item.remainingQty > 0;
                          const isZeroExport = item.isValid && item.exportQtyThisRound === 0 && item.remainingQty > 0;
                          const multiLocLabel = formatMultiLocationSummary(
                            item.fifoAllocations,
                            item.matchedPart,
                            item.exportQtyThisRound
                          );

                          return (
                            <tr
                              key={item.id}
                              className={`transition-colors ${
                                !item.isValid
                                  ? 'bg-slate-100/70 opacity-60'
                                  : isZeroExport
                                  ? 'bg-rose-50/50 hover:bg-rose-50'
                                  : isPartial
                                  ? 'bg-amber-50/40 hover:bg-amber-50/70'
                                  : item.selected
                                  ? 'bg-blue-50/20 hover:bg-blue-50/40'
                                  : 'hover:bg-slate-50 opacity-60'
                              }`}
                            >
                              <td className="p-3 text-center">
                                <input
                                  type="checkbox"
                                  disabled={!item.isValid}
                                  checked={item.selected}
                                  onChange={() => handleToggleSelect(item.id)}
                                  className="w-4 h-4 rounded text-blue-600 focus:ring-blue-500 cursor-pointer disabled:cursor-not-allowed"
                                />
                              </td>
                              <td className="p-3 text-center font-mono text-slate-500">
                                {item.stt}
                              </td>
                              <td className="p-3">
                                <span className="font-mono font-black text-slate-900 bg-slate-100 px-2 py-0.5 rounded-md border border-slate-200">
                                  {item.partCode}
                                </span>
                              </td>
                              <td className="p-3 font-semibold text-slate-700 max-w-[200px] truncate" title={item.partName}>
                                {item.partName}
                              </td>
                              <td className="p-3 text-center text-slate-600 font-bold">
                                {item.unit}
                              </td>
                              <td className="p-3 text-right">
                                <input
                                  type="number"
                                  step="any"
                                  min="0"
                                  value={item.quantity}
                                  onChange={(e) =>
                                    handleUpdateItemQty(item.id, parseFloat(e.target.value) || 0)
                                  }
                                  className={`w-22 px-2 py-1 bg-white border rounded-lg text-right font-black text-xs ${
                                    item.remainingQty === 0 && item.isValid
                                      ? 'border-slate-300 focus:border-blue-500 text-blue-700'
                                      : 'border-rose-300 text-rose-700 bg-rose-50/40'
                                  }`}
                                />
                              </td>
                              <td className="p-3 text-right font-bold text-slate-700">
                                {item.matchedPart ? (
                                  <span className={item.currentStock >= item.quantity ? 'text-emerald-700' : item.currentStock > 0 ? 'text-amber-700 font-black' : 'text-rose-600 font-black'}>
                                    {item.currentStock.toLocaleString('vi-VN')} {item.unit}
                                  </span>
                                ) : (
                                  <span className="text-slate-400 italic">Chưa có mã (0)</span>
                                )}
                              </td>
                              <td className="p-3 text-right bg-blue-50/30">
                                <input
                                  type="number"
                                  step="any"
                                  min="0"
                                  max={Math.min(item.currentStock, item.quantity)}
                                  disabled={!item.matchedPart || item.currentStock <= 0 || item.quantity <= 0}
                                  value={item.exportQtyThisRound}
                                  onChange={(e) =>
                                    handleUpdateExportQtyThisRound(item.id, parseFloat(e.target.value) || 0)
                                  }
                                  className={`w-22 px-2 py-1 border rounded-lg text-right font-black text-xs ${
                                    item.exportQtyThisRound > 0
                                      ? 'bg-emerald-50 border-emerald-400 text-emerald-800'
                                      : 'bg-slate-100 border-slate-300 text-slate-500'
                                  }`}
                                />
                              </td>
                              <td className="p-3 text-right bg-amber-50/30">
                                {!item.isValid ? (
                                  <span className="text-slate-400 text-[11px]">—</span>
                                ) : item.remainingQty > 0 ? (
                                  <span className="font-mono font-black text-rose-700 bg-rose-50 px-2 py-0.5 rounded-md border border-rose-300">
                                    -{item.remainingQty.toLocaleString('vi-VN')} {item.unit}
                                  </span>
                                ) : (
                                  <span className="font-mono font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200">
                                    0 (Đủ)
                                  </span>
                                )}
                              </td>
                              <td className="p-3 max-w-[260px]">
                                {item.exportQtyThisRound > 0 ? (
                                  <div
                                    className="inline-flex items-center space-x-1.5 text-[11px] bg-amber-50 border border-amber-200/80 px-2 py-1 rounded-md text-amber-950 font-bold whitespace-normal"
                                    title={multiLocLabel}
                                  >
                                    <MapPin className="w-3 h-3 text-amber-600 shrink-0" />
                                    <span>{multiLocLabel}</span>
                                  </div>
                                ) : (
                                  <span className="text-rose-600 italic text-[11px] font-semibold">
                                    {item.matchedPart ? 'Hết tồn - Chờ xuất bù' : 'Chưa định vị'}
                                  </span>
                                )}
                              </td>
                              <td className="p-3 text-center">
                                {!item.matchedPart ? (
                                  <span className="inline-flex items-center space-x-1 px-2 py-0.5 rounded-md text-[10px] font-black bg-slate-100 text-slate-600 border border-slate-200">
                                    <AlertCircle className="w-3 h-3" />
                                    <span>MÃ CHƯA CÓ</span>
                                  </span>
                                ) : item.quantity <= 0 ? (
                                  <span className="inline-flex items-center space-x-1 px-2 py-0.5 rounded-md text-[10px] font-black bg-slate-100 text-slate-600 border border-slate-200">
                                    <span>SL = 0</span>
                                  </span>
                                ) : item.remainingQty === 0 ? (
                                  <span className="inline-flex items-center space-x-1 px-2 py-0.5 rounded-md text-[10px] font-black bg-emerald-100 text-emerald-800 border border-emerald-200">
                                    <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                                    <span>ĐỦ XUẤT (FIFO)</span>
                                  </span>
                                ) : item.exportQtyThisRound > 0 ? (
                                  <span className="inline-flex items-center space-x-1 px-2 py-0.5 rounded-md text-[10px] font-black bg-amber-100 text-amber-900 border border-amber-300">
                                    <AlertTriangle className="w-3 h-3 text-amber-600" />
                                    <span>XUẤT 1 PHẦN</span>
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center space-x-1 px-2 py-0.5 rounded-md text-[10px] font-black bg-rose-100 text-rose-700 border border-rose-200" title={`Thiếu ${item.remainingQty.toLocaleString('vi-VN')} ${item.unit}`}>
                                    <AlertTriangle className="w-3 h-3 text-rose-600" />
                                    <span>HẾT TỒN / NỢ BÙ</span>
                                  </span>
                                )}
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="p-4 bg-white border-t border-slate-200 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex flex-wrap items-center gap-4 text-xs">
            <span className="text-slate-500">
              Đã chọn: <strong className="text-blue-700 font-extrabold text-sm">{selectedCount}</strong> linh kiện
            </span>
            <span className="text-slate-500">
              SL xuất đợt này: <strong className="text-emerald-700 font-extrabold text-sm">+{totalSelectedExportQty.toLocaleString('vi-VN')}</strong>
            </span>
            {totalSelectedRemainingQty > 0 && (
              <span className="text-slate-500">
                Chờ xuất bù: <strong className="text-rose-600 font-extrabold text-sm">-{totalSelectedRemainingQty.toLocaleString('vi-VN')}</strong>
              </span>
            )}
          </div>

          <div className="flex items-center space-x-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 text-slate-600 hover:bg-slate-100 font-bold rounded-xl text-xs transition-colors cursor-pointer"
            >
              Hủy / Đóng
            </button>

            {parsedData && (
              <button
                type="button"
                disabled={selectedCount === 0 || isSubmitting}
                onClick={handleConfirmStockOut}
                className={`px-6 py-2.5 font-black text-xs rounded-xl shadow-md transition-all flex items-center space-x-2 cursor-pointer ${
                  selectedCount > 0 && !isSubmitting
                    ? totalSelectedRemainingQty > 0
                      ? 'bg-amber-500 hover:bg-amber-600 text-slate-950 active:scale-95'
                      : 'bg-gradient-to-r from-blue-600 to-indigo-700 hover:from-blue-700 hover:to-indigo-800 text-white active:scale-95'
                    : 'bg-slate-200 text-slate-400 cursor-not-allowed shadow-none'
                }`}
              >
                {isSubmitting ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    <span>Đang xử lý & lưu phiếu...</span>
                  </>
                ) : totalSelectedRemainingQty > 0 ? (
                  <>
                    <Zap className="w-4 h-4 text-amber-950" />
                    <span>XUẤT ĐỢT 1 & LƯU PHIẾU XUẤT BÙ ({selectedCount} LK)</span>
                  </>
                ) : (
                  <>
                    <Zap className="w-4 h-4 text-amber-300" />
                    <span>XÁC NHẬN XUẤT KHO FIFO ({selectedCount} LINH KIỆN)</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
