import assert from 'node:assert/strict';
import test from 'node:test';
import { SMALLEST_PICTURE, pictureHeight } from '@nfsu2/analyzer/replay/full-screen';

const SCREEN = 1080;
const PADDING = 8;
const box = (top: number, height: number) => ({ getBoundingClientRect: () => ({ top, height, bottom: top + height }) as DOMRect });
/** the stage as laid out with a picture of a given height: buttons, then picture and play bar, then keys and notes */
const stageWith = (picture: number, keys: number) => {
  const card = 50 + PADDING;
  return { children: [box(PADDING, 50), box(card, picture + 60), box(card + picture + 60, keys), box(0, 0)], getBoundingClientRect: () => ({ top: 0 }) as DOMRect };
};
const heightFor = (picture: number, keys: number): number => pictureHeight(stageWith(picture, keys), box(0, picture), SCREEN);

test('in full screen everything under the picture stays on the screen (REG-90013)', () => {
  for (const keys of [0, 30, 60, 240]) {
    const height = heightFor(920, keys);
    const { children } = stageWith(height, keys);
    assert.ok(Math.max(...children.map((part) => part.getBoundingClientRect().bottom)) <= SCREEN, keys + ' px of keys');
    assert.equal(heightFor(height, keys), height, 'the next frame keeps the height');
  }
});

test('a low screen keeps a picture worth looking at', () => {
  assert.equal(heightFor(300, 1000), SMALLEST_PICTURE);
});
