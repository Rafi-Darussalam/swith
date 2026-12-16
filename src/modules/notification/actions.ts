"use server";

import { z } from "zod";

import type { ActionResult } from "@/lib/errors";
import { executeSafeAction } from "@/lib/safe-action";

import { notificationService } from "./notification-prisma-adapter";

const markNotificationReadSchema = z.strictObject({
  notificationId: z.uuid(),
});

type MarkNotificationReadInput = z.input<typeof markNotificationReadSchema>;

export const markNotificationReadAction = async (
  input: MarkNotificationReadInput,
): Promise<ActionResult<{ updated: boolean }>> =>
  await executeSafeAction(
    {
      actionName: "markNotificationRead",
      roles: ["pemasok", "peminta", "admin"],
      schema: markNotificationReadSchema,
      handler: async ({ actor, input: validInput }) =>
        await notificationService.markReadForRecipient({
          recipientUserId: actor.userId,
          notificationId: validInput.notificationId,
        }),
    },
    input,
  );

export const markAllNotificationsReadAction = async (): Promise<
  ActionResult<{ updatedCount: number }>
> =>
  await executeSafeAction(
    {
      actionName: "markAllNotificationsRead",
      roles: ["pemasok", "peminta", "admin"],
      schema: z.strictObject({}),
      handler: async ({ actor }) =>
        await notificationService.markAllReadForRecipient(actor.userId),
    },
    {},
  );
