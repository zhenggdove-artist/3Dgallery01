# GGTEMPLE preview-first releases

Production: main, GitHub Pages and temple-arena Worker. Preview: preview branch,
https://temple-arena-preview.zhenggdove-artist.workers.dev, temple-arena-preview Worker
with its own Durable Object namespace and no production Firebase/payment settings.

1. Develop on preview, based on main and any pending preview work. Push only preview.
2. Deploy Temple Preview runs syntax/unit and isolated social Worker tests before deployment.
3. Check its exact SHA and successful live checks. Open the preview URL; the banner
   shows the commit. Use a guest name. All preview data is separate from production.
4. The deployment reads only the existing isolated Worker bindings. Existing
   encrypted secrets are retained. If either is still a plaintext dashboard
   binding, the CI deployment converts that same value to an encrypted secret
   atomically with code. If absent, use the repository Actions secrets
   TEMPLE_PREVIEW_ADMIN_KEY and TEMPLE_RELEASE_GITHUB_TOKEN, which are mapped
   to the Worker TEMPLE_ADMIN_KEY and TEMPLE_RELEASE_GITHUB_TOKEN.
   Values and raw Wrangler output are never printed. Required secret validation
   and post-deploy live authentication checks remain mandatory. Use a distinct
   preview password and repository-scoped token with Contents read/write,
   Pull requests read and Actions read. Never reuse production credentials.
   Enter name Ely and the preview password in the guest form.
5. Test desktop and mobile. Sign in as preview GM.
   Click Approve and confirm. The preview server checks exact SHA, branch ancestry,
   mergeability and all three workflow results, then directly merges the PR.
   The server token must never be placed in a web page, chat or git commit.
   Use a token authorized to merge and trigger normal production workflows.
6. Production workflows trigger on main. Verify deployment, actual room APIs and Pages.
   The preview site remains a sandbox. It never copies preview data into production.
7. For the next change, bring preview up to date with main before editing; do not merge
   unreviewed changes or approve a stale preview SHA. If main moved, rebuild/retest preview.
   If a test fails, leave main alone and repair preview. If a released change is faulty,
   revert its PR through GitHub and validate deployment. Do not reset player data.

Recommended repository settings (owner must enable in GitHub Settings > Rules > Rulesets):
require PR before merging into main, required checks including Deploy Temple Preview / preview
and applicable Temple regression jobs, branch up-to-date, no force pushes or deletion,
disable bypass where feasible. The connector cannot configure the repository ruleset.
Do not delete the reusable preview branch after merge. If GitHub uses squash, explicitly
synchronise preview to main before the next update (do not force-push pending work).

Oversized tracked assets use the immutable preview commit on raw.githubusercontent.com;
ordinary assets are deployed with the separate Worker. No production client is used as
fallback. Preview is not indexed by search engines, but its URL is publicly reachable.
