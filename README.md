# Willow independent review

This site presents a fixed 48-scenario blind review packet for CAPSHR-001.

Visit the published website to complete the instructions, practice and independent review. No manual packet import, account or API key is required. Download checkpoints to preserve progress and return the completed JSON file directly to your coordinator. Do not commit reviewer exports to this public repository.

Reviewers must not consult source files, developer tools, AI or other reviewers' judgments during independent review. Candidate data is loaded in the browser; blinding is procedural, not a security boundary.

Deployment: in Settings > Pages select GitHub Actions, then run the Publish reviewer website workflow on main. The workflow validates the fixed packet hash and publishes only seven explicitly allowlisted static assets. This repository contains no raw evaluator logs, expected fixture labels, automated scores or private production code.
