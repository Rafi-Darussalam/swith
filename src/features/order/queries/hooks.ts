import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { exploreQueryKeys } from "@/features/explore/queries/keys";
import {
  fetchCurrentUserMe,
  fetchOrderDetail,
} from "@/features/order/queries/fetchers";
import { orderQueryKeys } from "@/features/order/queries/keys";
import { shouldPollOrderDetail } from "@/features/order/utils/order-ui-utils";
import type { ActionResult } from "@/lib/errors";
import {
  cancelOrderAction,
  confirmOrderReceiptAction,
  createOrderAction,
  initiateOrderPaymentAction,
} from "@/modules/order/actions";
import type {
  CancelOrderInput,
  CancelOrderOutput,
  ConfirmOrderReceiptInput,
  ConfirmOrderReceiptOutput,
  CreateOrderInput,
  CreateOrderOutput,
  InitiateOrderPaymentInput,
  InitiateOrderPaymentOutput,
  OrderDetailOutput,
} from "@/modules/order/order-schema";

const ORDER_POLL_INTERVAL_MS = 5_000;

export const useCurrentUserMe = (enabled = true) =>
  useQuery({
    queryKey: orderQueryKeys.me(),
    queryFn: ({ signal }) => fetchCurrentUserMe(signal),
    enabled,
    staleTime: 0,
    retry: false,
  });

export const useOrderDetail = (
  orderId: string,
  initialOrder: OrderDetailOutput,
) =>
  useQuery({
    queryKey: orderQueryKeys.detail(orderId),
    queryFn: ({ signal }) => fetchOrderDetail(orderId, signal),
    initialData: initialOrder,
    refetchInterval: (query) => {
      const current = query.state.data ?? initialOrder;

      return shouldPollOrderDetail({
        status: current.status,
        settlementStatus: current.settlement?.status,
      })
        ? ORDER_POLL_INTERVAL_MS
        : false;
    },
  });

export const useCreateOrder = () => {
  const queryClient = useQueryClient();

  return useMutation<ActionResult<CreateOrderOutput>, Error, CreateOrderInput>({
    mutationFn: async (input) => await createOrderAction(input),
    onSuccess: async (result, variables) => {
      if (result.ok) {
        await Promise.all([
          queryClient.invalidateQueries({
            queryKey: exploreQueryKeys.listings.detail(variables.listingId),
          }),
          queryClient.invalidateQueries({
            queryKey: orderQueryKeys.all(),
          }),
        ]);
      }
    },
  });
};

export const useInitiateOrderPayment = () =>
  useMutation<
    ActionResult<InitiateOrderPaymentOutput>,
    Error,
    InitiateOrderPaymentInput
  >({
    mutationFn: async (input) => await initiateOrderPaymentAction(input),
  });

export const useCancelOrder = (orderId: string) => {
  const queryClient = useQueryClient();

  return useMutation<ActionResult<CancelOrderOutput>, Error, CancelOrderInput>({
    mutationFn: async (input) => await cancelOrderAction(input),
    onSuccess: async (result) => {
      if (result.ok) {
        await Promise.all([
          queryClient.invalidateQueries({
            queryKey: orderQueryKeys.detail(orderId),
          }),
          queryClient.invalidateQueries({
            queryKey: orderQueryKeys.all(),
          }),
        ]);
      }
    },
  });
};

export const useConfirmOrderReceipt = (orderId: string) => {
  const queryClient = useQueryClient();

  return useMutation<
    ActionResult<ConfirmOrderReceiptOutput>,
    Error,
    ConfirmOrderReceiptInput
  >({
    mutationFn: async (input) => await confirmOrderReceiptAction(input),
    onSuccess: async (result) => {
      if (result.ok) {
        await Promise.all([
          queryClient.invalidateQueries({
            queryKey: orderQueryKeys.detail(orderId),
          }),
          queryClient.invalidateQueries({
            queryKey: orderQueryKeys.all(),
          }),
        ]);
      }
    },
  });
};
