"use client";

import { useState } from "react";

import { cn } from "@/lib/cn";

function monogramOf(company: string): string {
  const [first, second] = company.trim().match(/[\p{L}\p{N}]+/gu) ?? [];
  if (!first) return "?";
  if (!second) return first.slice(0, 2).toUpperCase();
  return `${first.charAt(0)}${second.charAt(0)}`.toUpperCase();
}

export function CompanyIcon({
  company,
  url,
  size = "sm",
  pulsing = false,
  className,
}: {
  company: string;
  url?: string | null;
  size?: "sm" | "md";
  pulsing?: boolean;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);
  const label = company.trim();
  const isMd = size === "md";

  if (!label || failed) {
    return (
      <span
        aria-hidden="true"
        className={cn(
          "inline-grid flex-none place-items-center bg-[#1d1c1a] font-sans font-bold tracking-[-0.02em] text-[#fbfaf7] select-none",
          isMd ? "size-8 rounded-[8px] text-[12px]" : "size-[18px] rounded-[5px] text-[9px]",
          pulsing && "motion-safe:animate-pulse ring-2 ring-primary/30",
          className,
        )}
      >
        {monogramOf(label)}
      </span>
    );
  }

  const params = new URLSearchParams({ company: label });
  if (url && /^https?:\/\//i.test(url)) params.set("url", url);
  const src = `/api/company-icon?${params.toString()}`;

  return (
    <span
      aria-hidden="true"
      className={cn(
        "inline-grid flex-none place-items-center overflow-hidden border border-line-card bg-card",
        isMd ? "size-8 rounded-[8px] p-0.5" : "size-[18px] rounded-[5px] p-px",
        pulsing && "motion-safe:animate-pulse ring-2 ring-primary/30",
        className,
      )}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt=""
        width={isMd ? 28 : 16}
        height={isMd ? 28 : 16}
        loading="lazy"
        decoding="async"
        className="size-full rounded-[4px] object-contain"
        onError={() => setFailed(true)}
      />
    </span>
  );
}
