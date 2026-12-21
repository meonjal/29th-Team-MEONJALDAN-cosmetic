import type { MyProfileResult } from './dto/get-my-profile.dto';
export type AdminUserSummary = {
  userId: string;
  nickname: string | null;
  provider: 'kakao' | 'apple' | null;
  joinedAt: string | null;
};
export type AdminUserDetail = AdminUserSummary &
  Pick<
    MyProfileResult,
    | 'postCount'
    | 'followingCount'
    | 'followerCount'
    | 'interests'
    | 'preferredBrands'
  > & {
    maskedEmail: string | null;
    profilePhotoCount: number;
    commentCount: number;
  };
export type UserBoundary = Pick<AdminUserSummary, 'userId' | 'joinedAt'>;
export type AdminUserFilters = {
  query: string;
  userId?: string;
  provider?: 'kakao' | 'apple';
  joinedFrom?: string;
  joinedTo?: string;
};
export type AdminUserSearch = AdminUserFilters & {
  limit: number;
  after?: UserBoundary;
};
export abstract class AdminUserQueryUseCase {
  abstract list(
    search: AdminUserSearch,
  ): Promise<{ items: AdminUserSummary[]; next: UserBoundary | null }>;
  abstract detail(userId: string): Promise<AdminUserDetail | null>;
}
