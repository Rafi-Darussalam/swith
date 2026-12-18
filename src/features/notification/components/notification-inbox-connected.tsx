"use client";

import { useRouter } from "next/navigation";
import { useInfiniteQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useMemo } from "react";
import type { InfiniteData } from "@tanstack/react-query";

import {
  NotificationInbox,
  type InboxItem,
} from "@/components/notification-inbox";
import { authClient } from "@/lib/auth-client";
import type { ActionResult } from "@/lib/errors";
import {
  markAllNotificationsReadAction,
  markNotificationReadAction,
  markNotificationUnreadAction,
} from "@/modules/notification/actions";
import { USER_ROLES } from "@/shared/schemas/auth.schema";

import { fetchNotificationPage } from "../queries/fetchers";
import type {
  NotificationListItem,
  NotificationListResponse,
} from "../queries/fetchers";
import { notificationQueryKeys } from "../queries/keys";

const POLL_INTERVAL_MS = 30_000;
const EMPTY_NOTIFICATION_PAGES: NotificationListResponse[] = [];

const toInboxItem = (notification: NotificationListItem): InboxItem => {
  const message =
    notification.type === "free_request_incoming" &&
    notification.aggregatedCount > 1
      ? notification.message.replace(
          "Ada permintaan baru",
          `Ada ${notification.aggregatedCount} permintaan baru`,
        )
      : notification.message;

  return {
    id: notification.id,
    title: notification.title,
    body: message,
    at: notification.createdAt,
    read: notification.isRead,
  };
};

const toInboxItems = (notifications: NotificationListItem[]) =>
  notifications.map(toInboxItem);

const assertActionSuccess = <T,>(result: ActionResult<T>): T => {
  if (!result.ok) {
    throw new Error(result.error.message);
  }

  return result.data;
};

export const NotificationInboxConnected = () => {
  const { data: session, isPending: isSessionPending } =
    authClient.useSession();
  const queryClient = useQueryClient();
  const router = useRouter();
  const userId = session?.user.id ?? null;
  const role = session?.user.role;
  const canReadNotifications =
    userId !== null && USER_ROLES.includes(role as (typeof USER_ROLES)[number]);
  const queryKey = useMemo(
    () => notificationQueryKeys.list(userId ?? "anonymous"),
    [userId],
  );

  const { data, isError, isPending, fetchNextPage, hasNextPage } =
    useInfiniteQuery<
      NotificationListResponse,
      Error,
      InfiniteData<NotificationListResponse, number>,
      typeof queryKey,
      number
    >({
      queryKey,
      queryFn: ({ pageParam, signal }) =>
        fetchNotificationPage(pageParam, signal),
      initialPageParam: 1,
      getNextPageParam: (lastPage) =>
        lastPage.meta.page < lastPage.meta.totalPages
          ? lastPage.meta.page + 1
          : undefined,
      enabled: !isSessionPending && canReadNotifications,
      staleTime: 15_000,
      refetchInterval: POLL_INTERVAL_MS,
      refetchOnWindowFocus: true,
    });

  const pages = data?.pages ?? EMPTY_NOTIFICATION_PAGES;
  const inboxItems = useMemo(() => {
    const seen = new Set<string>();

    return pages.flatMap((page) =>
      page.data
        .filter((notification) => {
          if (seen.has(notification.id)) {
            return false;
          }

          seen.add(notification.id);
          return true;
        })
        .map(toInboxItem),
    );
  }, [pages]);
  const unreadCount = pages[0]?.meta.unreadCount ?? 0;
  const targetPathById = useMemo(
    () =>
      new Map(
        pages.flatMap((page) =>
          page.data.map(
            (notification) =>
              [notification.id, notification.targetPath] as const,
          ),
        ),
      ),
    [pages],
  );

  const handleValueChange = useCallback(
    (nextItems: InboxItem[]) => {
      const nextReadById = new Map(
        nextItems.map((item) => [item.id, item.read ?? false]),
      );

      queryClient.setQueryData<InfiniteData<NotificationListResponse, number>>(
        queryKey,
        (current) => {
          if (!current) {
            return current;
          }

          let unreadDelta = 0;

          for (const page of current.pages) {
            for (const notification of page.data) {
              const nextRead = nextReadById.get(notification.id);

              if (nextRead !== undefined && nextRead !== notification.isRead) {
                unreadDelta += nextRead ? -1 : 1;
              }
            }
          }

          const nextUnreadCount = Math.max(
            0,
            (current.pages[0]?.meta.unreadCount ?? 0) + unreadDelta,
          );

          return {
            ...current,
            pages: current.pages.map((page) => ({
              ...page,
              data: page.data.map((notification) => {
                const nextRead = nextReadById.get(notification.id);

                return nextRead === undefined
                  ? notification
                  : { ...notification, isRead: nextRead };
              }),
              meta: {
                ...page.meta,
                unreadCount: nextUnreadCount,
              },
            })),
          };
        },
      );
    },
    [queryClient, queryKey],
  );

  const handleRead = useCallback(
    async (ids: string[], read: boolean) => {
      if (ids.length === 0) {
        return;
      }

      const results = await Promise.all(
        ids.map((notificationId) =>
          read
            ? markNotificationReadAction({ notificationId })
            : markNotificationUnreadAction({ notificationId }),
        ),
      );

      results.forEach(assertActionSuccess);
      await queryClient.invalidateQueries({ queryKey });
    },
    [queryClient, queryKey],
  );

  const handleOpen = useCallback(
    (item: InboxItem) => {
      const targetPath = targetPathById.get(item.id);

      if (targetPath) {
        router.push(targetPath);
      }
    },
    [router, targetPathById],
  );

  const handleReadAll = useCallback(async () => {
    assertActionSuccess(await markAllNotificationsReadAction({}));
    await queryClient.invalidateQueries({ queryKey });
  }, [queryClient, queryKey]);

  const handleLoadMore = useCallback(
    async (_before: InboxItem) => {
      if (!hasNextPage) {
        return [];
      }

      const currentPageCount = data?.pages.length ?? 0;
      const loadedIds = new Set(inboxItems.map((item) => item.id));
      const result = await fetchNextPage();
      const nextPage = result.data?.pages[currentPageCount];

      return nextPage
        ? nextPage.data
            .filter((notification) => !loadedIds.has(notification.id))
            .map(toInboxItem)
        : [];
    },
    [data?.pages.length, fetchNextPage, hasNextPage, inboxItems],
  );

  if (
    isSessionPending ||
    !canReadNotifications ||
    isPending ||
    (isError && !data)
  ) {
    return null;
  }

  return (
    <NotificationInbox
      value={inboxItems}
      unreadCount={unreadCount}
      onValueChange={handleValueChange}
      onRead={handleRead}
      onReadAll={handleReadAll}
      onOpen={handleOpen}
      loadMore={hasNextPage ? handleLoadMore : undefined}
      label="Notifikasi"
    />
  );
};
