"use client";
import dynamic from "next/dynamic";
import { Skeleton } from "@/components/ui";

const loading = () => <Skeleton className="h-full w-full" />;
export const IncomeExpenseBar = dynamic(() => import("@/components/charts").then((m) => m.IncomeExpenseBar), { ssr: false, loading });
export const CategoryDonut = dynamic(() => import("@/components/charts").then((m) => m.CategoryDonut), { ssr: false, loading });
