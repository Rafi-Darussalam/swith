import { NextResponse } from "next/server";

import { PRIVATE_NO_STORE_HEADERS } from "@/lib/constants";
import { toHttpErrorResponse } from "@/lib/errors";
import { requireAuthenticatedUser } from "@/lib/session";

export const GET = async (request: Request): Promise<NextResponse> => {
  try {
    const user = await requireAuthenticatedUser({ headers: request.headers });

    return NextResponse.json(
      {
        data: {
          userId: user.userId,
          role: user.role,
          verificationStatus: user.verificationStatus,
          isProfileComplete: user.isProfileComplete,
        },
      },
      {
        status: 200,
        headers: PRIVATE_NO_STORE_HEADERS,
      }
    );
  } catch (error) {
    return toHttpErrorResponse(error, "api.me.get");
  }
};
