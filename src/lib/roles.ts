/** Roles y permisos (compartido entre cliente y servidor). */
export type RoleName = "ADMIN" | "EDITOR" | "USER";

export const PERMISSIONS = {
  "studio.use": ["ADMIN", "EDITOR", "USER"],
  "styles.manage": ["ADMIN", "EDITOR"],
  "templates.manage": ["ADMIN", "EDITOR"],
  "admin.access": ["ADMIN"],
  "users.manage": ["ADMIN"],
  "settings.manage": ["ADMIN"],
  "logs.view": ["ADMIN"],
} as const satisfies Record<string, readonly RoleName[]>;

export type Permission = keyof typeof PERMISSIONS;

export function can(role: RoleName | undefined | null, permission: Permission): boolean {
  if (!role) return false;
  return (PERMISSIONS[permission] as readonly RoleName[]).includes(role);
}

export const ROLE_LABELS: Record<RoleName, string> = {
  ADMIN: "Administrador",
  EDITOR: "Editor",
  USER: "Usuario",
};
