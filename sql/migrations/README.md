# Triturn Schema Migrations

Apply migrations in numeric order after loading the legacy schema and data:

```sh
mysql -h "$DB_HOST" -P "$DB_PORT" -u "$DB_USER" -p "$DB_NAME" < sql/migrations/001_phase2_sessions_and_indexes.sql
mysql -h "$DB_HOST" -P "$DB_PORT" -u "$DB_USER" -p "$DB_NAME" < sql/migrations/002_integrity_constraints.sql
```

The first migration creates the Node session table and supporting indexes. The second converts mutable game/account tables to InnoDB, makes usernames unique, and adds the idempotency key used by Node game saves.
