# Security

## Reporting a problem

Please report security problems privately, not in a public issue: on GitHub, open the
repository's **Security** tab and choose **Report a vulnerability**. Say what you found, how to
reproduce it and which version you used. You'll get an answer as soon as possible, and credit
in the release notes if you'd like.

## Supported versions

Fixes go into the newest release; the desktop app offers it as an update.

## What is checked before each release

Every release passes the checks in `.github/workflows/security.yml`: known security problems in
the JavaScript packages (`npm audit`) and the desktop app's Rust crates (cargo-deny, RustSec
advisories), and the licenses of everything the app is built with. See CONTRIBUTING.md,
"Security and license checks".
