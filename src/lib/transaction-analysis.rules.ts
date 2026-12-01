export type PaymentCheckRecord = {
  user_id: string;
  amount_kobo: number;
  status: string;
  currency: string | null;
};

export type WalletCheckRecord = {
  user_id: string;
  type: string;
  category: string;
  amount_kobo: number;
};

export type TransactionIntegrityCheck = {
  code: string;
  severity: "medium" | "high";
  title: string;
  detail: string;
};

export function buildTransactionIntegrityChecks(
  payment: PaymentCheckRecord | null,
  linkedWalletTransaction: WalletCheckRecord | null,
  focusWalletTransaction: WalletCheckRecord | null,
): TransactionIntegrityCheck[] {
  const checks: TransactionIntegrityCheck[] = [];
  const paymentStatus = payment?.status.toLowerCase();
  const isFundingCredit =
    linkedWalletTransaction?.type === "credit" && linkedWalletTransaction.category === "funding";

  if (paymentStatus === "success" && !linkedWalletTransaction) {
    checks.push({
      code: "successful_payment_without_wallet_credit",
      severity: "high",
      title: "Successful payment has no linked wallet entry",
      detail: "The stored payment status is success, but no linked wallet transaction was found.",
    });
  }

  if (payment && paymentStatus !== "success" && isFundingCredit) {
    checks.push({
      code: "wallet_credit_without_successful_payment",
      severity: "high",
      title: "Wallet credit conflicts with payment status",
      detail: `The wallet shows a funding credit while the stored payment status is ${payment.status}.`,
    });
  }

  if (payment && linkedWalletTransaction && payment.amount_kobo !== linkedWalletTransaction.amount_kobo) {
    checks.push({
      code: "payment_wallet_amount_mismatch",
      severity: "high",
      title: "Payment and wallet amounts differ",
      detail: `Payment is ${payment.amount_kobo} kobo; linked wallet entry is ${linkedWalletTransaction.amount_kobo} kobo.`,
    });
  }

  if (payment?.currency && payment.currency.toUpperCase() !== "NGN") {
    checks.push({
      code: "unexpected_payment_currency",
      severity: "high",
      title: "Payment currency is not NGN",
      detail: `The stored payment currency is ${payment.currency}.`,
    });
  }

  if (payment && linkedWalletTransaction && payment.user_id !== linkedWalletTransaction.user_id) {
    checks.push({
      code: "payment_wallet_owner_mismatch",
      severity: "high",
      title: "Payment and wallet entry belong to different accounts",
      detail: "The stored account identifiers do not match.",
    });
  }

  if (linkedWalletTransaction && !isFundingCredit) {
    checks.push({
      code: "linked_entry_not_funding_credit",
      severity: "high",
      title: "Linked wallet entry is not a funding credit",
      detail: "The linked wallet entry is not both a credit and categorized as funding.",
    });
  }

  if (
    !payment &&
    focusWalletTransaction?.type === "credit" &&
    focusWalletTransaction.category === "funding"
  ) {
    checks.push({
      code: "funding_credit_without_payment_record",
      severity: "medium",
      title: "Funding credit has no matching payment record",
      detail: "The wallet ledger contains a funding credit, but no matching Paystack record was found in this database.",
    });
  }

  return checks;
}