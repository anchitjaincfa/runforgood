# Capacity & platform reality
| Concern | Reality | Decision |
|---|---|---|
| Vercel Hobby | non-commercial only | This build is a DEMO; no charging. A commercial launch needs Pro. Repo is user-owned so Hobby can link it. |
| Cron | Hobby: once/day, ~1h window | Alerts are a DAILY digest + weekly deadline digest. No real-time claims. One idempotent cron route with run-lock row. |
| Email | Resend free: 3000/mo, 100/day | No key in demo → outbox sink. When keyed: DAILY_SEND_CAP=90, priority transactional > service > subscription. |
| Supabase free | no PITR/backups, 500MB, may pause | PII-light demo; restore = migrations + seed re-apply. Shared project: never overwrite `pgrst.db_schemas`; append only. |
| Vercel deployments | 100/day account-wide | Batch pushes; re-alias prior deployment if exhausted. |
| Rate limits | serverless = no shared memory | Postgres RPC `consume_rate_limit` in live; FixtureLimiter in preview. |
| Analytics | free-tier writes | sampled, allowlisted, 90d retention. |
| GitHub Actions | free minutes on private repo | fast independent jobs; concurrency cancel. |
