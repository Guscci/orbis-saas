import { hash, verify, type Options } from "@node-rs/argon2";

const passwordOptions: Options = {
  memoryCost: 19456,
  timeCost: 2,
  parallelism: 1,
};

export const DUMMY_PASSWORD_HASH =
  "$argon2id$v=19$m=19456,t=2,p=1$J7EFeKJ+SnGqqfckKw+fqg$59cQS66tjg8MdA/cljCUGSojyviRv5V3kwJ08Hotlro";

export function hashPassword(password: string): Promise<string> {
  return hash(password, passwordOptions);
}

export async function verifyPassword(passwordHash: string, password: string): Promise<boolean> {
  try {
    return await verify(passwordHash, password, passwordOptions);
  } catch {
    return false;
  }
}
