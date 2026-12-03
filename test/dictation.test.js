import { test } from 'node:test';
import assert from 'node:assert/strict';
import { appendText, speechLang, resultsToText } from '../src/dictation.js';

test('dictation appends to what is already written', () => {
  assert.equal(appendText('', 'صداع'), 'صداع');
  assert.equal(appendText('صداع', 'دوخة'), 'صداع, دوخة');
  assert.equal(appendText('صداع.', 'دوخة'), 'صداع. دوخة');
  assert.equal(appendText('صداع', ''), 'صداع');
  assert.equal(appendText('  صداع  ', '  دوخة  '), 'صداع, دوخة');
});

test('the recogniser language follows the interface', () => {
  assert.equal(speechLang('ar'), 'ar-EG');
  assert.equal(speechLang('en'), 'en-US');
});

test('final results are separated from the interim text', () => {
  const event = { resultIndex: 0, results: [{ 0: { transcript: 'ألم في ' }, isFinal: false }] };
  event.results.length = 1;
  assert.deepEqual(resultsToText(event), { finalText: '', interim: 'ألم في' });
});
