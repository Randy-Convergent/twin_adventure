import type * as Phaser from 'phaser';
import { CHRISTMAS_QUEST } from '../services/christmas';
import { makeTree, makeTreeGlow, TREE_H, TREE_W } from './christmas-tree';
import { makePartyTable, PARTY_TABLE, TABLE_H, TABLE_W } from './party-table';

/** What stands in the neighborhood for a party: its picture's key and size, and how wide it is at the foot (which blocks the twins). */
export interface PartyPiece {
  key: string;
  width: number;
  height: number;
  foot: number;
  /** A picture of the light it gives off after dark, if it does. */
  glow?: string;
}

/** The picture for a party's spot. `done`: the twins have been to it, so the tree's lights are on. */
export function partyPiece(scene: Phaser.Scene, id: string, done: boolean): PartyPiece {
  if (id === CHRISTMAS_QUEST) return { key: makeTree(scene, done), width: TREE_W, height: TREE_H, foot: 150, glow: done ? makeTreeGlow(scene) : undefined };
  makePartyTable(scene);
  return { key: PARTY_TABLE, width: TABLE_W, height: TABLE_H, foot: TABLE_W - 12 };
}
