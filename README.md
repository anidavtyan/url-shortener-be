# URL Shortening Service Backend

## Executive Summary

This is a robust and production-ready backend for a high-performance URL shortening service. Engineered with a focus on reliability, scalability, and fast redirects, the system is built on a modern stack and incorporates best practices for asynchronous processing, data integrity, and caching. It is designed to be a minimum-viable but highly stable platform for managing short links and analyzing their usage.

## Core Architecture & Technology Stack

The service is a monolithic application built with **NestJS**, a progressive Node.js framework. It follows a decoupled, event-driven approach for handling analytics to ensure that user-facing redirects are never delayed by database operations.

- **Backend Framework:** NestJS (v10+)
- **Primary Database:** PostgreSQL (v13+)
    - Leverages **TypeORM** for object-relational mapping.
- **Asynchronous Processing:** **BullMQ**
    - Utilizes a message queue to offload resource-intensive analytics tasks from the main request thread. This guarantees low-latency responses for every redirect.
- **Caching & Queueing:** **Redis (v6+)**
    - Serves as the backend for BullMQ.
    - Used for caching hot data and maintaining a **negative cache** to quickly identify and reject requests for non-existent slugs.

## Key Features

- **High-Performance Redirects:** Redirects are handled in a non-blocking manner. A `302 Found` response is issued immediately, and an analytics job is enqueued to track the hit asynchronously.
- **Intelligent URL Creation:**
    - Supports both **auto-generated (4-character)** and **custom slugs**.
    - Auto-generated slugs use a friendly, Base58-like alphabet to avoid ambiguous characters (`0`, `O`, `I`, `l`).
- **Comprehensive Validation:**
    - Strict validation is enforced using `class-validator` DTOs and an additional checks on service & controllers.
- **Resilient Analytics Pipeline:**
    - **Idempotency:** A unique `eventId` (`urlId:ip:second`) is used to prevent double-counting hits, ensuring the accuracy of analytics data.
    - **Efficient Aggregation:** Hit counts are managed with atomic operations, using a combination of a total counter and daily aggregates (`url_hit_daily`) for scalable reporting.
- **Rich API Endpoints:**
    - Provides a public API for creating short URLs.
    - Offers a separate API for retrieving popularity metrics, including total hits and hits within specific time windows (e.g., today, last 7 days).

## Setup Instructions

1.  **Clone the Repository:**

    ```bash
    git clone https://github.com/neatneuron/url-shortener-be.git
    ```
    cd url-shortener-be
    ```

2.  **Install Dependencies:**

    ```bash
    npm install
    ```

3.  **Launch Dependencies with Docker Compose:**
    The project includes a `docker-compose.yml` file to manage the PostgreSQL and Redis services.

    ```bash
    docker compose up -d
    ```

4.  **Initialize the Database:**
    Run the `db:ensure` script to create the necessary database and tables. This command is idempotent and safe to run multiple times.

    ```bash
    npm run db:ensure
    ```

5.  **Run the Application:**
    Start the NestJS application in development mode.

    ```bash
    npm run start:dev
    ```

    The API will be available at `http://localhost:<PORT>` (default: `8080`).

## Endpoints (Summary)

- `POST /api/v1/urls/shorten`

    - **Body:** `{ "url": "https://example.com", "customSlug": "Ab3Z" }`
    - **Success:** `201 Created` with body: `{ "slug": "Ab3Z", "shortUrl": "http://localhost:3000/Ab3Z" }`
    - **Errors:** `409 Conflict` if alias is in use; `400 Bad Request` if URL is invalid.

- `GET /api/v1/urls/all`

    - Retrieves a list of all shortened URLs, chronologically sorted from newest to oldest. Consider have sorting and pagination options for large datasets.

- `GET /api/v1/urls/top?limit=10`

    - Retrieves the top URLs based on total hits. Each item includes `hitsToday`, `hitsIn7d`, `hitsTotal`, and `createdAt`.

- `GET /:slug`

    - Handles public-facing redirection. Issues a `302 Found` response to the original URL and enqueues an asynchronous analytics job.

## Architecture
```
Frontend (Next.js)
        │  (POST /shorten, GET /top, GET /all)
        ▼
 Backend (NestJS) ──▶ PostgreSQL (urls, url_hit_daily, url_hit_event)
        │                   ▲
        └──▶ BullMQ (analytics) ──▶ Redis
                     ▲
                     └── Redirect enqueue on GET /:slug
```

## Feature Enhancements
The current implementation provides a solid foundation. Here are some potential improvements for future development:

- Secure & User-Specific Data: Implement authentication to allow users to view and manage only their own shortened URLs. This includes scoping all requests to an authenticated user and ensuring proper data isolation.
  - As of now I use Ip address to identify users, which is not secure or reliable.
- Scalable Data Handling: Add pagination to endpoints that return large datasets, such as GET /all, to improve performance and reduce server load.
- Robust Rate Limiting: Introduce rate-limiting policies to protect the URL creation endpoint from abuse and spam.