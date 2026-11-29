/** Role IDs from dbo.Roles. Keep in sync with the table and the C# UserRole enum. */
export enum RoleId {
  Admin = 1,
  Manager = 2,
  Employee = 3,
}

export type RoleName = keyof typeof RoleId;

export interface User {
  id: number;
  employeeCode: string;
  firstName: string;
  lastName: string;
  fullName: string;
  email: string;
  roleId: RoleId;
  role: RoleName;
}

export interface LoginRequest {
  email: string;
  password: string;
  rememberMe: boolean;
}
