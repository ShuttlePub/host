// stdout is piped directly into the private compose volume initializer.
import { readFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'

const revision = '7dd4bea5a016e4c1e6b94b62349e7c09eaccad13'
const files = {}
for (const name of ['kratos.yml', 'identity.schema.json', 'registration-hook.jsonnet',
                    'registration-hook-passkey.jsonnet', 'settings-hook-passkey.jsonnet',
                    'courier.jsonnet']) {
  files[name] = execFileSync('git', ['-C', process.argv[2], 'show', `${revision}:ory/kratos/${name}`],
                             { encoding: 'utf8' })
}
for (const name of ['settings-hook-totp.jsonnet', 'settings-hook-lookup-secret.jsonnet', 'probe.py']) {
  files[name] = readFileSync(new URL(name, import.meta.url), 'utf8')
}
// Disposable value shared by Kratos and the sink.
files.authorization = 'Bearer s0b-disposable'
const config = JSON.parse(files['kratos.yml'].replaceAll(/127\.0\.0\.1:808[12]/g, 'probe:8080')
  .replaceAll(/__EMUMET_[A-Z_]+_BEARER__/g, files.authorization))
function hook(path, name, parse) {
  return {hook: 'web_hook', config: {
    url: 'http://probe:8080/' + path, method: 'POST',
    auth: {type: 'api_key', config: {name: 'Authorization', value: files.authorization, in: 'header'}},
    body: 'file:///etc/config/kratos/' + name + '.jsonnet',
    response: {parse, ignore: false}, emit_analytics_event: false
  }}
}
// Plan section 3.5 (E6a-2b): totp has a pre-persist and a persisted hook, lookup_secret only a
// pre-persist hook. The product's passkey hook stays as it is (not exercised here).
const after = config.selfservice.flows.settings.after
after.totp = {hooks: [hook('auth-settings/hook', 'settings-hook-totp', true),
                      hook('auth-settings/hook/persisted', 'settings-hook-totp', false)]}
after.lookup_secret = {hooks: [hook('auth-settings/hook', 'settings-hook-lookup-secret', true)]}
files['kratos.yml'] = JSON.stringify(config)
process.stdout.write(JSON.stringify(files))
