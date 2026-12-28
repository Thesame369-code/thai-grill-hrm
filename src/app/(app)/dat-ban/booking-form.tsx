import { ActionForm, Submit, TextArea, TextField } from "@/components/client";
import { StickyFooter } from "@/components/shell";
import { Card, ChoiceChips, FieldLabel } from "@/components/ui";
import { saveReservation } from "@/lib/actions/bookings";
import type { Reservation } from "@/lib/server/booking-data";

/** Form thêm / sửa đặt bàn (quản lý). Trạng thái chỉ có 2 lựa chọn: Đã xác nhận hoặc Đã hủy. */
export function BookingForm({ booking, date, today }: { booking?: Reservation; date: string; today: string }) {
  return (
    <ActionForm action={saveReservation} className="flex flex-col gap-4 px-4 pb-[140px] pt-2">
      {booking && <input type="hidden" name="id" value={booking.id} />}
      <div className="grid grid-cols-2 gap-3">
        <TextField name="reserve_date" label="Ngày đến" type="date" required defaultValue={booking?.date ?? date} min={booking ? undefined : today} />
        <TextField name="reserve_time" label="Giờ đến" type="time" required defaultValue={booking?.time ?? "18:30"} />
      </div>
      <TextField name="customer_name" label="Tên khách hàng" required defaultValue={booking?.name} placeholder="Nhập tên khách hàng" autoComplete="off" />
      <div className="grid grid-cols-2 gap-3">
        <TextField name="phone" label="Số điện thoại" type="tel" inputMode="tel" defaultValue={booking?.phone ?? ""} placeholder="Nếu có" autoComplete="off" />
        <TextField name="guests" label="Số lượng khách" type="number" inputMode="numeric" required min={1} max={500} defaultValue={booking?.guests ?? 2} />
      </div>
      <TextField name="table_label" label="Khu vực / Số bàn" defaultValue={booking?.table ?? ""} placeholder="Ví dụ: Bàn 12" autoComplete="off" />
      <Card>
        <FieldLabel>Trạng thái</FieldLabel>
        <div className="mt-2">
          <ChoiceChips name="status" defaultValue={booking?.status ?? "confirmed"} options={[{ value: "confirmed", label: "Đã xác nhận" }, { value: "cancelled", label: "Đã hủy" }]} />
        </div>
      </Card>
      <TextArea name="note" label="Ghi chú / Yêu cầu" max={300} rows={3} defaultValue={booking?.note ?? ""} placeholder="Ví dụ: bàn sinh nhật, ngồi gần cửa sổ" />
      <StickyFooter><Submit>{booking ? "Lưu thay đổi" : "Hoàn tất"}</Submit></StickyFooter>
    </ActionForm>
  );
}
