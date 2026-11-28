# 23JE0522_mCaffeine_FDE
Mcaffeine_task





# PEP Brands (mCaffeine) — Purchase Order Management Portal

A full-stack Purchase Order (PO) lifecycle management system featuring server-side Role-Based Access Control (RBAC), PDF data extraction and line-item validation, cloud object storage, and comprehensive audit logging.

## Live Deployment

| Service | URL |
|---|---|
| **Frontend (Production)** | https://mcaffeine-po-portal.vercel.app |
| **Backend API** | https://23-je-0522-m-caffeine-fde.vercel.app |
| **Health Check** | https://23-je-0522-m-caffeine-fde.vercel.app/health |

> **Note:** Both services are deployed on Vercel's serverless infrastructure. The first request after a period of inactivity may take approximately 2–5 seconds due to a cold start. Subsequent requests should respond normally.

---

## Test Accounts

The following test users are seeded using `backend/seed.js`. Passwords are hashed using `bcrypt` before being stored in MongoDB.

| Username | Password | Role(s) | Purpose |
|---|---|---|---|
| `creator1` | `<replace-with-seed-password>` | Creator | Creates, edits, and submits purchase orders |
| `creator2` | `<replace-with-seed-password>` | Creator | Tests own-data isolation and access restrictions |
| `approver1` | `<replace-with-seed-password>` | Approver | Approves or rejects submitted purchase orders |
| `lead1` | `<replace-with-seed-password>` | Creator + Approver | Tests prevention of self-approval |

---

## End-to-End Request Journey

### 1. Authentication & Authorization Flow

1. **Client (React + Vite):** The user submits their credentials through the `/login` page. The frontend sends a `POST` request to `${VITE_API_URL}/api/auth/login`.

2. **API Gateway (Express on Vercel):** The CORS middleware validates the request origin against the configured `FRONTEND_URL`. The serverless entry point establishes or reuses a cached MongoDB Atlas connection through `connectDB()`.

3. **Authentication Controller:** The backend retrieves the user from the MongoDB `User` collection, verifies the submitted password against the stored `bcrypt` hash, and generates a signed JWT containing the user's `userId` and `roles`.

4. **Protected API Requests:** Subsequent requests include the JWT in the Authorization header:

   `Authorization: Bearer <token>`

5. **Middleware Authorization:** `backend/middleware/auth.js` verifies the JWT, attaches the authenticated user to `req.user`, and enforces server-side RBAC and ownership restrictions before protected controllers execute.

### 2. PO Creation, PDF Extraction & Cloud Storage Flow

1. **PDF Upload & Parsing (Part 1 — L1 & L2):** A Creator uploads a digital Purchase Order PDF through `CreatePO.jsx`. The backend utility `backend/utils/pdfParser.js` extracts header metadata, including PO number, date, vendor, and document total. It also extracts line-item details such as SKU, description, quantity, unit price, and amount using `itemRegex`.

2. **Data Validation (`validatePO.js`):** The backend compares the calculated sum of all line items against the printed document total. A tolerance of ₹1 is allowed. Any discrepancy is flagged using `totals_match: false`, allowing the Creator to inspect and correct the extracted values before saving.

3. **Cloud Object Storage (Supabase Storage):** The original PDF binary is uploaded to a Supabase Storage bucket. The upload returns a persistent storage reference or URL associated with the purchase order.

4. **Database Persistence (MongoDB Atlas):** The validated PO record is saved in the `PurchaseOrder` collection. The system enforces unique PO numbers, ISO-formatted dates, and monetary precision without floating-point inaccuracies. An immutable audit entry is also created in the `ActionHistory` collection.

5. **Response & Frontend Update:** The backend returns structured JSON containing the created PO and storage metadata. The frontend updates the dashboard and makes the purchase order accessible through the detail view in `PODetail.jsx`.

### 3. Approval & Resubmission Flow

The application implements a controlled purchase order lifecycle:

```text
DRAFT
  |
  | Submit (Creator)
  v
SUBMITTED
  |
  | Approve (Non-Creator Approver)
  v
APPROVED (Final)


SUBMITTED
  |
  | Reject + Reason (Non-Creator Approver)
  v
REJECTED
  |
  | Edit & Resubmit (Original Creator)
  v
SUBMITTED
```

**Server-Side Workflow Enforcement:**

- **Edit Restrictions:** `SUBMITTED` and `APPROVED` purchase orders are locked against modifications at the API level.
- **Self-Approval Prevention:** Users cannot approve or reject their own purchase orders, even if they hold both Creator and Approver roles.
- **Mandatory Rejection Reason:** An approver must provide a non-empty reason when rejecting a purchase order.
- **Resubmission:** A Creator can edit and resubmit a rejected PO while retaining the same purchase order record.
- **Audit Logging:** Every significant action and status transition is recorded in the `ActionHistory` collection, providing a traceable history of PO operations.

---

## Tech Stack

| Layer | Technologies |
|---|---|
| **Frontend** | React.js, Vite, React Router |
| **Backend** | Node.js, Express.js |
| **Authentication** | JWT, bcrypt |
| **Database** | MongoDB Atlas, Mongoose |
| **File Storage** | Supabase Storage |
| **PDF Processing** | PDF Parsing, Regex-based Line Item Extraction |
| **Deployment** | Vercel (Separate Frontend and Backend Projects) |

---

## Project Structure

```text
├── backend/
│   ├── middleware/
│   │   └── auth.js              # JWT verification & server-side RBAC
│   ├── models/
│   │   ├── User.js              # User schema
│   │   ├── PurchaseOrder.js     # Purchase order schema
│   │   └── ActionHistory.js     # Audit history schema
│   ├── routes/
│   │   └──                      # Authentication & PO API routes
│   ├── utils/
│   │   ├── pdfParser.js         # PDF metadata and line-item extraction
│   │   └── validatePO.js        # PO validation and total verification
│   ├── seed.js                  # Seeds demo users and roles
│   ├── server.js                # Express app (local + Vercel serverless)
│   └── .env.example             # Backend environment variables
│
├── frontend/
│   ├── src/
│   │   ├── CreatePO.jsx         # PO creation and PDF upload
│   │   ├── PODetail.jsx         # PO details and workflow view
│   │   └──                      # Other React components and pages
│   ├── vercel.json              # SPA rewrite configuration
│   └── .env.example             # Frontend environment variables
│
└── README.md
```

---

## Local Setup & Installation

### Prerequisites

Make sure you have the following installed:

- Node.js (LTS version recommended)
- npm
- MongoDB Atlas account
- Supabase account with a configured Storage bucket

### 1. Clone the Repository

```bash
git clone https://github.com/muktalokade/23JE0522_mCaffeine_FDE.git

cd 23JE0522_mCaffeine_FDE
```

### 2. Backend Setup

Navigate to the backend directory:

```bash
cd backend
npm install
```

Create your environment file:

```bash
cp .env.example .env
```

Configure the following environment variables in `backend/.env`:

```env
MONGODB_URI=your_mongodb_connection_string
JWT_SECRET=your_jwt_secret
SUPABASE_URL=your_supabase_project_url
SUPABASE_KEY=your_supabase_service_key
FRONTEND_URL=http://localhost:5173
```

Seed the demo users and start the backend:

```bash
node seed.js
npm run dev
```

### 3. Frontend Setup

Open another terminal and navigate to the frontend directory:

```bash
cd frontend
npm install
```

Create the frontend environment file:

```bash
cp .env.example .env
```

Configure the backend API URL:

```env
VITE_API_URL=http://localhost:5001
```

Replace `5001` with the actual backend port if your configuration uses a different port.

Start the frontend development server:

```bash
npm run dev
```

The frontend should now be accessible at the local URL displayed by Vite, usually:

`http://localhost:5173`

---

## Health Check & Security

### Health Check Endpoint

The backend exposes a health-check endpoint:

```http
GET /health
```

It verifies the Express application and MongoDB Atlas connectivity.

- **200 OK:** Application and database are healthy.
- **503 Service Unavailable:** Database connectivity or health verification has failed.

Live health-check URL:

https://23-je-0522-m-caffeine-fde.vercel.app/health

### Security Measures

- **Password Security:** User passwords are hashed using `bcrypt` before database storage.
- **JWT Authentication:** Protected API endpoints require valid signed JWTs.
- **Server-Side RBAC:** Role permissions are enforced by backend middleware rather than relying on frontend restrictions.
- **Ownership Isolation:** Creators can access only their own purchase orders.
- **Self-Approval Prevention:** The backend prevents users from approving or rejecting their own POs.
- **Environment-Based Secrets:** Sensitive credentials are managed through environment variables.
- **Audit Trail:** PO actions and workflow transitions are recorded in `ActionHistory`.
- **CORS Protection:** Cross-origin requests are restricted to configured frontend origins.

> **Important:** Never commit `.env` files, database credentials, JWT secrets, or Supabase service-role keys. Only `.env.example` templates should be committed to the repository.

---

## Deployment

The project is deployed on Vercel using two separate projects from a single monorepo:

- **Frontend:** React + Vite application deployed as a Vercel project.
- **Backend:** Express API deployed using Vercel's serverless infrastructure.

The frontend uses `frontend/vercel.json` to configure SPA rewrites, ensuring client-side React Router routes work correctly after deployment.

Production environment variables are configured through the respective Vercel project settings.

---

## Key Features

- Full Purchase Order lifecycle management.
- JWT-based authentication and server-side Role-Based Access Control.
- Role-specific Creator and Approver workflows.
- PDF metadata and line-item extraction.
- Automated line-item total validation with discrepancy detection.
- Cloud-based PDF storage using Supabase Storage.
- MongoDB Atlas persistence with Mongoose.
- Approval, rejection, and resubmission workflows.
- Prevention of unauthorized access and self-approval.
- Comprehensive audit logging of PO actions.
- Production deployment with backend health monitoring.

---

**Built for PEP Brands (mCaffeine) — Purchase Order Management System.**
