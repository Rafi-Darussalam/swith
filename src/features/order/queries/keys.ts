export const orderQueryKeys = {
  all: () => ["orders"] as const,
  detail: (orderId: string) => ["orders", "detail", orderId] as const,
  me: () => ["auth", "me"] as const,
};
