import { headers } from "next/headers";
import { redirect } from "next/navigation";

import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { profileService } from "@/modules/profile/profile-service";
import { ProfilePageClient } from "@/features/profile/components/profile-page-client";

export default async function ProfilePage() {
  const session = await auth.api.getSession({ headers: await headers() });

  if (session === null) {
    redirect("/login");
  }

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { role: true },
  });

  if (user === null) {
    redirect("/login");
  }

  if (user.role === "admin") {
    redirect("/admin");
  }

  const profile = await profileService.getProfileForUser({
    userId: session.user.id,
    role: user.role,
  });

  return <ProfilePageClient profile={profile} />;
}
