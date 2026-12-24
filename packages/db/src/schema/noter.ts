import { sql } from "drizzle-orm";
import type { AnyPgColumn } from "drizzle-orm/pg-core";
import {
  boolean,
  customType,
  index,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

import { user } from "./auth";

// ─── Folders ─────────────────────────────────────────────────────────────────

export const folders = pgTable(
  "folders",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    parentFolderId: uuid("parent_folder_id").references((): AnyPgColumn => folders.id, {
      onDelete: "cascade",
    }),
    name: text("name").notNull(),
    color: text("color"),
    archivedAt: timestamp("archived_at"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (table) => [
    index("folders_user_id_idx").on(table.userId),
    index("folders_parent_folder_id_idx").on(table.parentFolderId),
  ]
);

const tsvector = customType<{ data: string }>({
  dataType: () => "tsvector",
});

// ─── Notes ───────────────────────────────────────────────────────────────────

export const notes = pgTable(
  "notes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    parentFolderId: uuid("parent_folder_id").references(() => folders.id, {
      onDelete: "cascade",
    }),
    title: text("title"),
    body: text("body"),
    // Title and body as plain text, accents stripped and lower-cased: written by the app
    // (`noteSearchText`), indexed by `search_vector`.
    searchText: text("search_text"),
    searchVector: tsvector("search_vector").generatedAlwaysAs(
      sql`to_tsvector('simple', coalesce(search_text, ''))`
    ),
    backgroundColor: text("background_color"),
    archivedAt: timestamp("archived_at"),
    pinned: boolean("pinned").notNull().default(false),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (table) => [
    index("notes_user_id_idx").on(table.userId),
    index("notes_parent_folder_id_idx").on(table.parentFolderId),
    index("notes_search_vector_idx").using("gin", table.searchVector),
  ]
);

// ─── Reminders ───────────────────────────────────────────────────────────────

export const repeatRuleEnum = pgEnum("repeat_rule", [
  "NONE",
  "DAILY",
  "WEEKLY",
  "MONTHLY",
  "YEARLY",
]);

export const reminders = pgTable(
  "reminders",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    noteId: uuid("note_id")
      .notNull()
      .references(() => notes.id, { onDelete: "cascade" }),
    blockId: text("block_id").notNull(),
    title: text("title").notNull(),
    scheduledAt: timestamp("scheduled_at", { withTimezone: true }).notNull(),
    repeatRule: repeatRuleEnum("repeat_rule").notNull().default("NONE"),
    firedAt: timestamp("fired_at", { withTimezone: true }),
    isDone: boolean("is_done").notNull().default(false),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (table) => [
    index("reminders_user_id_idx").on(table.userId),
    index("reminders_note_id_idx").on(table.noteId),
    // One reminder per block: a retried or double-tapped create can't make a second one.
    uniqueIndex("reminders_note_block_unique").on(table.noteId, table.blockId),
    index("reminders_due_idx").on(table.scheduledAt).where(sql`${table.isDone} = false`),
  ]
);

// ─── Push Subscriptions ───────────────────────────────────────────────────────

export const pushSubscriptions = pgTable(
  "push_subscriptions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    endpoint: text("endpoint").notNull().unique(),
    p256dh: text("p256dh").notNull(),
    auth: text("auth").notNull(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (table) => [index("push_subscriptions_user_id_idx").on(table.userId)]
);
