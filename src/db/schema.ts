import { index, pgEnum, pgTable, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";

const at = (name: string) => timestamp(name, { withTimezone: true });

export const severity = pgEnum("severity", ["low", "medium", "high"]);

export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  email: text("email").notNull(), // always stored in lower case
  passwordHash: text("password_hash").notNull(),
  createdAt: at("created_at").notNull().defaultNow(),
}, (t) => [uniqueIndex("users_email_idx").on(t.email)]);

/** The cookie holds a random token. Only its SHA-256 hash is stored. */
export const sessions = pgTable("sessions", {
  tokenHash: text("token_hash").primaryKey(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  expiresAt: at("expires_at").notNull(),
}, (t) => [index("sessions_user_idx").on(t.userId)]);

export const loginFailures = pgTable("login_failures", {
  id: uuid("id").primaryKey().defaultRandom(),
  email: text("email").notNull(),
  createdAt: at("created_at").notNull().defaultNow(),
}, (t) => [index("login_failures_email_idx").on(t.email, t.createdAt)]);

export const projects = pgTable("projects", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  brief: text("brief").notNull(),
  ownerId: uuid("owner_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  clientId: uuid("client_id").references(() => users.id, { onDelete: "set null" }),
  inviteHash: text("invite_hash"),
  handedOverAt: at("handed_over_at"),
  createdAt: at("created_at").notNull().defaultNow(),
}, (t) => [index("projects_owner_idx").on(t.ownerId), index("projects_client_idx").on(t.clientId), uniqueIndex("projects_invite_idx").on(t.inviteHash)]);

export const journeys = pgTable("journeys", {
  id: uuid("id").primaryKey().defaultRandom(),
  projectId: uuid("project_id").notNull().references(() => projects.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  verifiedAt: at("verified_at"),
  createdAt: at("created_at").notNull().defaultNow(),
}, (t) => [index("journeys_project_idx").on(t.projectId)]);

export const defects = pgTable("defects", {
  id: uuid("id").primaryKey().defaultRandom(),
  projectId: uuid("project_id").notNull().references(() => projects.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  severity: severity("severity").notNull(),
  reportedBy: uuid("reported_by").references(() => users.id, { onDelete: "set null" }),
  fixedAt: at("fixed_at"),
  createdAt: at("created_at").notNull().defaultNow(),
}, (t) => [index("defects_project_idx").on(t.projectId)]);
