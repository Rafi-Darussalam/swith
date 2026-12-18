export const notificationQueryKeys = {
  all: (userId: string) => ["notifications", userId] as const,
  list: (userId: string) => ["notifications", userId, "list"] as const,
};
