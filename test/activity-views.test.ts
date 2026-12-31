import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { CoreActivityNode } from '../lib/core';
import { GenericActivityView } from '../components/platform/GenericActivityView';
import { BrawlActivityView } from '../components/mechanics/BrawlActivityView';
import { TaphophobiaActivityView } from '../components/taphophobia/TaphophobiaActivityView';

function layout(overrides: Record<string, unknown> = {}) {
  return {
    status: [],
    log: ['log line'],
    actions: [{ id: 'go', label: 'GO' }],
    ...overrides,
  };
}

function node(presentation: string, layoutValue: Record<string, unknown>): CoreActivityNode {
  return { type: 'activity', presentation, layout: layoutValue } as unknown as CoreActivityNode;
}

test('GenericActivityView renders generic activity actions and log', () => {
  const html = renderToStaticMarkup(createElement(GenericActivityView, {
    node: node('generic', layout()),
    onAction: () => {},
    assetBase: '/assets/',
  }));
  assert.match(html, /GO/);
  assert.match(html, /log line/);
});

test('BrawlActivityView renders a brawl activity without GenericActivityView knowing brawl', () => {
  const html = renderToStaticMarkup(createElement(BrawlActivityView, {
    node: node('brawl', layout({ actions: [{ id: 'punch', label: 'PUNCH', shortcut: 'A' }] })),
    onAction: () => {},
    assetBase: '/assets/',
  }));
  assert.match(html, /PUNCH/);
});

test('TaphophobiaActivityView renders phone mode through the generic layout', () => {
  const html = renderToStaticMarkup(createElement(TaphophobiaActivityView, {
    node: node('taphophobia', layout({
      stage: { kind: 'phone', title: 'ТЕЛЕФОН' },
      phone: { asset: 'phone.webp', screen: 'pin', entered: '', pinLength: 4 },
    })),
    onAction: () => {},
    assetBase: '/assets/',
  }));
  assert.match(html, /ТЕЛЕФОН/);
});
