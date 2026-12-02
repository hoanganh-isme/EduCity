# Phát hành ngân hàng Toán EduCity

| Bài | Tiêu đề | Câu nguồn | Cho học sinh | Cần xác minh |
| --- | --- | ---: | ---: | ---: |
| 1 | Bảng nhân, chia 6 | 40 | 40 | 0 |
| 2 | Bảng nhân, chia 7 | 40 | 39 | 1 |
| 3 | Bảng nhân, chia 8 | 19 | 19 | 0 |
| 4 | Bảng nhân, chia 9 | 20 | 20 | 0 |
| 5 | Một phần mấy | 12 | 10 | 2 |
| 6 | Tìm thành phần trong phép nhân, phép chia | 29 | 29 | 0 |
| 7 | Ôn tập tổng hợp | 0 | Dùng chung câu hợp lệ của Bài 1–6 | 0 |

Dữ liệu chuẩn hóa, danh sách đề và báo cáo nằm trong `data/question-bank/math`. Tệp thực tế của Bài 1 có tên `NỘI DUNG .docx`. Trình import xác minh cả SHA‑256 và tiêu đề bên trong nên phân biệt được tệp bảng 6 với tệp bảng 7 có tên gần giống nhau. Ngân hàng có 11 ảnh PNG gốc, 33 công thức Office Math và ba bảng câu hỏi. Bảng Word thứ tư là bảng đáp án của Bài 6.

Báo cáo `report.json` giữ nguyên phương án, đáp án được đánh dấu trong nguồn và đề xuất cho ba câu cần xác minh. Giáo viên có thể tìm chúng bằng bộ lọc **Cần xác minh**. Sau khi sửa hoặc xác nhận, chọn **Cho học sinh sử dụng** và đánh dấu đáp án đúng. Các đề cố định có sẵn dùng 10 câu. Đề cuối lấy thêm câu hợp lệ đã có để vẫn đủ 10 và đưa toàn bộ số câu lẻ vào ít nhất một đề. Bài 7 chỉ tham chiếu ID của sáu bài nguồn.

## Kiểm tra và ghi dữ liệu

Chạy tại thư mục gốc repository. Thêm `--source-dir` nếu sáu tệp Word nằm ngoài thư mục Downloads.

```powershell
npm.cmd ci --prefix frontend
npm.cmd run import:math-bank -- --dry-run
npm.cmd run build
npm.cmd test
```

Máy chủ xác thực bằng Firebase Admin SDK. Dùng `GOOGLE_APPLICATION_CREDENTIALS` trỏ đến tệp JSON khóa còn hiệu lực, hoặc đặt `FIREBASE_SERVICE_ACCOUNT_JSON` cho tiến trình. `FIREBASE_PROJECT_ID`, `--project-id` và project trong khóa phải trùng nhau. Đọc và xác nhận `report.json` trước khi ghi vào Firebase production. Khi ghi, thay hai giá trị mẫu bằng project và SHA‑256 báo cáo đã duyệt.

```powershell
$env:FIREBASE_PROJECT_ID = '<PROJECT-ID-ĐÃ-DUYỆT>'
$env:GOOGLE_APPLICATION_CREDENTIALS = 'C:\duong-dan-rieng\firebase-key.json'
$backupPath = Join-Path $env:LOCALAPPDATA ('educity-math-backup-' + (Get-Date -Format 'yyyyMMdd-HHmmss') + '.json')
npm.cmd run import:math-bank -- --apply --project-id $env:FIREBASE_PROJECT_ID --approve-report '<SHA256-BÁO-CÁO-ĐÃ-DUYỆT>' --backup $backupPath
```

Apply lưu bản sao của các ID đã có và kế hoạch ghi trước khi tạo dữ liệu. Một batch tạo toàn bộ ID mới và kiểm tra lại sau khi ghi. Chạy lại giữ dữ liệu đã có, kể cả câu hỏi giáo viên đã sửa. Rollback dùng file sao lưu của đúng lần import và chỉ gỡ các bản ghi do lần đó tạo mà vẫn khớp dữ liệu ban đầu.

```powershell
npm.cmd run import:math-bank -- --rollback --project-id $env:FIREBASE_PROJECT_ID --backup $backupPath
```

## Vercel và Firestore

1. Trên Preview, cấu hình Firebase project thử nghiệm, khớp `FIREBASE_PROJECT_ID`, `VITE_FIREBASE_PROJECT_ID` và `VITE_EDUCITY_PREVIEW_FIREBASE_PROJECT_ID`. Đặt khóa Firebase Admin trong biến server `FIREBASE_SERVICE_ACCOUNT_JSON`. Chạy apply hướng vào Firebase thử nghiệm nếu muốn nghiệm thu với dữ liệu độc lập.
2. Khi phát hành, cập nhật Firestore Rules để giáo viên có thể lưu câu 3 phương án. Màn hình lịch sử dùng composite index `quiz_attempts` gồm `studentId` tăng dần và `completedAt` giảm dần. Thêm riêng index nếu production chưa có.
3. Sau khi duyệt và merge, chờ Vercel Production báo Ready cho commit mới trước khi chạy apply trên Firebase production. Thứ tự này giúp bản cũ tránh đọc lẫn câu Toán mới. Khi dữ liệu đã ghi, đăng nhập học sinh và giáo viên để kiểm tra một bài 3 phương án, một bài có ảnh và lịch sử.

Tiến độ chương trình Toán dùng khóa có phiên bản riêng. Các tệp DOCX và khóa Firebase được lưu ngoài repository. Vercel chỉ build frontend và API.
