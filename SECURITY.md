# Security

Run only one instance from a directory owned by your Windows user. Back up the keyboard before trying writes. The local Rust HTTP server validates the Host and restricts POST calls to the loopback origin with a custom header. This is not a security boundary against other software already running as your user.

The Windows updater requests release metadata from the fixed GitHub project. It checks Ed25519 over the exact update.json bytes and checks the signed target, version, byte count and SHA-256 before replacing the local EXE. The key pin is update-key.hex. Release notes are rendered as text. The executable and installer have no Windows Authenticode signature. The installer and portable ZIP have hashes in the signed manifest. The local rollback uses a previous EXE and local digest, so keep its directory private.

Report security problems privately to the repository owner. Do not post private keys, identifying logs or sensitive keyboard data in public issues. Release maintainers should restrict tag creation and changes to workflows. Loss of the signing key requires a manually distributed build with a new trust anchor.
