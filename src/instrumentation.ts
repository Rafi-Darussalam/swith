import { validatePaymentConfig } from "@/modules/order/payment-config";

export const register = () => {
  if (
    process.env.NEXT_RUNTIME !== "nodejs" ||
    process.env.NEXT_PHASE === "phase-production-build"
  ) {
    return;
  }

  validatePaymentConfig();
};
