GatherLink Ghana Digital Menu — V4 Table QR Ordering

Changes:
- Removed Delivery/Pickup selector and delivery address from checkout.
- Added table number field.
- Table number is auto-detected from menu URL parameter ?table=NUMBER; manual editing remains available.
- WhatsApp order includes customer name and table number.
- Added table-qr.html to generate and print table QR cards for a deployed URL.

Test locally: open index.html, add items, checkout, enter name/table, and send to WhatsApp.
QR generator: open table-qr.html, enter deployed menu URL and number of tables, Generate, then Print.
QR image generation uses QR Server online API.
