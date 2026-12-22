/** Every party ending (see party.ts), and which one is on: shared state, like scenarios.ts. */
import { birthdayParty } from './birthday';
import { christmasParty } from './christmas';
import type { PartyDef } from './party';

export const PARTIES: readonly PartyDef[] = [birthdayParty, christmasParty];

let current: PartyDef = birthdayParty;

/** The party the Party scene shows. World and Boot set it before they start that scene. */
export function currentParty(): PartyDef {
  return current;
}

export function setParty(party: PartyDef): void {
  current = party;
}
