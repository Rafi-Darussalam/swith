const MAX_NOTIFICATION_BODY_LENGTH = 500;

export interface FreeRequestIncomingNotificationContent {
  category: "free_request_incoming";
  title: string;
  body: string;
}

/**
 * Builds plain-text incoming-request notification copy without requester PII
 * or contact details (SR-029, SR-051).
 */
export const buildFreeRequestIncomingNotification = (
  listingTitle: string,
): FreeRequestIncomingNotificationContent => ({
  category: "free_request_incoming",
  title: "Permintaan Baru",
  body: `Ada permintaan baru untuk barang "${listingTitle}".`.slice(
    0,
    MAX_NOTIFICATION_BODY_LENGTH,
  ),
});
