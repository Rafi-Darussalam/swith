import type { Metadata } from "next";

import { FreeRequestsPageClient } from "@/features/free-request/components/free-requests-page-client";
import { DUMMY_FREE_REQUESTS } from "@/features/free-request/dummy-free-requests";

export const metadata: Metadata = {
  title: "Permintaan Saya | Swith",
  description:
    "Pantau status pengajuan barang gratis, kelola kuota permintaan menunggu, dan hubungi pemasok setelah disetujui.",
};

const FreeRequestsPage = () => (
  <FreeRequestsPageClient initialRequests={DUMMY_FREE_REQUESTS} />
);

export default FreeRequestsPage;
