# Vehicle Management System

DCM Shree Ram ke liye truck entry se gate entry tak ka process. Data Supabase me hai, sab users alag phone ya computer se same live data par kaam karte hain.

## Chalana

GitHub Pages par chalta hai. Local me: VS Code me folder kholo, **Live Server** extension se `index.html` kholo.

## Pehli baar setup (Admin login se)

Database bilkul khali shuru hota hai. Koi sample data nahi, koi "load list" button nahi. Sab Admin haath se dalta hai:

1. **Setup** (4 tab): pehle **Parking** (sirf naam), fir **Units** (naam aur uski parking), fir **Gates** (naam aur uska unit). Ek unit ek hi parking ka hota hai; ek parking me kai units ho sakte hain. Unit ki parking baad me Units ki table se badal sakte ho. **Rules** me batao ki Guard, GPS aur Safety ke liye photo zaroori hai ya nahi.
2. **Products:** ek ek karke add karo, har product ke saath gate aur type (Outward / Inward).
3. **Customers:** sirf naam. List me naam na ho to Guard entry ke time naya add kar sakta hai. Guard Outward truck ki entry me customer chunta hai. Setup > Rules me "Guard must select a customer for outward trucks" chalu karo to customer zaroori ho jata hai.
4. **Users:** naam, User ID, role, temporary password. Guard, GPS, Safety ko parking do. Call to Gate ko gate do. Har naya user pehli baar me apna password badlega.

## Truck ka flow

Guard entry karta hai (Type, Unit, Product, Customer (sirf Outward), Truck, Photo, Review). Unit me sirf guard ki apni parking ke units aate hain. Fir GPS (sirf Outward), Safety (zaroorat ho to QAD), Sales (sirf Outward) kisi bhi order me kaam karte hain. Sab OK hone par truck gate ko dikhta hai. High / Urgent truck par gate me popup aur tone. Gate "Call to gate" karta hai, guard ko dikhta hai, fir gate entry se record band.

**Priority rules (Marketing):** customer + product ke liye High ya Urgent set karo. Nayi entry par priority apne aap lagti hai; kai products ho to sabse badi. Rule nahi to Normal. Rule sirf nayi entry par lagta hai, aur Sales aur Marketing truck ki priority baad me bhi badal sakte hain.

- Har badlav database function se hota hai. Browser truck table seedha nahi badal sakta.
- Dusre user ka badlav bina refresh dikhta hai (Supabase Realtime). Internet wapas aane par aur app dobara kholne par data dobara load hota hai.
- Khule trucks aur aaj ke completed trucks load hote hain. Purane completed trucks "Load older completed trucks" ya search se.
- Photo pehle chhoti hoti hai, fir private bucket `truck-photos` me jaati hai. Truck details me 5 minute wale link se khulti hai. PDF maximum 5 MB.

## Files

| File | Kya hai |
|---|---|
| `index.html` | Page |
| `css/style.css` | Design aur mobile layout |
| `js/supabase-config.js` | Project URL aur publishable key (secret key kabhi nahi) |
| `js/config.js` | Roles, priority, User ID ka rule |
| `js/store.js` | Supabase se data, photo upload, live update |
| `js/app.js` | Saari screens aur kaam |
| `supabase/migrations/` | Database (tables, security rules, truck functions) |
| `supabase/functions/` | User banana / reset aur password change (server par) |
| `tests/` | Nakli Supabase ke saath local test: `node tests/run.mjs` (flow, setup, customers aur layout ek saath chalte hain; Node 22 aur Google Chrome chahiye) |

## Live 3D dashboard (`yard.html`)

Client ke liye live dashboard. Sirf data dikhata hai; kaam (entry, GPS, Safety ...) main app `index.html` me hi hota hai.

- **Login:** wahi User ID aur password. Admin, Sales aur Marketing ko sab trucks dikhte hain, baaki roles ko sirf apne. Koi naya SQL nahi.
- **Jagah:** truck ka status uski jagah tay karta hai (Checks, QAD, On hold, Ready, Gate, Unit). Rule: `zoneOf()` in `js/yard-data.js`.
- **Kaam:** jo check pending hai wahi 3D me "chal raha hai" dikhta hai (database me "started" status nahi hai). Rule: `workOf()` in `js/yard-data.js`.
- Parking, units aur gates Setup se apne aap bante hain. Pages: Yard, Trucks, Gates, Teams, Reports (CSV export).
- **Needs attention:** on hold, High/Urgent ready par call nahi hua, ya 90 minute se zyada. Rule: `alerts()` in `js/yard.js`.
- Files: `yard.html`, `css/yard.css`, `js/yard.js` (screen), `js/yard-scene.js` (3D), `js/yard-data.js` (data), `vendor/three/` (three.js 0.180, MIT).
