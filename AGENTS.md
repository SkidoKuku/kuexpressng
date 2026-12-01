<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

- Bills UI lives in one shared `src/components/kx/BillPay.tsx` rendered by `/bills`; `/vtu` only redirects — one screen to maintain.
- Paystack charges resolve to an account by metadata user id, falling back to the paying email — deposits started from another copy of the site still land.
- Data plan customer prices are edited as drafts (`draft_sell_price_kobo`) and only go live through the publish RPC — customers never see unpublished prices.
- Coupons are discount-only, validated by `preview_bill_coupon` inside every paying RPC (bills, TV/internet/betting, shop checkout) — coupon value is never credited to a wallet, so it can't be withdrawn.
- Paystack callback URL comes from the browser's own origin (validated path), then SITE_URL, then request headers — never a guessed localhost.
- Admin transaction analysis is read-only, server-gated by `has_role`, minimizes payment data sent to AI Gateway, and never performs financial actions.
