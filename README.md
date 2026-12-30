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
- Add a new ticket with the **New ticket** button.
- The **Knowledge base** page has about 15 help articles. Search them, filter by category, write a new article or edit one. An article shows the tickets linked to it.
- Linking an article to a ticket is available in the API (`/api/tickets/{number}/articles`) and as a component, ready for the ticket page once ticket detail is merged.

The data is kept in `data/support.db`, created on the first start. Changes stay after a refresh and a restart.

Other commands:

- `npm run seed` resets the database to the sample data, after asking.
- `npm run check:quick` runs the type checks and the unit tests.
- `npm test` runs everything, including the end-to-end tests. These need Google Chrome installed, and use their own ports (5190 and 8790) and database.
