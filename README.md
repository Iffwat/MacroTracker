# Macro Tracker

A single-owner web app for tracking calories, protein, carbohydrate and fat.

- **Scan**: photograph a nutrition label in English or Malay. The app fills in the calories, protein, carbohydrate and fat,
  plus the serving and packet size when the label gives them. You check the numbers, add a name and price, and save.
- **Foods**: pick anything you saved before and log it by grams, millilitres or servings.
- **Look up**: search USDA (cooked dishes) and Open Food Facts (packaged foods).
- **Diary** and **Goals**: daily totals, and what is left. Goals can be suggested from your age, height, weight,
  activity and aim (Mifflin-St Jeor equation), then edited.
- **Food budget**: with a price and packet size, each portion gets an estimated cost that counts against a daily, weekly or
  monthly limit. Change the currency with `APP_CURRENCY` in `.env`.

## Scanning tips

Fill the frame with the nutrition table, keep the packet flat, and avoid glare. Blurry photos and labels without a border are
read less reliably, so always compare the numbers with the packet.

The text is read in your browser with [Tesseract.js](https://github.com/naptha/tesseract.js). The photo is not uploaded or stored.

## Run it

1. Open Laragon and click **Start All** (MySQL must be running).
2. In this folder, run `php artisan serve --port=8000` and open http://localhost:8000.
3. The first time, create your account. It becomes the only login, and the setup page is then closed.

On Windows, `scripts/start.ps1` does this for you: it starts MySQL if it is off, starts the app and opens it in the browser.
For a desktop shortcut, use this as the target, with your own path:
`powershell.exe -NoProfile -ExecutionPolicy Bypass -File "C:\path\to\MacroTracker\scripts\start.ps1"`.

To open it from a phone on the same Wi-Fi, run `php artisan serve --host=0.0.0.0 --port=8080` and visit
`http://<this PC's IPv4 address>:8080`. Windows may ask to allow PHP through the firewall: allow private networks only.

## Set up on another machine

Copy `.env.example` to `.env`, create the `macro_tracker` MySQL database, then run `composer install`,
`php artisan key:generate`, `php artisan migrate`, `npm install` and `npm run build`. This needs PHP 8.3 or newer, Composer,
Node.js 22.12 or newer, and MySQL.

To add three 7-Eleven Malaysia onigiri as a start, run `php artisan db:seed --class=SevenElevenSeeder`. Keep the `--class` part:
without it, Laravel's default seeder creates a test user, which takes the place of your own account.

Your account, foods and diary are in the MySQL database, not in this repository, so back that up separately.

Online search uses USDA's shared `DEMO_KEY`, limited to about 30 searches an hour. For more, put your own free key in
`USDA_API_KEY` in `.env`.

## Tests

`php artisan test` and `npm test`. After changing anything in `resources/`, run `npm run build`.
