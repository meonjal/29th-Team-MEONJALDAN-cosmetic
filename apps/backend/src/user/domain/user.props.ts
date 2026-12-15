export type InitialProfile = {
  name?: string | null;
  email?: string | null;
  phoneNumber?: string | null;
  profileImageUrl?: string | null;
};
export type RegisterUserProps = InitialProfile & { id: string };
