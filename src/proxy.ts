import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

const ADMIN_PATH_HEADER = "x-swith-admin-path";

export const proxy = (request: NextRequest) => {
  const requestHeaders = new Headers(request.headers);

  requestHeaders.set(ADMIN_PATH_HEADER, request.nextUrl.pathname);

  return NextResponse.next({
    request: {
      headers: requestHeaders,
    },
  });
};

export const config = {
  matcher: ["/admin/:path*"],
};
