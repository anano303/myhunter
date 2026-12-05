export type InstallmentMethod = "CredoInstallment" | "BogInstallment";

// Installment commission added to the order total at checkout.
// Must match INSTALLMENT_FEE_RATES in server/src/orders/services/orders.service.ts.
export const INSTALLMENT_FEE_RATES: Record<InstallmentMethod, number> = {
  CredoInstallment: 0.03,
  BogInstallment: 0.054,
};

// Bank of Georgia online installment amount limits (GEL), incl. commission.
// Must match BOG_INSTALLMENT_LIMITS.bog_loan in server/src/payments/payments.service.ts.
export const BOG_INSTALLMENT_MIN_AMOUNT = 45;
export const BOG_INSTALLMENT_MAX_AMOUNT = 15000;

// Credo installment amount limit (GEL).
export const CREDO_MIN_AMOUNT = 100;

// The installment button is shown once at least one provider is available.
export const INSTALLMENT_MIN_AMOUNT = Math.min(
  BOG_INSTALLMENT_MIN_AMOUNT,
  CREDO_MIN_AMOUNT,
);

export function isInstallmentMethod(
  method: string | null | undefined,
): method is InstallmentMethod {
  return method === "CredoInstallment" || method === "BogInstallment";
}

export function getInstallmentFeeRate(method: string | null | undefined) {
  return isInstallmentMethod(method) ? INSTALLMENT_FEE_RATES[method] : 0;
}

/** Commission as a display string, e.g. "3" or "5.4". */
export function getInstallmentFeePercent(method: string | null | undefined) {
  return String(Math.round(getInstallmentFeeRate(method) * 1000) / 10);
}

export function getInstallmentLabel(
  method: string | null | undefined,
  language: string,
) {
  if (method === "CredoInstallment") {
    return language === "en" ? "Credo Installment" : "კრედო განვადება";
  }
  if (method === "BogInstallment") {
    return language === "en"
      ? "Bank of Georgia Installment"
      : "საქართველოს ბანკის განვადება";
  }
  return method || "";
}

export function getInstallmentFeeLabel(
  method: string | null | undefined,
  language: string,
) {
  const percent = getInstallmentFeePercent(method);
  return language === "en"
    ? `Installment commission (${percent}%)`
    : `განვადების საკომისიო (${percent}%)`;
}
