import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cleanName, decodeInput, encodeInput, mergeEdges, newCode, validCode, validListing } from '../src/net/protocol.ts';

test('five unambiguous uppercase characters, bounded lobby fields', () => {
  for (let i=0; i<500; i++) assert.match(newCode(), /^[A-HJ-NP-Z2-9]{5}$/);
  for (const invalid of ['IO012','1AAAA','0AAAA','OAAAA','IAAAA','abcde','ABCDEF','ABC']) assert.equal(validCode(invalid), false);
  const ad = {code:'AB2D9', name:'DIVER-99', count:2, max:3, started:false};
  assert.ok(validListing(ad));
  assert.equal(validListing({...ad,count:4}), false);
  assert.equal(validListing({...ad,name:'<b>'}), false);
  assert.equal(cleanName('   <KAI>   '), 'KAI');
});

test('input preserves movement, world-space aim, held fire and buffered actions', () => {
  const input = {mx:-0.3,my:1,dyaw:0,dpitch:0,dash:true,fire:true,arc:true,over:true,flare:false,
    weapon:'lance' as const,cycle:-1,autoFire:false,assist:0.75,reload:true};
  const data = encodeInput(mergeEdges({...input, dash:false, weapon:null},input),65535,4.35,-9.2);
  assert.equal(data.length,12);
  const packet = decodeInput(data)!;
  assert.equal(packet.seq,65535);
  assert.ok(Math.abs(packet.input.mx-input.mx)<0.01);
  assert.ok(Math.abs(packet.input.aim!.x-4.35)<0.001 && Math.abs(packet.input.aim!.y+9.2)<0.001);
  const {aim, ...rest} = packet.input;
  assert.deepEqual({...rest,mx:input.mx},input);
  assert.equal(decodeInput(data.subarray(1)),null);
  data[9]=32;
  assert.equal(decodeInput(data),null);
});
