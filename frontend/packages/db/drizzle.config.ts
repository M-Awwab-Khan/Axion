import dotenv from "dotenv";
import { defineConfig } from "drizzle-kit";

dotenv.config({
  path: "../../apps/web/.env",
});

export default defineConfig({
  schema: "./src/schema",
  out: "./src/migrations",
  dialect: "postgresql",
  dbCredentials: {
    url: process.env.DATABASE_URL || "",
  },
  // Only manage better-auth tables — ignore Alembic/SQLAlchemy tables on the same DB
  tablesFilter: ["user", "session", "account", "verification", "jwks"],
});
