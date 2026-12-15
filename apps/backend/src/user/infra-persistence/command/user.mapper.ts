import type { User } from '../../domain/user';
import type { users } from '../../../app/schema';

export class UserMapper {
  static toEntity(user: User): typeof users.$inferInsert {
    const { id, name, email, phoneNumber, profileImageUrl } = user;
    return { id, name, email, phoneNumber, profileImageUrl };
  }
}
