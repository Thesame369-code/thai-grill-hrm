# Ghiền Thái HRM

Web app (PWA, mobile-first) quản lý nhân sự cho quán nướng Thái Ghiền Thái: xếp ca, chấm công GPS + selfie,
đổi ca / ca trống, nghỉ phép, việc ca có ảnh minh chứng, tính lương (theo giờ / theo ca / theo tháng),
chốt lương & phiếu lương, khiếu nại, báo cáo, nhật ký thay đổi.

**Stack:** Next.js 15 (App Router, React 19, TypeScript, Tailwind v4) · Supabase (Postgres, Auth, Storage) · Vitest · Playwright.

Mọi truy vấn chạy phía server (server components / server actions) bằng service-role **sau khi** kiểm tra quyền
ở tầng ứng dụng (`requireMe` / `actor`). Khoá service-role không bao giờ ra trình duyệt.

---

## 1. Chạy trên máy (dữ liệu mẫu)

Cần Docker (cho Supabase local) và Node 20+.

```bash
npm install
npx supabase@2 start          # Postgres + Auth + Storage local
cp .env.example .env.local    # điền URL/khoá local mà lệnh trên in ra, OTP_DEV_MODE=1
npm run db:reset              # tạo bảng + dữ liệu mẫu (13 người, 6 tuần lịch, lương tháng trước…)
npm run dev                   # http://localhost:3000
```

Tài khoản mẫu — mật khẩu chung `ghienthai123`:

| Vai trò | SĐT | Tên |
|---|---|---|
| Chủ quán | 0900000001 | Trần Minh Quân |
| Quản lý ca | 0901234500 | Nguyễn Thu Hạnh |
| Nhân viên (bếp nướng) | 0901234503 | Nguyễn Văn An |
| Nhân viên (phụ bếp) | 0901234504 | Trần Thị Cúc |

`npm test` — 42 test hàm tính công / lương / GPS. `npm run typecheck`.

> `scripts/seed.ts` **từ chối chạy** với Supabase không phải local (tránh ghi dữ liệu mẫu vào hệ thống thật).

---

## 2. Đưa lên mạng (Supabase + Vercel, đều có gói miễn phí)

### Bước 1 — Tạo Supabase project

1. Vào <https://supabase.com> → **New project**. Region: **Southeast Asia (Singapore)** cho nhanh nhất ở VN.
2. Đặt mật khẩu database (lưu lại).
3. Khi tạo xong, vào **Project Settings → API Keys** lấy: Project URL, `anon`/publishable key, `service_role`/secret key.
4. **Project Settings → JWT Keys**: dùng *JWT signing keys* (bất đối xứng — mặc định với project mới).
   App xác thực phiên tại chỗ bằng `getClaims()`, không tốn 1 lượt gọi mạng mỗi lần mở trang.

### Bước 2 — Tạo bảng

```bash
npx supabase@2 login
npx supabase@2 link --project-ref <project-ref>     # project-ref nằm trong URL của project
npx supabase@2 db push                              # áp 5 file trong supabase/migrations
```

### Bước 3 — Tạo chi nhánh + tài khoản chủ quán

```bash
NEXT_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co \
SUPABASE_SERVICE_ROLE_KEY=<service_role key> \
npm run setup:prod -- --owner-phone 09xxxxxxxx --owner-name "Họ Tên Chủ Quán" \
  --lat 10.7712 --lng 106.6935 --address "39 Nguyễn Trãi, Q.1"
```

Lệnh in ra **mật khẩu tạm** của chủ quán (lần đầu đăng nhập sẽ bắt đổi). Lệnh chạy lại an toàn.
Nó tạo: chi nhánh, 6 vị trí, 3 ca mẫu, ngày lễ dương lịch cố định. **Tết Nguyên Đán, Giỗ Tổ và ngày nghỉ
liền kề 2/9** đổi theo năm — chủ quán thêm trong app: *Cài đặt › Lương & ngày lễ*.

### Bước 4 — Deploy lên Vercel

1. <https://vercel.com> → **Add New → Project** → chọn repo này → Framework: Next.js (tự nhận).
2. **Environment Variables** (Production):

   | Biến | Giá trị |
   |---|---|
   | `NEXT_PUBLIC_SUPABASE_URL` | `https://<project-ref>.supabase.co` |
   | `NEXT_PUBLIC_SUPABASE_ANON_KEY` | anon / publishable key |
   | `SUPABASE_SERVICE_ROLE_KEY` | service_role / secret key (**chỉ đặt ở đây**) |
   | `CRON_SECRET` | chuỗi ngẫu nhiên dài (`openssl rand -hex 32`) |
   | `OTP_DEV_MODE` | để trống |
   | `SMS_WEBHOOK_URL` | (tuỳ chọn) webhook gửi SMS mã OTP quên mật khẩu |

3. **Settings → Functions → Region**: chọn `sin1` (Singapore) — cùng vùng với Supabase để trang mở nhanh.
4. Deploy. `vercel.json` đã khai báo cron dọn dẹp chạy 2h30 sáng giờ VN mỗi ngày:
   xoá ảnh selfie > 90 ngày (đúng cam kết với nhân viên), ảnh việc ca > 180 ngày, mã OTP hết hạn.

### Bước 5 — Cài đặt trong app (chủ quán)

1. Đăng nhập → đổi mật khẩu.
2. **Cài đặt › Chấm công**: đứng tại quán bấm *Dùng vị trí hiện tại*, chọn bán kính (nên 50–100 m).
3. **Ca mẫu**: sửa giờ ca cho đúng quán. **Nhân viên › Thêm**: mỗi người nhận mật khẩu tạm để tự đăng nhập.
4. Nhân viên mở link trên điện thoại → *Thêm vào màn hình chính* để dùng như app.

### Quên mật khẩu

Không có `SMS_WEBHOOK_URL`: quản lý vào hồ sơ nhân viên → *Đặt lại mật khẩu* → đưa mật khẩu tạm.
Có webhook: app `POST {phone, message}` tới URL đó (nối với nhà cung cấp SMS bất kỳ).

---

## 3. Tốc độ

Đo trên bản build production, giả lập độ trễ 40 ms mỗi lượt gọi Supabase (≈ Vercel ↔ Supabase cùng vùng):

| Trang | Trước | Sau |
|---|---:|---:|
| Trang chủ nhân viên | 237 ms | 139 ms |
| Việc ca | 269 ms | 164 ms |
| Tạm tính lương | 249 ms | 117 ms |
| Lịch sử chấm công | 220 ms | 154 ms |
| Ca trống | 221 ms | 127 ms |
| Chốt lương (cả quán) | 359 ms | 236 ms |
| Bảng lương | 313 ms | 242 ms |

Cách làm: gộp truy vấn (nhúng `attendance` vào `schedules`), chạy song song mọi truy vấn độc lập,
ký URL ảnh hàng loạt, khung chờ (`loading.tsx`) hiện ngay khi bấm chuyển trang. JS mỗi trang 102–124 kB.

Đo lại: `PERF_DB_LATENCY_MS=40 PERF_LOG=1 npm start` (in từng lượt gọi DB; mặc định tắt).

---

## 4. Cấu trúc

```
supabase/migrations/   0001…0005 — bảng, ràng buộc, trigger nhật ký (chỉ ghi thêm), chặn sửa kỳ đã chốt
scripts/               seed.ts (local) · setup-production.ts (lần đầu trên Supabase thật)
src/app/(auth)/        đăng nhập, quên mật khẩu (OTP), không có quyền
src/app/(app)/         hom-nay, cham-cong(+lich-su, bu), lich, doi-ca, ca-trong, don-tu, viec-ca,
                       phieu-luong, thong-bao, toi · quan-ly/* (quản lý) · chu-quan/* (chủ quán) · nhan-vien, ca-mau
src/app/api/cron/      don-dep — dọn ảnh hết hạn (Vercel Cron, cần CRON_SECRET)
src/lib/actions/       server actions theo nhóm (attendance, requests, review, payroll, settings, tasks…)
src/lib/server/        truy vấn phía server (auth, queries, payroll-data, manager-data…)
src/lib/payroll/       hàm tính công / lương thuần (có test)
src/components/        UI kit theo design system Figma (màu vàng chủ đạo, hoạ tiết thoi Thái)
```
