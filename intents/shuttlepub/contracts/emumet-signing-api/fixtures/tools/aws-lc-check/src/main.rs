//! Line protocol on stdin (tab separated, hex encoded), one answer line per request on stdout:
//!   S <pkcs8-der> <message>               -> <signature>        (RSASSA-PKCS1-v1_5, SHA-256)
//!   V <pkcs1-rsa-public-key-der> <message> <signature> -> ok | bad
//! The private key is read from stdin only; nothing is written to disk.
use aws_lc_rs::rand::SystemRandom;
use aws_lc_rs::signature::{RsaKeyPair, UnparsedPublicKey, RSA_PKCS1_2048_8192_SHA256, RSA_PKCS1_SHA256};
use std::io::{self, BufRead, Write};

fn unhex(s: &str) -> Result<Vec<u8>, String> {
    if s.len() % 2 != 0 {
        return Err("odd hex length".into());
    }
    (0..s.len() / 2)
        .map(|i| u8::from_str_radix(&s[2 * i..2 * i + 2], 16).map_err(|e| e.to_string()))
        .collect()
}

fn hex(b: &[u8]) -> String {
    b.iter().map(|x| format!("{x:02x}")).collect()
}

fn handle(line: &str) -> Result<String, String> {
    let f: Vec<&str> = line.split('\t').collect();
    match f.as_slice() {
        ["S", key, msg] => {
            let kp = RsaKeyPair::from_pkcs8(&unhex(key)?).map_err(|e| format!("pkcs8: {e}"))?;
            let mut sig = vec![0u8; kp.public_modulus_len()];
            kp.sign(&RSA_PKCS1_SHA256, &SystemRandom::new(), &unhex(msg)?, &mut sig)
                .map_err(|e| format!("sign: {e}"))?;
            Ok(hex(&sig))
        }
        ["V", key, msg, sig] => {
            let pk = UnparsedPublicKey::new(&RSA_PKCS1_2048_8192_SHA256, unhex(key)?);
            Ok(if pk.verify(&unhex(msg)?, &unhex(sig)?).is_ok() { "ok" } else { "bad" }.to_string())
        }
        _ => Err("unknown request".into()),
    }
}

fn main() {
    let stdin = io::stdin();
    let mut out = io::stdout().lock();
    for line in stdin.lock().lines() {
        let line = line.expect("stdin");
        if line.is_empty() {
            continue;
        }
        match handle(&line) {
            Ok(a) => writeln!(out, "{a}").unwrap(),
            Err(e) => writeln!(out, "error {e}").unwrap(),
        }
    }
}
