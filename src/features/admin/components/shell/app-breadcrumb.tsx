"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Fragment } from "react";

import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";

import { buildBreadcrumbs } from "./app-shared";

export const AppBreadcrumb = () => {
  const pathname = usePathname();
  const entries = buildBreadcrumbs(pathname);

  return (
    <Breadcrumb>
      <BreadcrumbList>
        {entries.map((entry, index) => (
          <Fragment key={entry.title}>
            {index > 0 && <BreadcrumbSeparator />}
            <BreadcrumbItem>
              {entry.path === null ? (
                <BreadcrumbPage>{entry.title}</BreadcrumbPage>
              ) : (
                <BreadcrumbLink render={<Link href={entry.path} />}>
                  {entry.title}
                </BreadcrumbLink>
              )}
            </BreadcrumbItem>
          </Fragment>
        ))}
      </BreadcrumbList>
    </Breadcrumb>
  );
};
