"""Sample knowledge base articles: title, category, body, and the ticket subjects
(from seed_data.TOPICS) whose tickets some of the article's links are drawn from."""

ARTICLES = [
    ("Fixing a booking calendar that is out of sync", "Booking systems",
     "Use this when guests are offered dates that are already sold.\n\n"
     "1. Open the booking admin and go to Settings, then Calendar sync.\n"
     "2. Check the time of the last successful sync. If it is more than 15 minutes old, choose Run full resync.\n"
     "3. Ask the customer which dates were affected and check each one by hand.\n\n"
     "If double bookings have already happened, tell the customer before they hear it from a guest.",
     ["Booking page shows the wrong availability", "Class timetable missing from the booking page"]),
    ("Booking confirmation emails going to spam", "Booking systems",
     "Confirmation emails that land in spam are nearly always a sender setting.\n\n"
     "Check that the customer's domain has SPF and DKIM records for our mail service. "
     "Send a test booking to a personal address and look at the message headers.\n\n"
     "Ask the customer to mark one message as not spam. This helps within a day or two.",
     ["Booking confirmation emails not arriving", "Email going to spam at a customer"]),
    ("Adding seasonal prices and rates", "Booking systems",
     "Each rate covers a range of dates, and ranges for the same room type cannot overlap.\n\n"
     "If the form reports an overlap, open the rates list and look for an older rate that runs into the new dates. "
     "End or remove the old rate, then add the new one.",
     ["Cannot add a seasonal price to the booking calendar", "Add a second location to the system"]),
    ("Speeding up the online ordering page", "Online ordering",
     "A slow ordering page at lunchtime is usually the menu images.\n\n"
     "Check that menu images are under 300 KB each. Turn on image caching in the ordering settings. "
     "If the page is still slow at peak, tell us the times and we will check the hosting load.",
     ["Online ordering page is very slow at lunchtime", "Online store images not loading"]),
    ("Kitchen printer is not receiving orders", "Online ordering",
     "Work through these in order.\n\n"
     "1. Check the printer is on and shows a green light.\n"
     "2. Print a test ticket from the ordering admin.\n"
     "3. If the test fails, restart the printer and the small box next to it.\n"
     "4. If it still fails, check the printer's address has not changed after a router restart.",
     ["Orders not appearing on the kitchen printer", "Printer on the second floor will not print"]),
    ("Changing opening hours and discount codes", "Online ordering",
     "Opening hours are set per location under Settings, then Hours. Changes show on the site within a minute.\n\n"
     "A discount code only applies if it is switched on, inside its dates, and the basket meets any minimum spend. "
     "Check all three before looking anywhere else.",
     ["Change the opening hours shown on the ordering site", "Discount code does not apply at checkout"]),
    ("Patient portal sign-in problems", "Patient portal",
     "Most sign-in failures are one of three things: a mistyped email, a locked account after five tries, "
     "or a patient using an old email address.\n\n"
     "Unlock the account from the portal admin, then send a password reset. "
     "Confirm the patient's email address matches the one on their record before you do either.",
     ["Patient portal login fails for some patients", "Staff cannot sign in after password change", "Account locked on the accounts system"]),
    ("Appointment reminders and portal users", "Patient portal",
     "Reminders are sent by the portal and, if switched on, by the practice's own system. "
     "Patients who get two reminders usually have both on. Turn off one.\n\n"
     "New portal admins are added by the practice manager under Users. We only add users on request from the practice manager.",
     ["Patient appointment reminders sent twice", "Need an extra user for the patient portal admin"]),
    ("Office Wi-Fi drops during the day", "Networks",
     "Drops at the same time each day point to interference or a crowded channel.\n\n"
     "Log in to the access point and check which channel it uses. Move it to a quieter one, and prefer the 5 GHz band. "
     "Check that the firmware is current. Note the times of the drops, so we can match them to the logs.",
     ["Office Wi-Fi drops every afternoon", "Whole office has no internet"]),
    ("Working from home: reaching the shared drive", "Networks",
     "The shared drive is only reachable over the VPN.\n\n"
     "Ask the user to connect to the VPN first, then open the drive by its network name. "
     "If the VPN connects but the drive does not, check the user is in the right access group.",
     ["Cannot reach the shared drive from home"]),
    ("Setting up a new laptop", "Equipment",
     "A new starter's laptop needs: the company image, the user's account, email, the VPN and the printers.\n\n"
     "Allow two working days from the request. Update the equipment list when the laptop is handed over. "
     "If the laptop is slow after an update, restart twice and check for a pending update before anything else.",
     ["New starter needs a laptop set up", "Slow computers after the latest update"]),
    ("Reading the nightly backup report", "Backups",
     "A single failed job is usually a file that was open at the time. Run the job again by hand.\n\n"
     "Two failures in a row, or a failure on the system disk, need a ticket marked High. "
     "Never tell a customer their backups are fine without checking the last successful run date.",
     ["Backup report shows a failed job"]),
    ("Support plans: hours and upgrades", "Support plans",
     "Each plan includes a number of support hours a month. Unused hours do not carry over.\n\n"
     "To upgrade, the customer's main contact asks us in writing and we change the plan from the next month. "
     "Check the hours used so far in the account page before you quote the customer.",
     ["Question about our support plan hours", "Upgrade our support plan"]),
    ("Website forms, reports and exports", "Websites and reports",
     "If a contact form sends nothing, send a test message and check the form's destination address and the spam folder.\n\n"
     "If a report shows the same month twice, the date filter has been set to overlap. Reset the filter.\n\n"
     "A full export of customer records needs the main contact's written request, because it contains personal data.",
     ["Website contact form sends nothing", "Reports show last month's figures twice", "Request: export all customer records"]),
    ("Card payments, calendars and phones", "Everyday fixes",
     "Declined card payments: check the card reader is on the network and the day's settlement has run.\n\n"
     "Wrong calendar times: set the time zone in both the calendar and the device.\n\n"
     "Voicemail not forwarding to email: check the mailbox address in the phone system and the spam folder.",
     ["Card payments declined at the till", "Calendar invites show the wrong time zone",
      "Phone system voicemail not forwarding to email"]),
]
