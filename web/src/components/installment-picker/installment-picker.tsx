"use client";

import { useEffect } from "react";
import Image from "next/image";
import { useLanguage } from "@/hooks/LanguageContext";
import {
  BOG_INSTALLMENT_MAX_AMOUNT,
  CREDO_MIN_AMOUNT,
  getInstallmentFeePercent,
  getInstallmentFeeRate,
  type InstallmentMethod,
} from "@/lib/installment";
import "./installment-picker.css";

interface InstallmentPickerProps {
  open: boolean;
  onClose: () => void;
  onSelect: (method: InstallmentMethod) => void;
  /** Goods total (without shipping), used to check the providers' amount limits. */
  amount?: number;
}

export function InstallmentPicker({
  open,
  onClose,
  onSelect,
  amount,
}: InstallmentPickerProps) {
  const { language } = useLanguage();
  const isEn = language === "en";
  const bogAmountWithFee =
    amount !== undefined
      ? amount * (1 + getInstallmentFeeRate("BogInstallment"))
      : undefined;
  const isBogOverLimit =
    bogAmountWithFee !== undefined && bogAmountWithFee > BOG_INSTALLMENT_MAX_AMOUNT;
  const isCredoUnderLimit = amount !== undefined && amount < CREDO_MIN_AMOUNT;

  useEffect(() => {
    if (!open) return;
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", handleKey);
    return () => document.removeEventListener("keydown", handleKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="installment-picker-backdrop" onClick={onClose}>
      <div
        className="installment-picker"
        role="dialog"
        aria-modal="true"
        aria-labelledby="installment-picker-title"
        onClick={(event) => event.stopPropagation()}
      >
        <button
          type="button"
          className="installment-picker-close"
          aria-label={isEn ? "Close" : "დახურვა"}
          onClick={onClose}
        >
          ×
        </button>
        <h2 id="installment-picker-title">
          {isEn ? "Choose installment provider" : "აირჩიეთ განვადება"}
        </h2>

        <div className="installment-picker-options">
          <button
            type="button"
            className="installment-picker-option credo"
            onClick={() => onSelect("CredoInstallment")}
            disabled={isCredoUnderLimit}
          >
            <Image
              src="/dayavi.webp"
              alt="Credo"
              width={96}
              height={26}
              className="installment-picker-logo"
            />
            <span className="installment-picker-name">
              {isEn ? "Credo Bank" : "კრედო ბანკი"}
            </span>
            <span className="installment-picker-fee">
              {isEn ? "Commission" : "საკომისიო"}{" "}
              {getInstallmentFeePercent("CredoInstallment")}%
            </span>
            {isCredoUnderLimit && (
              <span className="installment-picker-fee">
                {isEn
                  ? `Available from ${CREDO_MIN_AMOUNT} ₾`
                  : `ხელმისაწვდომია ${CREDO_MIN_AMOUNT} ₾-დან`}
              </span>
            )}
          </button>

          <button
            type="button"
            className="installment-picker-option bog"
            onClick={() => onSelect("BogInstallment")}
            disabled={isBogOverLimit}
          >
            <Image
              src="/bog-logo.svg"
              alt="საქართველოს ბანკი"
              width={146}
              height={26}
              className="installment-picker-logo"
            />
            <span className="installment-picker-name">
              {isEn ? "Bank of Georgia" : "საქართველოს ბანკი"}
            </span>
            <span className="installment-picker-fee">
              {isEn ? "Commission" : "საკომისიო"}{" "}
              {getInstallmentFeePercent("BogInstallment")}%
            </span>
            {isBogOverLimit && (
              <span className="installment-picker-fee">
                {isEn
                  ? `Available up to ${BOG_INSTALLMENT_MAX_AMOUNT} ₾`
                  : `ხელმისაწვდომია ${BOG_INSTALLMENT_MAX_AMOUNT} ₾-მდე`}
              </span>
            )}
          </button>
        </div>

        <p className="installment-picker-note">
          {isEn
            ? "The commission is added to the order total at checkout."
            : "საკომისიო დაემატება შეკვეთის ჯამს გადახდის ეტაპზე."}
        </p>
      </div>
    </div>
  );
}
