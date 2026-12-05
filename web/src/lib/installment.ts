export type InstallmentMethod = "CredoInstallment" | "BogInstallment";

// Installment commission added to the order total at checkout.
// Must match INSTALLMENT_FEE_RATES in server/src/orders/services/orders.service.ts.
export const INSTALLMENT_FEE_RATES: Record<InstallmentMethod, number> = {
  CredoInstallment: 0.03,
  BogInstallment: 0.05,
};

// Bank of Georgia "ნაწილ-ნაწილ" amount limits (GEL), incl. commission.
// https://bankofgeorgia.ge/ka/retail/bnpl
export const BOG_BNPL_MIN_AMOUNT = 45;
export const BOG_BNPL_MAX_AMOUNT = 5000;

export function isInstallmentMethod(
  method: string | null | undefined,
): method is InstallmentMethod {
  return method === "CredoInstallment" || method === "BogInstallment";
}

export function getInstallmentFeeRate(method: string | null | undefined) {
  return isInstallmentMethod(method) ? INSTALLMENT_FEE_RATES[method] : 0;
}

export function getInstallmentFeePercent(method: string | null | undefined) {
  return Math.round(getInstallmentFeeRate(method) * 100);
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
      ? "Bank of Georgia - pay in parts"
      : "საქართველოს ბანკი - ნაწილ-ნაწილ გადახდა";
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
