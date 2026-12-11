import type { User } from '../../domain/user';
import type { UserEntity } from './user.entity';

export class UserMapper {
  static toEntity(user: User): UserEntity {
    const { id, name, email, phoneNumber, profileImageUrl } = user;
    return { id, name, email, phoneNumber, profileImageUrl };
  }
}
