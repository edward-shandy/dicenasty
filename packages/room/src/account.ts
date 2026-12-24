import type { Profile } from './profile.js';
import { readProfileCode } from './profile.js';

/**
 * The game's client ID at Google. It names the game on Google's sign-in page and is no secret: every visitor's browser
 * sees it. While it is empty, nothing about Google shows and the server takes no sign-ins.
 */
export const GOOGLE_CLIENT_ID: string = '1024984422217-r4aruiv2l2j2b6jmh24839vn9kr8s9sn.apps.googleusercontent.com';

/** What the page sends after Google sent the player back. */
export interface SignInRequest {
  token?: string;
  nonce?: string;
  /** The recovery code of the profile on this device, if it has one. */
  code?: string;
  /** Which profile to go on with, once the server has said there are two. */
  keep?: 'account' | 'device';
}

export type SignInReply =
  /** `back` when it comes from the account, `saved` when the account has just got it. `left` is the recovery code of the profile that is no longer in use here. */
  | { code: string; profile: Profile; linked: true; as: 'saved' | 'back'; left?: string }
  /** This device and the account each have a profile with something in it: the player picks one. */
  | { choose: { account: Profile; device: Profile } };

/** Which profile belongs to which Google account. */
export interface AccountBook {
  linked(account: string): Promise<string | null>;
  /** Points the account at `code`, but only if it still points at `instead`; says where it points afterwards. */
  link(account: string, code: string, instead: string | null): Promise<string>;
}

export interface ProfileBook {
  look(code: string): Promise<{ profile: Profile; owner: string | null } | null>;
  /** A new empty profile's code. */
  create(): Promise<string>;
  setOwner(code: string, owner: string | null): Promise<void>;
}

/** Nothing earned or bought yet, so nothing to lose. */
export const isFresh = (p: Profile): boolean => p.coins === 0 && p.shards === 0 && p.packs === 0 && p.dice.length === 1 && Object.keys(p.cards).length === 0;

/**
 * Brings a player who has just proved to be `account` to their profile. Two profiles are never added together, or
 * coins could be made by signing in over and over.
 */
export async function signIn(accounts: AccountBook, profiles: ProfileBook, account: string, req: SignInRequest): Promise<SignInReply> {
  const device = readProfileCode(req.code);
  const found = device ? await profiles.look(device) : null;
  // Someone else's, on a shared phone: it stays with their own account.
  const here = found && (!found.owner || found.owner === account) ? found : null;

  const go = async (code: string, as: 'saved' | 'back', left?: string): Promise<SignInReply> => ({
    code,
    profile: (await profiles.look(code))!.profile,
    linked: true,
    as,
    ...(left && { left }),
  });
  const use = async (code: string, instead: string | null): Promise<boolean> => {
    if ((await accounts.link(account, code, instead)) !== code) return false;
    await profiles.setOwner(code, account);
    return true;
  };

  const kept = await accounts.linked(account);
  const there = kept ? await profiles.look(kept) : null;
  if (!kept || !there) {
    const code = here ? device! : await profiles.create();
    if (await use(code, kept)) return go(code, 'saved');
    // Signed in on two devices at the same moment: the other one was first.
    return signIn(accounts, profiles, account, req);
  }
  // The last sign-in may have been cut off halfway.
  if (there.owner !== account) await profiles.setOwner(kept, account);
  if (kept === device || !here || isFresh(here.profile)) return go(kept, kept === device ? 'saved' : 'back');
  if (req.keep === 'account') return go(kept, 'back', device!);
  if (req.keep !== 'device') return { choose: { account: there.profile, device: here.profile } };
  if (!(await use(device!, kept))) return signIn(accounts, profiles, account, req);
  await profiles.setOwner(kept, null);
  return go(device!, 'saved', kept);
}
