import {test} from 'node:test'
import assert from 'node:assert/strict'
import {cookie,sessionToken} from '../../src/server/accounts.js'

test('guest sessions stay separate across normal and beta ports',async()=>{
  const headers={cookie:'twivlet=abc; twivlet_beta=def'}
  assert.equal(sessionToken(headers),'abc')
  assert.match(cookie('abc'),/^twivlet=abc;/)
  await import('../../scripts/beta.js')
  const beta=await import('../../src/server/accounts.js?beta')
  assert.equal(beta.sessionToken(headers),'def')
  assert.match(beta.cookie('def'),/^twivlet_beta=def;/)
  assert.equal(beta.configured,false)
  assert.equal(process.env.PORT,'4174')
  assert.match(process.env.TWIVLET_DB,/[\\/]data[\\/]beta\.sqlite$/)
})
