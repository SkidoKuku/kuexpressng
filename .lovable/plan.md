# Paystack wallet and unified bill payments

## Goal
Make successful Paystack deposits credit the correct wallet exactly once, make every wallet-changing outcome appear immediately, and replace the split bill experience with one functional purchase flow backed by editable prices and database-controlled coupons.

## Paystack wallet funding
- Re-bind and validate the app’s Cloud payment/database environment so initialization, callback, webhook, and recovery all use the same user and wallet records.
- Keep server-side Paystack verification as the only credit authority: require a successful charge, matching reference, amount, currency, purpose, and user before crediting.
- Harden missing-payment recovery so verified successful Paystack charges can rebuild a missing pending record only when the charge belongs to an existing app user with a wallet.
- Preserve the existing locked, idempotent credit function so callback, webhook, and manual recovery cannot double-credit.
- Reconcile pending and successful Paystack charges, record failures clearly, and make the wallet balance and transaction history refetch immediately after every settled outcome.

## Unified bill-payment experience
- Remove the separate “Instant recharge” link and use the upgraded purchase interface directly on Bills.
- Apply the same polished layout and live history to Airtime, Data, and Electricity, including EEDC.
- Keep real ClubKonnect execution, provider status handling, automatic refunds, and transaction records; remove the old debit-only behavior from active bill flows.
- Show data plans by size and duration, airtime presets by network, electricity verification and meter type, final price, discount, and wallet balance in one consistent flow.

## Editable airtime and data pricing
- Add a protected bill-pricing catalog for network/service, upstream code, displayed label, cost, selling price, airtime preset amounts, network discount, visibility, and ordering.
- Seed/sync current ClubKonnect data plans without overwriting later admin selling-price changes.
- Make the purchase server read the authoritative database price; never trust an amount supplied by the browser.
- Add Admin > Bill Pricing for editing data selling prices, airtime presets, network discounts, and active status.

## Coupons
- Add protected coupon and redemption records supporting percentage or fixed discounts, service/network scope, minimum spend, maximum discount, start/end dates, total usage limit, per-user limit, and active status.
- Validate and apply coupons server-side as part of purchase execution, record the exact discount, and prevent duplicate redemption.
- Restore coupon eligibility when a failed purchase is refunded.
- Add a coupon field and price breakdown to bill payment, plus Admin > Coupons for management.

## Wallet consistency and safety
- Consolidate bill debits, provider outcomes, refunds, and coupon redemption into an atomic database operation where needed, reusing the existing wallet ledger.
- Make refunding idempotent so retries cannot create duplicate credits.
- Ensure successful, failed, processing, and refunded transactions all update bill history and trigger wallet balance/ledger refreshes through realtime plus explicit cache refresh.
- Keep direct wallet, payment, pricing, and coupon writes blocked from browsers; admin actions remain role-checked on the server.

## Validation
- Apply schema changes with grants and row-level access controls, then run database/security checks relevant to the new objects.
- Test Paystack verification/recovery with success, pending, mismatch, and repeated-callback cases without creating an unverified credit.
- Test Airtime, Data, and Electricity purchase screens, pricing edits, coupon calculations/limits, insufficient funds, provider failure, one-time refund, history, and immediate wallet refresh.
- Verify the Bills and admin screens at mobile and desktop sizes and confirm all content routes retain complete page metadata.

## Technical details
- Extend the existing TanStack server functions and ClubKonnect orchestration; do not create a second wallet or VTU system.
- Add database tables for bill pricing, coupons, and coupon redemptions, plus transaction pricing/discount fields and narrowly scoped database functions for atomic purchase/refund bookkeeping.
- Keep Paystack and provider secrets server-only and use existing authenticated middleware and Cloud clients.
