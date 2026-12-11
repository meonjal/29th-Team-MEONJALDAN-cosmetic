import { Injectable } from '@nestjs/common';
import { Pool } from 'pg';
import {
  getUserProfile,
  listUserInterests,
} from '../../../app/queries.generated';
import type { UserQueryPort } from '../../application/outbound/user-query.port';
@Injectable()
export class UserQueryAdapter implements UserQueryPort {
  constructor(private readonly reads: Pool) {}
  async findProfile(userId: string) {
    const rows = await getUserProfile.run(this.reads, { userId });
    if (!rows.length) return null;
    const { nickname, profileImageUrl, additionalProfileImageUrls } = rows[0];
    const selected = (kind: string) =>
      rows.flatMap(({ kind: itemKind, id, name, sortOrder }) =>
        kind === itemKind && id !== null && name !== null && sortOrder !== null
          ? [{ id, name, sortOrder }]
          : [],
      );
    return {
      nickname,
      profileImageUrl,
      profileImageUrls:
        profileImageUrl === null
          ? []
          : [
              profileImageUrl,
              ...additionalProfileImageUrls.filter(
                (url): url is string => url !== null,
              ),
            ],
      profileImageObjectKeys: rows[0].profileImageObjectKeys.filter(
        (x): x is string => x !== null,
      ),
      interests: selected('interest'),
      preferredBrands: selected('brand'),
    };
  }
  listInterests(userId: string) {
    return listUserInterests.run(this.reads, { userId });
  }
}
