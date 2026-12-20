# Dhamtari Roadways — book your overnight coach in 3D

A one-page 3D bus-ticket booking site, recreated from the build notes in
[alagappan567/bus-3d-ticket-booking-website-showcase](https://github.com/alagappan567/bus-3d-ticket-booking-website-showcase)
(that repo ships prompts, pseudocode, notes and screenshots — no source code).

**Live:** https://princeg0210.github.io/bus-3d-ticket-booking/

## What it does

- The DRD logo drives in on white and flies into the navbar while the scene warms up behind it.
- Five coaches stand on a race track at sunset. Drag, scroll, swipe or use the arrows to change coach; the name rises in big letters behind it and the whole UI takes the coach's colours.
- Pick a route between Indian cities and one of the next seven nights. The same trip always shows the same booked seats (seeded random).
- **Step inside:** the camera walks to the door, up the steps and into the aisle. Drag to look around, use the slider or the wheel to walk.
- **Top view:** one clipping plane cuts the roof off down to the chosen deck; every place becomes a tile — green free, red booked, amber yours.
- Click a seat and the camera slips into it. A paper boarding pass slides in.
- Review & pay: boarding and dropping points, passengers, contact, add-ons, UPI / card / net banking, fare summary with 5% GST.
- Pay: three steps tick off, the coach drives away, and the e-ticket arrives with a PNR, a QR code, a barcode, print and a calendar file.

Everything is made up and lives in the browser. No backend, no payment provider, nothing is sent.

## Stack

Vite + React 19, three.js, GSAP for the small UI animations, plain CSS, `qrcode` for the ticket QR.
The 3D coach, cabins, seats, letters, sky and track are built procedurally in `src/world.js`
(the reference project used a licensed Sketchfab coach model and an HDR sky photo; this one
draws both from geometry, canvas textures and a sky shader).

## Run it

```bash
npm install
npm run dev      # http://localhost:5173/bus-3d-ticket-booking/
npm run build    # static build in dist/
```

Deep links for checking a stage: `?stage=top`, `?stage=cabin`, `?stage=seat&seat=U12`,
`?stage=checkout`, `?stage=ticket`, plus `&coach=orion|eclipse|...`.

## Files

- `src/data.js` — fleet, routes, fares, seat maps, seeded booked seats, dates
- `src/world.js` — the three.js world: coach, cabins, seats, letters, track, camera stages
- `src/App.jsx` — every screen: loader, navbar, route picker, showroom card, cabin UI, seat tray, boarding pass, checkout, ticket
- `src/styles.css` — the design system (glass, paper, per-coach themes)

Demo only. Not affiliated with any real bus operator.
