#!/bin/sh
# usage: evidence.sh mastodon|iceshrimp
P=/var/tmp/evo-1000-1b531f2b/88915b20-d545-4351-b198-acc073367514/poc-evidence
M="docker exec emumet-ap-e2e-mastodon-db psql -U mastodon -d mastodon -At -F |"
I="docker exec emumet-ap-e2e-iceshrimp-db psql -U iceshrimp -d iceshrimp -At -F |"
bits() { docker exec -i emumet-ap-e2e-mastodon-web ruby -ropenssl -e 'k=OpenSSL::PKey.read(STDIN.read); puts "#{k.class} bits=#{k.n.num_bits}"'; }
actor() { curl -sk -H 'Accept: application/activity+json' --resolve emumet.127.0.0.1.nip.io:8443:127.0.0.1 "$(echo $1 | sed 's/\.nip\.io/.nip.io:8443/')" > $P/actor-$2.json
  echo "actor id: $(jq -r .id $P/actor-$2.json)  publicKey.id: $(jq -r .publicKey.id $P/actor-$2.json)"
  echo -n "Emumet actor publicKeyPem (SPKI) -> "; jq -r .publicKey.publicKeyPem $P/actor-$2.json | bits; }
if [ "$1" = mastodon ]; then
AID=$($M -c "select id from accounts where domain like 'emumet%' order by id desc limit 1")
echo "== Mastodon accounts row"; $M -c "select id,username,domain,uri from accounts where id=$AID"
echo "== Mastodon keypairs row"; $M -c "select id,type,uri,revoked,created_at from keypairs where account_id=$AID"
echo -n "Mastodon keypairs.public_key -> "; $M -c "select public_key from keypairs where account_id=$AID and type=0 limit 1" | bits
actor "$($M -c "select uri from accounts where id=$AID")" mastodon
else
UID_=$($I -c "select id from \"user\" where host like 'emumet%' order by id desc limit 1")
echo "== Iceshrimp user row"; $I -c "select id,username,host,uri from \"user\" where id='$UID_'"
echo "== Iceshrimp user_publickey row"; $I -c "select \"userId\",\"keyId\" from user_publickey where \"userId\"='$UID_'"
echo -n "Iceshrimp user_publickey.keyPem -> "; $I -c "select \"keyPem\" from user_publickey where \"userId\"='$UID_'" | bits
actor "$($I -c "select uri from \"user\" where id='$UID_'")" iceshrimp
fi
