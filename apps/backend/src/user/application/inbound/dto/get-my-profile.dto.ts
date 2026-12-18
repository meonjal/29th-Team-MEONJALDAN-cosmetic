import type { InterestResult } from '../../../../interest/application';
import type { BrandResult } from '../../../../brand/application';

export type MyProfileResult = {
  userId: string;
  postCount: number;
  followerCount: number;
  followingCount: number;
  nickname: string | null;
  profileImageUrl: string | null;
  profileImageUrls: string[];
  profileImageObjectKeys: string[];
  interests: InterestResult[];
  preferredBrands: BrandResult[];
};
