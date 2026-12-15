import type { InterestResult } from '../../../../interest/application';
import type { BrandResult } from '../../../../brand/application';

export type MyProfileResult = {
  nickname: string | null;
  profileImageUrl: string | null;
  profileImageUrls: string[];
  profileImageObjectKeys: string[];
  interests: InterestResult[];
  preferredBrands: BrandResult[];
};
