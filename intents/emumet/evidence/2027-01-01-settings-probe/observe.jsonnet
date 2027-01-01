function(ctx)
  local field(obj, key) =
    if std.type(obj) == 'object' && std.objectHas(obj, key) then obj[key] else null;
  {
    method: 'passkey',
    identity_id: field(field(ctx, 'identity'), 'id'),
    flow_id: field(field(ctx, 'flow'), 'id'),
    session_id: field(field(ctx, 'session'), 'id'),
    request_cookies_present: std.type(field(ctx, 'request_cookies')) == 'object',
    session_cookie: field(field(ctx, 'request_cookies'), 'ory_kratos_session'),
  }
