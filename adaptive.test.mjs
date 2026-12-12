import test from 'node:test'
import assert from 'node:assert/strict'
import { identify, itemKey } from './adaptive.mjs'

test('recognizes common Turkish and English action labels',()=>{
  for(const label of ['Hemen Kirala','SATIN AL','Add to cart','Book now','Rezervasyon yap','Get a quote']) {
    assert.equal(identify(label),'cta')
  }
  assert.equal(identify('Cancel booking'),null)
  assert.equal(identify('Ürün Açıklaması'),'description')
  assert.equal(identify('Price breakdown'),'price')
})
test('shared learning requires explicit stable keys',()=>{
  assert.equal(itemKey('fleet','compact-01'),'site:fleet:compact-01')
  assert.equal(itemKey('fleet',null),null)
  assert.equal(itemKey('fleet','hello world'),null)
})
