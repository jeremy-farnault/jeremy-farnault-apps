import {
  boolean,
  index,
  integer,
  numeric,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";

import { user } from "./auth";

// ─── Gainer ───────────────────────────────────────────────────────────────────

export const gainerExerciseType = pgEnum("gainer_exercise_type", [
  "standard",
  "pdc",
  "duration",
  "cardio",
]);

export const gainerExercises = pgTable(
  "gainer_exercises",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id").references(() => user.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    type: gainerExerciseType("type").notNull().default("standard"),
    isCustom: boolean("is_custom").notNull().default(false),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (table) => [index("gainer_exercises_user_id_idx").on(table.userId)]
);

export const gainerSessions = pgTable(
  "gainer_sessions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    startedAt: timestamp("started_at").notNull().defaultNow(),
    finishedAt: timestamp("finished_at"),
  },
  (table) => [index("gainer_sessions_user_id_started_at_idx").on(table.userId, table.startedAt)]
);

export const gainerSessionExercises = pgTable(
  "gainer_session_exercises",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    sessionId: uuid("session_id")
      .notNull()
      .references(() => gainerSessions.id, { onDelete: "cascade" }),
    exerciseId: uuid("exercise_id")
      .notNull()
      .references(() => gainerExercises.id, { onDelete: "cascade" }),
    position: integer("position").notNull(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (table) => [
    index("gainer_session_exercises_session_id_idx").on(table.sessionId),
    index("gainer_session_exercises_exercise_id_idx").on(table.exerciseId),
  ]
);

export const gainerSets = pgTable(
  "gainer_sets",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    sessionExerciseId: uuid("session_exercise_id")
      .notNull()
      .references(() => gainerSessionExercises.id, { onDelete: "cascade" }),
    setNumber: integer("set_number").notNull(),
    weight: numeric("weight", { precision: 8, scale: 2 }),
    reps: integer("reps"),
    durationSeconds: integer("duration_seconds"),
    distanceMeters: integer("distance_meters"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (table) => [index("gainer_sets_session_exercise_id_idx").on(table.sessionExerciseId)]
);
