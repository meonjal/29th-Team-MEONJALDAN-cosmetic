import type { MyProfileResult } from './get-my-profile.dto';
export type ProfileViewer = { isMe: boolean; isFollowing: boolean };
export type PublicProfile = Omit<MyProfileResult, 'profileImageObjectKeys'> & {
  viewer: ProfileViewer;
};
export type FollowPosition = { createdAt: string; userId: string };
export type FollowQuery = {
  targetId: string;
  viewerId: string;
  direction: 'followers' | 'followings';
  limit: number;
  after?: FollowPosition;
};
export type FollowListItem = Pick<
  PublicProfile,
  'userId' | 'nickname' | 'profileImageUrl' | 'viewer'
>;
export type FollowPage = {
  items: FollowListItem[];
  next: FollowPosition | null;
};
export type MyAccount = {
  provider: 'kakao' | 'apple';
  maskedEmail: string | null;
};
