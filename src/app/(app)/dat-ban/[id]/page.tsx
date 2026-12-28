import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BrandBand, Page, TopBar } from "@/components/shell";
import { todayVN } from "@/lib/schedule";
import { requireMe } from "@/lib/server/auth";
import { reservationById } from "@/lib/server/booking-data";
import { BookingForm } from "../booking-form";

export const metadata: Metadata = { title: "Sửa đặt bàn" };

export default async function EditBooking({ params }: { params: Promise<{ id: string }> }) {
  const me = await requireMe(["owner", "manager"]);
  const { id } = await params;
  const booking = await reservationById(me.branchId, id);
  if (!booking) notFound();
  return (
    <Page>
      <BrandBand variant="soft" height={120}>
        <TopBar back={`/dat-ban?d=${booking.date}`} title="Sửa đặt bàn" sub={booking.createdBy ? `Người nhập: ${booking.createdBy}` : undefined} />
      </BrandBand>
      <BookingForm booking={booking} date={booking.date} today={todayVN()} />
    </Page>
  );
}
