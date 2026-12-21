import test from 'node:test';
import assert from 'node:assert/strict';
import { getTypingSpeed, setTypingSpeed, subscribeTypingSpeed } from '../lib/typingSpeed';

test('typing speed clamps to 75–125% and notifies subscribers', () => {
  let notifications = 0;
  const unsubscribe = subscribeTypingSpeed(() => { notifications += 1; });
  setTypingSpeed(0.5);
  assert.equal(getTypingSpeed(), 0.75);
  setTypingSpeed(2);
  assert.equal(getTypingSpeed(), 1.25);
  setTypingSpeed(1);
  assert.equal(getTypingSpeed(), 1);
  assert.equal(notifications, 3);
  unsubscribe();
});
