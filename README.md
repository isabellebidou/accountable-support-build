# Accountable Support

The starting point for the optional Claude Code Projects lesson at the end of Week 2 Day 4. Accountable Support is a ticket system for the support team behind [Accountable](https://github.com/ed-donner/accountable).

Make your own copy with **Use this template** rather than a fork. The steps are in [course/instructions.md](course/instructions.md).

## Running the app

You need Node.js 24 or later and [uv](https://docs.astral.sh/uv/) installed.

```
npm run dev
```

The first run fetches the packages it needs. Then open http://localhost:5180. The backend runs on port 8780.

What it does so far:

- Starts on the ticket list with about 150 sample tickets from 24 customer organizations, dated over the last three months.
- Search by subject, customer, organization or ticket number.
- Filter by status, priority, customer organization and assignee.
- Sort by any column. Click a heading again to reverse it.
- Each ticket shows the time left on its first reply and solve targets (Urgent 1 hour and 4 hours, High 4 hours and 1 day, Normal 8 hours and 3 days, Low 1 day and 1 week). A target with under a quarter of its time left is marked, and a missed one is flagged as breached. The **SLA** filter shows breached tickets only. The ticket page shows both targets and a Breached or Close to target flag.
- Add a new ticket with the **New ticket** button.
- The **Knowledge base** page has about 15 help articles. Search them, filter by category, write a new article or edit one. An article shows the tickets linked to it.
- On a ticket, the **Knowledge base articles** panel searches the articles and links one, which then shows on the ticket. Unlink removes it.
- The **Dashboard** page shows ticket volume by week (line chart), median time to first reply and to solve by priority (bar chart) and SLA breaches by priority (bar chart), worked out from the tickets in the database. Breaches follow the same SLA rules as the ticket list. A line chart shows the average customer rating per week.
- Click a row to open the ticket. It shows the conversation, oldest first, with internal notes (in yellow) and every change of status, priority or assignee. From there you can reply, add an internal note, record the customer's answer, and change the status, priority or assignee. Replies and notes are written as the assignee, so assign the ticket first. The first reply sets when the ticket was first answered; a note doesn't.
- Customer satisfaction: the list has a Rating column with the score and comment. For a solved ticket without a rating it links to that ticket's satisfaction page (`/satisfaction/<ticket number>`), where a customer rates the answer from 1 to 5 and leaves a comment. No email is sent. Most solved sample tickets already have a rating.

The data is kept in `data/support.db`, created on the first start. Changes stay after a refresh and a restart.

Other commands:

- `npm run seed` resets the database to the sample data, after asking.
- `npm run check:quick` runs the type checks and the unit tests.
- `npm test` runs everything, including the end-to-end tests. These need Google Chrome installed, and use their own ports (5190 and 8790) and database.
