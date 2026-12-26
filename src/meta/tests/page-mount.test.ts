// The windows sit in the page's container for extensions, in one element without an id.
import assert from 'node:assert/strict';
import test from 'node:test';
import { PageMount } from '@nfsu2/common/ui/page-mount';

class Node {
  id = '';
  style: Record<string, string> = {};
  parentElement: Node | null = null;
  children: Node[] = [];
  constructor(readonly tagName: string, id = '') { this.id = id; }
  appendChild(child: Node): void {
    if (child.parentElement) child.parentElement.children = child.parentElement.children.filter((other) => other !== child);
    child.parentElement = this;
    this.children.push(child);
  }
  contains(other: Node): boolean { return other === this || this.children.some((child) => child.contains(other)); }
}

function page() {
  const body = new Node('BODY');
  const stage = new Node('DIV', 'stage');
  const overlay = new Node('DIV', 'ext-overlay');
  const canvas = new Node('CANVAS', 'game');
  body.appendChild(stage);
  stage.appendChild(canvas);
  stage.appendChild(overlay);
  const documentStub = {
    body, fullscreenElement: null as Node | null,
    createElement: (tag: string) => new Node(tag.toUpperCase()),
    getElementById: (id: string) => [stage, overlay, canvas].find((node) => node.id === id) ?? null,
  };
  (globalThis as any).document = documentStub;
  return { body, stage, overlay, canvas, documentStub };
}

test('it waits in the body and moves into the container the page names', () => {
  const { body, overlay } = page();
  const mount = new PageMount();
  const container = mount.container() as unknown as Node;
  assert.equal(container.parentElement, body);
  assert.equal(container.id, '', 'no id directly under the body');
  mount.take({ nfsu2: 'feed-ready', overlay: 'ext-overlay' });
  assert.equal(container.parentElement, overlay);
  assert.equal(container.style.pointerEvents, 'auto');
  mount.take({ nfsu2: 'feed-ready', overlay: 'no such "id"' });
  assert.equal(container.parentElement, overlay);
});

test('in full screen the page container shows by itself', () => {
  const { stage, overlay, documentStub } = page();
  const mount = new PageMount();
  const container = mount.container() as unknown as Node;
  mount.take({ nfsu2: 'feed-ready', overlay: 'ext-overlay' });
  documentStub.fullscreenElement = stage;
  assert.equal(mount.followFullScreen(), false);
  assert.equal(container.parentElement, overlay);
});

test('without a page container it follows the full screen element, or needs the top layer', () => {
  const { body, stage, canvas, documentStub } = page();
  const mount = new PageMount();
  const container = mount.container() as unknown as Node;
  documentStub.fullscreenElement = stage;
  assert.equal(mount.followFullScreen(), false);
  assert.equal(container.parentElement, stage);
  documentStub.fullscreenElement = canvas;
  assert.equal(mount.followFullScreen(), true);
  documentStub.fullscreenElement = null;
  assert.equal(mount.followFullScreen(), false);
  assert.equal(container.parentElement, body);
});
