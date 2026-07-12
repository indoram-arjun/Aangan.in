# Deploy Aangan Social V2.3

## Best beginner setup

Use:

- GitHub for code storage
- Render for Node.js hosting
- temporary JSON storage on Render free plan

## Step 1: Push code to GitHub

```bash
git init
git add .
git commit -m "Aangan Social V2.3"
git branch -M main
git remote add origin YOUR_GITHUB_REPO_URL
git push -u origin main
```

Do not push the `data/` folder. It contains users, sessions, images, and Excel exports.

## Step 2: Deploy on Render

1. Open Render.
2. Create a new Web Service.
3. Connect your GitHub repository.
4. Render should detect `render.yaml`.
5. Deploy.

Render config:

- Build command: `npm install`
- Start command: `npm start`
- Health check: `/healthz`
- Temporary data directory: `/tmp/aangan-data`

## Step 3: Open app

Render will give a public URL like:

```text
https://aangan-social.onrender.com
```

## Important

This V2.3 free setup still uses JSON files. Render free plan storage is temporary, so users/posts/images can reset after redeploys or restarts.

For permanent public data, use a paid Render disk or migrate storage later to MongoDB Atlas/PostgreSQL.
