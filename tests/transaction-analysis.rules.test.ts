import { describe, expect, test } from "bun:test";
import { buildTransactionIntegrityChecks } from "../src/lib/transaction-analysis.rules";

const successfulPayment = {
  user_id: "account-a",
  amount_kobo: 250_000,
  status: "success",
  currency: "NGN",
};

const fundingCredit = {
  user_id: "account-a",
  type: "credit",
  category: "funding",
  amount_kobo: 250_000,
};

describe("buildTransactionIntegrityChecks", () => {
  test("flags a successful payment with no linked wallet credit", () => {
    const checks = buildTransactionIntegrityChecks(successfulPayment, null, null);
    expect(checks.map((check) => check.code)).toContain("successful_payment_without_wallet_credit");
  });

  test("flags a mismatch between payment and linked wallet amounts", () => {
    const checks = buildTransactionIntegrityChecks(successfulPayment, { ...fundingCredit, amount_kobo: 249_000 }, null);
    expect(checks.map((check) => check.code)).toContain("payment_wallet_amount_mismatch");
  });

  test("flags a funding credit when the payment is not successful", () => {
    const checks = buildTransactionIntegrityChecks({ ...successfulPayment, status: "pending" }, fundingCredit, fundingCredit);
    expect(checks.map((check) => check.code)).toContain("wallet_credit_without_successful_payment");
  });

  test("does not flag a matching successful payment and wallet credit", () => {
    const checks = buildTransactionIntegrityChecks(successfulPayment, fundingCredit, fundingCredit);
    expect(checks).toEqual([]);
  });

  test("flags a funding credit without a matching payment record", () => {
    const checks = buildTransactionIntegrityChecks(null, null, fundingCredit);
    expect(checks.map((check) => check.code)).toContain("funding_credit_without_payment_record");
  });
});