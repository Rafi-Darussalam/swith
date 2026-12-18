"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
} from "@/components/ui/breadcrumb";

import { buildBreadcrumbs } from "./app-shared";

export const AppBreadcrumb = () => {
  const pathname = usePathname();
  const entries = buildBreadcrumbs(pathname);

  return (
    <Breadcrumb>
      <BreadcrumbList>
        {entries.map((entry) => (
          <BreadcrumbItem key={entry.title}>
            {entry.path === null ? (
              <BreadcrumbPage>{entry.title}</BreadcrumbPage>
            ) : (
              <BreadcrumbLink render={<Link href={entry.path} />}>
                {entry.title}
              </BreadcrumbLink>
            )}
          </BreadcrumbItem>
        ))}
      </BreadcrumbList>
    </Breadcrumb>
  );
};
