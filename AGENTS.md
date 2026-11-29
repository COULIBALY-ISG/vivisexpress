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

- Test purchase-order server actions with mocked server-function builders and database calls to guard the pre-invoice and driver-visible status transitions without production writes.
- Inventory uses access-code-verified server functions for durable product additions and per-depot stock overrides; clients never write inventory directly, and existing catalog defaults remain available without seeding on page load.
- All catalog and order displays resolve products from the session inventory, so newly added products appear consistently and retain their identifiers in orders.
- Customer orders persist a `kind` discriminator and parcel contact fields; never infer the order type from its description or mutable reference, because invoicing changes the latter.
- Access-code deletion uses the existing server-side administrator verification and targets only the selected code, preserving order history.
- Wallets derive credits from stored paid orders through access-code-verified server functions; paginate all records and scope drivers to their own code so balances survive reconnection without duplicate credits.
- Queue driver notifications transactionally when orders become available; deliver immediately server-side and retry leased queue entries through an authenticated schedule so client closure cannot cancel delivery.
