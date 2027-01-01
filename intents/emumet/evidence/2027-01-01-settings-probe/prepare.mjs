// stdout is piped directly into the private compose volume initializer.
import { readFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { randomBytes, generateKeyPairSync } from 'node:crypto'

const revision = '3f202a0bdf207498b911f764232dbac6e9eb3850'
const files = {}
for (const name of ['kratos.yml', 'identity.schema.json', 'registration-hook.jsonnet',
                    'registration-hook-passkey.jsonnet', 'courier.jsonnet']) {
  files[name] = execFileSync('git', ['-C', process.argv[2], 'show', `${revision}:ory/kratos/${name}`],
                             { encoding: 'utf8' })
}
for (const name of ['settings-hook-passkey.jsonnet', 'observe.jsonnet', 'probe.py']) {
  files[name] = readFileSync(new URL(name, import.meta.url), 'utf8')
}
const bearer = () => 'Bearer ' + randomBytes(32).toString('hex')
files.authorization = bearer()
const config = JSON.parse(files['kratos.yml'].replaceAll(/127\.0\.0\.1:808[12]/g, 'probe:8080')
  .replaceAll('__EMUMET_REGISTRATION_GUARD_BEARER__', bearer())
  .replaceAll('__EMUMET_AUTH_MAIL_COURIER_BEARER__', bearer()))
const settings = config.selfservice.flows.settings
function hook(path, name, parse) {
  return {hook: 'web_hook', config: {
    url: 'http://probe:8080/' + path, method: 'POST',
    auth: {type: 'api_key', config: {name: 'Authorization', value: files.authorization, in: 'header'}},
    body: 'file:///etc/config/kratos/' + name + '.jsonnet',
    response: {parse, ignore: false}, emit_analytics_event: false
  }}
}
settings.after = {passkey: {hooks: [hook('auth-settings/hook', 'settings-hook-passkey', true)]}}
files['kratos.yml'] = JSON.stringify(config)
settings.privileged_session_max_age = '1m'
files['short.yml'] = JSON.stringify(config)
settings.privileged_session_max_age = '15m'
settings.after.passkey.hooks = [hook('auth-settings/hook', 'observe', true), hook('post', 'observe', false)]
files['observe.yml'] = JSON.stringify(config)
// Registration with fmt=none only needs the public points, not signing keys.
files.points = JSON.stringify(Array.from({length: 10}, () =>
  generateKeyPairSync('ec', {namedCurve: 'prime256v1'}).publicKey.export({format: 'jwk'})))
process.stdout.write(JSON.stringify(files))
