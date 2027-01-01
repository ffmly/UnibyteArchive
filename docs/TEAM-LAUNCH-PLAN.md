# Unibyte Archive — post-launch team plan

## What we are launching

The site is live at https://archive.unibyteclub.tech/. It currently contains 52 modules and 24 exams. Students browse freely. Verified contributors submit Google Drive files; a reviewer validates the link and metadata, accepts or rejects with a clear reason. Approved contributions earn XP and appear on the honor board.

## Roles and access

| Role | Responsibility | Entry |
| --- | --- | --- |
| Owner | Strategy, access control, calendar, audit, incident decisions | Sign in at `/admin`, then `/owner` |
| Admin | Manage modules/exams, review, analytics and leaderboard | `/admin` |
| Reviewer | Check Drive sharing/content, metadata, duplicate and copyright issues; approve/reject with reason | `/admin` review tab |
| Operations | Watch traffic and report problems; coordinate launch | `/admin` overview |
| Communications lead | Explain the archive, answer common questions, and manage Telegram/Instagram | Club social accounts; no platform staff role required |
| Contributor | Submit subjects, see outcomes and XP | `/contribute` |
| Visitor | Browse and use the archive | `/` |

The owner creates staff access, downloads the three-page account PDF and sends it privately to the named person. The freshly generated PDF includes a temporary password setup link; a later download omits it. Each person uses their own account; shared passwords are prohibited. After handoff, test that their menu and API access match the role.

## Day 0: prepare the team

1. Owner appoints one archive admin, two reviewers (LMD and ING), one operations lead, and one communications lead. One person may cover two duties at first, but each staff account belongs to one named person. Owner creates accounts in `/owner`, sends each three-page account PDF privately, and checks the person's first login.
2. Admin and reviewers open all 24 existing Drive links in a private browser window. Check view permission, file contents, module, exam year and university. Fix or remove broken or mismatched entries before promoting the archive broadly.
3. Operations tests public browsing on phone and desktop, signup and confirmation email, a sample contribution, reviewer decision, and the visible rejection reason. Record a reproducible report for each failure.
4. Owner names an incident contact and a person to receive broken-link reports. Put responsibilities and review times in the `/owner` calendar.
5. Rotate the Supabase, Resend and database credentials shared during setup, update Vercel and Supabase SMTP, then verify a fresh deployment. The owner deferred rotation at launch, so this is the first security follow-up. Verify that the reported database backup can be restored.

## Days 1–3: limited announcement and contributor intake

1. Publish the launch link in the Unibyte Telegram group and recruit 5–10 contributors from different programs and years. Ask for name, email, program and weekly availability; never ask for a password.
2. Contributors sign up at `/contribute` and submit a viewable Drive link with system, academic year, semester, module, exam year and university. Begin with subjects missing from the archive.
3. Reviewers aim to decide each request within 24 hours. Check accessibility, content, metadata, duplicates and personal information. Rejections must say how to fix the problem.
4. Admin corrects archive metadata and handles escalations. Operations tracks signup/email failures, pending requests and broken links and reports blockers to the owner.

## Days 4–7: public communication

1. Create an Instagram page with a club-owned email, MFA and two named maintainers. Put the archive link and broken-link contact in its bio.
2. Publish three short pieces: what the archive is, how to find an exam, and how to contribute. Pin contribution guidance and FAQ. Ask permission before posting a contributor's name or image.
3. Check the honor board and XP against accepted submissions daily. Prefer verified, useful exams over volume.
4. Operations sends the owner a short daily report: visits, new requests, accepted/rejected requests, items pending over 24 hours, broken links, and auth or email failures.

## Weeks 2–4: expand coverage

1. Assign gaps by program and academic year. A first target is 10 active contributors and 20 new **verified and approved** exams; adjust to reviewer capacity.
2. Hold a weekly owner meeting on missing modules, review time, common rejection reasons, incidents and next week's assignments. Record the owner of each action in the dashboard calendar.
3. Review staff permissions and audit history weekly; disable departed staff. Maintain a restorable off-site backup and monitor Supabase, Vercel and Resend usage.

## Operating rhythm

- Review pending submissions daily. Reject with actionable reason, never just “invalid”.
- Check Drive access in a private browser window before approval, and confirm the file matches the stated module/year.
- Record campaign milestones, deadlines and responsible person in `/owner` calendar.
- Operations reports weekly metrics: visitors, pending queue, approvals, broken links, active contributors and incidents.
- Owner reviews staff activity log and revokes inactive accounts promptly.
- Instagram lead posts only approved archive material and obtains permission for names/photos before sharing contributor recognition.

## Instagram page setup

Use a club-owned email, enable MFA, and appoint two named maintainers with recovery access held by the owner. Prepare a short bio, archive link, contribution guide, moderation policy, visual identity and a posting schedule. Use story highlights for “How to submit”, “FAQ”, “Top contributors”, and “Report a broken link”. Never publish staff reset or verification links.

## Incident rule

If login fails broadly, data disappears, or an exam link exposes personal information, Operations pauses promotion and alerts the owner and technical lead. Admin unpublishes the affected item. After a fix, a normal student account verifies the flow before promotion resumes. Broken-link reports are corrected or removed, not left in the archive.

The [technical handoff](TECHNICAL-HANDOFF.md) covers release checks, credentials, backup and rollback details.
