# Clothing Business Management System (MERN)

Production-ready wholesale & retail clothing trading ledger for tracking supplier cloth purchases, goods supplied to shopkeepers, payments, debts, advance credits, and customer khatas.

## Project Structure
- `client/` — React + Vite + Tailwind CSS frontend (Vercel / Render Static Site ready)
- `server/` — Node.js + Express + Mongoose MVC REST API (Render ready)
- `render.yaml` — Render Blueprint configuration

## Render Deployment (Backend)
1. Push this repository to GitHub.
2. On [Render](https://render.com), create a **New Web Service** (or use **Blueprint** with `render.yaml`):
   - **Root Directory:** `server`
   - **Build Command:** `npm install`
   - **Start Command:** `npm start`
   - **Health Check Path:** `/api/health`
3. Configure Environment Variables on Render:
   - `NODE_ENV=production`
   - `MONGODB_URI=<your MongoDB Atlas connection string>`
   - `JWT_SECRET=<strong 32+ character secret>`
   - `JWT_EXPIRES_IN=7d`
   - `CLIENT_URL=<your frontend URL, e.g. https://your-app.vercel.app>` (comma-separated for multiple origins)

## Frontend Deployment (Vercel or Render Static Site)
- **Root Directory:** `client`
- **Build Command:** `npm run build`
- **Output Directory:** `dist`
- **Environment Variable:** `VITE_API_URL=https://<your-render-service>.onrender.com/api`
- SPA routing is pre-configured via `client/vercel.json` (Vercel) and `render.yaml` (Render).
