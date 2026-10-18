"use server";

import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { defaultScenarioPayload, type ScenarioPayload } from "@/lib/scenario";
import { DASH_CURRENCIES } from "@/lib/dashboard-currencies";

const str = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
const num = (fd: FormData, k: string) => {
  const v = parseFloat(str(fd, k));
  return Number.isFinite(v) ? v : 0;
};

function parseNumberList(raw: string): number[] {
  return raw
    .split(/[\s,]+/)
    .map((s) => parseFloat(s))
    .filter((n) => Number.isFinite(n));
}

function parseJsonArray(raw: string): Record<string, unknown>[] {
  try {
    const arr = JSON.parse(raw || "[]");
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}

function parsePayload(fd: FormData): ScenarioPayload {
  const currency = DASH_CURRENCIES.some((c) => c.code === str(fd, "currency"))
    ? str(fd, "currency")
    : "USD";
  const chart = parseNumberList(str(fd, "chart"));
  const topProducts = parseJsonArray(str(fd, "topProductsJson")).map((r) => ({
    name: String(r.name ?? "Product"),
    sales: Number(r.sales) || 0,
    revenue: Number(r.revenue) || 0,
    image: typeof r.image === "string" ? r.image : "",
  }));
  const recentActivity = parseJsonArray(str(fd, "recentActivityJson")).map(
    (r) => ({
      title: String(r.title ?? "New sale"),
      subtitle: String(r.subtitle ?? ""),
      timeAgo: String(r.timeAgo ?? ""),
    })
  );
  return {
    currency,
    rangeDays: Math.max(1, Math.round(num(fd, "rangeDays")) || 30),
    sales: { value: num(fd, "salesValue"), prev: num(fd, "salesPrev") },
    revenue: { value: num(fd, "revenueValue"), prev: num(fd, "revenuePrev") },
    customers: {
      value: num(fd, "customersValue"),
      prev: num(fd, "customersPrev"),
    },
    conversion: {
      value: num(fd, "conversionValue"),
      prev: num(fd, "conversionPrev"),
    },
    chart: chart.length ? chart : [0],
    overview: {
      totalSales: num(fd, "ovTotalSales"),
      totalRevenue: num(fd, "ovTotalRevenue"),
      customers: num(fd, "ovCustomers"),
      products: num(fd, "ovProducts"),
      filesDownloaded: num(fd, "ovFilesDownloaded"),
    },
    topProducts,
    recentActivity,
  };
}

export async function createScenario(formData: FormData) {
  await requireAdmin();
  const name = str(formData, "name") || "Untitled scenario";
  const payload = defaultScenarioPayload();
  const s = await prisma.dashboardScenario.create({
    data: {
      name,
      currency: payload.currency,
      data: payload as unknown as Prisma.InputJsonValue,
    },
  });
  revalidatePath("/admin/dashboard2");
  redirect(`/admin/dashboard2/${s.id}/edit`);
}

export async function updateScenario(id: string, formData: FormData) {
  await requireAdmin();
  const name = str(formData, "name") || "Untitled scenario";
  const payload = parsePayload(formData);
  await prisma.dashboardScenario.update({
    where: { id },
    data: {
      name,
      currency: payload.currency,
      data: payload as unknown as Prisma.InputJsonValue,
    },
  });
  revalidatePath("/admin/dashboard2");
  revalidatePath(`/admin/dashboard2/${id}`);
  redirect(`/admin/dashboard2/${id}`);
}

export async function deleteScenario(id: string) {
  await requireAdmin();
  await prisma.dashboardScenario.delete({ where: { id } });
  revalidatePath("/admin/dashboard2");
  redirect("/admin/dashboard2");
}
