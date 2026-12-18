"use server";

import { z } from "zod";

import type { ActionResult } from "@/lib/errors";
import { executeSafeAction } from "@/lib/safe-action";

import { notificationService } from "./notification-prisma-adapter";

const markNotificationReadSchema = z.strictObject({
  notificationId: z.uuid(),
});

export type MarkNotificationReadInput = z.input<
  typeof markNotificationReadSchema
>;

const markAllNotificationsReadSchema = z.strictObject({});

export type MarkAllNotificationsReadInput = z.input<
  typeof markAllNotificationsReadSchema
>;

export const markNotificationReadAction = async (
  input: MarkNotificationReadInput,
): Promise<ActionResult<{ updated: boolean }>> =>
  await executeSafeAction(
    {
      actionName: "markNotificationRead",
      roles: ["pemasok", "peminta", "admin"],
      schema: markNotificationReadSchema,
      handler: async ({ actor, input: validInput, requestId }) =>
        await notificationService.markReadForRecipient({
          recipientUserId: actor.userId,
          notificationId: validInput.notificationId,
          requestId,
        }),
    },
    input,
  );

export const markNotificationUnreadAction = async (
  input: MarkNotificationReadInput,
): Promise<ActionResult<{ updated: boolean }>> =>
  await executeSafeAction(
    {
      actionName: "markNotificationUnread",
      roles: ["pemasok", "peminta", "admin"],
      schema: markNotificationReadSchema,
      handler: async ({ actor, input: validInput, requestId }) =>
        await notificationService.markUnreadForRecipient({
          recipientUserId: actor.userId,
          notificationId: validInput.notificationId,
          requestId,
        }),
    },
    input,
  );

export const markAllNotificationsReadAction = async (
  input: MarkAllNotificationsReadInput = {},
): Promise<ActionResult<{ updatedCount: number }>> =>
  await executeSafeAction(
    {
      actionName: "markAllNotificationsRead",
      roles: ["pemasok", "peminta", "admin"],
      schema: markAllNotificationsReadSchema,
      handler: async ({ actor }) =>
        await notificationService.markAllReadForRecipient(actor.userId),
    },
    input,
  );
