# OpenBao: approved access for coding agents

Coding agents sign commits, log in to servers and use sudo only after the owner approves with a passkey
(Face ID or Touch ID). One approval covers a limited time: 8 hours for commits and logins, 1 hour for sudo.

| Address | What |
| --- | --- |
| <https://bao.oisd.dev> | Approval page, and the few OpenBao paths that agents need |
| <https://id.oisd.dev> | Pocket ID, the owner's sign-in for setting up devices |

## How an approval works

1. An agent runs plain `git commit` or `ssh`. A standard SSH agent on that machine, `agent-access`, holds no
   keys: it asks OpenBao for a pass to sign with them. A
   [control group](https://openbao.org/docs/concepts/control-groups/) holds the request.
2. The approver, a small service next to OpenBao (`approver/server.mjs`), shows a Touch ID prompt on the Mac. If
   nobody is there, or nobody answers within 15 seconds, it rings the iPhone through Apple's push service. The link is also in `journalctl --user -u agent-access`.
3. The Mac signs its answer with a key in its Secure Enclave, the iPhone with a passkey. Either is valid once and
   only for that request. The approver checks it and approves in OpenBao.
4. OpenBao hands the machine the pass. Keys never leave OpenBao.

Unanswered requests expire after 5 minutes. **End all access now** on the page revokes every pass.

## What it does not protect against

- Whoever controls the cluster controls OpenBao. That includes root on sarasate, which the agents there
  can get through the `docker` group, and anyone who can push to this repository.
- OpenBao trusts the approver, so a mistake in its passkey check could approve without the owner. Its tests:
  `node --test apps/openbao/approver/`.
- While a pass is valid, every program of that user on the machine can use it.
- The reason and command on the page come from the agent. The machine and the kind of access do not.

## Machines

`ansible/playbooks/enroll-agent-machine.yml` installs the agent. `agent_ssh_hosts` in the machine's host_vars
lists the servers it may be used for, and `extra_authorized_keys` in a server's host_vars makes it trust the
machine's key. On the machine, `agent-access status` shows what is approved and `agent-access end` gives it up.

## Setup

Machines and their limits are listed in `setup/settings.json`. After the first deployment, or a change there:

```sh
apps/openbao/setup/setup.sh                 # apply the settings
apps/openbao/setup/setup.sh passkey-link    # print a link for adding a passkey, valid for 15 minutes
```

To add an iPhone, open <https://bao.oisd.dev> on a computer, choose **Set up this device** and sign in. It shows a
code. On the iPhone, open the page in Safari, add it to the Home Screen, open it from there and enter the code.
iOS allows alerts only for pages on the Home Screen.

To add a Mac, run `mac/install.sh` there, put the key it prints in `approver/macs.json`, and push.

OpenBao unseals itself with a key from `openbao-secrets-sealed.yaml`. **Without that key the data is lost**,
even with the recovery key. The recovery key, which creates new root tokens, is in the Secret `openbao-setup`;
it is not in Git, so keep a copy elsewhere.
