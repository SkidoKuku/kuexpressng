# Roadmap

- [x] Add an admin AI investigator for Paystack payment and related wallet-activity inconsistencies
- [ ] Verify signed-in transaction analysis against live database records — blocked while the hosted database is paused
- [x] Diagnose the reported Git merge blocker: the screenshot shows a locally modified generated `src/routeTree.gen.ts`, not a source-code merge conflict
- [ ] Apply storage hardening for the four blocking file-access findings — blocked until the user's intended database is connected and active
- [x] Repair and verify Paystack wallet settlement and recovery (email fallback + auto re-check on wallet open)
- [x] Add database-managed bill pricing and coupons (136 live data plans loaded)
- [x] Consolidate Airtime, Data, Electricity, TV, Internet and Betting into one Bills page (Opay-style)
- [x] Bill Pricing admin: markups + customer prices as drafts, preview, publish (live on Bills page)
- [x] Coupons admin: generate codes, discount/limits/expiry, notification + pop-up announcement
- [x] Coupons usable at shop checkout, airtime, data, electricity, internet, TV, betting (discount only, never withdrawable cash)
- [x] Coupon pop-up ad (closable, links to every place it works) + live notification bell
- [x] Paystack return link: always send customers back to the site they paid from (no localhost)
- [x] End-to-end test: admin publishes price -> Bills page updates live
- [ ] Move to the user's other database — blocked on that database's connection details from the user
- [ ] Live airtime/data/electricity delivery — blocked on ClubKonnect API credentials
- [ ] TV/Internet/Betting provider delivery — currently wallet charge only
