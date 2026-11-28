---

## AI Usage & Transcript

AI was used as a development and debugging assistant while building and deploying this project. Core architecture, database schema design, server-side RBAC rules, and end-to-end testing were owned and verified manually.

**Key areas where AI assisted:**
* Refining regex patterns for digital PDF line-item extraction (`backend/utils/pdfParser.js`) and adding validation for manual form overrides (`CreatePO.jsx`, `validatePO.js`).
* Adapting the Express backend for Vercel serverless deployment with cached MongoDB Atlas connections.
* Debugging production deployment issues, including SPA sub-route 404s (`vercel.json`), Vite build-time `VITE_API_URL` configuration, and CORS alignment.

* **Unedited AI Transcript:** https://share.gemini.google/II3CiynAXVcn