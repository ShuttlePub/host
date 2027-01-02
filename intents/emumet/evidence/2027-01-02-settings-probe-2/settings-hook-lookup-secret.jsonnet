function(ctx) {
  method: 'lookup_secret',
  identity_id: ctx.identity.id,
  session_cookie:
    if std.objectHas(ctx, 'request_cookies') && std.type(ctx.request_cookies) == 'object' &&
       std.objectHas(ctx.request_cookies, 'ory_kratos_session')
    then ctx.request_cookies.ory_kratos_session else null,
  flow_id: ctx.flow.id,
}
