# Vehicle Management System (test version)

Truck entry se gate entry tak ka process. Data bilkul blank shuru hota hai, sab kuch Admin add karta hai.

## Chalana

VS Code me folder kholo, **Live Server** extension install karo, `index.html` pe right click karke **Open with Live Server**.

## Pehli baar setup (Admin login se)

1. **Setup:** Parking, Units, Gates add karo.
2. **Products:** ek ek karke add karo, ya **Load client list** dabao (56 products, unit aur gate ke saath).
3. **Users:** Guard, GPS, Safety ko parking do. Call to Gate ko gate do.
4. Naye tab me doosre user se login karke test karo.

## Files

| File | Kya hai |
|---|---|
| `index.html` | Page |
| `css/style.css` | Design aur mobile layout |
| `js/config.js` | Roles, priority, client ki product list |
| `js/store.js` | Data save aur load. Database jodna ho to sirf ye file badlegi |
| `js/app.js` | Saari screens aur kaam |

## Abhi ki limit

- Data sirf usi browser me save hota hai. Ek browser ke alag tab aapas me live chalte hain, alag phone ya computer nahi.
- Login me password nahi hai. Asli data mat dalna. Supabase jodne ka plan `CLAUDE.md` me hai.
- Photo chhoti karke browser me save hoti hai, jagah kam hai. Bhar jaye to Setup me **Clear trucks only**.
