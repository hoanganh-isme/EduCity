# EduCity — Web Game Giáo Dục Xây Dựng Thành Phố Đảo Xanh

Hướng dẫn kiểm thử và triển khai thử luồng quiz có đồng hồ của EduCity 2.0 nằm trong [Phase 1](docs/educity-v2-phase-1.md).
Các thiết lập xây dựng, môi trường, Board Game và gợi ý nằm trong [Phase 2–5](docs/educity-v2-phases-2-5.md).

Dự án MVP web game giáo dục **EduCity** được thiết kế theo mô hình **monorepo gọn nhẹ**, tối ưu hiệu suất render, dễ hoàn thành trong 4 ngày và triển khai miễn phí trên **Firebase + Vercel** (hoặc **Firebase Hosting**).

---

## 1. Cấu trúc thư mục

```text
educity/
├── .gitignore
├── README.md
├── package.json              # Scripts tiện ích chạy frontend / seed backend
├── frontend/                 # Ứng dụng React + Vite + TypeScript + Tailwind CSS
│   ├── .env.example
│   ├── index.html
│   ├── package.json
│   ├── tsconfig.json
│   ├── vite.config.ts
│   └── src/
│       ├── components/       # UI bản đồ đảo, HUD, modal quiz, mini game xúc xắc, BXH
│       ├── constants/        # Cấu hình công trình, khu vực học, luật game
│       ├── lib/              # Khởi tạo kết nối Firebase (có fallback Demo Local)
│       ├── services/         # Repository/Service cho students, questions, leaderboard
│       ├── types/            # TypeScript interfaces cho dữ liệu game
│       ├── App.tsx
│       ├── index.css
│       └── main.tsx
└── backend/                  # Tầng hỗ trợ dữ liệu, rules & mở rộng API khi cần
    ├── .env.example
    ├── README.md
    ├── firestore.rules       # Quy tắc bảo mật Firestore
    ├── package.json
    ├── tsconfig.json
    └── src/
        ├── config/           # Cấu hình Firebase Admin & ghi chú phương án MSSQL
        ├── data/             # Bộ câu hỏi mẫu (Bài học, Tổng hợp, Thi đấu nâng cao)
        ├── scripts/          # Script seed dữ liệu lên Firestore
        └── types/            # Schema dùng chung phía backend/seed
```

### Vai trò từng thư mục
- **`frontend/`**: Toàn bộ giao diện người chơi và giáo viên/admin (bản đồ đảo thành phố, khu vực bài học, khu Tổng hợp, khu Thi đấu nâng cao, ô xây dựng công trình, modal làm 10 câu hỏi, mini board game xúc xắc, thanh Năng lượng, thanh Môi trường xanh, Bảng xếp hạng). Kết nối trực tiếp **Firebase Firestore** theo mô hình serverless để deploy miễn phí và phản hồi nhanh.
- **`backend/`**: Không chạy server Node.js thường trực cho MVP nhằm tiết kiệm chi phí (0đ). Thư mục này giữ vai trò:
  1. Lưu trữ `firestore.rules` và script seed câu hỏi mẫu (`seedFirestore.ts`).
  2. Chuẩn bị sẵn nơi đặt API Node.js/Express hoặc kết nối **MSSQL** nếu trường học/dự án cần chuyển sang hệ quản trị CSDL quan hệ ở giai đoạn sau.

---

## 2. Cơ sở dữ liệu & Triển khai miễn phí

### Phương án chính (MVP 4 ngày — Miễn phí 100%)
- **Database**: **Firebase Firestore** (Spark Plan miễn phí: 50.000 lượt đọc/ngày, 20.000 lượt ghi/ngày, phù hợp lớp học/MVP).
- **Hosting Frontend**: **Vercel** hoặc **Firebase Hosting** (đều miễn phí SSL, CDN toàn cầu, auto-deploy từ GitHub).
- **Chế độ Demo offline**: Nếu chưa điền biến môi trường Firebase trong `frontend/.env.local`, ứng dụng tự động chạy bằng dữ liệu mẫu + `localStorage` để test ngay lập tức.

### Ghi chú phương án MSSQL (mở rộng về sau)
Nếu về sau cần tích hợp với hệ thống quản lý học sinh nội bộ dùng **Microsoft SQL Server (MSSQL)**:
- Triển khai thêm REST API trong `backend/` (Express/Fastify + thư viện `mssql` hoặc Prisma).
- Giữ nguyên các interface trong `frontend/src/services/*` — chỉ cần đổi nơi gọi từ Firestore SDK sang `fetch('/api/...')` là không phải sửa UI.
- Chi tiết bảng quan hệ gợi ý xem tại `backend/README.md`.

---

## 3. Chạy dự án cục bộ (Local Development)

```bash
# 1. Cài đặt thư viện cho frontend
cd frontend
npm install

# 2. Tạo file biến môi trường (tùy chọn — bỏ qua vẫn chạy được chế độ Demo)
cp .env.example .env.local

# 3. Chạy dev server
npm run dev
```

Hoặc từ thư mục gốc `educity/`:
```bash
npm run dev
```

---

## 4. Lộ trình hoàn thành MVP trong 4 ngày

- **Ngày 1**: Khung dự án, schema Firestore, HUD (Xu, Năng lượng, Môi trường xanh), bản đồ đảo với các khu vực & ô xây dựng.
- **Ngày 2**: Luồng làm 10 câu hỏi theo khu vực (fetch on-demand), tính điểm/xu/năng lượng/chỉ số xanh, form giáo viên thêm câu hỏi.
- **Ngày 3**: Mini board game xúc xắc (nhận lượt khi đạt > 50% / đúng hết), nâng cấp/xây công trình trên đảo, Bảng xếp hạng realtime/on-demand.
- **Ngày 4**: Kết nối Firebase thật, cấu hình `firestore.rules`, tối ưu Lighthouse/bundle, deploy lên Vercel hoặc Firebase Hosting.
