# APJ Supply: how to put your shop online

You need three free-to-open accounts: GitHub (stores the files), Netlify (runs the site) and Stripe (takes payments).

## 1. Upload the files to GitHub
1. Unzip the download on a computer.
2. On github.com make a new **private** repository called `apj-supply`.
3. Choose "uploading an existing file", then drag in **everything inside** the `apj-supply` folder (including the folders). Commit.

## 2. Put it on Netlify
1. On netlify.com choose to add a new project by importing from GitHub, and pick `apj-supply`.
2. Leave the build settings as they are and deploy.

## 3. Add your two secrets
In Netlify, open the project's environment variables and add:

| Name | Value |
|---|---|
| `ADMIN_PASSWORD` | A long password you make up (at least 10 characters) |
| `STRIPE_SECRET_KEY` | From Stripe's API keys page. Start with the **test** key (`sk_test_...`) |

Then trigger a new deploy. Never put either of these in the files or send them in a chat.

## 4. Set up the shop
Go to `your-site-address/admin.html` and log in.
- Fill in your business name, address and email (UK online shops must show these).
- Check the delivery prices against the courier websites.
- Add your items.

## 5. Test, then go live
With the test key, buy something using card `4242 4242 4242 4242`, any future date and any 3 digits.
Check the order appears under **Orders**. Then finish Stripe's account checks, swap in the live key and redeploy.

## Running the shop
- **Stock does not update by itself.** After a sale, mark the item Sold out (or remove that size). Check orders daily.
- If two people buy the last one, refund one of them in Stripe.
- You buy the postage from the courier yourself, using the address in Orders.
- Discount codes: create them as promotion codes in Stripe; customers type them at checkout.
- Turn on email alerts for payments in Stripe so you know when someone orders.
- Orders shows the latest 100 checkouts; Stripe's dashboard has them all.

## Returns and privacy text
`public/info.html` is a starting template. Read it and change anything that isn't true for you.
:)
