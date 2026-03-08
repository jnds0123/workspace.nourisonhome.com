# React + Vite

This template provides a minimal setup to get React working in Vite with HMR and some ESLint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Babel](https://babeljs.io/) (or [oxc](https://oxc.rs) when used in [rolldown-vite](https://vite.dev/guide/rolldown)) for Fast Refresh
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/) for Fast Refresh

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the ESLint configuration

If you are developing a production application, we recommend using TypeScript with type-aware lint rules enabled. Check out the [TS template](https://github.com/vitejs/vite/tree/main/packages/create-vite/template-react-ts) for information on how to integrate TypeScript and [`typescript-eslint`](https://typescript-eslint.io) in your project.



## Frontend
React 19 + Vite 7  
Tailwind CSS 4  
SIP.js 0.21.2 (WebRTC softphone)  
MSAL + Google OAuth + Yahoo OAuth (SSO)  
PWA (vite-plugin-pwa + Workbox)  
Capacitor 8 (iOS/Android ready)  

## VoIP/Telecom
Kamailio 5.8 — SIP proxy (port 5060 UDP/TCP, port 8088 WebSocket)  
FreeSWITCH 1.10 — media server / PBX engine  
FusionPBX — PBX web admin & Lua XML handler scripts  

## Backend/API
PHP (user_api.php on Apache behind nginx)  
PostgreSQL (FusionPBX native tables)  
Node.js 22 (Vite dev server)  

## Infrastructure
Azure VM (Ubuntu Linux)  
nginx (reverse proxy — SSL termination, WSS proxy, Vite proxy)  
Let's Encrypt SSL  

## Dev Tools
docx 9.6.0 (Word doc generation)  
geoip-lite (IP geolocation)  
Swift 6.1 (available, not yet used)  
