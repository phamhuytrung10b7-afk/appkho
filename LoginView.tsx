import React, { useState } from 'react';
import { UserAccount } from './types';
import { storageService } from './storage';
import {
  Boxes,
  Lock,
  User,
  Eye,
  EyeOff,
  ShieldCheck,
  CheckCircle2,
  KeyRound,
  ArrowRight,
  Scissors,
  BellRing,
  Package,
} from 'lucide-react';
import {
  TetBlossomFall,
  TetLanternGarland,
  TetGoatMascotImg,
  TetFirecrackersImg,
  TetHoaDaoLanternImg,
} from './TetDecor';

interface LoginViewProps {
  onLoginSuccess: (user: UserAccount) => void;
  warehouseName?: string;
}

export const LoginView: React.FC<LoginViewProps> = ({ onLoginSuccess, warehouseName }) => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const handleLogin = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setErrorMsg(null);

    if (!username.trim()) {
      setErrorMsg('Vui lòng nhập tên đăng nhập!');
      return;
    }
    if (!password) {
      setErrorMsg('Vui lòng nhập mật khẩu!');
      return;
    }

    setIsLoading(true);
    setTimeout(() => {
      const res = storageService.login(username, password);
      setIsLoading(false);
      if (res.success && res.user) {
        onLoginSuccess(res.user);
      } else {
        setErrorMsg(res.error || 'Đăng nhập không thành công');
      }
    }, 300);
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-red-950 via-rose-900 to-amber-950 flex flex-col justify-center py-12 px-4 sm:px-6 lg:px-8 text-slate-100 relative overflow-hidden">
      <TetBlossomFall />
      <div className="pointer-events-none absolute top-0 left-0 opacity-30 hidden sm:block">
        <TetHoaDaoLanternImg className="w-64 h-36 rounded-br-3xl" />
      </div>
      <div className="max-w-md mx-auto w-full space-y-6 relative z-10">
        {/* Brand Header */}
        <div className="text-center space-y-2.5">
          <div className="flex items-center justify-center gap-3">
            <TetFirecrackersImg className="w-12 h-14 -rotate-6" />
            <div className="inline-flex items-center justify-center w-22 h-22 bg-gradient-to-br from-amber-100 to-yellow-50 rounded-3xl shadow-2xl ring-4 ring-amber-400/45 border-2 border-amber-300 overflow-hidden">
              <TetGoatMascotImg className="w-20 h-20" />
            </div>
            <TetFirecrackersImg className="w-12 h-14 rotate-6" />
          </div>
          <p className="text-xs font-black uppercase tracking-widest text-amber-300">
            Chúc Mừng Năm Mới · Tết Đinh Mùi 2027
          </p>
          <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-white uppercase">
            {warehouseName || 'HỆ THỐNG KHO LINH KIỆN TRUNG TÂM'}
          </h1>
          <p className="text-sm text-rose-100/90 max-w-lg mx-auto font-medium">
            Xuân An Khang Thịnh Vượng — Đăng nhập để làm việc theo phân công
          </p>
        </div>

        {/* Form Box */}
        <div className="bg-white text-slate-900 rounded-3xl shadow-2xl border-2 border-amber-300/80 overflow-hidden">
          <div className="bg-gradient-to-r from-red-800 via-red-700 to-amber-700 px-6 pt-2 pb-1">
            <TetLanternGarland />
          </div>
          <div className="p-6 sm:p-8 space-y-6">
          <div className="border-b border-slate-100 pb-4">
            <h2 className="text-xl font-black text-slate-900 flex items-center space-x-2">
              <Lock className="w-5 h-5 text-red-700" />
              <span>Đăng Nhập Tài Khoản</span>
            </h2>
            <p className="text-xs text-slate-500 mt-1">Nhập tên đăng nhập & mật khẩu của bạn để tiếp tục</p>
          </div>

          {errorMsg && (
            <div className="p-3.5 bg-rose-50 border-l-4 border-rose-500 rounded-r-xl text-rose-800 text-xs font-bold animate-in fade-in">
              ⚠️ {errorMsg}
            </div>
          )}

          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="block text-xs font-black text-slate-700 uppercase tracking-wider mb-1.5">
                Tên Đăng Nhập
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                  <User className="w-4 h-4" />
                </div>
                <input
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Tên đăng nhập..."
                  className="w-full pl-10 pr-4 py-3 bg-slate-50 border border-slate-200 focus:bg-white rounded-xl text-sm font-semibold text-slate-900 focus:ring-2 focus:ring-blue-600 focus:border-blue-600 transition-all outline-none"
                  autoCapitalize="none"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-black text-slate-700 uppercase tracking-wider mb-1.5">
                Mật Khẩu
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                  <KeyRound className="w-4 h-4" />
                </div>
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full pl-10 pr-10 py-3 bg-slate-50 border border-slate-200 focus:bg-white rounded-xl text-sm font-semibold text-slate-900 focus:ring-2 focus:ring-blue-600 focus:border-blue-600 transition-all outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute inset-y-0 right-0 pr-3 flex items-center text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={isLoading}
              className="w-full py-3.5 bg-gradient-to-r from-red-700 via-red-600 to-amber-600 hover:from-red-800 hover:to-amber-700 text-white font-extrabold rounded-xl text-sm tracking-wide shadow-md border border-amber-300/50 transition-all cursor-pointer flex items-center justify-center space-x-2 mt-2"
            >
              {isLoading ? (
                <span>Đang xác thực...</span>
              ) : (
                <>
                  <span>ĐĂNG NHẬP HỆ THỐNG</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>
          </div>
        </div>
      </div>
    </div>
  );
};
