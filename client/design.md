# Paani Wala (AquaFlow) — Application Design Specification & Master Figma Prompt

> **Source analyzed:** [`client/`](./) (Expo Router + React Native + NativeWind)  
> **Brand:** **Paani Wala** (`APP_NAME = "Paani Wala"`, `APP_NAME_SHORT = "PaaniWala"`, slug/scheme: `AquaFlow` / `aquaflow`)  
> **Platform:** Mobile (iOS & Android, portrait-locked, `390×844` baseline artboard)  
> **Architecture:** Role-based hyperlocal 20L/10L/5L drinking water jar delivery marketplace with two primary experiences (**Buyer** & **Seller**) plus a shared **Auth** onboarding flow.

---

## 1. Visual Identity & Design Tokens

### 1.1 Color Palette (`src/lib/theme.ts` & `tailwind.config.js`)

| Token | Hex | Usage |
|---|---|---|
| `aqua-50` (`AQUA_BG`) | `#ECFEFF` | Soft icon badge wells, info banners, selected cards, quick-reply chips |
| `aqua-100` (`AQUA_TINT`) | `#CFFAFE` | Hero subtitles on gradient, secondary pills, icon containers, `ASAP` badge bg |
| `aqua-200` | `#A5F3FC` | Subtle cyan borders, chip borders |
| `aqua-300` (`AQUA_LIGHT`) | `#67E8F9` | Disabled primary buttons (`bg-aqua-300`), disabled stepper icons |
| `aqua-400` | `#22D3EE` | Focused input borders, loading CTA states |
| `aqua-500` (`AQUA`) | `#06B6D4` | **Primary brand accent** — primary CTAs, active tabs, center FAB, sent chat bubbles, progress fill |
| `aqua-600` (`AQUA_DARK`) | `#0891B2` | **Auth primary CTA (`BRAND`)**, active link text, price callouts, pressed states |
| `aqua-700` (`AQUA_DEEP`) | `#0E7490` | Gradient end stop, deep emphasis text, avatar fallback initials |
| `aqua-800` | `#155E75` | Info banner body text |
| `NAVY` | `#0F3D4A` | Auth headings, high-contrast dark brand titles |
| `SKY` | `#E0F7FA` | Auth icon circles, unselected role badge bg, location strip bg |
| `SKY_DEEP` | `#C4ECF2` | Unselected role card border |
| `BORDER` | `#B2EBF2` | Soft cyan dividers & auth input borders |
| `GRADIENT_AQUA` | `#06B6D4 → #0E7490` | Diagonal gradient (`(0,0)` to `(1,1)`) for auth heroes, seller storefront card, weekly earnings card |

#### Neutrals & Surfaces
| Token | Hex / Tailwind | Usage |
|---|---|---|
| Canvas | `#FFFFFF` | Primary screen background (`Screen`) |
| Card Surface | `#FFFFFF` + `#F3F4F6` border | Primary bordered cards (`border-gray-100`) |
| Subtle Surface | `#F9FAFB` (`gray-50`) / `#F3F4F6` (`gray-100`) / `#F8FAFC` | Summary boxes, segmented track, received chat bubbles, OTP input |
| Primary Ink | `#111827` (`gray-900`) / `#1F2937` (`gray-800`) | Headings, titles, amounts |
| Secondary Ink | `#374151` (`GRAY_DARK`) / `#4B5563` (`gray-600`) / `#6B7280` (`gray-500`) | Body copy, metadata, back icons |
| Muted Ink | `#7C8794` (`GRAY_TEXT`) / `#9CA3AF` (`GRAY_ICON`) / `#A8B4BF` (`GRAY_LIGHT`) | Subtitles, placeholders, inactive tab icons, section labels |

#### Semantic & Status Colors
| Meaning | Foreground | Background | Usage |
|---|---|---|---|
| Success / Delivered / Online | `#10B981` / `#16A34A` | `#ECFDF5` / `#DCFCE7` / `#F0FDF4` | Delivered status pill, call buttons, seller business block, location captured |
| Warning / On the way / Low Stock / Ratings | `#F59E0B` / `#D97706` / `#B45309` | `#FEF3C7` / `#FFFBEB` | `Out for delivery` pill, star ratings, pending jar alerts, low stock badges |
| Error / Cancelled / Out of Stock / Offline | `#EF4444` / `#DC2626` | `#FEE2E2` / `#FEF2F2` | `Cancelled`/`Declined` pills, `Out of stock` badge, destructive actions, unread dots |
| Scheduled / AI / 24×7 Support | `#7C3AED` / `#8B5CF6` | `#EDE9FE` / `#F5F3FF` | `Scheduled` delivery badge, AI assistant card, support trust icon |
| Pending Status / Neutral | `#6B7280` | `#F3F4F6` | `Waiting for seller` status pill |

---

### 1.2 Typography & Layout Rhythm
- **Font Family:** System sans-serif (San Francisco on iOS / Roboto on Android; monospace `Menlo` only where needed).
- **Scale:**
  - Hero / Metric Display: `28–36px` (`font-extrabold` / `font-bold`) — Welcome headline, earnings totals, OTP digits (`28px`, `letterSpacing: 10`).
  - Screen Title: `20–24px` (`font-bold` / `font-extrabold`) — Tab headers ("My Orders", "Earnings").
  - Header Bar Title: `18px` (`font-bold`) + `12px` subtitle (`text-gray-400`).
  - Section Title: `16px` (`font-bold`).
  - Card Title / Primary Body: `14px` (`font-semibold` / `font-bold`).
  - Secondary / Meta: `12px` (`text-xs`).
  - Micro Labels / Badges / Tab Labels: `10–11px` (`font-semibold` / `font-bold`).
- **Spacing & Radii:**
  - Horizontal page gutter: `20px` (`px-5` / `mx-5`).
  - Card corner radius: `16px` (`rounded-2xl`) standard; `24px` (`rounded-3xl`) hero banners, live map panel, status banners, earnings hero; `28px` overlapping auth sheet top corners; `32px` welcome hero bottom corners.
  - Buttons & Inputs: `14–16px` radius (`rounded-2xl`), `16–17px` vertical padding.
  - Pills & Avatars: `999px` full pill for badges/tab FAB/actions; `12–16px` rounded square for seller/buyer list avatars.

---

## 2. Core UI Component Library

1. **`Screen` & `ScreenHeader`**:
   - Safe-area white canvas; `ScreenHeader` has a `40×40` `gray-100` circular back button (`chevron-back`), optional `leading` avatar, `title` + `subtitle`, and optional `right` circular action button (e.g., PDF download or human support). Bottom `1px` `gray-100` border.
2. **`Button` & `Input`**:
   - `Button`: `rounded-2xl`, `py-4`, `primary` (`bg-aqua-500`, white text) or `outline` (`border-aqua-500 bg-white`, `text-aqua-600`), inline spinner when loading, `50%` opacity when disabled.
   - `Input`: Optional label with red `*`, `rounded-2xl` white container with `aqua-100` border (`red-400` on error), optional `leftIcon` (`18px`), password visibility eye toggle, inline error caption.
3. **`Avatar`**:
   - Renders photo URI or colored initials circle (`#E0F2FE` bg, `#0E7490` bold text at `40%` of diameter); supports circular or `12–16px` squircle.
4. **`DeliveryBadge`**:
   - Pill (`rounded-full`, `sm` or `md`): **ASAP** (`flash-outline`, `#06B6D4` on `aqua-100`) vs **Scheduled** (`calendar-outline`, `#7C3AED` on `violet-100` with slot label like `Today 4:00 PM - 6:00 PM`).
5. **`StockBadge`**:
   - Compact `rounded-md px-2 py-0.5` chip: Seller mode (`Out of stock`, `Low · N left`, `Running low · N left`, `N in stock`) vs Buyer mode (`Out of stock`, `Only N left`, `Selling fast · N left`, `In stock`). Untracked items show nothing.
6. **`BuyerTabBar` (Persistent Bottom Navigation)**:
   - White bar with upward shadow, auto-hides when keyboard opens.
   - 5 slots: **Home** (`home`), **Orders** (`receipt`), **Center Floating FAB** (`56×56` `#06B6D4` circle, `4px` white border, `-26px` top lift, Aqua shadow, water-drop icon, label **"Order Now"** → `nearby`), **Support** (`headset`), **Profile** (`person`).
7. **`SellerTabBar` (Persistent Bottom Navigation + Live Order Strip)**:
   - Includes a docked **Active Order Strip** (`mx-3 mb-1 rounded-2xl`, `#06B6D4` bg) above the tabs whenever a delivery is `accepted` or `out_for_delivery`: shows `1/3` or `2/3` circular counter, `Customer · #CODE`, `₹total`, jar count, 3-segment step dots, and chevron → opens `delivery-flow`.
   - 5 slots: **Home** (`home`), **Orders** (`bicycle`, with red badge for `pending` count or amber badge for `live` count), **Center Floating FAB** (`56×56` `#06B6D4` circle showing `step/3` when active or `bicycle` icon, amber multi-delivery count badge if `>1`, label **"Deliveries"**), **Earnings** (`cash`), **Profile** (`person`).
8. **`LiveTrackingMap`**:
   - `rounded-3xl` `aqua-50` panel (`192–220px` height) with `aqua-100` border. Shows live green pulsing dot, Haversine distance (`m` or `km`), ~18 km/h ETA (`Approx N min away`), and `Updated Xs ago` freshness hint (or native Apple/Google Map view when enabled), plus "Waiting for live location…" empty state and "Open in Maps" deep link.
9. **`ChatThread`**:
   - Per-order real-time Socket.IO messaging thread. Inverted infinite-scroll list, `max-w-[80%] rounded-2xl` bubbles (sender: `bg-aqua-500` white text; receiver: `bg-gray-100` dark text; `10px` timestamp), empty-state prompt ("No phone number needed"), multiline composer + circular send button, and locked gray banner once order reaches terminal status (`delivered` / `cancelled` / `declined`).

---

## 3. Information Architecture & Complete Screen Inventory

> Note: `src/app/index.tsx` checks authentication and routes exclusively to `/(auth)/welcome`, `/(buyer)`, or `/(seller)`. (`(student)` and `(waterman)` are legacy directories unused by the router entry.)

### A. Onboarding & Authentication (`(auth)`) — 6 Screens
1. **Welcome (`/(auth)/welcome`)**: Full-bleed white screen with top diagonal aqua gradient hero (`38%` height, `32px` bottom radius), 6 translucent floating bubbles, `112×112` app icon, "Paani Wala" + "Fresh water, delivered fast". Below: "Pure Water, Delivered to Your Door", water-drop divider, 20L jar value prop, **"Create an Account"** primary CTA, **"I already have an account"** outline CTA, and Terms/Privacy trust footer.
2. **Sign In (`/(auth)/login`)**: `240px` gradient hero with bubbles, floating white circular back button, `72×72` logo, "Welcome back". Overlapping white bottom sheet (`-24px`, `28px` top radius) with Email + Password (toggleable visibility) inputs, "Forgot Password?", "Sign In" CTA, "or" divider, and "Create an Account" link. Handles unverified account alert (→ Verify OTP) & unregistered account alert (→ Register).
3. **Create Account (`/(auth)/register`)**: `180px` gradient hero + floating back button. Overlapping white sheet with **Role Picker** (2 selectable cards: **Buyer** vs **Seller** with radio checkmarks). Form: Full Name, Phone Number, Email, Password, Confirm Password. **Seller-only green block** (`#F0FDF4` bg, `#BBF7D0` border): Business Name (optional) & Business Address (required). **Location Capture Card** (GPS reverse-geocoded place name; required for Sellers, optional for Buyers). Primary "Create Account" button → Verify OTP.
4. **Verify OTP (`/(auth)/verify-otp`)**: Circular icon badge, target email readout, 6-digit centered monospace-spaced OTP input (`••••••`), 10-min expiry text, "Verify & continue" (signs straight into role home), "Resend code", "Back to login".
5. **Verify Email (`/(auth)/verify-email`)**: Email-link verification variant with "Resend email", optional dev verification link pill, and "Back to login".
6. **Forgot Password (`/(auth)/forgot-password`)**: Toggle between Email entry state ("Send reset link") and Confirmation state ("Check your email", 1-hour expiry, optional dev reset link, "Back to login").

### B. Buyer Experience (`(buyer)`) — 14 Screens
1. **Buyer Home (`/(buyer)/index`)**:
   - Header: Tappable "Deliver to" address selector (`Home · ...`) + Notification bell (red active-order dot) + User avatar.
   - Tappable 2:1 `hero-banner.png` (`24px` radius → Nearby Sellers).
   - 4 Circular Quick Actions: **Water Jars**, **Jar Returns**, **Order Again** (one-tap reorder modal), **Schedule**.
   - **Recent Orders** (up to 3 compact cards or empty-box illustration) + "See all ›".
   - **2×2 Trust Strip Card**: *100% Pure*, *Fast Delivery*, *Cash on Delivery*, *24×7 Support*.
2. **Nearby Sellers (`/(buyer)/nearby`)**:
   - Search bar, "Use my location" / "Update my location" action button, segmented sort (`Nearest` | `Top rated`).
   - Seller cards (dimmed when Offline): `56×56` avatar, business name, distance pill, star rating + review count + delivery count + optional amber `Top rated` ribbon, service radius, green/gray live indicator, `Order →` / `Closed`.
3. **Seller Storefront (`/(buyer)/seller`)**:
   - Diagonal aqua gradient hero card (avatar, rating, deliveries, live open/scheduled/offline status, pills: `km radius`, `Verified`, `Cash on Delivery`).
   - Contextual banners: Scheduling-only notice, slot capacity limit alert, offline/no-slots warning, and pending empty-jar reminder with `View jar returns` link.
   - **Available Items** catalog cards (`20L`/`10L`/`5L` water drop icon, title, desc, `₹price`, buyer `StockBadge`, `ADD` pill or `[- qty +]` stepper capped by stock & slot capacity).
   - **About** card (hours, phone, Cash on Delivery) + floating bottom **Checkout / Schedule** bar (`N items · ₹total`).
4. **Checkout (`/(buyer)/checkout`)**:
   - Empty-jar return alert banner (if buyer owes jars to this seller).
   - **Delivery Address** radio cards (`Home`/`Hostel`/`Office`/`Other` icons, `Default` tag) + `+ Add new` slide-up modal.
   - **Delivery Time**: Segmented `ASAP` | `Schedule`. Scheduled mode reveals horizontal **Day Picker** pills + wrapped **Time Slot** chips with remaining capacity (`· N left` / `· Full`) + confirmation banner.
   - **Order Summary** card (`qty×` badges, jar count, subtotal, Free delivery fee, timing, post-order slot capacity, total).
   - **Payment Method**: `Cash on Delivery` selected card.
   - Sticky bottom **"Pay ₹total · Place Order ›"** bar (shows empty-jar reminder confirmation dialog before placing if `pendingJars > 0`).
5. **My Orders (`/(buyer)/orders`)**:
   - Segmented `Active` | `Past Orders` tabs with counts.
   - Amber **Empty jars to return** summary banner across sellers.
   - Order cards with seller avatar, `#CODE`, business name, status pill, items + `₹total`, timestamp, plus **Chat** (with red unread badge) for active orders or **Reorder** (`Deliver now` / `Schedule`) for past orders.
6. **Order Detail & Live Tracking (`/(buyer)/order-detail`)**:
   - Color-coded status hero banner (`aqua-50` active, `green-50` delivered, `red-50` cancelled/declined) + `DeliveryBadge`.
   - **Live Tracking** (`LiveTrackingMap`) visible during `out_for_delivery` (streams seller GPS via Socket.IO).
   - **Seller Info Card** with circular Aqua **Chat** & Green **Call** buttons.
   - **4-Step Vertical Status Timeline** (`Order Placed` → `Accepted by Seller` → `Out for Delivery` → `Delivered`) with timestamps.
   - Delivery Address card, Order Details card (including `Empty jars returned` once delivered), **Cancel Order** (if `pending`), **Reorder** CTA (if terminal), and **Your Review** section (rate via bottom-sheet 5-star + comment modal, or view/delete within 24h).
7. **Order Chat (`/(buyer)/chat`)**: Shared `ChatThread`.
8. **Empty Jar Returns (`/(buyer)/jar-returns`)**: Total owed jars hero card, per-seller jar balance cards with **"Request pickup"** CTA or live pickup status (`Requested` / `Accepted`) + Cancel button, and "How it works" card.
9. **Saved Addresses (`/(buyer)/addresses`)**: Type-coded address cards (`Home`, `Hostel`, `Office`, `Other`), `Default` badge, "Set as Default", Delete, dashed "Add New Address" button + slide-up modal.
10. **Notifications (`/(buyer)/notifications`)**: Real-time timeline feed derived from order statuses with semantic icon circles and relative timestamps.
11. **Help & Support (`/(buyer)/support`)**: "Call us" (green), "Email us" (aqua), "Chat with AI assistant" (violet), expandable FAQ accordion.
12. **AI Support Chat (`/(buyer)/support-chat`)**: `Paani Wala Assistant` with sparkle avatar, disclaimer, 4 quick-reply chips, typing indicator, human support alert button, and multiline composer.
13. **Buyer Profile (`/(buyer)/profile`)**: Centered `96×96` avatar, name, email, `+91` phone, `🛒 Buyer` pill, 2-column stats (`Addresses`, `Location`), 4 menu rows, "Sign Out" + "Sign out from all devices", `Paani Wala v1.0.0`.
14. **Edit Profile (`/(buyer)/edit-profile`)**: Avatar picker/remover (base64), editable Full Name, read-only Email & Phone, "Save Changes" button.

### C. Seller Experience (`(seller)`) — 18 Screens
1. **Seller Dashboard (`/(seller)/index`)**:
   - Header: Business name + live Online/Offline status dot (taps → `service-area`), Notification bell (red dot when incoming orders exist), Avatar.
   - Tappable 2:1 `Seller-hero.png` banner (toggles Online/Offline).
   - Contextual Alert Banners: **No items listed yet** (dismissible amber), **N jar pickups requested** (aqua → `jar-pickups`), **Stock alert** (red out-of-stock / amber low-stock → `inventory`).
   - 4 Circular Quick Actions: **Inventory**, **Service Area**, **Earnings**, **Go Online / Go Offline**.
   - 4-column Today Stats Card: `Deliveries`, `Pending`, `Today ₹`, `Week ₹`.
   - **Incoming & Active** order cards with inline `Decline` / `Accept` (new) or `Open delivery ›` (active).
   - **This Week Earnings Gradient Card** (`GRADIENT_AQUA`, `24px` radius → `earnings`).
   - **2×2 Trust Strip Card**: *Go Online*, *COD Collect*, *Stock Ready*, *24×7 Support*.
2. **Seller Orders (`/(seller)/orders`)**: 3-way segmented tabs (`New`, `Active`, `Past`), order cards with buyer avatar, `#CODE`, items, `₹total`, address, `DeliveryBadge`, `Chat` (unread count), `Decline`/`Accept` or `Open`.
3. **Seller Order Detail (`/(seller)/order-detail`)**: Buyer card (with `Holds N empty jars` indicator, Chat & Call buttons, `DeliveryBadge`), amber Delivery Address card with **"Open in Maps"**, Order Items & Earnings card, orange COD reminder, sticky `Decline` / `Accept Order` or `Open Delivery Flow`.
4. **Guided Delivery Flow (`/(seller)/delivery-flow`)**: `LiveTrackingMap` (broadcasts seller GPS while `out_for_delivery`) + "Open in Maps", Buyer card with empty-jar warning + Chat/Call, `DeliveryBadge`, 3-step Progress Timeline (`Order accepted` → `On the way` → `Delivered`), Items & "You'll earn" summary + COD cash-to-collect badge, sticky CTA (**Start Delivery** → **Mark Delivered**). If buyer owes empty jars, opens centered **"Empty jars collected"** stepper modal before completing.
5. **Earnings (`/(seller)/earnings`)**: Segmented range (`Today` | `This Week` | `This Month`), solid `bg-aqua-500 rounded-3xl` Earnings hero card, Breakdown card, "Payout history" link card, Recent Deliveries list.
6. **Payout History (`/(seller)/statements`)**: Lifetime cash collected hero card (`₹` Indian digit grouping) + Monthly settlement rows.
7. **Monthly Statement (`/(seller)/statement`)**: Header with PDF download icon, Monthly cash collected card, **"Download PDF statement"** outline button (`expo-print` + share sheet), delivered order rows.
8. **Inventory & Pricing (`/(seller)/inventory`)**: Info banner, low/out-of-stock alert banner, empty state with **"Use standard jars (20L · 10L · 5L)"** quick-seed, product cards (active `Switch`, size pill, `StockBadge`, inline `- / count / +` stock adjuster, price, `Edit`, `Delete`), dashed "Add New Item" button + slide-up Add/Edit modal (Size L, Name, Description, Price ₹, Track stock switch + stock + alert threshold).
9. **Delivery Hours (`/(seller)/availability`)**: Scheduled Delivery master toggle (disables buyer ASAP), summary banner, Working Hours modal time pickers (`Opens` / `Closes`), `Sun–Sat` Days Off toggles, `Default` (2h unlimited) vs `Custom` (slot length `60m/90m/120m/180m`, jars/slot presets `Unlimited/5/10/20` + stepper), validation alerts, live 2-day **"Buyers will see"** slot preview, sticky "Save Settings".
10. **Service Area (`/(seller)/service-area`)**: `🗺️` radius overview card, "Accepting Orders" online toggle, GPS Pickup Location capture card, Business/Pickup Address input, Delivery Radius chips (`1, 2, 3, 5, 7 km`), "Save Settings".
11. **Jar Pickups (`/(seller)/jar-pickups`)**: Buyer empty-jar collection requests (`New` / `Accepted` pills, address, note, `Decline`/`Accept` or `Record collection` → centered **"Empty jars collected"** stepper modal).
12. **Customer Reviews (`/(seller)/reviews`)**: Amber rating summary card (average score, stars, total count, 5-to-1 progress distribution bars) + customer review cards.
13. **Seller Profile (`/(seller)/profile`)**: `96×96` avatar, name, email, businessName, `🚚 Seller` pill, 3-column stats (`Deliveries`, `Rating`, `This month ₹`), 8-item menu, Sign Out + Sign out from all devices.
14. **Seller Edit Profile (`/(seller)/edit-profile`)**: Avatar uploader/remover, Full Name, Business Name, read-only Phone, "Save Changes".
15. **Seller Order Chat (`/(seller)/chat`)**, **Notifications (`/(seller)/notifications`)**, **Support (`/(seller)/support`)**, **AI Support Chat (`/(seller)/support-chat`)**: Role-tailored equivalents of the buyer screens.

---

## 4. Master Figma Prompt (Copy-Paste Ready)

> Copy everything inside the block below into Figma (Figma Make / First Draft / AI design generator) or hand it to a UI/UX designer to generate the complete, interactive **Paani Wala** design system and full multi-role mobile prototype.

```text
Design a complete, production-ready mobile application UI system and interactive prototype in Figma for **"Paani Wala"** (internal slug: AquaFlow), a hyperlocal 20L / 10L / 5L drinking water jar delivery marketplace built for Indian neighborhoods (Cash on Delivery primary, ASAP & Scheduled slot deliveries, live GPS tracking, empty-jar ledger & pickups, real-time order chat, and AI support).

TARGET PLATFORM & ARTBOARD SPECS:
- Mobile iOS & Android (Portrait, 390×844 px frames with safe-area top 47px / bottom 34px).
- Clean, modern, airy white-canvas aesthetic (#FFFFFF) paired with a crisp cyan/aqua brand palette and soft rounded surfaces.

1. DESIGN SYSTEM & TOKENS (Create Figma Variables & Styles):
- Brand Aqua Scale:
  - aqua-50: #ECFEFF (soft surface, info banner, badge wells)
  - aqua-100: #CFFAFE (tint pills, icon containers, ASAP pill bg)
  - aqua-200: #A5F3FC (subtle cyan borders)
  - aqua-300: #67E8F9 (disabled button state)
  - aqua-400: #22D3EE (focused input border)
  - aqua-500: #06B6D4 (PRIMARY brand accent — Buyer/Seller CTAs, active tabs, center FAB, sent chat bubbles, progress timeline)
  - aqua-600: #0891B2 (Auth primary CTA, link text, price callouts)
  - aqua-700: #0E7490 (Diagonal gradient end stop, deep text)
  - Diagonal Brand Gradient: Linear 135° from #06B6D4 to #0E7490
- Auth Hero & Deep Ink:
  - NAVY: #0F3D4A (auth headings)
  - SKY: #E0F7FA (icon circles, location banner)
  - SKY_DEEP: #C4ECF2 (unselected role border)
  - BORDER: #B2EBF2 (dividers, auth borders)
- Neutrals:
  - Background: #FFFFFF
  - Subtle Surface: #F9FAFB / #F3F4F6 / #F8FAFC
  - Card Border: 1px solid #F3F4F6
  - Text Primary: #111827 | Text Secondary: #4B5563 / #6B7280 | Text Muted: #9CA3AF
- Semantic Statuses:
  - Delivered / Online / Success: #10B981 / #16A34A on #DCFCE7 / #ECFDF5 / #F0FDF4
  - On the Way / Warning / Low Stock / Stars: #F59E0B / #D97706 on #FEF3C7 / #FFFBEB
  - Cancelled / Out of Stock / Unread / Destructive: #EF4444 / #DC2626 on #FEE2E2 / #FEF2F2
  - Scheduled / AI Assistant / 24x7 Support: #7C3AED / #8B5CF6 on #EDE9FE / #F5F3FF
- Radii & Spacing:
  - Screen horizontal padding: 20px.
  - Standard cards & inputs: 16px radius (rounded-2xl).
  - Hero banners, status cards, map cards, bottom modals: 24px radius (rounded-3xl).
  - Auth overlapping sheet: 28px top-left/top-right radius (-24px overlap over gradient hero).
  - Pills, avatars, floating action circles: 999px (full circle) or 12–16px squircle for list avatars.
- Typography: Clean sans-serif (Inter / SF Pro / Roboto): 28–36px Extrabold Display/Hero, 20–24px Bold Screen Header, 16px Bold Section Title, 14px Semibold Card Title, 12px Regular Meta, 10–11px Semibold Badges/Tabs.

2. REUSABLE COMPONENT LIBRARY (Create Figma Variants):
- ScreenHeader: 40×40 gray-100 circular back button, optional 36×36 Avatar, Title + Subtitle, optional 40×40 right circular icon button, 1px bottom divider.
- Input Field: Label + optional red *, 16px rounded white box, 1px #CFFAFE border (#EF4444 error state), left Ionicon, placeholder, optional password eye toggle.
- Primary & Outline Buttons: 16px radius, 16px vertical padding, full-width, loading & disabled (50% opacity) variants.
- Status Pills: "Waiting for seller" (gray), "Accepted" (aqua-100/aqua-600), "On the way" (amber-100/amber-700), "Delivered" (green-100/green-600), "Cancelled"/"Declined" (red-100/red-600).
- DeliveryBadge: Compact pill — "ASAP" (flash icon, #06B6D4 on #CFFAFE) or "Scheduled · Today 4–6 PM" (calendar icon, #7C3AED on #EDE9FE).
- StockBadge: "Out of stock" (red), "Only N left" / "Low · N left" (amber), "Selling fast · N left" (orange), "In stock" / "N in stock" (emerald).
- BuyerTabBar: White bar with upward shadow, 5 columns: Home, Orders, elevated Center 56×56 circular #06B6D4 FAB (4px white border, -26px lift, Aqua drop shadow, water drop icon, label "Order Now"), Support, Profile.
- SellerTabBar: Same 5-column layout (Home, Orders with red/amber badge, Center 56×56 FAB showing "1/3" or "2/3" step progress or bicycle icon + amber multi-order count badge labeled "Deliveries", Earnings, Profile) PLUS a docked #06B6D4 "Active Order Strip" floating directly above the tab bar showing step circle ("2/3"), "Customer · #CODE", "₹total", jar count, 3-dot progress bar, and chevron.
- LiveTrackingMap Card: 200px height rounded-3xl aqua-50 card with green live pulse dot, bold distance ("1.2 km away"), ETA ("Approx 4 min away"), freshness ("Updated 5s ago"), plus "Waiting for live location…" empty state.
- ChatThread Bubbles: Sent (right-aligned, #06B6D4, white text, 10px timestamp) and Received (left-aligned, #F3F4F6, #111827 text), plus terminal locked footer and active multiline composer + circular send button.

3. COMPLETE SCREEN FLOWS TO DESIGN (Design all 38 screens + key modals & empty/error states):

A. AUTHENTICATION & ONBOARDING (6 screens):
1. Welcome Screen: Top 38% diagonal aqua gradient hero (32px bottom corners) with 6 translucent floating white bubbles, 112×112 rounded-28 app logo, "Paani Wala" + "Fresh water, delivered fast". Body: "Pure Water, Delivered to Your Door" ("Delivered" in #0891B2), water-drop divider, 20L jar description, primary CTA "Create an Account" (with leading user-add icon & trailing chevron), outline CTA "I already have an account", Terms & Privacy trust line.
2. Sign In Screen: 240px diagonal gradient hero + floating white circular back button + 72×72 logo + "Welcome back". Overlapping white sheet (-24px, 28px top radius) with "Sign In", Email & Password inputs, "Forgot Password?", "Sign In" CTA, "or" divider, "Don't have an account? Create an Account".
3. Create Account Screen: 180px gradient hero + translucent water tile + back button. Overlapping white sheet with Role Picker ("I am registering as": 2 side-by-side cards for "Buyer" & "Seller" with top-right radio checkmark, icon tile, title, subtitle). Inputs: Full Name, Phone Number, Email, Password, Confirm Password. Conditional Seller-only green block (#F0FDF4 bg, #BBF7D0 border): Business Name (optional) & Business Address (required). Location Capture Card (tinted header strip + bottom full-width "Use my current location" button; captured green state vs uncaptured sky state). "Create Account" CTA with right arrow circle badge.
4. Verify OTP Screen: 88×88 #E0F7FA circle with keypad icon, "Enter verification code", email, 10-min hint, large 6-digit OTP input ("••••••", 28px bold, letter-spacing 10), "Verify & continue", "Resend code", "Back to login".
5. Verify Email Screen: Mail icon circle, "Check your email", 24h link expiry hint, optional dev-link button, "Resend email", "Back to login".
6. Forgot Password Screen: Two states — Email input ("Send reset link") and Sent confirmation ("Check your email").

B. BUYER EXPERIENCE (14 screens + modals):
1. Buyer Home: Top bar ("Deliver to" address selector + notification bell with red dot + 40×40 avatar). 2:1 rounded-24 hero banner. 4 circular 56×56 quick actions (Water Jars, Jar Returns, Order Again, Schedule). Recent Orders list (up to 3 cards with water icon, jar count + ₹total, date, status pill; plus empty-box state). 2×2 Trust Strip card (100% Pure, Fast Delivery, Cash on Delivery, 24×7 Support).
2. Nearby Sellers: Search input, "Use/Update my location" full-width button, segmented toggle ("Nearest" | "Top rated"). Seller cards (60% opacity when Offline): 56×56 avatar, business name, distance pill, star rating + reviews + deliveries + amber "Top rated" badge, radius, Online/Offline dot, "Order →" / "Closed".
3. Seller Storefront: Diagonal aqua gradient hero card (64×64 avatar, rating, deliveries, open/scheduled/offline status, radius/Verified/COD pills). Conditional alert banners (scheduling-only, slot cap reached, offline, pending empty jars reminder). Available Items cards (water icon, title, desc, ₹price, StockBadge, "ADD" button or "[- qty +]" stepper). About card + floating bottom Checkout/Schedule bar ("N items · ₹total").
4. Checkout: Pending empty-jar banner (if >0). Saved Delivery Address selector cards (type icon, Default pill, checkmark) + "+ Add new" slide-up modal. Delivery Time segmented toggle ("ASAP" | "Schedule") with horizontal day picker pills + wrapped time slot chips ("· N left" / "· Full") + selected slot banner. Order Summary card (qty× items, jar count, subtotal, Free delivery, timing, post-order capacity, total). Cash on Delivery payment card. Sticky bottom "Pay ₹total · Place Order ›" bar + empty-jar confirmation dialog.
5. My Orders: Segmented tabs ("Active" | "Past Orders"), amber "Empty jars to return" summary card, order cards with Chat button (red unread badge) for Active and Reorder button ("Deliver now" / "Schedule" alert) for Past.
6. Order Detail & Tracking: Color-coded status hero + DeliveryBadge, LiveTrackingMap panel (when out_for_delivery), Seller info card with Chat & Call buttons, 4-step vertical Status Timeline with timestamps, Delivery Address card, Order Details card (with empty jars returned), Cancel Order (pending) / Reorder (terminal), and Your Review section + bottom-sheet 5-star & comment Rating Modal.
7. Order Chat: Real-time ChatThread with counterparty avatar header & terminal lock banner.
8. Empty Jar Returns: Total jars hero card (aqua-50), per-seller balance cards with "Request pickup" CTA or active status ("Pickup requested" / "Accepted" + Cancel), "How it works" card.
9. Saved Addresses: Type-coded cards (Home/Hostel/Office/Other), Set as Default, Delete, dashed "Add New Address" button + slide-up modal.
10. Buyer Notifications: Timeline activity feed with semantic icon circles.
11. Help & Support: Call us (green), Email us (aqua), Chat with AI assistant (violet), expandable FAQ accordion.
12. AI Support Chat: "Paani Wala Assistant" with sparkle badges, 4 quick-reply chips, typing indicator, human support button, multiline composer.
13. Buyer Profile: 96×96 avatar, name, email, phone, "🛒 Buyer" pill, 2-column stats (Addresses, Location), 4 menu items, "Sign Out" + "Sign out from all devices".
14. Buyer Edit Profile: Avatar upload/remove, Full Name, read-only Email & Phone, Save button.

C. SELLER EXPERIENCE (18 screens + modals):
1. Seller Dashboard: Top bar (live status radio dot + Online/Offline subtitle + business name selector, bell with red dot, avatar). Tappable 2:1 Seller Hero Banner (toggles Online/Offline). Contextual alert banners (No items listed yet, Jar pickups requested, Out/Low stock alerts). 4 circular quick actions (Inventory, Service Area, Earnings, Go Online/Offline). 4-column Today's Stats card (Deliveries, Pending, Today ₹, Week ₹). Incoming & Active order cards (inline Decline/Accept or Open delivery). This Week Earnings diagonal gradient card. 2×2 Trust Strip card.
2. Seller Orders: 3-way segmented tabs ("New", "Active", "Past"), order cards with buyer avatar, #CODE, items, ₹total, address, DeliveryBadge, Chat (unread badge), Decline/Accept or Open.
3. Seller Order Detail: Buyer card (with "Holds N empty jars" warning, Chat & Call buttons, DeliveryBadge), amber Delivery Address card + "Open in Maps", Order Items & "Customer pays (your earnings)", orange COD reminder, sticky Decline / Accept Order or Open Delivery Flow.
4. Guided Delivery Flow: LiveTrackingMap (live GPS streaming notice) + "Open in Maps", Buyer card + empty-jar debt + Chat/Call, DeliveryBadge, 3-step Progress Timeline ("Order accepted" → "On the way" → "Delivered"), Items & "You'll earn" + COD collection banner, sticky "Start Delivery" / "Mark Delivered" CTA, plus centered "Empty jars collected" stepper modal (capped at outstanding jars).
5. Earnings: Segmented range ("Today" | "This Week" | "This Month"), solid #06B6D4 Earnings hero card, Breakdown card, "Payout history" link card, Recent Deliveries list.
6. Payout History: Lifetime collected hero card (Indian ₹ grouping) + monthly settlement rows.
7. Monthly Statement: Header with PDF download icon, monthly total card, "Download PDF statement" outline button, delivered order rows.
8. Inventory & Pricing: Info banner, restock alert banner, empty state with "Use standard jars (20L · 10L · 5L)" seed option, product cards (active Switch, size chip, StockBadge, inline [- count +] stock stepper, Price, Edit, Delete), dashed "Add New Item" + slide-up Add/Edit modal (Size L, Name, Desc, Price ₹, Track stock toggle + stock + alert threshold).
9. Delivery Hours (Availability): Master "Scheduled Delivery" toggle, live Summary card, Working Hours modal time pickers (Opens/Closes), Sun–Sat Days Off pills, Default (2h unlimited) vs Custom (60m/90m/120m/180m length + Unlimited/5/10/20 cap + stepper), validation alerts, live 2-day "Buyers will see" slot preview, sticky "Save Settings".
10. Service Area: 🗺️ radius overview card, "Accepting Orders" online toggle, GPS Pickup Location capture card, Business Address input, Delivery Radius chips (1, 2, 3, 5, 7 km), "Save Settings".
11. Jar Pickups: Buyer empty-jar pickup requests (New/Accepted pills, address, note, Decline/Accept or Record collection → centered "Empty jars collected" stepper modal).
12. Customer Reviews: Amber rating summary card (avg score, stars, count, 5-to-1 distribution bars) + customer review cards.
13. Seller Profile: 96×96 avatar, name, email, business name, "🚚 Seller" pill, 3-column stats (Deliveries, Rating, This month ₹), 8 menu rows, Sign Out + Sign out from all devices.
14. Seller Edit Profile: Avatar upload/remove, Full Name, Business Name, read-only Phone, Save button.
15. Seller Order Chat, Notifications, Support, AI Support Chat: Role-tailored versions of the buyer equivalents.

4. PROTOTYPE INTERACTIONS TO WIRE:
- Auth Flow: Welcome → Create Account → Verify OTP → Buyer/Seller Home; Welcome → Sign In → Role Home (or Forgot Password).
- Buyer Ordering Flow: Buyer Home → Nearby Sellers → Seller Storefront (add items) → Checkout (pick address + ASAP/Scheduled slot) → Order Detail (live tracking + chat + cancel/reorder + 5-star review modal).
- Buyer Jar Flow: Buyer Home (Jar Returns) / Profile → Empty Jar Returns → Request Pickup / Cancel Pickup.
- Seller Fulfillment Flow: Seller Home / SellerTabBar Active Strip / Orders → Order Detail (Accept) → Guided Delivery Flow (Start Delivery → Mark Delivered → Empty Jars Modal → Home).
- Seller Operations Flow: Seller Home / Profile → Inventory (Add/Edit/Quick-Restock), Delivery Hours (Toggle Scheduling + Preview Slots), Service Area (Toggle Online + Radius), Jar Pickups (Accept + Record Collection), Earnings → Payout History → Monthly Statement (PDF Export).
```
