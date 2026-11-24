# Akwaaba Kitchen Digital Menu — V2 Branding Configuration

This is a separate GatherLink Ghana demonstration project. V2 adds an editable configuration file for restaurant branding. The approved V1 menu design and menu items remain unchanged.

## Edit restaurant branding

1. Open the `assets` folder.
2. Open `config.js` in Notepad or VS Code.
3. Change the values in `window.RESTAURANT_CONFIG`.
4. Save the file and refresh `index.html` in your browser.

Editable fields:
- `restaurantName`: restaurant name shown in header/footer and browser tab
- `initials`: two-letter brand mark
- `tagline`: short tagline under the name
- `whatsapp`: international phone digits, without `+`, spaces or punctuation
- `colors`: CSS theme colours

## Important

V2 is configuration-based customisation, not an admin dashboard. Menu items, descriptions, images and prices are still edited in `index.html` manually. All menu details and prices are sample demonstration content.

## Test

Open `index.html`, confirm the menu works, then make a temporary change in `assets/config.js` (for example, restaurantName) and refresh to verify branding updates.
