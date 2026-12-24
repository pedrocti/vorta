# Money-integrity tests

They start the built API and send simultaneous requests to it, using a throwaway
Postgres on this computer. They refuse to run against any other database.

```sh
docker run -d --rm --name vorta-test-pg -e POSTGRES_PASSWORD=test -e POSTGRES_DB=vorta_test \
  -p 127.0.0.1:5433:5432 postgres:16-alpine
export TEST_DATABASE_URL=postgres://postgres:test@127.0.0.1:5433/vorta_test
DATABASE_URL=$TEST_DATABASE_URL pnpm --filter @workspace/db run push
pnpm --filter @workspace/api-server run test
docker stop vorta-test-pg
```
