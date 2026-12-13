/**
 * Trial nodes: one kata under a key policy, set by a proctor. A policy refuses keys where they would start a
 * command (as a seal does) or caps the keys spent; every trial puzzle in a pool is verified under its policy.
 */
export interface Policy {
  id: string;
  name: string;
  /** The rule, in a sentence. */
  text: string;
  /** Keys refused where they would start a command. */
  deny: readonly string[];
  /** Keys allowed over par before the trial is lost (a key budget), if the policy has one. */
  over?: number;
}

export const POLICIES: readonly Policy[] = [
  { id: 'still-hands', name: 'Still Hands', text: 'h j k l are refused: move by words, finds and jumps.', deny: ['h', 'j', 'k', 'l'] },
  { id: 'dry-quill', name: 'Dry Quill', text: 'No Insert mode: i a I A o O s S c C R are refused.', deny: ['i', 'a', 'I', 'A', 'o', 'O', 's', 'S', 'c', 'C', 'R'] },
  { id: 'bare-count', name: 'Bare Count', text: 'No counts and no Visual mode.', deny: ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'v', 'V', '<C-v>'] },
  { id: 'tight-purse', name: 'Tight Purse', text: 'At most two keys over par: one more and the trial is lost.', deny: [], over: 2 },
];

export const policyById = (id: string): Policy | undefined => POLICIES.find((p) => p.id === id);
