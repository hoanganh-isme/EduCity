import React from 'react';
import { ZoneArtType } from '../constants/gameConfig';

export const ZoneBuildingSvg: React.FC<{ type: ZoneArtType }> = ({ type }) => {
  switch (type) {
    case 'book':
      return (
        <svg viewBox="0 0 96 84" className="h-16 w-20 drop-shadow-md sm:h-20 sm:w-24">
          {/* Đế gỗ nâu */}
          <rect x="20" y="54" width="56" height="18" rx="4" fill="#6D4C41" />
          <rect x="24" y="68" width="12" height="10" rx="2" fill="#4E342E" />
          <rect x="60" y="68" width="12" height="10" rx="2" fill="#4E342E" />
          {/* Quyển sách mở */}
          <path d="M12 24 C26 16, 42 20, 48 26 L48 56 C40 50, 24 48, 12 54 Z" fill="#FFF8E1" stroke="#8D6E63" strokeWidth="3" />
          <path d="M84 24 C70 16, 54 20, 48 26 L48 56 C56 50, 72 48, 84 54 Z" fill="#FFFFFF" stroke="#8D6E63" strokeWidth="3" />
          <line x1="20" y1="33" x2="40" y2="35" stroke="#BCAAA4" strokeWidth="2.5" strokeLinecap="round" />
          <line x1="20" y1="41" x2="38" y2="43" stroke="#BCAAA4" strokeWidth="2.5" strokeLinecap="round" />
          <line x1="56" y1="35" x2="76" y2="33" stroke="#BCAAA4" strokeWidth="2.5" strokeLinecap="round" />
          <line x1="56" y1="43" x2="74" y2="41" stroke="#BCAAA4" strokeWidth="2.5" strokeLinecap="round" />
        </svg>
      );
    case 'hydro':
      return (
        <svg viewBox="0 0 96 84" className="h-16 w-20 drop-shadow-md sm:h-20 sm:w-24">
          {/* Hồ nước nhỏ */}
          <ellipse cx="48" cy="70" rx="34" ry="10" fill="#4FC3F7" opacity="0.85" />
          {/* Trụ nhà máy */}
          <rect x="26" y="34" width="44" height="34" rx="5" fill="#546E7A" />
          <rect x="40" y="46" width="16" height="22" rx="3" fill="#263238" />
          {/* Búa / Cổng gỗ */}
          <rect x="18" y="20" width="60" height="10" rx="4" fill="#8D6E63" />
          <rect x="42" y="10" width="12" height="26" rx="3" fill="#A1887F" />
          <path d="M40 62 Q48 54 56 62" fill="#81D4FA" />
        </svg>
      );
    case 'electric':
      return (
        <svg viewBox="0 0 96 84" className="h-16 w-20 drop-shadow-md sm:h-20 sm:w-24">
          <rect x="22" y="14" width="10" height="24" rx="2" fill="#78909C" />
          <rect x="38" y="18" width="10" height="20" rx="2" fill="#78909C" />
          <rect x="16" y="36" width="64" height="36" rx="5" fill="#455A64" />
          {/* Bánh răng */}
          <circle cx="38" cy="54" r="9" fill="#B0BEC5" />
          <circle cx="38" cy="54" r="4" fill="#37474F" />
          <circle cx="58" cy="54" r="9" fill="#90A4AE" />
          <circle cx="58" cy="54" r="4" fill="#37474F" />
          <path d="M68 24 L62 34 L69 34 L64 44 L76 31 L69 31 Z" fill="#FFD54F" />
        </svg>
      );
    case 'coop':
      return (
        <svg viewBox="0 0 96 84" className="h-16 w-20 drop-shadow-md sm:h-20 sm:w-24">
          {/* Hai nhân vật vui vẻ */}
          <circle cx="34" cy="24" r="9" fill="#8D6E63" />
          <circle cx="31" cy="23" r="1.8" fill="#FFF" />
          <circle cx="37" cy="23" r="1.8" fill="#FFF" />
          <path d="M22 44 C22 35, 46 35, 46 44" fill="#FF7043" />
          <circle cx="62" cy="24" r="9" fill="#6D4C41" />
          <circle cx="59" cy="23" r="1.8" fill="#FFF" />
          <circle cx="65" cy="23" r="1.8" fill="#FFF" />
          <path d="M50 44 C50 35, 74 35, 74 44" fill="#42A5F5" />
          {/* Bàn/Đài hợp tác */}
          <rect x="14" y="42" width="68" height="12" rx="4" fill="#D7CCC8" />
          <rect x="24" y="54" width="48" height="20" rx="4" fill="#8D6E63" />
        </svg>
      );
    case 'bio':
      return (
        <svg viewBox="0 0 96 84" className="h-16 w-20 drop-shadow-md sm:h-20 sm:w-24">
          {/* Tháp sinh vật */}
          <rect x="28" y="34" width="40" height="40" rx="6" fill="#607D8B" />
          <rect x="22" y="64" width="52" height="10" rx="3" fill="#455A64" />
          {/* Khiên trung tâm */}
          <path d="M40 42 H56 V52 C56 58 48 62 48 62 C48 62 40 58 40 52 Z" fill="#EC407A" stroke="#FFF" strokeWidth="2" />
          {/* Biểu tượng sinh vật trên đỉnh */}
          <rect x="34" y="14" width="28" height="20" rx="5" fill="#A1887F" />
          <circle cx="43" cy="22" r="2.2" fill="#263238" />
          <circle cx="53" cy="22" r="2.2" fill="#263238" />
          <rect x="45" y="7" width="6" height="7" rx="2" fill="#66BB6A" />
        </svg>
      );
    case 'granary':
      return (
        <svg viewBox="0 0 96 84" className="h-16 w-20 drop-shadow-md sm:h-20 sm:w-24">
          {/* Lâu đài kho lương */}
          <rect x="16" y="34" width="16" height="40" rx="3" fill="#8D6E63" />
          <rect x="64" y="34" width="16" height="40" rx="3" fill="#8D6E63" />
          <rect x="30" y="28" width="36" height="46" rx="3" fill="#A1887F" />
          <polygon points="48,8 26,28 70,28" fill="#6D4C41" />
          <polygon points="24,18 14,34 34,34" fill="#5D4037" />
          <polygon points="72,18 62,34 82,34" fill="#5D4037" />
          <path d="M41 74 V54 A7 7 0 0 1 55 54 V74 Z" fill="#4E342E" />
        </svg>
      );
    case 'compass':
      return (
        <svg viewBox="0 0 96 84" className="h-16 w-20 drop-shadow-md sm:h-20 sm:w-24">
          {/* Bệ la bàn */}
          <rect x="20" y="54" width="56" height="16" rx="4" fill="#795548" />
          <rect x="30" y="70" width="36" height="7" rx="3" fill="#4E342E" />
          {/* Mặt la bàn tròn */}
          <circle cx="48" cy="34" r="22" fill="#37474F" stroke="#ECEFF1" strokeWidth="4" />
          <circle cx="48" cy="34" r="16" fill="#FFFFFF" />
          <polygon points="48,20 53,34 48,32 43,34" fill="#EF5350" />
          <polygon points="48,48 53,34 48,36 43,34" fill="#42A5F5" />
          <circle cx="48" cy="34" r="2.5" fill="#263238" />
        </svg>
      );
  }
};

export const PlotBuildingSvg: React.FC<{ buildingType: string }> = ({ buildingType }) => {
  switch (buildingType) {
    case 'solar-plant':
      return (
        <svg viewBox="0 0 64 64" className="h-11 w-11 drop-shadow-sm sm:h-12 sm:w-12">
          <rect x="14" y="34" width="36" height="20" rx="4" fill="#FFF8E1" stroke="#F59E0B" strokeWidth="2.5" />
          <polygon points="10,36 32,16 54,36" fill="#0284C7" />
          <line x1="23" y1="26" x2="41" y2="26" stroke="#7DD3FC" strokeWidth="1.5" />
          <circle cx="50" cy="14" r="7" fill="#FACC15" />
        </svg>
      );
    case 'eco-park':
      return (
        <svg viewBox="0 0 64 64" className="h-11 w-11 drop-shadow-sm sm:h-12 sm:w-12">
          <rect x="28" y="38" width="8" height="18" rx="2" fill="#795548" />
          <circle cx="32" cy="28" r="15" fill="#22C55E" />
          <circle cx="22" cy="32" r="10" fill="#16A34A" />
          <circle cx="42" cy="32" r="10" fill="#4ADE80" />
        </svg>
      );
    case 'knowledge-library':
      return (
        <svg viewBox="0 0 64 64" className="h-11 w-11 drop-shadow-sm sm:h-12 sm:w-12">
          <rect x="12" y="28" width="40" height="26" rx="3" fill="#FFFBEB" stroke="#B45309" strokeWidth="2" />
          <polygon points="8,28 32,10 56,28" fill="#EA580C" />
          <rect x="26" y="38" width="12" height="16" rx="2" fill="#9A3412" />
        </svg>
      );
    default:
      return (
        <svg viewBox="0 0 64 64" className="h-11 w-11 drop-shadow-sm sm:h-12 sm:w-12">
          <rect x="14" y="26" width="36" height="28" rx="5" fill="#DCFCE7" stroke="#16A34A" strokeWidth="2.5" />
          <polygon points="12,26 32,12 52,26" fill="#10B981" />
          <circle cx="32" cy="40" r="7" fill="#22C55E" />
        </svg>
      );
  }
};

export const TrophyPodiumSvg: React.FC = () => (
  <svg viewBox="0 0 110 92" className="h-20 w-24 drop-shadow-lg sm:h-24 sm:w-28">
    {/* Bục 2 - Trái */}
    <rect x="10" y="54" width="26" height="28" rx="3" fill="#546E7A" />
    <rect x="19" y="61" width="8" height="10" rx="2" fill="#B71C1C" stroke="#FFF" strokeWidth="1.5" />
    {/* Bục 1 - Giữa */}
    <rect x="38" y="42" width="34" height="40" rx="3" fill="#455A64" />
    <rect x="49" y="51" width="12" height="14" rx="2" fill="#1E88E5" stroke="#FFF" strokeWidth="1.5" />
    {/* Bục 3 - Phải */}
    <rect x="74" y="58" width="26" height="24" rx="3" fill="#607D8B" />
    <rect x="83" y="64" width="8" height="9" rx="2" fill="#D84315" stroke="#FFF" strokeWidth="1.5" />
    {/* Cúp Vàng lớn trên đỉnh */}
    <path d="M40 16 H70 V26 C70 35 62 39 55 39 C48 39 40 35 40 26 Z" fill="#FBBF24" stroke="#D97706" strokeWidth="2" />
    <path d="M40 19 C33 19 33 28 40 28" fill="none" stroke="#F59E0B" strokeWidth="2.5" />
    <path d="M70 19 C77 19 77 28 70 28" fill="none" stroke="#F59E0B" strokeWidth="2.5" />
    <rect x="51" y="38" width="8" height="4" fill="#D97706" />
  </svg>
);
