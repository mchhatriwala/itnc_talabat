import { test } from 'node:test'
import assert from 'node:assert/strict'
import { navFor } from '../src/data/demoData.js'

const pages = role => navFor(role).map(item => item.id)

test('admins get their assigned candidates and reports in the menu', () => {
  assert.deepEqual(pages('Admin'), ['dashboard', 'register', 'candidates', 'all', 'search', 'approvals', 'members', 'manage', 'reports'])
  assert.equal(navFor('Admin').find(item => item.id === 'candidates').label, 'My assigned candidates')
})

test('super admins keep reports without an assigned list', () => {
  assert.deepEqual(pages('Super Admin'), ['dashboard', 'register', 'all', 'search', 'approvals', 'members', 'manage', 'reports'])
})

test('counselors and mudaresat have no reports or review menu', () => {
  assert.deepEqual(pages('Counselor'), ['dashboard', 'register', 'candidates', 'search', 'members'])
  assert.deepEqual(pages('Mudaresat'), ['dashboard', 'register', 'candidates'])
})
