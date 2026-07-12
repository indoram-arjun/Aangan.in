# Aangan.in - Aangan Social V2.3

Aangan Social is a lightweight social media MVP built with Node.js and vanilla HTML/CSS/JS. Users create profiles, post Drops, give Sparks, write Baat comments, follow people, and get live notifications. No heavy framework, no MongoDB yet, just JSON-based storage.

- App name: `Aangan`
- Post name: `Drop`
- Like name: `Spark`
- Comment name: `Baat`
- Profile name: `Mera Kona`
- Follow system: users can follow/unfollow public profiles
- Notifications: Spark, Baat and Follow alerts
- Real-time: SSE updates without React
- Following feed: see Drops from people you follow
- Actionable notifications: click notification to jump to the related Drop/profile
- PWA support: installable app with manifest and service worker
- Click-to-open Baat: comments stay hidden until the Baat button is opened
- Khabar nav: mobile bottom nav uses all 5 slots
- Deployment-ready: Render free-plan config, health check, `.gitignore`

## Data

- Users: `data/users.json`
- Signup Excel file: `data/users-excel.xls`
- Sessions: `data/sessions.json`
- Notifications: `data/notifications.json`
- Drops: `data/posts.json`
- Profile DP: `data/profile-pictures/`
- Drop images: `data/post-images/`

Password plain text me save nahi hota. Backend password hash save karta hai.

For production hosting, set:

```text
DATA_DIR=/tmp/aangan-data
```

Render free plan does not support persistent disks in this Blueprint. The app will run with temporary JSON storage on Render free plan. For permanent public data, use a paid Render disk or move storage to MongoDB Atlas/PostgreSQL later.

## Run

```bash
npm start
```

Browser:

```text
http://localhost:3001
```

Mobile same Wi-Fi par:

```text
http://192.168.29.66:3001
```

## Deploy

Read [DEPLOY.md](DEPLOY.md).

Short version:

1. Push this project to GitHub.
2. Create a Render Web Service.
3. Connect GitHub repo.
4. Render uses `render.yaml`.
5. Open the Render URL.

## APIs

```http
POST /api/signup
POST /api/login
POST /api/logout
GET /api/me
PUT /api/profile
POST /api/profile-picture
GET /api/notifications
POST /api/notifications/read
GET /api/posts
POST /api/posts
GET /api/posts/:id
POST /api/posts/:id/spark
POST /api/posts/:id/baat
DELETE /api/posts/:id
GET /api/users
GET /api/users/:id
POST /api/users/:id/follow
GET /api/events
GET /healthz
```

Protected APIs ke liye `Authorization: Bearer <token>` header required hai.
