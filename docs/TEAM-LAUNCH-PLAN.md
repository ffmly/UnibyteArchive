# Unibyte Archive — team launch plan

## What we are launching

A community archive of university exam subjects. Students browse freely. Verified contributors submit Google Drive files; a reviewer validates the link and metadata, accepts or rejects with a clear reason. Approved contributions earn XP and appear on the honor board.

## Roles and access

| Role | Responsibility | Entry |
| --- | --- | --- |
| Owner | Strategy, access control, calendar, audit, incident decisions | Sign in at `/admin`, then `/owner` |
| Admin | Manage modules/exams, review, analytics and leaderboard | `/admin` |
| Reviewer | Check Drive sharing/content, metadata, duplicate and copyright issues; approve/reject with reason | `/admin` review tab |
| Operations | Watch traffic and report problems; coordinate launch | `/admin` overview |
| Contributor | Submit subjects, see outcomes and XP | `/contribute` |
| Visitor | Browse and use the archive | `/` |

The owner creates staff access, downloads the three-page account PDF and sends it privately to the named person. The freshly generated PDF includes a temporary password setup link; a later download omits it. Each person uses their own account; shared passwords are prohibited. After handoff, test that their menu and API access match the role.

## First four weeks

1. Week 1: appoint the owner, technical lead, archive admin, reviewers, operations and Instagram lead. Create named accounts and verify access. Review the first batch of modules and Drive links.
2. Week 2: pilot with a small contributor group. Measure submission quality, review time, rejected reasons, broken links and login issues. Fix blockers before public announcement.
3. Week 3: open the Instagram page. Publish purpose, how to contribute, review rules, and recognition/XP. Link to the website and use a dedicated contact channel for reports.
4. Week 4: public launch. Post regular archive highlights, answer questions, monitor error logs and costs, and run a weekly owner meeting using the dashboard calendar.

## Operating rhythm

- Review pending submissions daily. Reject with actionable reason, never just “invalid”.
- Check Drive access in a private browser window before approval, and confirm the file matches the stated module/year.
- Record campaign milestones, deadlines and responsible person in `/owner` calendar.
- Operations reports weekly metrics: visitors, pending queue, approvals, broken links, active contributors and incidents.
- Owner reviews staff activity log and revokes inactive accounts promptly.
- Instagram lead posts only approved archive material and obtains permission for names/photos before sharing contributor recognition.

## Instagram page setup

Use a club-owned email, enable MFA, and appoint two named maintainers with recovery access held by the owner. Prepare a short bio, archive link, contribution guide, moderation policy, visual identity and a posting schedule. Use story highlights for “How to submit”, “FAQ”, “Top contributors”, and “Report a broken link”. Never publish staff reset or verification links.

## Launch gate

Public launch waits for the production owner environment variable, completed staging workflow, zero critical/high unresolved security findings, reviewed Drive content, backup and rollback plan, and named incident contacts. The technical handoff lists the checks in detail.
