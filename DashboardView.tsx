import React from 'react';
import { Part, Transaction, ViewTab } from './types';
import { storageService } from './storage';
import { Package, Layers, AlertTriangle, XCircle } from 'lucide-react';
import { ProductivityReport } from './ProductivityReport';
import {
  TetLanternGarland,
  TetApricotCornerSvg,
  TetRedEnvelopeSvg,
  TetLanternSvg,
  TetGoatMascotImg,
  TetFirecrackersImg,
  TetXuanAnKhangImg,
} from './TetDecor';

interface DashboardViewProps {
  parts: Part[];
  transactions: Transaction[];
  lastSyncTime?: Date | null;
  onNavigateTab: (tab: ViewTab) => void;
  onOpenBinCard: (part: Part) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  parts,
  lastSyncTime,
  onNavigateTab,
}) => {
  const totalParts = parts.length;
  const totalStockQuantity = parts.reduce((sum, p) => sum + p.currentStock, 0);

  const lowStockParts = parts.filter((p) => p.currentStock > 0 && p.currentStock <= p.minStock);
  const outOfStockParts = parts.filter((p) => p.currentStock === 0);

  const handleExportInventoryExcel = () => {
    storageService.exportPartsToExcel(parts, 'bao_cao_tong_hop_ton_kho.xlsx');
  };

  return (
    <div className="p-4 sm:p-6 space-y-6 max-w-[1600px] mx-auto">
      {/* TẾT ĐINH MÙI 2027 HERO BANNER */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-red-800 via-red-700 to-amber-700 text-white shadow-xl border-2 border-amber-300/70">
        <TetLanternGarland className="opacity-95" />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-4 -bottom-3 opacity-15"
        >
          <TetLanternSvg className="w-36 h-36" />
        </div>
        <div className="px-5 pb-5 pt-2 sm:px-7 sm:pb-6 flex flex-col md:flex-row md:items-center md:justify-between gap-4 relative z-10">
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-1.5 bg-white/15 border border-amber-200/50 rounded-2xl px-2.5 py-1.5 shrink-0 shadow-inner">
              <TetGoatMascotImg className="w-16 h-16" />
              <TetFirecrackersImg className="w-10 h-14 hidden sm:block" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-2.5 py-0.5 rounded-full bg-amber-300/25 border border-amber-200/70 text-amber-100 text-[11px] font-black uppercase tracking-wider whitespace-nowrap">
                  Tết Nguyên Đán Đinh Mùi 2027
                </span>
                <span className="text-xs font-bold text-amber-200 hidden sm:inline">
                  • Khai Xuân Hồng Phát tại Kho Linh Kiện
                </span>
              </div>
              <h2 className="text-xl sm:text-2xl font-black tracking-tight text-white mt-1">
                Chúc Mừng Năm Mới 2027 — Xuân Đinh Mùi An Khang Thịnh Vượng
              </h2>
              <p className="text-xs sm:text-sm text-amber-100/95 mt-0.5">
                Theo dõi tồn kho tức thời, cảnh báo vật tư và năng suất bóc tách Kitting dịp Xuân Đinh Mùi.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <div className="flex items-center gap-3 bg-black/20 backdrop-blur-xs px-4 py-2.5 rounded-2xl border border-amber-200/35">
              <TetRedEnvelopeSvg className="w-9 h-9 shrink-0" />
              <div>
                <p className="text-[11px] uppercase tracking-wider font-extrabold text-amber-200">
                  Vận hành chuẩn FIFO
                </p>
                <p className="text-xs font-bold text-white whitespace-nowrap">
                  Sẵn sàng cấp phát dây chuyền
                </p>
              </div>
            </div>
            <TetXuanAnKhangImg className="hidden lg:block w-14 h-28 shrink-0" />
          </div>
        </div>
      </div>

      {/* TOP STATS BENTO ROW (TẾT ĐINH MÙI 2027 ACCENTED) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Total Parts */}
        <div
          onClick={() => onNavigateTab('parts')}
          className="relative overflow-hidden bg-white p-5 rounded-2xl border-2 border-emerald-200/80 shadow-xs hover:shadow-md hover:border-emerald-400 transition-all cursor-pointer flex items-center justify-between group"
        >
          <TetApricotCornerSvg className="pointer-events-none absolute -top-2 -right-2 w-11 h-11 opacity-45" />
          <div className="relative z-10">
            <p className="text-emerald-800 text-xs font-bold uppercase tracking-wider">TỔNG MÃ LINH KIỆN</p>
            <p className="text-2xl font-black text-slate-800 mt-1 tabular-nums">{totalParts.toLocaleString('vi-VN')}</p>
          </div>
          <div className="relative z-10 w-12 h-12 bg-gradient-to-br from-emerald-600 to-emerald-800 text-white rounded-xl flex items-center justify-center shrink-0 shadow-sm group-hover:scale-110 transition-transform">
            <Package className="w-6 h-6" />
          </div>
        </div>

        {/* Total Stock */}
        <div
          onClick={() => onNavigateTab('parts')}
          className="relative overflow-hidden bg-white p-5 rounded-2xl border-2 border-red-200/80 shadow-xs hover:shadow-md hover:border-red-400 transition-all cursor-pointer flex items-center justify-between group"
        >
          <TetLanternSvg className="pointer-events-none absolute -top-1.5 right-1 w-9 h-9 opacity-35" />
          <div className="relative z-10">
            <p className="text-red-800 text-xs font-bold uppercase tracking-wider">TỔNG SỐ LƯỢNG TỒN</p>
            <p className="text-2xl font-black text-slate-800 mt-1 tabular-nums">{totalStockQuantity.toLocaleString('vi-VN')}</p>
          </div>
          <div className="relative z-10 w-12 h-12 bg-gradient-to-br from-red-600 to-rose-800 text-white rounded-xl flex items-center justify-center shrink-0 shadow-sm group-hover:scale-110 transition-transform">
            <Layers className="w-6 h-6" />
          </div>
        </div>

        {/* Low Stock Warning */}
        <div
          onClick={() => onNavigateTab('parts')}
          className="relative overflow-hidden bg-amber-50/45 p-5 rounded-2xl border-2 border-amber-300/80 shadow-xs hover:shadow-md hover:border-amber-400 transition-all cursor-pointer flex items-center justify-between group"
        >
          <TetRedEnvelopeSvg className="pointer-events-none absolute -top-1.5 right-1 w-8 h-9 opacity-35" />
          <div className="relative z-10">
            <p className="text-amber-800 text-xs font-bold uppercase tracking-wider">SẮP HẾT HÀNG</p>
            <p className="text-2xl font-black text-amber-600 mt-1 tabular-nums">{lowStockParts.length}</p>
          </div>
          <div className="relative z-10 w-12 h-12 bg-gradient-to-br from-amber-500 to-amber-600 text-white rounded-xl flex items-center justify-center shrink-0 shadow-sm group-hover:scale-110 transition-transform">
            <AlertTriangle className="w-6 h-6" />
          </div>
        </div>

        {/* Out of Stock Alert */}
        <div
          onClick={() => onNavigateTab('parts')}
          className="relative overflow-hidden bg-rose-50/50 p-5 rounded-2xl border-2 border-red-300 shadow-xs hover:shadow-md hover:border-red-500 transition-all cursor-pointer flex items-center justify-between group"
        >
          <TetApricotCornerSvg className="pointer-events-none absolute -top-2 -right-2 w-11 h-11 opacity-45" />
          <div className="relative z-10">
            <p className="text-red-800 text-xs font-bold uppercase tracking-wider">ĐÃ HẾT HÀNG</p>
            <p className="text-2xl font-black text-red-600 mt-1 tabular-nums">{outOfStockParts.length}</p>
          </div>
          <div className="relative z-10 w-12 h-12 bg-gradient-to-br from-red-700 to-red-900 text-white rounded-xl flex items-center justify-center shrink-0 shadow-sm group-hover:scale-110 transition-transform">
            <XCircle className="w-6 h-6" />
          </div>
        </div>
      </div>

      {/* PRODUCTIVITY REPORT */}
      <ProductivityReport
        parts={parts}
        lastSyncTime={lastSyncTime}
        onExportInventoryExcel={handleExportInventoryExcel}
      />
    </div>
  );
};

