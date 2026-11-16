# Thai Grill HRM

Web app (PWA, mobile-first) quản lý nhân sự cho quán nướng Thái: xếp ca, chấm công GPS + selfie,
tính lương theo giờ / theo ca, giao việc, nghỉ phép.

**Stack:** Next.js 15 (App Router, TypeScript, Tailwind) · Supabase (Postgres, Auth, Storage, RLS) · Vitest.

## Chạy

```bash
npm install
npm run dev     # http://localhost:3000
npm test        # test hàm tính công / lương
```

## Chế độ demo

Chưa nối Supabase: app chạy với dữ liệu mẫu lưu trong trình duyệt (`src/lib/demo/`).
Trang đăng nhập cho chọn vai trò và một người để xem app dưới góc nhìn của họ.
Các trang chỉ dùng `useHrm()`; khi nối Supabase chỉ thay phần triển khai trong `src/lib/demo/store.tsx`.

| Trang | Ai dùng | Làm gì |
|---|---|---|
| `/dang-nhap` | Mọi người | Chọn người đăng nhập (demo) |
| `/hom-nay` | Mọi người | Ca của tôi hôm nay, đội hình hôm nay; quản lý thấy số ca chờ duyệt |
| `/lich` | Mọi người | Lịch theo ngày / cả tuần; quản lý xếp ca, duyệt, copy tuần trước; nhân viên tự đăng ký ca |
| `/nhan-vien` | Chủ, quản lý | Thêm / sửa nhân viên, vị trí, cách trả lương |
| `/ca-mau` | Chủ, quản lý | Khung giờ ca, nghỉ giữa ca, hệ số, giá ca riêng |

## Cấu trúc

| Đường dẫn | Nội dung |
|---|---|
| `src/lib/payroll/attendance.ts` | Tính công 1 ca: giờ thường, trễ, về sớm, tăng ca, giờ đêm |
| `src/lib/payroll/payslip.ts` | Tính phiếu lương 1 kỳ từ các ca + phụ cấp/thưởng/phạt |
| `src/lib/payroll/payroll.test.ts` | Test cho 2 hàm trên |
| `src/lib/schedule.ts` | Ngày giờ VN, ghép ca mẫu thành giờ thực, phát hiện trùng ca, copy tuần (có test) |
| `src/lib/demo/` | Dữ liệu mẫu + kho dữ liệu demo (localStorage) |
| `src/app/(app)/` | Các trang sau đăng nhập |
| `supabase/migrations/0001_init.sql` | Lược đồ DB, RLS, audit, ràng buộc trùng ca, khoá kỳ lương |

## Quy tắc tính công & lương (mặc định — chỉnh được)

| Quy tắc | Mặc định | Ghi chú |
|---|---|---|
| Ân hạn đi trễ / về sớm | 5 phút | Trong ân hạn coi như đúng giờ |
| Đến sớm | Không tính công | |
| Tăng ca | Chỉ khi quản lý duyệt, tối thiểu 30 phút, làm tròn xuống 15 phút | |
| Hệ số tăng ca | 150% ngày thường · 200% cuối tuần · 300% ngày lễ | BLLĐ 2019 Điều 98 (mức tối thiểu) |
| Làm ngày lễ (giờ thường) | 300% | |
| Giờ đêm 22h–6h | +30% giá giờ; tăng ca đêm thêm +20% | BLLĐ 2019 Điều 98 |
| Lương theo ca | Quy ra giá giờ = giá ca ÷ số giờ ca → trễ/về sớm trừ theo tỷ lệ | |
| Quên chấm ra | Không tự đoán giờ; chặn chốt lương tới khi chấm công bù | |
| Làm tròn thực lĩnh | Không làm tròn | Đặt 1000 để tròn nghìn |

Tiền là số nguyên VND. Mọi thay đổi chấm công và lương được ghi vào `audit_logs`.
Kỳ lương đã chốt thì DB từ chối sửa các khoản lương của kỳ đó.

## Lộ trình

1. Nhân viên, ca mẫu, xếp ca tuần, đăng nhập 3 vai trò (Chủ / Quản lý / Nhân viên)
2. Chấm công GPS + selfie, duyệt công, chấm công bù
3. Bảng lương, thưởng/phạt, phiếu lương, xuất Excel/PDF
4. Giao việc theo ca, nghỉ phép / đổi ca

## Dữ liệu cá nhân

Ảnh selfie và vị trí là dữ liệu cá nhân (Luật BVDLCN 91/2025/QH15). App ghi nhận thời điểm nhân viên
đồng ý (`employees.photo_consent_at`); ảnh nằm trong bucket riêng tư, chỉ xem qua signed URL.
