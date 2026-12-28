# Tandem Alerts

A static page at https://tandem.oisd.dev, reachable only on the tailnet. Added to
the iPhone's Home Screen, it lets [Tandem](https://github.com/edlundin/tandem),
the Mac's SSH agent, send alerts without a paid Apple developer account.

The page creates a push subscription and hands it to the Tandem app on the
phone. The Mac then sends encrypted alerts straight to Apple, so this service
stores nothing, and alerts keep arriving while it is down. It is needed to turn
alerts on, and opens when an alert is tapped.

Keep the address: iOS ties the Home Screen page and its alerts to it.

## Updating the page

`site/` is a copy of `web/` in the Tandem repository, which is private, so Argo
CD cannot read it from there. Change it there, then copy it:

```sh
cp ../tandem/web/* apps/tandem-alerts/site/
```

The nginx image is pinned and not in the image updater.
