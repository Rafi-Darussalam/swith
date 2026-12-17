import { describe, expect, it } from "vitest";

import { buildFreeRequestIncomingNotification } from "./notification-service";

describe("buildFreeRequestIncomingNotification (US501)", () => {
  it("builds plain-text notification content without WhatsApp or private details", () => {
    const notification = buildFreeRequestIncomingNotification(
      "Kain Perca <script>alert(1)</script>",
    );

    expect(notification).toEqual({
      category: "free_request_incoming",
      title: "Permintaan Baru",
      body: 'Ada permintaan baru untuk barang "Kain Perca <script>alert(1)</script>".',
    });
  });

  it("caps notification body at 500 characters", () => {
    const notification = buildFreeRequestIncomingNotification("A".repeat(600));

    expect(notification.body.length).toBe(500);
  });
});
