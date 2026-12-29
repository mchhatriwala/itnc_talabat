export const fail = (c, status, code, message) => c.json({ error: { code, message } }, status)

export const requireJson = async (c, next) => {
  const type = c.req.header('content-type')?.split(';')[0].trim().toLowerCase()
  if (['POST', 'PATCH'].includes(c.req.method) && type !== 'application/json') {
    return fail(c, 400, 'invalid_input', 'Content-Type must be application/json.')
  }
  await next()
}
