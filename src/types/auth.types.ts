export interface MeVModel {
  Id: string;
  UserName?: string;
  Email?: string;
  FirstName?: string;
  LastName?: string;
  FullName?: string;
  AvatarUrl?: string;
  Sex?: boolean | null;
  Birthday?: string | null;
  Address?: string | null;
  Bio?: string | null;
  IsActive?: boolean;
  CreatedDate?: string;
  Roles?: string[];
  PermissionVersion?: string | null;
  EffectivePermissions?: Record<string, number>;
}

export interface LoginRequest {
  Email: string;
  Password: string;
}

export interface RegisterRequest {
  Email: string;
  Password: string;
  ConfirmPassword: string;
  UserName?: string;
  FirstName?: string;
  LastName?: string;
}

export interface RefreshTokenRequest {
  RefreshToken: string;
}

export interface LogoutRequest {
  RefreshToken?: string;
  AllDevices?: boolean;
}

export interface ChangePasswordRequest {
  CurrentPassword: string;
  NewPassword: string;
  ConfirmNewPassword: string;
}

export interface DeactivateAccountRequest {
  Password: string;
}

export interface LoginResponse {
  Token?: string;
  RefreshToken?: string;
  ExpiresAtUtc?: string;
  PermissionVersion?: string | null;
  Message?: string;
  ErrorCode?: string | null;
  IsSuccess: boolean;
  User?: MeVModel;
}

export interface RegisterResponse {
  Message?: string;
  IsSuccess: boolean;
  User?: MeVModel;
}
