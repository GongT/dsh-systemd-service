# @gongt/dsh-systemd-service

English | [中文](README.zh.md)

Runs this `dsh web` as a systemd service and manages it from the app.

## Use it

1. Open **Settings → Systemd service**.
2. Choose the listen addresses (at least one `127.0.0.1:8888` style address or
   absolute unix socket path), the dsh port, the working directory and the
   switches you want.
3. Press **Install service**, then **Socket → Start**.
4. Open the address shown under **Current state** — or press the login link row
   to sign this browser in.
5. Bookmark `/guest` on that address (with **Token-free entry** on) to skip the
   login token next time.

The socket keeps the address alive; the service starts on the first connection
and stops itself when nobody is using it, so nothing runs in the background.

## Everyday actions

- **Save settings** remembers values, **Install service** applies them.
- **Uninstall** removes everything the plugin wrote.
- **Current state** shows whether this window is the service, what the socket and
  service are doing, the address to open and the last actions.

## Before you start

- Linux with systemd.
- Installing needs root, for the user scope too. Starting a user unit does not.
- The service always runs the `web` profile.

## More

Implementation, file locations, settings reference and security notes:
[details](DETAILS.md).
