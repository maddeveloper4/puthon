# Bulk CSV Order Processing System

A production-ready, full-stack application designed to process high-volume bulk order CSV datasets (up to 100MB / ~100,000 records) asynchronously with high-speed streaming validation and robust idempotency controls.

## Architecture & System Design

The application follows clean architecture patterns:
1. **Frontend (Next.js 15, React, Tailwind, TanStack Query)**: Initiates file ingestion, secures an S3 presigned PUT URL from the backend, uploads the file directly to S3 (bypass-API design), and polls the job status in real-time.
2. **API Backend (FastAPI, Python)**: Coordinates secure JWT authentication, issues presigned S3 URLs, tracks metadata state machines, and publishes events.
3. **Queue (AWS SQS / LocalStack)**: Decouples ingestion triggers from worker processing.
4. **Worker (Python background consumer)**: Streams chunks from S3, executes row-level Zod-equivalent validations, batch-inserts database records with conflict resolution (`ON CONFLICT DO NOTHING`), and logs error reports.

```mermaid
graph TD
    User[Browser / Client] -->|1. Sign Up / Login| Auth[FastAPI: Auth Router]
    User -->|2. Request Upload Init| Init[FastAPI: Upload Router]
    Init -->|Create Job 'pending'| DB[(PostgreSQL)]
    Init -->|Generate PUT Presigned URL| S3[LocalStack S3 Bucket]
    Init -->|Return upload_url & job_id| User
    User -->|3. Direct PUT Upload| S3
    User -->|4. Request Complete Upload| Complete[FastAPI: Upload Router]
    Complete -->|Validate S3 file & Status = 'uploaded'| DB
    Complete -->|5. Queue Job Msg| SQS[LocalStack SQS Queue]
    Complete -->|Return success| User
    SQS -->|6. Dequeue Message| Worker[Background Worker]
    Worker -->|7. Stream CSV lines| S3
    Worker -->|8. Batch Insert Orders/Errors| DB
    Worker -->|9. Finalize Job Status & Stats| DB
```

---

## Technical Stack & Configuration

* **Backend**: FastAPI (Python 3.11+), SQLAlchemy, Alembic, PostgreSQL, Boto3, Pydantic v2.
* **Background Worker**: Python SQS consumer with streaming `boto3` file reader and batch execution.
* **Frontend**: Next.js 15 (App Router, Tailwind CSS, TanStack Query, React Hook Form, Zod).
* **Local Emulation**: Docker Compose orchestrating LocalStack (emulating AWS S3 and AWS SQS) and PostgreSQL.

---

## Running the Application Locally

Follow these steps to run the complete stack:

### 1. Prerequisites
Ensure you have **Docker** and **Docker Compose** installed.

### 2. Launch the Application Stack
Execute the following command in the project root directory:

```bash
docker-compose up --build
```

This starts all five services:
* **PostgreSQL** (`localhost:5432`)
* **LocalStack** S3/SQS (`localhost:4566`)
* **FastAPI Server** (`localhost:8000`)
* **SQS Background Worker** (runs inside the container network)
* **Next.js Web Frontend** (`localhost:3000`)

*Note: Alembic database migrations run automatically on startup during API container initialization.*

### 3. Verify Local Services
* **Frontend Interface**: Open [http://localhost:3000](http://localhost:3000)
* **API Documentation (Swagger)**: Open [http://localhost:8000/docs](http://localhost:8000/docs)

---

## Testing Ingestion Flow

We have included a sample file `orders_sample.csv` in the root workspace directory with 2 valid orders and 5 invalid orders (violating email formats, SKU regexes, price/quantity thresholds, and datetime formats).

### Steps to test:
1. Open the web interface at [http://localhost:3000](http://localhost:3000).
2. Go to **Sign Up** and create a new account, then **Log In**.
3. On the Dashboard, click **Browse CSV file** and select [orders_sample.csv](file:///d:/Task/orders_sample.csv).
4. The file is uploaded directly to LocalStack S3, and the complete upload API triggers the queue event.
5. In a few seconds, the jobs list refreshes automatically to show the status moving from `Uploaded` -> `Processing` -> `Completed with Errors` (since it contains invalid rows).
6. Click **Details** to see stats and **Inspect Validation Errors** to view the paginated diagnostics table showing exactly which row failed and why.
