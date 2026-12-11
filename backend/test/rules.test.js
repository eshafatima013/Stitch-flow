import test from 'node:test';
import assert from 'node:assert/strict';
import { understand, parseMeasurements, classifyComplaint } from '../src/ai/rules.js';

test('Roman Urdu order with quantity, fabric, design and date', () => {
  const u = understand('Assalam o alaikum bhai, 2 shalwar kameez silwane hain wash n wear, ban collar, agle jumma tak');
  assert.equal(u.intent, 'order');
  assert.equal(u.language, 'roman_urdu');
  assert.equal(u.fields.garment, 'Shalwar Kameez');
  assert.equal(u.fields.quantity, 2);
  assert.equal(u.fields.fabric, 'Wash & Wear');
  assert.ok(u.fields.design.includes('Sherwani (ban) collar'));
  assert.ok(u.fields.deliveryDate);
});

test('Urdu script order', () => {
  const u = understand('مجھے دو شلوار قمیض چاہیے جمعہ تک');
  assert.equal(u.language, 'urdu');
  assert.equal(u.fields.garment, 'Shalwar Kameez');
  assert.equal(u.fields.quantity, 2);
  assert.ok(u.fields.deliveryDate);
});

test('measurement list and single-field change', () => {
  const m = parseMeasurements('chest 40 lambai 41 kamar 36 teera 18 bazu 24 gala 15.5 shalwar 39');
  assert.deepEqual(m.set, { length: 41, chest: 40, waist: 36, shoulder: 18, sleeve: 24, collar: 15.5, shalwarLength: 39 });
  assert.deepEqual(parseMeasurements('bas kameez 1 inch lambi kar dein').deltas, { length: 1 });
  assert.deepEqual(parseMeasurements('bazu half inch kam').deltas, { sleeve: -0.5 });
});

test('complaint and family member', () => {
  const c = understand('pichla suit jo diya uske bazu tang hain, alteration karni hai');
  assert.equal(c.intent, 'complaint');
  assert.equal(c.complaint.category, 'Sleeves tight');
  assert.equal(understand('abbu ke liye bhi ek kurta').fields.memberLabel, 'Abbu');
  assert.equal(classifyComplaint('collar thora tedha hai, theek nahi'), 'Collar issue');
});

test('English with relative date', () => {
  const u = understand('I need a sherwani with embroidery for my wedding, urgent, by 28 dec');
  assert.equal(u.language, 'english');
  assert.equal(u.fields.garment, 'Sherwani');
  assert.equal(u.fields.embroidery, true);
  assert.equal(u.fields.urgent, true);
  assert.match(u.fields.deliveryDate, /-12-28T/);
});
