# Architecture Review: IAOS Warehouse & Movement Module

Here is a comprehensive breakdown of the architectural decisions, structural migrations, and feature implementations we have completed to make this module **production-ready**.

## 1. High-Level Architecture Flow

The system follows a modern decoupled architecture, where the React frontend communicates with the Python FastAPI backend via RESTful endpoints, secured by JWT Authentication.

```mermaid
graph TD
    subgraph Frontend [Frontend Client]
        UI[React UI Components]
        Context[Currency Context State]
        Forms[React-Hook-Form + Zod]
        API_Client[API Client lib/api.ts]
    end

    subgraph Backend [Backend Server Docker]
        Auth[JWT Authentication]
        Router[FastAPI Routers]
        Tasks[BackgroundTasks - Data Sync]
        ORM[SQLAlchemy ORM]
    end
    
    subgraph Infrastructure [Docker Infrastructure]
        DB[(MySQL Database)]
        Volume[iaos_uploads Volume]
        Secrets[.env SECRETS]
    end

    UI --> Context
    UI --> Forms
    Forms -->|Validated JSON Data| API_Client
    API_Client -->|REST over HTTP| Auth
    Auth --> Router
    Router --> Tasks
    Router --> ORM
    ORM --> DB
    Router -->|File I/O| Volume
```

## 2. Key Engineering Improvements Made

### A. Strict Data Validation (The Zod Migration)
**Problem:** The frontend forms were uncontrolled and lacked validation, leading to potential data corruption and backend 422 errors.
**Solution:** We built an automated Python script to migrate all 26+ data-entry pages to use `react-hook-form` and `zod`.
* **Benefit:** The frontend now instantly catches errors (e.g., missing fields, text entered in number fields) *before* the request is even sent to the server, dramatically improving the user experience and reducing server load.

### B. Persistent Infrastructure (Docker Volumes)
**Problem:** Uploaded evidence files were being stored directly inside the volatile Docker container. If the container restarted or was rebuilt, all client files would vanish.
**Solution:** We created a persistent Docker volume (`iaos_uploads`) and mapped it to the backend container's `/app/uploads` directory via `docker-compose.yml`.
* **Benefit:** Evidence files, PDFs, and images are now stored securely on the host machine. Upgrading or restarting the app will never result in data loss.

### C. Security Hardening
**Problem:** The `SECRET_KEY` used for generating JWT authentication tokens was hardcoded into the `docker-compose.yml` file, which is a massive security risk if the repository is leaked.
**Solution:** We removed the hardcoded key and replaced it with a dynamic reference to the `.env` file. We then generated a highly secure, cryptographic secret key using Python's `secrets` module.
* **Benefit:** Enterprise-grade security for user authentication.

### D. Asynchronous Background Tasks
**Problem:** The "Data Source Connectors" simulated syncing data directly in the HTTP request thread. In a production environment, syncing from external sources (like SAP or Oracle) can take minutes and would freeze the user's browser.
**Solution:** We utilized FastAPI's `BackgroundTasks` to offload the data syncing loop to a background thread.
* **Benefit:** The API responds instantly (unblocking the UI), while the heavy lifting happens invisibly in the background.

### E. Global State Management (Currency Localization)
**Problem:** The Dollar sign (`$`) was hardcoded into the raw HTML across multiple dashboard views, making it impossible to localize for Indian clients.
**Solution:** We created a React Context (`CurrencyContext.tsx`) wrapped around the entire module.
* **Benefit:** Users can instantly switch between `USD` and `INR`. The system dynamically performs the mathematical exchange rate conversion (`* 83.5`) and formats the output according to standard accounting locales (`en-US` vs `en-IN`), entirely in the browser without needing a page refresh.
