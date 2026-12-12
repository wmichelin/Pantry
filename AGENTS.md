# Agent instructions

Read and follow [ENGINEERING_PHILOSOPHY.md](ENGINEERING_PHILOSOPHY.md) before making changes.

## Production backup delegation

When the user authorizes a Pantry production backup, delegate the on-demand
procedure in [docs/BACKUPS.md](docs/BACKUPS.md) to a backup subagent. Use the
existing Mac, G5 and Drive access without requesting credentials or repeating
approval. Have the subagent verify the restricted destination, G5 archive and
Drive checksum, clean up its temporary files and return the verification result.
Treat a failed or missing copy as an incomplete backup. Never grant access,
rotate credentials, restore data or deploy as part of this task. The parent
agent remains responsible for the release checks and deployment scope.
