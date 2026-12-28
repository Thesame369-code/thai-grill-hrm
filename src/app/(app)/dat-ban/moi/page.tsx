import type { Metadata } from "next";
import { BrandBand, Page, TopBar } from "@/components/shell";
import { todayVN } from "@/lib/schedule";
import { requireMe } from "@/lib/server/auth";
import { BookingForm } from "../booking-form";

export const metadata: Metadata = { title: "Thêm đặt bàn" };

export default async function NewBooking({ searchParams }: { searchParams: Promise<{ d?: string }> }) {
  await requireMe(["owner", "manager"]);
  const today = todayVN();
  const { d } = await searchParams;
  const date = d && /^\d{4}-\d{2}-\d{2}$/.test(d) && d >= today ? d : today;
  return (
    <Page>
      <BrandBand variant="soft" height={120}><TopBar back={`/dat-ban?d=${date}`} title="Thêm đặt bàn mới" /></BrandBand>
      <BookingForm date={date} today={today} />
    </Page>
  );
}
