"use client";
export function PrintButton() {
  return <button onClick={() => window.print()} className="t-title-sm rounded-full bg-yellow px-4 py-2 print:hidden">In / Lưu PDF</button>;
}
