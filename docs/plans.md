# Free and Pro launch

Free includes Money, Tasks, plain reports, and the local Companion. Pro adds the AI report, receipt scan, and voice features. An account also needs the owner’s **AI assistant** permission. Pro expiry changes AI access only. The separate account access expiry still controls sign-in.

## Before deployment

1. Check which payment states are already present. A legacy `paid` account with no plan end is considered Pro indefinitely. Verify the AI assistant permission for existing members you expect to have AI access.

   ```sql
   SELECT payment_status, COUNT(*) FROM users GROUP BY payment_status;
   ```

2. On the production server, take a backup with `npm run db:backup`, then run `npm run db:init` to add the plan and payment-request schema.
3. Deploy with `PLANS_ENABLED=false`. Test sign-in, the regular workspace, existing AI limits, and the owner account. This flag preserves legacy access during rollout.
4. Set `PRO_PRICE_MONTH_USD` and `PRO_PRICE_YEAR_USD` to the prices you actually collect. Set `PAYMENT_WHISH_NUMBER` and optionally `PAYMENT_NOTE_EN` and `PAYMENT_NOTE_AR`. `WHATSAPP_NUMBER_INTERNATIONAL_NO_PLUS` supplies the payment contact button. A plan length needs a configured price before users can submit it.
5. Set `PLANS_ENABLED=true` and restart. Check a Free account, a Pro account with the AI assistant permission, and the owner. Approve test payments only on a test account.

To roll back plan enforcement, set `PLANS_ENABLED=false` and restart. The stored plan dates and payment requests are retained.

## Manual payments

Members use their `YW-<account id>` code as the transfer note and submit the payment reference. Check the payment outside Yawmeh before approving it from **Users & access**. An approval extends from the later of the current time or the existing end date, by one calendar month or year. The quick owner controls change plan access without changing sign-in access. SMTP sends an approval email when configured.

The two entitlement fields, `payment_status` and `plan_expires_at`, can also be used by a future automatic billing integration. Manual payment requests record review status separately.

## Existing users and a signup trial

The owner may give existing active members Pro through the start of a chosen UTC date. Use a future date. Running the command again for the same date changes zero accounts. Longer and indefinite Pro grants are preserved.

```bash
npm run plans:grant -- --until 2027-02-01
```

`PRO_TRIAL_DAYS` defaults to `0`. With plans enabled and a positive value, a new public signup gets one trial when its account is both approved and email-verified. With open signup, verification is the last step. Existing accounts and accounts created by the owner can use a manual Pro grant.

For the live migration rerun test, point `YAWMEH_SCHEMA_TEST_URL` at an isolated MySQL schema named `yawmeh_plan_test` or `yawmeh_plan_test_<suffix>` with an existing `users` table. Then run `node --test tests/unit/plans.test.js`.
