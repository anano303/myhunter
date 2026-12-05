"use client";

import React from "react";
import Image from "next/image";
import { getAccessToken } from "@/lib/auth";

interface BogInstallmentButtonProps {
  orderId: string;
  orderNumber?: string;
  amount: number;
}

export function BogInstallmentButton({
  orderId,
  orderNumber,
  amount,
}: BogInstallmentButtonProps) {
  const [isProcessing, setIsProcessing] = React.useState(false);

  const handleBogInstallment = async () => {
    if (isProcessing) return;
    setIsProcessing(true);

    try {
      const token = getAccessToken();
      const queryParams = new URLSearchParams({
        orderId: orderNumber || orderId,
      });
      if (orderNumber && orderNumber !== orderId) {
        queryParams.set("dbId", orderId);
      }

      const response = await fetch(
        `${process.env.NEXT_PUBLIC_API_URL}/payments/bog/installment/create`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            orderId,
            successUrl: `${window.location.origin}/checkout/success?${queryParams.toString()}`,
            failUrl: `${window.location.origin}/checkout/fail?${queryParams.toString()}`,
          }),
        },
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result?.message || "საქართველოს ბანკის განვადება ვერ შეიქმნა",
        );
      }

      if (result?.redirectUrl) {
        window.location.href = result.redirectUrl;
        return;
      }

      throw new Error("განვადების ბმული ვერ მოიძებნა");
    } catch (error) {
      console.error("BOG Installment Error:", error);
      alert(
        error instanceof Error
          ? error.message
          : "განვადების მოთხოვნა ვერ მოხერხდა. გთხოვთ მოგვიანებით სცადოთ.",
      );
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <button
      onClick={handleBogInstallment}
      disabled={isProcessing}
      className="bog-installment-button"
    >
      <Image
        src="/bog-nawil-nawil-dark.png"
        alt="საქართველოს ბანკი - ნაწილ-ნაწილ"
        width={104}
        height={27}
        className="bog-installment-button-logo"
      />
      <span className="bog-installment-button-divider" aria-hidden="true" />
      <span>{isProcessing ? "იტვირთება..." : "გადახდა"}</span>
      <span className="bog-installment-button-amount">
        {amount.toFixed(2)} ₾
      </span>
    </button>
  );
}
