"use client";
import { buttonClass } from "@/components/ui";

export function RetryButton() {
  return <button type="button" className={buttonClass("primary", "lg", true)} onClick={() => (navigator.onLine ? location.replace("/") : location.reload())}>Thử lại</button>;
}
