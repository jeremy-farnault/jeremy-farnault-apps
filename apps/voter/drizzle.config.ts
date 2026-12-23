import { defineConfig } from "drizzle-kit";

// Voter's own Neon project, not the shared database: see src/db/client.ts.
if (!process.env.VOTER_DATABASE_URL) {
  throw new Error("VOTER_DATABASE_URL environment variable is required");
}

export default defineConfig({
  schema: "./src/db/schema.ts",
  out: "./drizzle",
  dialect: "postgresql",
  dbCredentials: {
    url: process.env.VOTER_DATABASE_URL,
  },
  verbose: true,
  strict: true,
});
