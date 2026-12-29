import { Hono } from 'hono'
import { authRoutes } from './auth.js'
import { candidateRoutes } from './candidates.js'
import { fail, requireJson } from './http.js'
import { memberRoutes } from './members.js'
import { reportRoutes } from './reports.js'

export const createApp = deps => new Hono()
  .use(requireJson)
  .route('/api/auth', authRoutes(deps))
  .route('/api', candidateRoutes(deps))
  .route('/api', memberRoutes(deps))
  .route('/api', reportRoutes(deps))
  .notFound(c => fail(c, 404, 'not_found', 'Not found.'))
  .onError((error, c) => {
    console.error(error)
    return fail(c, 500, 'server_error', 'Something went wrong.')
  })
