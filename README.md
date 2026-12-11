# Zaika Express — Restaurant Food Ordering App (Mobile + Tablet + Desktop PWA)

A full-stack, mobile-first Progressive Web App (PWA) for restaurant food ordering with real-time kitchen management and SQLite persistence.

## Features
- **Multi-Device Responsive UI**: App-like mobile bottom navigation + floating cart bar on phones, and 2-column menu + sticky live cart sidebar on tablets & desktops.
- **Installable PWA**: Includes `manifest.json` and Service Worker (`sw.js`) for Add-to-Home-Screen on Android, iOS, and Desktop.
- **Order Modes**: Delivery, Dine-In (table selector), and Counter Pickup.
- **Dish Customization**: Portion variants, optional add-ons, cooking instructions, dietary filters (Veg, Non-Veg, Vegan), and instant search.
- **Promo Codes & Billing**: Built-in promo validation (`WELCOME20`, `FEAST100`, `FREEDEL`), 5% GST, and automatic free delivery at ₹499+.
- **Real-Time Live Tracking (SSE)**: Instant order updates across Customer Tracking and Kitchen Dashboard via Server-Sent Events (`/api/stream`).
- **Kitchen & Menu Admin Console**: Live order queue, one-tap status progression (`Placed` → `Confirmed` → `Preparing` → `Ready` → `Completed`), revenue metrics, dish stock toggles, and adding/deleting dishes.

## Run Locally
```bash
npm start
```
Open `http://localhost:3000` on your computer, or open the printed LAN URL (`http://<your-ip>:3000`) on your mobile phone over the same Wi-Fi network.

## Run Tests
```bash
npm test
```
