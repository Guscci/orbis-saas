export const APP_NAME = "ORBIS";
export const APP_DESCRIPTION = "Business Management Platform";
export const API_VERSION = "0.1.0";

export const USER_ROLES = ["OWNER", "ADMIN", "MANAGER", "EMPLOYEE"] as const;

export type UserRole = (typeof USER_ROLES)[number];

export const USER_ROLE_LABELS: Record<UserRole, string> = {
  OWNER: "Owner",
  ADMIN: "Admin",
  MANAGER: "Manager",
  EMPLOYEE: "Employee",
};

export interface ApiHealth {
  status: "ok";
  service: "orbis-api";
  version: string;
  timestamp: string;
}

export interface ApiErrorPayload {
  error: {
    code: string;
    message: string;
    requestId: string;
  };
}

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  emailVerifiedAt: string | null;
}

export interface AuthOrganization {
  id: string;
  name: string;
  slug: string;
  currency: string;
  timezone: string;
  taxRate: string;
}

export interface AuthRole {
  id: string;
  name: string;
  slug: string;
}

export interface AuthOrganizationAccess {
  id: string;
  name: string;
  slug: string;
  role: AuthRole;
}

export interface AuthSession {
  user: AuthUser;
  organization: AuthOrganization;
  role: AuthRole;
  permissions: string[];
  organizations: AuthOrganizationAccess[];
}

export interface AuthTokenResponse extends AuthSession {
  accessToken: string;
  accessTokenExpiresAt: string;
}

export const MEMBERSHIP_STATUSES = ["ACTIVE", "INVITED", "SUSPENDED"] as const;

export type MembershipStatus = (typeof MEMBERSHIP_STATUSES)[number];

export interface PermissionSummary {
  id: string;
  name: string;
  slug: string;
  module: string;
  description: string | null;
}

export interface RoleDetails {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  isSystem: boolean;
  isAssignable: boolean;
  permissions: PermissionSummary[];
}

export interface TeamMember {
  id: string;
  user: AuthUser;
  role: AuthRole;
  status: MembershipStatus;
  joinedAt: string;
  isSelf: boolean;
}

export interface PermissionListResponse {
  items: PermissionSummary[];
}

export interface RoleListResponse {
  items: RoleDetails[];
}

export interface TeamMemberListResponse {
  items: TeamMember[];
}
