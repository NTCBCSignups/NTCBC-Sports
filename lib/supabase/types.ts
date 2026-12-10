type UserRole = "user" | "admin";

export interface Profile {
  id: string;
  email: string | null;
  full_name: string | null;
  avatar_url: string | null;
  role: UserRole;
  created_at: string;
  updated_at: string;
}

export type SportRoleType = "member" | "admin";

export type SessionStatus = "active" | "cancelled";

export const SESSION_STATUS = {
  active: "active",
  cancelled: "cancelled",
} as const satisfies Record<string, SessionStatus>;

/** Shape of each view instance stored in the session's alt_session_views JSONB array. */
export interface StoredViewInstance {
  /** Stable numeric identifier. Also determines display order (ascending). */
  id: number;
  /** Registry key (e.g. "customOrderedView") — determines which component renders it. */
  type: string;
  /** Admin-given display name (e.g. "Batting Order"). */
  label: string;
  /** View-specific payload. */
  data: unknown;
  /** Whether this view is visible in the toggle. Defaults to true if omitted. */
  enabled?: boolean;
}

export interface SportSession {
  id: string;
  revision: number;
  sport: string;
  session_type: string;
  title: string | null;
  date: string;
  time_start: string;
  time_end: string;
  location_name: string;
  location_address: string;
  location_maps_link: string | null;
  player_cap: number | null;
  signup_open: string;
  signup_close: string;
  notes: string | null;
  status: SessionStatus;
  status_notes: string | null;
  alt_session_views: StoredViewInstance[];
  facilitator_id: string | null;
  created_by: string | null;
  created_at: string;
}

export type SignupStatus = "confirmed" | "waitlisted" | "cancelled" | "declined";

export type AccessRequestStatus = "pending" | "approved" | "rejected";

/** Aggregated member data for the People admin tab. */
export interface SportMember {
  id: string;
  email: string | null;
  fullName: string | null;
  avatarUrl: string | null;
  /** Sport-specific role: "member" | "admin". Null if user only has signups (no sport_role). */
  sportRole: SportRoleType | null;
  /** True if sport_roles.role = 'admin' for this sport. */
  isSportAdmin: boolean;
  /** True if profiles.role = 'admin' (platform-wide, informational only). */
  isGlobalAdmin: boolean;
  isTeamMember: boolean;
  joinedAt: string | null;
  totalSignups: number;
  lastActiveDate: string | null;
}

export type WaiverStatus = "valid" | "needs_paper" | "needs_online";
