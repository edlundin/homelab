# OpenBao: approved access for coding agents

Coding agents sign commits, log in to servers and use sudo only after the owner approves with a passkey
(Face ID or Touch ID). One approval covers a limited time: 8 hours for commits and logins, 1 hour for sudo.

| Address | What |
| --- | --- |
| <https://bao.oisd.dev> | Approval page, and the few OpenBao paths that agents need |
| <https://id.oisd.dev> | Pocket ID, the owner's passkey sign-in |

## How an approval works

1. An agent runs plain `git commit` or `ssh`. A standard SSH agent on that machine, `agent-access`, holds no
   keys: it asks OpenBao for a pass to sign with them. A
   [control group](https://openbao.org/docs/concepts/control-groups/) holds the request.
2. The owner gets a link through Apprise on soteria. It is also in `journalctl --user -u agent-access`.
3. The page asks for the passkey every time, then shows what OpenBao knows about the request.
4. After the approval, OpenBao hands the machine the pass. Keys never leave OpenBao.

Unanswered requests expire after 5 minutes. **End all access now** on the page revokes every pass.

## What it does not protect against

- Whoever controls the cluster controls OpenBao. That includes root on sarasate, which the agents there
  can get through the `docker` group, and anyone who can push to this repository.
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

OpenBao unseals itself with a key from `openbao-secrets-sealed.yaml`. **Without that key the data is lost**,
even with the recovery key. The recovery key, which creates new root tokens, is in the Secret `openbao-setup`;
it is not in Git, so keep a copy elsewhere.
