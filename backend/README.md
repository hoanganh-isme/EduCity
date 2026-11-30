# Backend & Data Layer — EduCity

## 1. Vai trò trong MVP 4 ngày
Trong giai đoạn MVP, `frontend/` kết nối **trực tiếp** tới **Firebase Firestore** (serverless) để:
- Triển khai **miễn phí 100%** (không tốn chi phí thuê server Node.js 24/7).
- Giảm độ trễ và rút ngắn thời gian phát triển xuống còn 4 ngày.

Thư mục `backend/` đảm nhận 3 nhiệm vụ:
1. Lưu trữ `firestore.rules` (quy tắc đọc/ghi an toàn cho Firestore).
2. Chứa bộ câu hỏi mẫu & script seed (`src/scripts/seedFirestore.ts`) để nạp dữ liệu ban đầu lên Firestore.
3. Làm khung mở rộng sẵn nếu sau này cần API Node.js/Express hoặc chuyển sang **MSSQL**.

---

## 2. Hướng dẫn nạp dữ liệu mẫu (Seed Firestore)

1. Vào **Firebase Console → Project Settings → Service accounts → Generate new private key**, lưu thành `backend/serviceAccountKey.json` (file này đã nằm trong `.gitignore`).
2. Tạo `backend/.env` từ `backend/.env.example`.
3. Chạy lệnh:
```bash
cd backend
npm install
npm run seed
```

---

## 3. Ghi chú phương án chuyển sang MSSQL (nếu cần về sau)
Khi triển khai quy mô toàn trường cần báo cáo SQL phức tạp hoặc lưu trữ nội bộ:
- Thêm Express/Fastify trong `backend/src/server.ts` kết nối qua package `mssql` hoặc Prisma.
- Thiết kế bảng quan hệ tương ứng với Firestore collections:
  - `Students (Id, Name, ClassName, Coins, Energy, MaxEnergy, GreenIndex, DiceTurns, CompetitionScore, UpdatedAt)`
  - `StudentBuildings (Id, StudentId, PlotId, BuildingType, Level, BuiltAt)`
  - `Questions (Id, Zone, LessonTopic, Difficulty, Prompt, OptionsJson, CorrectIndex, Explanation, CreatedBy, CreatedAt)`
- Phía `frontend/src/services/*` chỉ cần đổi hàm gọi Firestore sang `fetch()` gọi REST API là giữ nguyên toàn bộ UI.
